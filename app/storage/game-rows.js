"use strict";
// How a live game becomes the rows of 0005-game-rows.sql and 0006-own-npcs-and-conditions.sql, and those rows the game again (docs/engineering/sqlite-foundation.md, "The game
// in rows"). Pure: no SQL and no files. As a rule the live game owns everything here and the rows are a copy. A game that is kept in tables is
// its rows and the rest (split(), join()), and nothing else.
//
// A game is taken apart into units: a sheet, a token, a fight, the party's things, the things on the ground, the effects. The text of a unit
// holds all that its rows are made from, so a unit with the same text has the same rows, and only the others are looked at (changes()).
// What has no column goes to "rest" in the game's own order, with null where a column has the value.
const Roles = require("../client/sheet-roles.js");
const LegacyLevel = require("../engine/legacy-level.js");
const Spellcasting = require("../engine/spellcasting-2014.js");

// Raise it with every change of what the rows of a game are: rows of another number are made again when the game is opened. Of a game that is
// kept in tables they are read first, so parts() must go on reading the rows of every earlier number since 2.
const FORMAT = 3; // 3: a row may mean an entry by its name (sqlite/game-rows.js); its other columns are those of 2
const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"], COPPER = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 };

// The tables, each after those it points at. cols: without game_id; key: how many of them are the key. pin: the kinds of definition a
// row may mean. The columns of PIN are filled in by the database's side (sqlite/game-rows.js), which knows what the game uses.
const PIN = ["release_id", "definition_key", "definition_kind"];
const TABLES = {
  actors: { key: 1, pin: ["monster", "npc"], cols: ["actor_id", "position", "source", "role", "name", "label", "race", "race_from", "class_text", "level", "hp", "hp_max", "temp_hp", "ac", "speed", "xp", "inspiration", "death_successes", "death_failures",
    "spell_ability", "picture", "room", "owner", "companion_of", "revision", "counted_in_game", "written_id", "resolution", "rest"] },
  actor_scores: { key: 2, cols: ["actor_id", "ability", "score", "save_proficient"] },
  actor_skills: { key: 2, cols: ["actor_id", "skill", "position", "proficiency"] },
  actor_classes: { key: 2, cols: ["actor_id", "position", "listed", "class_id", "level", "subclass_id", "written"] },
  placements: { key: 1, cols: ["token_id", "position", "actor_id", "kind", "map", "x", "y", "size", "elevation", "ground_level", "hidden", "owner", "picture", "label", "hp", "hp_max", "ac", "rest"] },
  encounters: { key: 1, cols: ["map", "position", "number", "round", "turn", "waiting", "rest"] },
  participants: { key: 2, cols: ["map", "participant_id", "position", "token_written", "token_id", "actor_id", "name", "initiative", "modifier", "die", "is_hero", "hidden", "pending", "rest"] },
  purses: { key: 1, cols: ["purse_id", "place", "actor_id", "copper", "coins"] },
  held_items: { key: 1, pin: ["weapon", "armor", "item", "magic-item"], cols: ["item_id", "position", "place", "actor_id", "container_id", "map", "x", "y", "list", "name", "written", "quantity", "charges", "charges_max", "equipped", "attuned", "secret", "note",
    "written_id", "resolution", "rest"] },
  actor_spells: { key: 2, pin: ["spell"], cols: ["actor_id", "position", "list", "name", "written", "class_id", "level", "status", "written_id", "resolution", "rest"] },
  slot_pools: { key: 3, cols: ["actor_id", "counted", "pool", "level", "used", "maximum"] },
  actor_resources: { key: 3, cols: ["actor_id", "counted", "resource", "used"] },
  effect_clocks: { key: 1, cols: ["clock_id", "position", "map", "clock", "round", "rest"] },
  concentrations: { key: 1, cols: ["concentration_id", "position", "creature", "actor_id", "name", "visibility", "rest"] },
  active_effects: { key: 1, cols: ["effect_id", "position", "target", "target_actor", "source", "source_actor", "name", "definition_id", "stacking", "duration", "clock_id", "applied_at", "expires_at", "uses_left", "turn_of", "concentration_id", "secret", "rest"] },
  actor_conditions: { key: 1, pin: ["condition"], cols: ["condition_id", "position", "actor_id", "token_id", "condition", "level", "written", "written_id", "resolution"] }
};
// The tables of the saved heroes: the same rows under the hero's id, with the columns that mean something outside a game.
const HERO_TABLES = {
  hero_sheets: { of: "actors", cols: ["name", "race", "class_text", "level", "hp_max", "ac", "speed", "xp", "spell_ability", "rest"] },
  hero_scores: { of: "actor_scores", cols: ["ability", "score", "save_proficient"] },
  hero_skills: { of: "actor_skills", cols: ["skill", "position", "proficiency"] },
  hero_classes: { of: "actor_classes", cols: ["position", "listed", "class_id", "level", "subclass_id", "written"] },
  hero_items: { of: "held_items", cols: ["item_id", "position", "list", "name", "written", "quantity", "charges_max", "equipped", "attuned", "note", "written_id", "rest"] },
  hero_spells: { of: "actor_spells", cols: ["position", "list", "name", "written", "class_id", "level", "status", "written_id", "rest"] }
};

// ---------- a value and its column ----------
const plain = v => !!v && typeof v === "object" && !Array.isArray(v);
const text = v => typeof v === "string" && v !== "" && v.isWellFormed() && !v.includes("\u0000"); // the others stay JSON, which can write them
const whole = Number.isSafeInteger;
const FITS = { text, int: whole, count: v => whole(v) && v > 0, real: v => typeof v === "number" && Number.isFinite(v), bool: v => typeof v === "boolean" };
const from = (value, type) => (type === "bool" ? value === 1 : value);
// Puts each field that fits its column into row. Answers what is left. fields: { <key>: [column, type] }
function take(value, fields, row) {
  return Object.fromEntries(Object.entries(value).map(([k, v]) => {
    const f = Object.hasOwn(fields, k) ? fields[k] : null;
    if (!f || v === null || !FITS[f[1]](v)) return [k, v];
    row[f[0]] = f[1] === "bool" ? Number(v) : v;
    return [k, null];
  }));
}
const give = (rest, fields, row) => Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v === null && Object.hasOwn(fields, k) && row[fields[k][0]] !== null ? from(row[fields[k][0]], fields[k][1]) : v]));
const json = v => JSON.stringify(v);
const listOf = (v, one) => Array.isArray(v) && v.length > 0 && v.every(one);
const sameKeys = (v, keys) => plain(v) && Object.keys(v).join() === keys.join();
const entries = v => (plain(v) ? Object.entries(v) : []);

const SHEET = { name: ["name", "text"], race: ["race", "text"], cls: ["class_text", "text"], level: ["level", "int"], hp: ["hp", "int"], hpMax: ["hp_max", "int"], temp: ["temp_hp", "int"], ac: ["ac", "int"], speed: ["speed", "int"], xp: ["xp", "int"],
  insp: ["inspiration", "bool"], spellAbil: ["spell_ability", "text"], token: ["picture", "text"], room: ["room", "text"], owner: ["owner", "text"], rev: ["revision", "int"], brew: ["written_id", "text"] };
const HERO = Object.fromEntries(Object.entries(SHEET).filter(([, [col]]) => HERO_TABLES.hero_sheets.cols.includes(col)));
const labelled = fields => ({ ...fields, name: ["label", "text"] });
const PLACE = { map: ["map", "text"], x: ["x", "real"], y: ["y", "real"], size: ["size", "real"], fly: ["elevation", "int"], level: ["ground_level", "int"], hidden: ["hidden", "bool"], owner: ["owner", "text"], url: ["picture", "text"], kind: ["kind", "text"] };
const NUMBERS = { name: ["label", "text"], hp: ["hp", "int"], hpMax: ["hp_max", "int"], ac: ["ac", "int"] };
const FIGHT = { encounter: ["number", "int"], round: ["round", "int"], turn: ["turn", "int"], waiting: ["waiting", "bool"] };
const PART = { tokenId: ["token_written", "text"], name: ["name", "text"], value: ["initiative", "real"], mod: ["modifier", "real"], die: ["die", "int"], hero: ["is_hero", "bool"], hidden: ["hidden", "bool"], pending: ["pending", "bool"] };
const GEAR = { id: ["written_id", "text"], name: ["name", "text"], note: ["note", "text"], quantity: ["quantity", "count"], equipped: ["equipped", "bool"], attuned: ["attuned", "bool"] };
const THING = { name: ["name", "text"], note: ["note", "text"], qty: ["quantity", "count"] };
const GROUND = { map: ["map", "text"], x: ["x", "real"], y: ["y", "real"], name: ["name", "text"] };
const SPELL = { id: ["written_id", "text"], name: ["name", "text"], classId: ["class_id", "text"], level: ["level", "int"] };
const CLOCK = { map: ["map", "text"], clock: ["clock", "int"], round: ["round", "int"] };
const HOLDS = { name: ["name", "text"], visibility: ["visibility", "text"] };
const EFFECT = { targetId: ["target", "text"], sourceId: ["source", "text"], clock: ["clock_id", "text"], appliedAt: ["applied_at", "int"], expiresAt: ["expires_at", "int"], remaining: ["uses_left", "int"], turnOf: ["turn_of", "text"] };

// ---------- what of a game is covered ----------
const isPurse = v => plain(v) && Object.keys(v).length > 0 && Object.entries(v).every(([k, n]) => Object.hasOwn(COPPER, k) && whole(n) && n >= 0) && whole(worth(v));
const worth = coins => Object.entries(coins).reduce((n, [k, v]) => n + v * COPPER[k], 0);
const lies = t => plain(t) && t.kind === "item" && text(t.map) && !t.holder && !t.gone; // one that was taken is with whoever took it
const heroOf = (sheet, sheets) => (text(sheet.companionOf) && Roles.companionHero(sheet, sheets)) || null;
// The part of a live game that the rows hold, as parts() gives it back. odd: the places of what looks like it and cannot be held.
function covered(state) {
  const odd = [], party = plain(state.party) ? state.party : {}, fx = plain(state.effects) ? state.effects : {}, ledger = plain(fx.ledger) ? fx.ledger : {}, conc = plain(fx.concentration) ? fx.concentration : {};
  const list = (v, name) => { if (v !== undefined && !Array.isArray(v)) odd.push(name); return (Array.isArray(v) ? v : []).filter((x, i) => plain(x) || (odd.push(name + "/" + i), false)); };
  const table = (v, name, ok = plain) => { if (v !== undefined && !plain(v)) odd.push(name); return Object.fromEntries(entries(v).filter(([k, x], i) => (text(k) && ok(x)) || (odd.push(name + "/" + i), false))); };
  const purse = (v, name) => { if (v === undefined || isPurse(v)) return v; if (!plain(v) || Object.keys(v).length) odd.push(name); return undefined; };
  const sheets = list(state.sheets, "sheets"), ids = new Set(sheets.map(s => s.id).filter(text));
  return { odd, game: {
    sheets, tokens: list(state.tokens, "tokens"), fights: table(state.init, "init"),
    party: { items: list(party.items, "party/items"), coins: purse(party.coins, "party/coins"), stash: purse(party.stash, "party/stash") },
    ground: Object.fromEntries(entries(state.things).filter(([k, t]) => text(k) && lies(t))),
    counted: Object.fromEntries(entries(state.fightUses).filter(([k]) => ids.has(k)).filter(([, v]) => plain(v) || (odd.push("fightUses"), false))),
    effects: list(ledger.effects, "effects/ledger/effects"), clocks: table(fx.clocks, "effects/clocks"), concentration: table(conc.by, "effects/concentration/by", r => plain(r) && r.creature !== null)
  } };
}

// ---------- a game's units ----------
// A key of its own for each: its id, or when that is missing or there twice, its place in the list.
function keyed(list, first, other, idOf = x => x.id) {
  const seen = new Set();
  return list.map((x, i) => {
    const id = idOf(x);
    let key = text(id) ? first + id : other + i;
    for (let more = other + i; seen.has(key); more += "?") key = more;
    seen.add(key);
    return key;
  });
}
// The id that such a key is, or null for one that was made up. An id that looks made up stays in rest.
const idIn = key => (key.startsWith("?") ? null : key);
// { <unit>: its text } in the order their rows are written in
function units(state, { game } = covered(state)) {
  const out = new Map(), { sheets, tokens } = game, put = (key, ...parts) => out.set(key, json(parts));
  const actors = keyed(sheets, "sheet:", "sheet?"), first = new Map(sheets.map((s, i) => [s, actors[i]])), byId = new Map(), placed = new Map(), everybody = new Set(actors);
  sheets.forEach((s, i) => { if (text(s.id) && !byId.has(s.id)) byId.set(s.id, actors[i]); });
  const tokenKeys = keyed(tokens, "", "?"), of = tokens.map((t, i) => (text(t.sheetId) && byId.get(t.sheetId)) || "token:" + tokenKeys[i]);
  tokens.forEach((t, i) => { everybody.add(of[i]); if (text(t.id) && !placed.has(t.id)) placed.set(t.id, [tokenKeys[i], of[i]]); });
  const who = ids => Object.fromEntries([...new Set(ids)].filter(id => everybody.has(id)).map(id => [id, id]));
  const hero = sheets.map(s => first.get(heroOf(s, sheets)) ?? null);
  // a companion after its hero
  for (const later of [false, true]) sheets.forEach((s, i) => { if (!!hero[i] === later) put("sheet " + actors[i], i, actors[i], Roles.role(s) === "npc" && hero[i] ? "companion" : Roles.role(s), hero[i], byId.get(s.id) === actors[i] && Object.hasOwn(game.counted, s.id) ? game.counted[s.id] : null, s); });
  tokens.forEach((t, i) => put("token " + tokenKeys[i], i, tokenKeys[i], of[i], of[i].startsWith("token"), t));
  Object.entries(game.fights).forEach(([map, f], i) => put("fight " + map, i, map, Object.fromEntries((Array.isArray(f.order) ? f.order : []).filter(o => plain(o) && text(o.tokenId) && placed.has(o.tokenId)).map(o => [o.tokenId, placed.get(o.tokenId)])), f));
  put("party", game.party); put("ground", game.ground);
  put("effects", who([...game.effects.flatMap(e => [e.targetId, e.sourceId]), ...Object.keys(game.concentration)].filter(text)), game.effects, game.clocks, game.concentration);
  return out;
}

// ---------- the rows of a unit ----------
const ROLE_OF = { player: "hero", npc: "npc", monster: "monster", villain: "monster" };
const POOL = /^(slot:([1-9])|pact)$/;
function slotsOf(sheet) {
  if (!(plain(sheet.build) || plain(sheet.casting)) || !Array.isArray(sheet.classes)) return [];
  try {
    const { slots, pact } = Spellcasting.slotsFor(sheet.classes);
    return [...slots.map((n, i) => ["slot:" + (i + 1), i + 1, n]), ...(pact ? [["pact", pact.slotLevel, pact.count]] : [])];
  } catch { return []; } // a class made at home: the rules know its slots only with its own text
}
// The counts of a play record: slots to their table and the rest to theirs. Answers the record with null for each that was taken.
function counts(used, actor_id, counted, add, most = []) {
  const pools = new Map(most.map(([pool, level, maximum]) => [pool, { actor_id, counted, pool, level, used: null, maximum }]));
  const rest = Object.fromEntries(entries(used).map(([k, n]) => {
    if (!text(k) || !whole(n)) return [k, n];
    const m = POOL.exec(k);
    if (m) pools.set(k, { level: m[2] ? Number(m[2]) : null, maximum: null, ...pools.get(k), actor_id, counted, pool: k, used: n }); else add("actor_resources", { actor_id, counted, resource: k, used: n });
    return [k, null];
  }));
  for (const p of pools.values()) add("slot_pools", p);
  return rest;
}
function classRows(sheet) {
  const list = listOf(sheet.classes, c => sameKeys(c, ["classId", "level"]) && text(c.classId) && whole(c.level)) ? sheet.classes : null;
  const path = id => [sheet.build, sheet.growth].map(p => (plain(p) && plain(p.subclasses) && Object.hasOwn(p.subclasses, id) ? p.subclasses[id] : null)).find(text) ?? null;
  let read = null;
  if (!list && text(sheet.cls)) try { read = LegacyLevel.rowsOf({ cls: sheet.cls, level: sheet.level }); } catch {}
  if (list || read) return { listed: !!list, rows: (list || read).map((c, position) => ({ position, listed: Number(!!list), class_id: c.classId, level: whole(c.level) ? c.level : null, subclass_id: path(c.classId), written: null })) };
  return { listed: false, rows: text(sheet.cls) ? [{ position: 0, listed: 0, class_id: null, level: whole(sheet.level) ? sheet.level : null, subclass_id: null, written: sheet.cls }] : [] };
}
// Everything of a sheet but its row in actors: puts the rows and answers the sheet without what they hold. saved: a saved hero's, without
// what only means something in a game.
function sheetParts(sheet, actor_id, add, saved) {
  const out = { ...sheet }, build = plain(sheet.build) ? { ...sheet.build } : null, made = plain(build?.custom) ? build.custom : {};
  const own = new Set(["classes", "weapons", "armor", "items", "spells"].flatMap(k => (Array.isArray(made[k]) ? made[k] : [])).map(e => e?.id).filter(text));
  const said = id => (id === undefined || id === null ? "free-text" : own.has(id) ? "inline" : null); // null: the database looks which entry it is
  const scores = sameKeys(sheet.abil, ABILITIES) && Object.values(sheet.abil).every(whole), saves = sameKeys(sheet.saves, ABILITIES) && Object.values(sheet.saves).every(v => typeof v === "boolean");
  if (scores || saves) for (const ability of ABILITIES) add("actor_scores", { actor_id, ability, score: scores ? sheet.abil[ability] : null, save_proficient: saves ? Number(sheet.saves[ability]) : null });
  if (scores) out.abil = null;
  if (saves) out.saves = null;
  const skills = entries(sheet.skills);
  if (listOf(skills, ([k, v]) => text(k) && whole(v))) { skills.forEach(([skill, proficiency], position) => add("actor_skills", { actor_id, skill, position, proficiency })); out.skills = null; }
  const classes = classRows(sheet);
  for (const r of classes.rows) add("actor_classes", { actor_id, ...r });
  if (classes.listed) out.classes = null;

  let n = 0;
  const hold = (list, i, row) => add("held_items", { item_id: actor_id + "/" + list + "/" + i, position: n++, place: "actor", actor_id, list, secret: 0, resolution: "free-text", rest: null, ...row });
  if (build) {
    if (listOf(build.equipment, e => text(e) || plain(e))) {
      build.equipment.forEach((e, i) => {
        if (typeof e === "string") return hold("equipment", i, { written_id: e, resolution: said(e) });
        const row = {}; row.rest = json(take(e, GEAR, row)); row.resolution = said(row.written_id);
        if (plain(e.charges) && whole(e.charges.max) && e.charges.max >= 0) row.charges_max = e.charges.max;
        hold("equipment", i, row);
      });
      build.equipment = null;
    }
    if (text(build.inventoryNotes)) { hold("notes", 0, { written: build.inventoryNotes }); build.inventoryNotes = null; }
  } else if (text(sheet.inventory)) { hold("text", 0, { written: sheet.inventory }); out.inventory = null; }
  if (listOf(sheet.carried, plain)) { sheet.carried.forEach((c, i) => { const row = {}; row.rest = json(take(c, THING, row)); if (text(c.entry?.id)) Object.assign(row, { written_id: c.entry.id, resolution: null }); hold("carried", i, row); }); out.carried = null; }

  let at = 0;
  const know = (list, spells) => spells.forEach(s => {
    if (typeof s === "string") return add("actor_spells", { actor_id, position: at++, list, status: "known", written_id: s, resolution: said(s), rest: null });
    const row = {}, rest = json(take(s, SPELL, row));
    add("actor_spells", { actor_id, position: at++, list, ...row, status: text(s.source) ? "granted" : s.prepared === true ? "prepared" : "known", resolution: said(row.written_id), rest });
  });
  const spells = v => listOf(v, s => text(s) || plain(s));
  if (build && spells(build.spells)) { know("build", build.spells); build.spells = null; }
  if (plain(sheet.casting) && spells(sheet.casting.spells)) { know("casting", sheet.casting.spells); out.casting = { ...sheet.casting, spells: null }; }
  if (!build && text(sheet.spells)) { add("actor_spells", { actor_id, position: at++, list: "text", written: sheet.spells, status: null, resolution: "free-text", rest: null }); out.spells = null; }
  if (build) out.build = build;
  if (saved) return out;

  if (isPurse(sheet.coins)) { add("purses", { purse_id: actor_id, place: "actor", actor_id, copper: worth(sheet.coins), coins: json(sheet.coins) }); out.coins = null; }
  const used = counts(plain(sheet.play) ? sheet.play.used : null, actor_id, "sheet", add, slotsOf(sheet));
  if (plain(sheet.play) && plain(sheet.play.used)) out.play = { ...sheet.play, used };
  if (text(sheet.conditions)) { add("actor_conditions", { condition_id: actor_id + "/text", position: 0, actor_id, written: sheet.conditions }); out.conditions = null; }
  return out;
}
const DEATH = ["s", "f"];
const MAKE = {
  sheet([position, actor_id, role, companion_of, counted, sheet], add) {
    const row = { actor_id, position, source: "sheet", role, companion_of, resolution: null }, monster = role === "monster", parts = [];
    let rest = sheetParts(sheet, actor_id, (...r) => parts.push(r), false);
    if (sameKeys(sheet.death, DEATH) && Object.values(sheet.death).every(whole)) { row.death_successes = sheet.death.s; row.death_failures = sheet.death.f; rest.death = null; }
    rest = take(rest, monster ? labelled(SHEET) : SHEET, row);
    if (row.race) row.race_from = "sheet";
    if (counted) row.counted_in_game = json(counts(counted, actor_id, "game", (...r) => parts.push(r)));
    add("actors", { ...row, rest: json(rest) });
    for (const r of parts) add(...r);
  },
  token([position, token_id, actor_id, own, t], add) {
    const row = { token_id, position, actor_id }, numbers = {};
    let rest = take(take(t, PLACE, row), NUMBERS, own ? numbers : row);
    if (t.id === idIn(token_id)) rest.id = null;
    const { label = null, ...rests } = numbers;
    if (own) {
      const role = (text(t.kind) && Object.hasOwn(ROLE_OF, t.kind) && ROLE_OF[t.kind]) || null, named = role !== null && role !== "monster";
      const kind = role !== "monster" ? [null, null] : text(t.form?.creature) ? [t.form.creature, "form"] : label === null ? [null, null] : [label.replace(/(\S) \d+$/, "$1"), "name"];
      add("actors", { actor_id, position, source: "token", role, name: named ? label : null, label: named ? null : label, race: kind[0], race_from: kind[1], ...rests, written_id: text(t.brew) ? t.brew : null, resolution: null, rest: null });
    }
    if (listOf(t.conds, text)) {
      rest.conds = null;
      t.conds.forEach((condition, i) => add("actor_conditions", { condition_id: "token:" + token_id + "/" + i, position: i, actor_id, token_id, condition, level: Number(/^exhaustion ([1-6])$/.exec(condition)?.[1]) || null, written_id: condition.startsWith("hb-") ? condition : null, resolution: null }));
    }
    add("placements", { ...row, rest: json(rest) });
  },
  fight([position, map, placed, f], add) {
    const row = { map, position }, rest = take(f, FIGHT, row), order = listOf(f.order, plain) ? f.order : [];
    if (order.length) rest.order = null;
    add("encounters", { ...row, rest: json(rest) });
    const keys = keyed(order, "", "?");
    order.forEach((o, i) => {
      const p = {}, left = take(o, PART, p), [token_id, actor_id] = (text(o.tokenId) && Object.hasOwn(placed, o.tokenId) && placed[o.tokenId]) || [null, null];
      if (o.id === idIn(keys[i])) left.id = null;
      add("participants", { map, participant_id: keys[i], position: i, ...p, token_id, actor_id, rest: json(left) });
    });
  },
  party([{ items, coins, stash }], add) {
    if (coins) add("purses", { purse_id: "party", place: "party", copper: worth(coins), coins: json(coins) });
    if (stash) add("purses", { purse_id: "set-aside", place: "set-aside", copper: worth(stash), coins: json(stash) });
    const keys = keyed(items, "party/", "party?");
    items.forEach((t, position) => { const row = {}, rest = json(take(t, THING, row)), id = text(t.entry?.id) ? t.entry.id : null; add("held_items", { item_id: keys[position], position, place: "party", list: "party", ...row, secret: Number(t.shown !== true), written_id: id, resolution: id ? null : "free-text", rest }); });
  },
  ground([things], add) {
    Object.entries(things).forEach(([id, t], position) => { const row = {}, rest = json(take(t, GROUND, row)); add("held_items", { item_id: "ground/" + id, position, place: "ground", list: "ground", ...row, secret: Number(t.hidden === true), resolution: "free-text", rest }); });
  },
  effects([who, effects, clocks, concentration], add) {
    const actor = id => (text(id) && Object.hasOwn(who, id) ? id : null), casts = new Set();
    Object.entries(clocks).forEach(([clock_id, c], position) => { const row = {}, rest = take(c, CLOCK, row); add("effect_clocks", { clock_id, position, ...row, rest: json(rest) }); });
    const held = Object.entries(concentration), keys = keyed(held, "", "?", ([, r]) => r.id);
    held.forEach(([creature, r], position) => {
      const row = {}, rest = take(r, HOLDS, row);
      if (r.id === idIn(keys[position])) { rest.id = null; casts.add(r.id); }
      if (r.creature === creature) rest.creature = null;
      add("concentrations", { concentration_id: keys[position], position, creature, actor_id: actor(creature), ...row, rest: json(rest) });
    });
    const ids = keyed(effects, "", "?", e => e.instanceId);
    effects.forEach((e, position) => {
      const row = {}, rest = take(e, EFFECT, row), d = plain(e.definition) ? e.definition : {}, word = v => (text(v) ? v : null);
      if (e.instanceId === idIn(ids[position])) rest.instanceId = null;
      if (casts.has(e.link)) { row.concentration_id = e.link; rest.link = null; }
      const last = plain(d.duration) ? d.duration : {};
      add("active_effects", { effect_id: ids[position], position, ...row, target_actor: actor(e.targetId), source_actor: actor(e.sourceId), name: word(d.name) ?? word(d.id), definition_id: word(d.id), stacking: word(d.stack),
        duration: word(last.kind) && [last.kind, last.event ?? last.at, last.of].filter(text).join(" "), secret: Number(plain(e.note) && !!e.note.secret), rest: json(rest) });
    });
  }
};
// [[table, [value, ...]]] of a unit's text, the values in the order of the table's cols
function rowsOf(unit, told) {
  const out = [], add = (table, row) => out.push([table, TABLES[table].cols.map(c => row[c] ?? null)]);
  MAKE[/^\w+/.exec(unit)[0]](JSON.parse(told), add);
  return out;
}

// ---------- what changed ----------
const ORDER = Object.keys(TABLES), place = r => ORDER.indexOf(r[0]);
const keyOf = ([table, v]) => json([table, ...v.slice(0, TABLES[table].key)]);
// before, after: units(). Answers { put, drop }: rows to write, parents first; and the keys of rows to take away, children first. proven: each
// unit that changed is first made again from its new rows, and the first that is not the same throws.
function changes(before, after, proven = false) {
  const put = [], drop = [], was = new Map(), is = new Map();
  for (const [unit, told] of before) if (after.get(unit) !== told) for (const r of rowsOf(unit, told)) was.set(keyOf(r), r);
  for (const [unit, told] of after) if (before.get(unit) !== told) {
    const made = rowsOf(unit, told);
    if (proven && !gives(unit, told, made)) throw new Error("The rows of a " + /^\w+/.exec(unit)[0] + " do not give it back.");
    for (const r of made) is.set(keyOf(r), r);
  }
  for (const [k, r] of is) if (!was.has(k) || json(was.get(k)) !== json(r)) put.push(r);
  for (const [k, r] of was) if (!is.has(k)) drop.push([r[0], r[1].slice(0, TABLES[r[0]].key)]);
  return { put: put.sort((a, b) => place(a) - place(b)), drop: drop.reverse().sort((a, b) => place(b) - place(a)) };
}
const allRows = state => changes(new Map(), units(state)).put;

// ---------- the game again ----------
const grouped = (rows, col) => Map.groupBy(rows, r => r[col]);
const inOrder = rows => rows.sort((a, b) => a.position - b.position);
function giveSheet(rest, of, fields, row) {
  const s = give(rest, fields, row), scores = of("actor_scores"), items = Map.groupBy(inOrder(of("held_items")), i => i.list), spells = Map.groupBy(inOrder(of("actor_spells")), x => x.list), by = ABILITIES.map(a => scores.find(r => r.ability === a));
  const build = plain(s.build) ? { ...s.build } : null, gear = i => (i.rest === null ? i.written_id : give(JSON.parse(i.rest), i.list === "equipment" ? GEAR : THING, i)), spell = x => (x.rest === null ? x.written_id : give(JSON.parse(x.rest), SPELL, x));
  const fill = (into, key, value) => { if (into && into[key] === null && value !== undefined) into[key] = value; };
  if (scores.length) { if (by[0].score !== null) fill(s, "abil", Object.fromEntries(by.map(r => [r.ability, r.score]))); if (by[0].save_proficient !== null) fill(s, "saves", Object.fromEntries(by.map(r => [r.ability, r.save_proficient === 1]))); }
  const skills = inOrder(of("actor_skills")), classes = inOrder(of("actor_classes")).filter(c => c.listed);
  if (skills.length) fill(s, "skills", Object.fromEntries(skills.map(r => [r.skill, r.proficiency])));
  if (classes.length) fill(s, "classes", classes.map(c => ({ classId: c.class_id, level: c.level })));
  fill(build, "equipment", items.get("equipment")?.map(gear)); fill(build, "inventoryNotes", items.get("notes")?.[0].written); fill(build, "spells", spells.get("build")?.map(spell));
  fill(s, "inventory", items.get("text")?.[0].written); fill(s, "carried", items.get("carried")?.map(gear)); fill(s, "spells", spells.get("text")?.[0].written);
  if (plain(s.casting)) { s.casting = { ...s.casting }; fill(s.casting, "spells", spells.get("casting")?.map(spell)); }
  if (build) s.build = build;
  return s;
}
const recount = (rest, of, counted) => { const used = new Map([...of("slot_pools").map(p => [p.pool, p]), ...of("actor_resources").map(p => [p.resource, p])].filter(([, p]) => p.counted === counted).map(([k, p]) => [k, p.used])); return Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v === null ? used.get(k) ?? null : v])); };
function sheetAgain(a, of) {
  const s = giveSheet(JSON.parse(a.rest), of, a.role === "monster" ? labelled(SHEET) : SHEET, a), [purse] = of("purses"), typed = of("actor_conditions").find(c => c.token_id === null);
  if (s.death === null && a.death_successes !== null) s.death = { s: a.death_successes, f: a.death_failures };
  if (s.coins === null && purse) s.coins = JSON.parse(purse.coins);
  if (s.conditions === null && typed) s.conditions = typed.written;
  if (plain(s.play) && plain(s.play.used)) s.play = { ...s.play, used: recount(s.play.used, of, "sheet") };
  return s;
}
// rows: { <table>: [row as an object] }. Answers what covered() gives of the game they were made from.
function parts(rows) {
  const by = Object.fromEntries(["actor_scores", "actor_skills", "actor_classes", "purses", "held_items", "actor_spells", "slot_pools", "actor_resources", "actor_conditions"].map(t => [t, grouped(rows[t], "actor_id")])), of = id => t => by[t].get(id) || [];
  const actors = new Map(rows.actors.map(a => [a.actor_id, a])), conds = grouped(rows.actor_conditions, "token_id"), fighters = grouped(rows.participants, "map"), sheets = inOrder(rows.actors.filter(a => a.source === "sheet"));
  const purse = id => { const p = rows.purses.find(x => x.purse_id === id); return p ? JSON.parse(p.coins) : undefined; }, things = (list, fields) => inOrder(rows.held_items.filter(i => i.list === list)).map(i => [i.item_id, give(JSON.parse(i.rest), fields, i)]);
  const alike = sheets.map(a => [a, sheetAgain(a, of(a.actor_id))]);
  return {
    sheets: alike.map(([, s]) => s),
    tokens: inOrder([...rows.placements]).map(p => {
      const a = actors.get(p.actor_id), own = a.source === "token", t = give(give(JSON.parse(p.rest), PLACE, p), NUMBERS, own ? { ...a, label: a.name ?? a.label } : p), list = conds.get(p.token_id);
      if (t.id === null) t.id = idIn(p.token_id);
      if (t.conds === null && list) t.conds = inOrder(list).map(c => c.condition);
      return t;
    }),
    fights: Object.fromEntries(inOrder([...rows.encounters]).map(e => {
      const f = give(JSON.parse(e.rest), FIGHT, e), order = fighters.get(e.map);
      if (f.order === null && order) f.order = inOrder(order).map(p => { const o = give(JSON.parse(p.rest), PART, p); if (o.id === null) o.id = idIn(p.participant_id); return o; });
      return [e.map, f];
    })),
    party: { items: things("party", THING).map(([, t]) => t), coins: purse("party"), stash: purse("set-aside") },
    ground: Object.fromEntries(things("ground", GROUND).map(([id, t]) => [id.slice(7), t])),
    counted: Object.fromEntries(alike.filter(([a]) => a.counted_in_game !== null).map(([a, s]) => [s.id, recount(JSON.parse(a.counted_in_game), of(a.actor_id), "game")])),
    effects: inOrder([...rows.active_effects]).map(r => { const e = give(JSON.parse(r.rest), EFFECT, r); if (e.instanceId === null) e.instanceId = idIn(r.effect_id); if (e.link === null && r.concentration_id !== null) e.link = r.concentration_id; return e; }),
    clocks: Object.fromEntries(inOrder([...rows.effect_clocks]).map(c => [c.clock_id, give(JSON.parse(c.rest), CLOCK, c)])),
    concentration: Object.fromEntries(inOrder([...rows.concentrations]).map(c => { const r = give(JSON.parse(c.rest), HOLDS, c); if (r.id === null) r.id = idIn(c.concentration_id); if (r.creature === null) r.creature = c.creature; return [c.creature, r]; }))
  };
}
// The names of the parts in which the rows differ from a game. Empty when nothing is lost or made up. The order of a table's keys counts,
// but not that of the heroes in "counted", which is that of the sheets.
function differences(state, rows) {
  const want = covered(state).game, have = parts(rows), sorted = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  want.counted = sorted(want.counted); have.counted = sorted(have.counted);
  return Object.keys(want).filter(k => json(want[k]) !== json(have[k]));
}

// Whether the rows of one unit, told, give back what it was made from.
function gives(unit, told, made) {
  const rows = Object.fromEntries(ORDER.map(t => [t, []])), kind = /^\w+/.exec(unit)[0], list = JSON.parse(told);
  for (const [table, v] of made) rows[table].push(Object.fromEntries(TABLES[table].cols.map((c, i) => [c, v[i]])));
  if (kind === "token" && !list[3]) rows.actors.push({ actor_id: list[2], source: "its sheet" }); // which is a unit of its own
  const g = parts(rows), same = (a, b) => json(a) === json(b);
  if (kind === "sheet") return same(g.sheets, [list[5]]) && same(Object.values(g.counted), list[4] === null ? [] : [list[4]]);
  if (kind === "token") return same(g.tokens, [list[4]]);
  if (kind === "fight") return same(Object.entries(g.fights), [[list[1], list[3]]]);
  return kind === "party" ? same(g.party, list[0]) : kind === "ground" ? same(g.ground, list[0]) : same([g.effects, g.clocks, g.concentration], list.slice(1));
}

// ---------- a game kept in tables: the rest beside the rows ----------
// Where the parts of covered() stand in the live game, and what each is: a list, a table by keys, or one value
const HELD = [["sheets", "list", ["sheets"]], ["tokens", "list", ["tokens"]], ["fights", "table", ["init"]], ["items", "list", ["party", "items"]], ["coins", "value", ["party", "coins"]], ["stash", "value", ["party", "stash"]],
  ["ground", "table", ["things"]], ["counted", "table", ["fightUses"]], ["effects", "list", ["effects", "ledger", "effects"]], ["clocks", "table", ["effects", "clocks"]], ["concentration", "table", ["effects", "concentration", "by"]]];
const OF_THE_PARTY = ["items", "coins", "stash"], heldIn = (game, name) => (OF_THE_PARTY.includes(name) ? game.party[name] : game[name]);
const at = (value, path) => path.reduce((v, k) => (plain(v) && Object.hasOwn(v, k) ? v[k] : undefined), value);
const putAt = (value, [key, ...more], v) => ({ ...value, [key]: more.length ? putAt(value[key], more, v) : v });
// What the rows do not hold of a live game: { frame, parts }, all text. parts has one entry for each part at the top of the game with what is
// left of it, by its name as JSON; none for null. frame has the names in their order, and "held": which places the rows fill, true for a
// whole list or table and else its places or keys. A place that the rows fill is null in the rest.
function split(state, { game } = covered(state)) {
  const held = {}, keys = [], parts = new Map();
  let left = state;
  for (const [name, kind, path] of HELD) {
    const value = at(state, path), has = heldIn(game, name);
    if (kind === "value" ? has === undefined : kind === "list" ? !Array.isArray(value) : !plain(value)) continue;
    const mine = kind === "value" ? [] : kind === "list" ? value.flatMap((x, i) => (plain(x) ? [i] : [])) : Object.keys(has), all = kind === "value" || (mine.length === Object.keys(value).length && name !== "counted"); // the counts are in the order of the sheets
    if (!all && !mine.length) continue;
    held[name] = all || mine;
    left = putAt(left, path, all ? null : kind === "list" ? value.map(x => (plain(x) ? null : x)) : Object.fromEntries(Object.entries(value).map(([k, x]) => [k, Object.hasOwn(has, k) ? null : x])));
  }
  for (const [key, value] of Object.entries(left)) {
    const told = json(value);
    if (told === undefined) continue;
    keys.push(key);
    if (told !== "null") parts.set(json(key), told);
  }
  return { frame: json({ keys, held }), parts };
}
// The text of a live game whose rest is given, as JSON.stringify writes it, without writing the large parts a second time.
const TOPS = new Set(HELD.map(([, , [top]]) => top));
const textOf = (state, rest) => "{" + Object.entries(state).map(([k, v]) => [json(k), TOPS.has(k) ? json(v) : v === undefined ? undefined : rest.parts.get(json(k)) ?? "null"]).filter(([, v]) => v !== undefined).map(kv => kv.join(":")).join() + "}";
// The text of the live game again, from its rest and its rows. Throws when they do not fit together; whether it is the right one, only its
// digest says.
function join({ frame, parts: left }, rows) {
  const { keys, held } = JSON.parse(frame), game = parts(rows), out = Object.fromEntries(keys.map(k => { const told = left.get(json(k)); return [k, told === undefined ? null : JSON.parse(told)]; }));
  for (const [name, , path] of HELD) if (Object.hasOwn(held, name)) {
    const has = heldIn(game, name), which = held[name], into = path.length > 1 ? at(out, path.slice(0, -1)) : out, key = path.at(-1), list = which === true ? null : new Set(which);
    let n = 0;
    into[key] = which === true ? has : Array.isArray(into[key]) ? into[key].map((x, i) => (list.has(i) ? has[n++] : x)) : Object.fromEntries(Object.entries(into[key]).map(([k, x]) => [k, list.has(k) ? has[k] : x]));
  }
  return json(out);
}
// What of the rest changed: { frame, put: [[name, text]], drop: [name] }
const restChanges = (before, after) => ({ frame: after.frame, put: [...after.parts].filter(([k, v]) => before.parts.get(k) !== v), drop: [...before.parts.keys()].filter(k => !after.parts.has(k)) });

// ---------- the saved heroes ----------
// { player, tables: { <hero table>: [[value, ...]] } } of a hero's document; its rest has what no column holds
function heroRows(entry, heroId) {
  const tables = Object.fromEntries(Object.keys(HERO_TABLES).map(t => [t, []])), row = {}, put = Object.fromEntries(Object.entries(HERO_TABLES).map(([name, t]) => [t.of, r => tables[name].push(t.cols.map(c => r[c] ?? null))]));
  const rest = take(sheetParts(plain(entry.sheet) ? entry.sheet : {}, heroId, (table, r) => put[table](r), true), HERO, row);
  put.actors({ ...row, rest: json(rest) });
  return { player: text(entry.player) ? entry.player : null, tables };
}
// The sheet again, of rows as objects: { <hero table>: [...] }
function heroSheet(rows) {
  const of = Object.fromEntries(Object.entries(HERO_TABLES).map(([name, t]) => [t.of, rows[name]]));
  return giveSheet(JSON.parse(rows.hero_sheets[0].rest), t => of[t], HERO, rows.hero_sheets[0]);
}

// ---------- the rule for names, races and classes ----------
const NOTES = {
  NAME_MISSING: "A hero, a companion or an NPC has no name of its own. Give it one on its sheet or token.",
  RACE_MISSING: "A hero, a companion or an NPC has no race. Fill it in on its sheet; a token without a sheet has no place for one.",
  KIND_MISSING: "A monster does not say what kind of creature it is. Fill in the race on its sheet.",
  ROLE_MISSING: "A token does not say whether it is a hero, an NPC or a monster.",
  NOT_COVERED: "This part of the saved game does not have the shape the game writes, so it is only in the saved game."
};
// What a person may want to put right: [{ code, at }]. None of it stops a game. at is an id or a place, never a name.
function notes(state, rows) {
  const out = covered(state).odd.map(at => ({ code: "NOT_COVERED", at }));
  for (const a of rows.actors) {
    const say = code => out.push({ code, at: a.actor_id });
    if (a.role === null) say("ROLE_MISSING"); else if (a.role === "monster") { if (a.race === null) say("KIND_MISSING"); } else { if (a.name === null) say("NAME_MISSING"); if (a.race === null) say("RACE_MISSING"); }
  }
  return out;
}

module.exports = { FORMAT, TABLES, HERO_TABLES, PIN, NOTES, covered, units, rowsOf, changes, allRows, parts, split, textOf, join, restChanges, differences, notes, heroRows, heroSheet };
