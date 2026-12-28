"use strict";
// Diabolic VTT - what the party owns and has been told, kept with the game: the shared list of things and coins, the DM's
// session notes, experience points and the goals the players know of. Pure: no server, no DOM. act() checks one action and
// works out everything it changes before anything is changed, so a refusal leaves the game exactly as it was and a transfer
// is whole or not at all: the server takes one action at a time and stores what act() answers.
//
// state.party (there only while it holds something; a saved game without it is a game without any of this):
//   items   [{ id, name, qty, note?, shown?, entry? }]  the list. Without shown the thing is the DM's secret.
//   coins   { cp, sp, ep, gp, pp }                      the party's coins (only what is above 0 is kept)
//   stash   the same                                    coins the DM has put aside and not shown yet
//   notes   [{ id, date, title?, text }]                the DM's session notes: never in anything a player is sent
//   goals   [<event id>]                                the goals (area events of the type "Goal") the players have been told
// On a hero's sheet, written here and nowhere else (the server keeps them through every other sheet save: keep()):
//   coins   the hero's purse      xp   experience points
//   carried [{ name, qty, note?, entry? }]  on a sheet filled in by hand: what came from the party's list. A hero of the guided
//           builder has no such list: there a thing becomes a row of the build's own equipment, to wear or wield as any other.
//   gearRev the sheet's revision when its equipment last changed here (mergeSave)
//   loot    [{ key, qty }] on a built sheet: which equipment rows came from the party's list (a saved hero leaves them behind)
// entry: the builder's equipment row a thing was, so a magic sword put in the list and taken out again is the same sword.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PartyLedger = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const COINS = Object.freeze(["cp", "sp", "ep", "gp", "pp"]);
  const LIMITS = Object.freeze({ items: 200, carried: 200, equipment: 400, name: 80, note: 200, qty: 9999, coins: 1000000, xp: 1000000, notes: 100, noteTitle: 80, noteText: 4000, notesText: 60000, goals: 1000 });
  // The experience points each level starts at (2014 rules, SRD 5.1 "Character Advancement"): XP_LEVELS[0] is level 1.
  const XP_LEVELS = Object.freeze([0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000]);
  const GOAL = "Goal"; // the type the Campaign Creator gives a goal (engine/campaign-creator.js)
  const ACTIONS = Object.freeze(["partyLoot", "partyCoins", "partySplit", "partyXp", "sessionNote", "goalShow", "partyTake", "partyPut", "partyPurse"]);

  const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const fail = text => { throw new Error(text); };
  const refuse = (status, code, text) => { const e = new Error(text); e.refusal = { status, code }; throw e; };
  const BAD = /[\u0000-\u001f\u007f<>]/g, BAD_TEXT = /[\u0000-\u0008\u000b-\u001f\u007f<>]/g;
  // one line of text as it is kept: no control characters, no angle brackets, spaces tidied
  const line = v => (typeof v === "string" ? v.replace(BAD, " ").replace(/\s+/g, " ").trim() : "");
  const asId = v => (typeof v === "string" && /^[\w-]{1,80}$/.test(v) && !(v in Object.prototype) ? v : null);
  const times = (n, name) => (n > 1 ? n + " x " : "") + name;

  // ---------- coins ----------
  // a stored purse as it may be used: whole numbers above 0 only
  function purse(v) { const out = {}; for (const k of COINS) if (isObj(v) && whole(v[k], 1, LIMITS.coins)) out[k] = v[k]; return out; }
  const anyCoins = c => COINS.some(k => c && c[k] > 0);
  // the coins of a request: something, and nothing that is not a whole number from 0
  function asked(v) {
    if (!isObj(v)) fail("Say how many coins.");
    for (const [k, n] of Object.entries(v)) if (!COINS.includes(k) || !whole(n, 0, LIMITS.coins)) fail("Coins are whole numbers of cp, sp, ep, gp or pp, " + LIMITS.coins + " of each at most.");
    const out = purse(v); if (!anyCoins(out)) fail("Say how many coins."); return out;
  }
  function plus(a, b) { const out = {}; for (const k of COINS) { const n = (a[k] || 0) + (b[k] || 0); if (n > LIMITS.coins) fail("That is more " + k + " than one purse holds (" + LIMITS.coins + ")."); if (n) out[k] = n; } return out; }
  function minus(a, b, whose) { const out = {}; for (const k of COINS) { const n = (a[k] || 0) - (b[k] || 0); if (n < 0) fail(`${whose} only ${whose === "There are" ? "" : "has "}${a[k] || 0} ${k}${whose === "There are" ? " there" : ""}. Nothing was moved.`); if (n) out[k] = n; } return out; }
  const coinsText = c => [...COINS].reverse().filter(k => c && c[k] > 0).map(k => c[k] + " " + k).join(", ");

  // ---------- things ----------
  const DROPPED = ["equipped", "attuned", "offHand", "quantity", "note"]; // of an equipment row: what says how it is worn, not what it is
  function bare(entry) { if (!isObj(entry)) return undefined; const out = clone(entry); for (const k of DROPPED) delete out[k]; return Object.keys(out).length ? out : undefined; }
  const sameThing = (a, b) => a.name === b.name && (a.note || "") === (b.note || "") && JSON.stringify(a.entry || null) === JSON.stringify(b.entry || null);
  function thing(v) { // a stored thing, or null
    const name = isObj(v) ? line(v.name).slice(0, LIMITS.name) : ""; if (!name) return null;
    const note = line(v.note).slice(0, LIMITS.note), entry = bare(v.entry);
    return { name, qty: whole(v.qty, 1, LIMITS.qty) ? v.qty : 1, ...(note ? { note } : {}), ...(entry && JSON.stringify(entry).length <= 4000 ? { entry } : {}) };
  }
  // what is left of a thing after qty of it went (null: none), and the part that went
  function part(have, qty, refusal) {
    const n = qty === undefined || qty === null || qty === "" ? have.qty : qty;
    if (!whole(n, 1, LIMITS.qty)) fail("Say how many, as a whole number.");
    if (n > have.qty) fail(refusal);
    return { went: { ...have, qty: n }, left: n === have.qty ? null : { ...have, qty: have.qty - n } };
  }
  // a thing put into a list: counted with the same thing when it is already there
  function stacked(list, t, max, full) {
    const i = list.findIndex(x => sameThing(x, t) && !!x.shown === !!t.shown && x.qty + t.qty <= LIMITS.qty);
    if (i >= 0) return list.map((x, j) => (j === i ? { ...x, qty: x.qty + t.qty } : x));
    if (list.length >= max) fail(full);
    return [...list, t];
  }

  // ---------- what a hero carries ----------
  // [{ index, key, name, qty, note?, worn? }]: the rows of a hero's sheet that can go to the party. index and key are sent back
  // to name one: the server moves it only while that row is still the same thing. On a built sheet the names are read from the
  // sheet's own inventory text, which the server derives one line a row (derive-sheet.js toLegacySheet).
  const keyOf = e => (typeof e === "string" ? e : e.id || e.name || "");
  const tidy = id => String(id || "Item").split(":").pop().replace(/-/g, " ").replace(/^./, ch => ch.toUpperCase());
  const rowsOf = sheet => (sheet && sheet.build && Array.isArray(sheet.build.equipment) ? sheet.build.equipment.map(e => (typeof e === "string" ? { id: e } : e)).filter(isObj) : []);
  function gear(sheet) {
    if (!sheet) return [];
    if (!sheet.build) return (Array.isArray(sheet.carried) ? sheet.carried : []).map((c, index) => ({ index, key: c.name, name: c.name, qty: c.qty, ...(c.note ? { note: c.note } : {}) }));
    const rows = rowsOf(sheet), text = String(sheet.inventory || ""), lines = text.split("\n");
    const told = text.length < 6000 && lines.length >= rows.length && !rows.some(e => /\n/.test(e.name || "") || /\n/.test(e.note || ""));
    return rows.map((e, index) => {
      const qty = whole(e.quantity, 1, LIMITS.qty) ? e.quantity : 1; let name = "";
      if (told) {
        name = lines[index].replace(/ \((attuned|carried|carried: no free hand)\)$/, "");
        if (qty > 1 && name.startsWith(qty + " x ")) name = name.slice((qty + " x ").length);
        if (e.note && name.endsWith(" - " + e.note)) name = name.slice(0, -(" - " + e.note).length);
      }
      const made = [Number.isInteger(e.bonus) && e.bonus ? (e.bonus > 0 ? "+" : "") + e.bonus : "", e.baseItemId ? tidy(e.baseItemId).toLowerCase() : ""].filter(Boolean).join(" ");
      const note = line(e.note || made).slice(0, LIMITS.note);
      return { index, key: keyOf(e), name: line(name || e.name || tidy(e.id)).slice(0, LIMITS.name), qty, ...(note ? { note } : {}), ...(e.attuned === true ? { worn: "attuned" } : /\(carried/.test(told ? lines[index] : "") || e.equipped === false ? {} : { worn: "in use" }) };
    });
  }
  // loot: [{ key, qty }], key as keyOf names an equipment row
  const lootRows = v => (Array.isArray(v) ? v : []).filter(x => isObj(x) && typeof x.key === "string" && x.key && whole(x.qty, 1, LIMITS.qty)).slice(0, LIMITS.equipment).map(x => ({ key: x.key.slice(0, LIMITS.name), qty: x.qty }));
  function looted(loot, key, n) {
    const list = lootRows(loot), i = list.findIndex(x => x.key === key);
    if (i < 0) return n > 0 && key ? [...list, { key, qty: Math.min(n, LIMITS.qty) }] : list;
    const qty = Math.min(list[i].qty + n, LIMITS.qty);
    return qty > 0 ? list.map((x, j) => (j === i ? { key, qty } : x)) : list.filter((x, j) => j !== i);
  }
  // A built sheet's equipment rows without what the party gave: rows not in hand go first.
  function withoutLoot(equipment, loot) {
    const rows = equipment.map(e => clone(typeof e === "string" ? { id: e } : e));
    const order = rows.map((e, i) => i).sort((a, b) => (rows[a].equipped === false ? 0 : 1) - (rows[b].equipped === false ? 0 : 1) || b - a);
    const gone = new Set();
    for (const { key, qty } of lootRows(loot)) {
      let left = qty;
      for (const i of order) {
        if (!left || gone.has(i) || keyOf(rows[i]) !== key) continue;
        const have = whole(rows[i].quantity, 1, LIMITS.qty) ? rows[i].quantity : 1;
        if (have <= left) { gone.add(i); left -= have; } else { rows[i].quantity = have - left; if (rows[i].quantity === 1) delete rows[i].quantity; left = 0; }
      }
    }
    return rows.filter((e, i) => !gone.has(i));
  }
  // The other half: the rows (with their numbers) that the party gave, for a hero whose own equipment was changed elsewhere.
  function onlyLoot(equipment, loot) {
    const own = withoutLoot(equipment, loot), left = own.map(e => ({ key: keyOf(e), text: JSON.stringify({ ...e, quantity: 1 }), qty: whole(e.quantity, 1, LIMITS.qty) ? e.quantity : 1 })), out = [];
    for (const e of equipment.map(e => clone(typeof e === "string" ? { id: e } : e))) {
      let qty = whole(e.quantity, 1, LIMITS.qty) ? e.quantity : 1; const same = left.find(x => x.qty && x.text === JSON.stringify({ ...e, quantity: 1 }));
      if (same) { const n = Math.min(same.qty, qty); same.qty -= n; qty -= n; }
      if (!qty) continue;
      if (qty > 1) e.quantity = qty; else delete e.quantity;
      out.push(e);
    }
    return out;
  }
  // The sheet with a thing added (a copy). match(name): the id of the rules entry of exactly that name, or null; plain(id):
  // whether that entry is ordinary gear, which is counted in one row. A thing of the list is carried, never put in hand.
  function given(sheet, t, { match = () => null, plain = () => false } = {}) {
    if (!sheet.build) return { ...sheet, carried: stacked(sheet.carried || [], { name: t.name, qty: t.qty, ...(t.note ? { note: t.note } : {}), ...(t.entry ? { entry: t.entry } : {}) }, LIMITS.carried, `${sheet.name} carries ${LIMITS.carried} different things already.`) };
    const known = t.entry || (id => (id ? { id } : { name: t.name }))(match(t.name)), list = rowsOf(sheet).map(clone);
    const row = { ...clone(known), equipped: false, ...(t.note ? { note: t.note } : {}) };
    const same = !row.id || plain(row.id) ? list.find(e => e.equipped === false && e.attuned !== true && (e.quantity || 1) + t.qty <= LIMITS.qty && (e.note || "") === (row.note || "") && JSON.stringify(bare(e)) === JSON.stringify(bare(row))) : null;
    if (same) same.quantity = (same.quantity || 1) + t.qty;
    else { if (list.length >= LIMITS.equipment) fail(`${sheet.name} carries ${LIMITS.equipment} different things already.`); list.push({ ...row, ...(t.qty > 1 ? { quantity: t.qty } : {}) }); }
    return { ...sheet, loot: looted(sheet.loot, keyOf(same || row), t.qty), build: { ...sheet.build, equipment: list } };
  }
  // The sheet without qty of row index (a copy), and the thing that came off it.
  function taken(sheet, index, key, qty) {
    const row = gear(sheet).find(r => r.index === index);
    if (!row || row.key !== key) fail(`That is no longer on ${sheet.name}'s sheet. Look again.`);
    const { went, left } = part(row, qty, `${sheet.name} has only ${times(row.qty, row.name)}.`);
    const out = { name: went.name, qty: went.qty, ...(went.note ? { note: went.note } : {}) };
    if (!sheet.build) {
      const c = sheet.carried[index]; if (c.entry) out.entry = clone(c.entry);
      return { thing: out, sheet: { ...sheet, carried: sheet.carried.flatMap((x, i) => (i !== index ? [x] : left ? [{ ...x, qty: left.qty }] : [])) } };
    }
    const list = rowsOf(sheet).map(clone), entry = bare(list[index]); if (entry) out.entry = entry;
    if (left) { if (left.qty > 1) list[index].quantity = left.qty; else delete list[index].quantity; } else list.splice(index, 1);
    return { thing: out, sheet: { ...sheet, loot: looted(sheet.loot, key, -went.qty), build: { ...sheet.build, equipment: list } } };
  }

  // ---------- a hero's sheet through the other sheet actions ----------
  // The fields above as they may be stored (the server's cleanSheet keeps these with the sheet).
  function sheetFields(v) {
    const out = {}, coins = purse(v && v.coins), carried = (v && Array.isArray(v.carried) ? v.carried : []).map(thing).filter(Boolean).slice(0, LIMITS.carried);
    if (anyCoins(coins)) out.coins = coins;
    if (v && whole(v.xp, 0, LIMITS.xp)) out.xp = v.xp;
    if (carried.length && !v.build) out.carried = carried;
    const loot = lootRows(v && v.loot);
    if (loot.length && v.build) out.loot = loot;
    if (v && whole(v.gearRev, 1, Number.MAX_SAFE_INTEGER)) out.gearRev = v.gearRev;
    if (v && whole(v.levelsOwed, 1, 19)) out.levelsOwed = v.levelsOwed;
    return out;
  }
  // levelsOwed: levels the party was given (a milestone) that this hero's player has still to take on the level-up screen
  const FIELDS = ["coins", "xp", "carried", "gearRev", "loot", "levelsOwed"];
  // a saved sheet's fields checked when a game is loaded; a sheet without them is untouched
  function healSheet(sheet) { const ok = sheetFields(sheet); for (const k of FIELDS) if (k in sheet) { if (k in ok) sheet[k] = ok[k]; else delete sheet[k]; } return sheet; }
  // A sheet about to be stored by any other action: it has the fields the stored sheet has, whatever the sender wrote in them.
  function keep(sheet, stored) { for (const k of FIELDS) { if (k === "loot" && sheet.build && stored && !stored.build && stored.carried) continue; if (stored && stored[k] !== undefined && !(k === "carried" && sheet.build)) sheet[k] = stored[k]; else delete sheet[k]; } return sheet; }
  // A whole sheet sent by a screen (the guided builder) that may not know what moved meanwhile. base: the revision the sender
  // had when it began. Answers { raw, kept }: kept says that the stored equipment was used instead of the sender's, because
  // things moved between this hero and the party since. A hand-filled hero rebuilt in the builder brings its things along.
  function mergeSave(raw, stored, base, tools) {
    if (!isObj(raw) || !isObj(raw.build) || !stored) return { raw, kept: false };
    if (stored.build) {
      const from = Number.isFinite(base) ? base : Number.isFinite(raw.rev) ? raw.rev : null;
      if (from === null || !(stored.gearRev > from)) return { raw, kept: false };
      return { raw: { ...raw, build: { ...raw.build, equipment: clone(stored.build.equipment || []) } }, kept: true };
    }
    let sheet = raw; for (const t of stored.carried || []) sheet = given(sheet, t, tools);
    return { raw: sheet, kept: false };
  }

  // ---------- experience points ----------
  const levelOf = sheet => (whole(sheet && sheet.level, 1, 20) ? sheet.level : 1);
  // { xp, level, next, need, ready }: next is the total the next level starts at (null at level 20), need what is missing,
  // ready that the total is enough for a level the hero has not taken. null for a hero without experience points.
  function xpView(sheet) {
    const owed = sheet && whole(sheet.levelsOwed, 1, 19) && levelOf(sheet) < 20 ? sheet.levelsOwed : 0;
    if (!sheet || (!whole(sheet.xp, 0, LIMITS.xp) && !owed)) return null;
    const level = levelOf(sheet), next = level < 20 ? XP_LEVELS[level] : null, xp = whole(sheet.xp, 0, LIMITS.xp) ? sheet.xp : XP_LEVELS[level - 1];
    return { xp, level, next, need: next === null || owed ? 0 : Math.max(0, next - xp), ready: next !== null && (owed > 0 || xp >= next), ...(owed ? { owed } : {}) };
  }
  // A hero without points yet, or one that gained levels without them, counts from what its level starts at.
  const xpAfter = (sheet, n) => Math.max(0, Math.min(LIMITS.xp, Math.max(whole(sheet.xp, 0, LIMITS.xp) ? sheet.xp : 0, XP_LEVELS[levelOf(sheet) - 1]) + n));

  // ---------- goals ----------
  const goalsOf = events => (events && Array.isArray(events.areas) ? events.areas.flatMap(a => (a.events || []).filter(e => e.type === GOAL)) : []);
  // What the players know of the goals: the title, what they are told and whether the DM marked it resolved. Nothing else.
  // held: the names of what the heroes carry; a thing a hero took counts as one the party has
  function playerGoals(party, events, status, held) {
    const told = new Set((party && party.goals) || []), st = status || {}, key = n => String(n).trim().toLowerCase();
    const have = new Set([...((party && party.items) || []).map(x => x.name), ...(held || [])].map(key));
    return goalsOf(events).filter(e => told.has(e.id)).map(e => ({ title: e.title, ...(e.readAloud ? { text: e.readAloud } : {}), ...(e.counts && e.counts.length ? { have: e.counts.filter(n => have.has(key(n))).length, of: e.counts.length } : {}), done: st[e.id] === "resolved" }));
  }
  // the party after the players were told of a goal (its read-aloud sent, or shown by the DM); the same party when nothing changes
  function tell(party, id) { const told = (party && party.goals) || []; return told.includes(id) || told.length >= LIMITS.goals ? party : { ...(party || {}), goals: [...told, id] }; }

  // ---------- the saved part ----------
  const isDate = v => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().startsWith(v);
  const noteText = v => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(BAD_TEXT, " ").trim() : "");
  // the party without its empty parts, or null when nothing is left
  function packed(p) {
    const out = {};
    for (const k of ["items", "notes", "goals"]) if (p && p[k] && p[k].length) out[k] = p[k];
    for (const k of ["coins", "stash"]) if (p && anyCoins(p[k])) out[k] = purse(p[k]);
    return Object.keys(out).length ? out : null;
  }
  // state.party of a saved game, checked; what cannot be used is left out and said
  function cleanStored(raw, warn = () => {}) {
    if (raw === undefined || raw === null) return null;
    if (!isObj(raw)) { warn("The saved party list could not be used and was left out."); return null; }
    const list = (v, max, one) => { const all = Array.isArray(v) ? v : [], kept = [], ids = new Set(); for (const x of all.slice(0, max)) { const k = one(x); if (k && !(k.id && ids.has(k.id))) { if (k.id) ids.add(k.id); kept.push(k); } } if (kept.length < all.length) warn(`The saved party list: ${all.length - kept.length} ${all.length - kept.length === 1 ? "entry" : "entries"} could not be used and ${all.length - kept.length === 1 ? "was" : "were"} left out.`); return kept; };
    return packed({
      items: list(raw.items, LIMITS.items, x => { const t = thing(x), id = asId(x && x.id); return t && id ? { id, ...t, ...(x.shown === true ? { shown: true } : {}) } : null; }),
      coins: purse(raw.coins), stash: purse(raw.stash),
      notes: list(raw.notes, LIMITS.notes, x => { const id = asId(x && x.id), text = noteText(x && x.text).slice(0, LIMITS.noteText), title = line(x && x.title).slice(0, LIMITS.noteTitle); return id && text && isDate(x.date) ? { id, date: x.date, ...(title ? { title } : {}), text } : null; }),
      goals: [...new Set((Array.isArray(raw.goals) ? raw.goals : []).filter(asId))].slice(0, LIMITS.goals),
    });
  }
  // after a campaign reset the list, the coins and the known goals are gone; the DM's session notes stay
  const afterReset = party => packed({ notes: party && party.notes });
  // What a screen is sent: { party } or nothing at all. The DM: everything but the builder rows. A player: the shown things, the
  // coins and the goals it has been told of, with nothing that says there is more.
  function view(party, { dm, events, status, held } = {}) {
    const shape = x => ({ id: x.id, name: x.name, qty: x.qty, ...(x.note ? { note: x.note } : {}) }), p = party || {};
    const out = dm ? packed({ ...p, items: (p.items || []).map(x => ({ ...shape(x), shown: !!x.shown })) }) : packed({ items: (p.items || []).filter(x => x.shown).map(shape), coins: p.coins, goals: playerGoals(p, events, status, held) });
    return out ? { party: out } : {};
  }

  // ---------- one action ----------
  // a: the request. ctx: { dm, party, sheets, mine(sheet), id(), events, match(name), plain(id), derive(sheet) }. mine: whether
  // the sender may act for that hero; derive works a built sheet out again after its equipment changed (and throws when it
  // cannot). Answers { party, sheets: [changed sheets], chat: [{ text, secret? }], message? }. Throws a sentence for the sender,
  // and then nothing has changed.
  function act(a, ctx) {
    const { dm } = ctx, party = ctx.party || {}, items = party.items || [], tools = { match: ctx.match, plain: ctx.plain };
    const chat = [], done = (p, sheets = [], message) => ({ party: packed(p), sheets, chat, ...(message ? { message } : {}) });
    const heroes = ids => {
      if (!Array.isArray(ids) || !ids.length) fail("Choose at least one hero.");
      const list = [...new Set(ids)].map(id => ctx.sheets.find(s => s.id === id && !s.role));
      if (list.includes(undefined)) fail("Choose from the heroes in the game."); return list;
    };
    const hero = id => {
      const sh = ctx.sheets.find(s => s.id === id && !s.role); if (!sh) fail("Choose a hero.");
      if (!dm && !ctx.mine(sh)) refuse(403, "NOT_YOUR_CHARACTER", "You can only do that for your own hero."); return sh;
    };
    const changed = (sh, geared) => { const next = { ...sh, rev: (sh.rev || 0) + 1 }; if (geared) { if (next.build) ctx.derive(next); next.gearRev = next.rev; } if (next.carried && !next.carried.length) delete next.carried; return next; };
    const found = text => fail(text || "That is no longer in the party's list. Somebody else may have been first.");
    const DM_ONLY = !["partyTake", "partyPut", "partyPurse"].includes(a.type);
    if (DM_ONLY && !dm) refuse(403, "DM_REQUIRED", "Only the DM can do that.");

    switch (a.type) {
      case "partyLoot": {
        const i = items.findIndex(x => x.id === a.id), old = items[i];
        const named = v => { const s = line(v); if (!s) fail("Say what it is."); if (s.length > LIMITS.name) fail(`A name can have ${LIMITS.name} characters at most.`); return s; };
        const noted = v => { const s = line(v); if (s.length > LIMITS.note) fail(`A note can have ${LIMITS.note} characters at most.`); return s; };
        const count = v => { if (!whole(v, 1, LIMITS.qty)) fail(`How many is a whole number from 1 to ${LIMITS.qty}.`); return v; };
        const finds = x => chat.push({ text: `🎒 The party finds: ${times(x.qty, x.name)}.` });
        if (a.op === "add") {
          if (items.length >= LIMITS.items) fail(`The party's list holds ${LIMITS.items} different things at most. Remove one first.`);
          const note = noted(a.note), x = { id: ctx.id(), name: named(a.name), qty: count(a.qty === undefined ? 1 : a.qty), ...(note ? { note } : {}), ...(a.shown === true ? { shown: true } : {}) };
          if (x.shown) finds(x);
          return done({ ...party, items: [...items, x] });
        }
        if (!old) found("That is no longer in the party's list.");
        const put = x => done({ ...party, items: x ? items.map((y, j) => (j === i ? x : y)) : items.filter((y, j) => j !== i) });
        if (a.op === "remove") return put(null);
        if (a.op === "show") { if (!old.shown) finds(old); return put({ ...old, shown: true }); }
        if (a.op === "hide") { const { shown, ...x } = old; return put(x); }
        if (a.op === "edit") {
          const x = { ...old }; if ("name" in a) { x.name = named(a.name); if (x.name !== old.name) delete x.entry; } // another name is another thing
          if ("qty" in a) x.qty = count(a.qty); if ("note" in a) { const n = noted(a.note); if (n) x.note = n; else delete x.note; }
          return put(x);
        }
        return fail("A thing is added, changed, shown, hidden or removed.");
      }
      case "partyCoins": {
        const coins = party.coins || {}, stash = party.stash || {}, gets = c => chat.push({ text: `🪙 The party gets ${coinsText(c)}.` });
        if (a.op === "show") { if (!anyCoins(stash)) fail("There are no hidden coins."); gets(stash); return done({ ...party, coins: plus(coins, stash), stash: {} }); }
        const c = asked(a.coins);
        if (a.op === "add") { if (a.shown !== true) return done({ ...party, stash: plus(stash, c) }); gets(c); return done({ ...party, coins: plus(coins, c) }); }
        if (a.op === "remove") return done(a.hidden === true ? { ...party, stash: minus(stash, c, "There are") } : { ...party, coins: minus(coins, c, "There are") });
        return fail("Coins are added, removed or shown.");
      }
      case "partySplit": {
        const list = heroes(a.heroes), coins = party.coins || {}, share = {}, left = {};
        for (const k of COINS) { const n = coins[k] || 0; share[k] = Math.floor(n / list.length); left[k] = n % list.length; }
        if (!anyCoins(share)) fail(anyCoins(coins) ? "There are too few coins for everybody to get one." : "The party has no coins to split.");
        chat.push({ text: `🪙 The party's coins are shared out: ${list.map(s => s.name).join(", ")} ${list.length > 1 ? "each get" : "gets"} ${coinsText(share)}${anyCoins(left) ? `; ${coinsText(left)} left in the party's purse` : ""}.` });
        return done({ ...party, coins: left }, list.map(s => changed({ ...s, coins: plus(purse(s.coins), share) })));
      }
      case "partyPurse": {
        const sh = hero(a.sheetId), c = asked(a.coins), own = purse(sh.coins), coins = party.coins || {}, said = coinsText(c);
        const set = v => { const next = changed({ ...sh, coins: v }); if (!anyCoins(v)) delete next.coins; return next; };
        if (a.op === "take") { const left = minus(coins, c, "The party"); chat.push({ text: `🪙 ${sh.name} takes ${said} from the party's purse.` }); return done({ ...party, coins: left }, [set(plus(own, c))]); }
        if (a.op === "put") { const left = minus(own, c, sh.name); chat.push({ text: `🪙 ${sh.name} puts ${said} in the party's purse.` }); return done({ ...party, coins: plus(coins, c) }, [set(left)]); }
        if (a.op === "spend") { const left = minus(own, c, sh.name); chat.push({ text: `🪙 ${sh.name} spends ${said}.` }); return done(party, [set(left)]); }
        return fail("Coins are taken from the party's purse, put in it or spent.");
      }
      case "partyTake": {
        const sh = hero(a.sheetId), i = items.findIndex(x => x.id === a.id && (dm || x.shown)), old = items[i];
        if (!old) found();
        const { went, left } = part(old, a.qty, `There ${old.qty === 1 ? "is" : "are"} only ${old.qty} left. Nothing was moved.`);
        const next = changed(given(sh, went, tools), true);
        chat.push({ hero: sh.id, text: `🎒 ${sh.name} ${dm ? "gets" : "takes"} ${times(went.qty, went.name)}${old.shown ? " from the party's things" : ""}.` });
        return done({ ...party, items: left ? items.map((x, j) => (j === i ? left : x)) : items.filter((x, j) => j !== i) }, [next]);
      }
      case "partyPut": {
        const sh = hero(a.sheetId), off = taken(sh, a.index, a.key, a.qty);
        const list = stacked(items, { id: ctx.id(), ...off.thing, shown: true }, LIMITS.items, "The party's list is full.");
        const next = changed(off.sheet, true);
        chat.push({ text: `🎒 ${sh.name} puts ${times(off.thing.qty, off.thing.name)} in the party's things.` });
        return done({ ...party, items: list }, [next]);
      }
      case "partyXp": {
        const list = heroes(a.heroes), n = a.xp;
        if (!Number.isInteger(n) || !n || Math.abs(n) > LIMITS.xp) fail("Experience points are a whole number (a minus takes points back).");
        if (a.split !== undefined && typeof a.split !== "boolean") fail("Points are split or they are not.");
        const each = a.split ? Math.trunc(n / list.length) : n;
        if (!each) fail("That is too little to split between so many heroes.");
        const next = list.map(s => changed({ ...s, xp: xpAfter(s, each) })), ready = next.filter(s => (xpView(s) || {}).ready).map(s => s.name), over = n - each * list.length;
        chat.push(each > 0 ? { text: `⭐ ${list.map(s => s.name).join(", ")} ${list.length > 1 ? "each gain" : "gains"} ${each} XP.` } : { secret: true, text: `🔒 ${-each} XP taken back from ${list.map(s => s.name).join(", ")}.` });
        return done(party, next, [a.split && over ? `${each} each; ${Math.abs(over)} left over.` : "", ready.length ? `Can level up: ${ready.join(", ")}.` : ""].filter(Boolean).join(" ") || undefined);
      }
      case "sessionNote": {
        const notes = party.notes || [], i = notes.findIndex(n => n.id === a.id);
        if (a.op !== "add" && i < 0) fail("That note is no longer there.");
        if (a.op === "remove") return done({ ...party, notes: notes.filter((n, j) => j !== i) });
        if (a.op !== "add" && a.op !== "edit") fail("A note is added, changed or removed.");
        const text = noteText(a.text), title = line(a.title);
        if (!text) fail("Write something in the note."); if (text.length > LIMITS.noteText) fail(`A note can have ${LIMITS.noteText} characters at most.`);
        if (title.length > LIMITS.noteTitle) fail(`A note's title can have ${LIMITS.noteTitle} characters at most.`); if (!isDate(a.date)) fail("Give the note a date.");
        const note = { id: i < 0 ? ctx.id() : a.id, date: a.date, ...(title ? { title } : {}), text };
        const next = i < 0 ? [...notes, note] : notes.map((n, j) => (j === i ? note : n));
        if (next.length > LIMITS.notes || next.reduce((n, x) => n + x.text.length, 0) > LIMITS.notesText) fail(`The game holds ${LIMITS.notes} session notes and ${LIMITS.notesText} characters in all. Remove an old one first.`);
        return done({ ...party, notes: next });
      }
      case "goalShow": {
        const goal = goalsOf(ctx.events).find(e => e.id === a.event); if (!goal) fail("That goal is not in the campaign's events.");
        if (a.shown === false) return done({ ...party, goals: (party.goals || []).filter(id => id !== goal.id) });
        const next = tell(party, goal.id); if (next !== party) chat.push({ text: `🎯 A goal for the party: ${goal.title}.` });
        return done(next);
      }
    }
    return fail("That is not something the party's list knows.");
  }
  return Object.freeze({ COINS, LIMITS, XP_LEVELS, GOAL, ACTIONS, act, view, cleanStored, afterReset, sheetFields, healSheet, keep, mergeSave, withoutLoot, onlyLoot, gear, purse, anyCoins, coinsText, times, xpView, goalsOf, playerGoals, tell });
});
