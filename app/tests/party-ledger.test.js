// Run from repository root: node --test app/tests/party-ledger.test.js
// The party's list of things and coins, experience points, the goals the players know and the DM's session notes
// (engine/party-ledger.js, docs/api.md): what each action may do and to whom, that a transfer is whole or not at all when two
// people click at once, that a player's screen never holds a hidden thing, hidden coins, a session note or a goal it was not
// told of, and that a saved game without any of it loads unchanged.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const P = require("../engine/party-ledger.js");
const { game, until } = require("./auth-kit.js");

// ---------- the rules, without a server ----------
let n = 0;
const ctx = (over = {}) => ({ dm: true, party: undefined, sheets: [{ id: "hero-a", name: "Ash", level: 1, rev: 1 }, { id: "hero-b", name: "Oak", level: 3, rev: 1 }, { id: "npc-01", name: "Guide", role: "npc" }], mine: sh => sh.id === "hero-a", id: () => "id-" + (++n), events: null, match: () => null, plain: () => false, derive() {}, ...over });
test("loot is hidden until shown; a refused request changes nothing it was given", () => {
  const c = ctx(); let r = P.act({ type: "partyLoot", op: "add", name: " Silver\tKey <b>", qty: 2, note: "It is cold" }, c);
  assert.deepEqual(r.party.items.map(({ id, ...x }) => x), [{ name: "Silver Key b", qty: 2, note: "It is cold" }]);
  assert.deepEqual(r.chat, [], "nothing is said of a hidden thing");
  assert.deepEqual(P.view(r.party, { dm: false }), {}, "a player's view has not even the key");
  const party = r.party, before = JSON.stringify(party), id = party.items[0].id;
  for (const [a, re] of [[{ op: "add", name: "" }, /Say what it is/], [{ op: "add", name: "x".repeat(81) }, /80 characters/], [{ op: "add", name: "Rope", qty: 0 }, /whole number/], [{ op: "add", name: "Rope", qty: 1.5 }, /whole number/],
    [{ op: "show", id: "no" }, /no longer/], [{ op: "burn", id }, /added, changed/], [{ op: "edit", id, note: "y".repeat(201) }, /200 characters/]]) assert.throws(() => P.act({ type: "partyLoot", ...a }, ctx({ party })), re);
  assert.equal(JSON.stringify(party), before);
  r = P.act({ type: "partyLoot", op: "show", id }, ctx({ party }));
  assert.match(r.chat[0].text, /finds: 2 x Silver Key b/);
  assert.deepEqual(P.view(r.party, { dm: false }), { party: { items: [{ id, name: "Silver Key b", qty: 2, note: "It is cold" }] } });
  const full = { items: Array.from({ length: P.LIMITS.items }, (_, i) => ({ id: "t" + i, name: "Thing " + i, qty: 1 })) };
  assert.throws(() => P.act({ type: "partyLoot", op: "add", name: "One more" }, ctx({ party: full })), /at most/);
  assert.equal(P.act({ type: "partyLoot", op: "remove", id }, ctx({ party })).party, null, "an empty list is no list");
});
test("a hand-filled hero: things go to the sheet and back by number, and are counted together", () => {
  const rope = { id: "r", name: "Rope", qty: 5, note: "50 feet", shown: true }; let c = ctx({ dm: false, party: { items: [rope] } });
  let r = P.act({ type: "partyTake", id: "r", sheetId: "hero-a", qty: 2 }, c); const ash = r.sheets[0];
  assert.deepEqual([r.party.items[0].qty, ash.carried, ash.rev, ash.gearRev], [3, [{ name: "Rope", qty: 2, note: "50 feet" }], 2, 2]);
  for (const qty of [4, 0, -1, "2", 1.5]) assert.throws(() => P.act({ type: "partyTake", id: "r", sheetId: "hero-a", qty }, ctx({ ...c, party: r.party })), /only 3 left|whole number/);
  c = ctx({ dm: false, party: r.party, sheets: [ash] });
  r = P.act({ type: "partyTake", id: "r", sheetId: "hero-a" }, c); assert.equal(r.party, null); assert.equal(r.sheets[0].carried[0].qty, 5);
  c = ctx({ dm: false, party: undefined, sheets: r.sheets });
  assert.throws(() => P.act({ type: "partyPut", sheetId: "hero-a", index: 0, key: "Lamp" }, c), /no longer on Ash's sheet/);
  r = P.act({ type: "partyPut", sheetId: "hero-a", index: 0, key: "Rope", qty: 5 }, c);
  assert.ok(!("carried" in r.sheets[0])); assert.deepEqual([r.party.items[0].qty, r.party.items[0].note, r.party.items[0].shown], [5, "50 feet", true]);
});
test("a player acts for an own hero only, cannot see a hidden thing to take it, and can do none of the DM's part", () => {
  const party = { items: [{ id: "r", name: "Rope", qty: 1, shown: true }, { id: "s", name: "Secret", qty: 1 }], coins: { gp: 9 } }, c = ctx({ dm: false, party });
  for (const a of [{ type: "partyTake", id: "r", sheetId: "hero-b" }, { type: "partyPut", sheetId: "hero-b", index: 0, key: "x" }, { type: "partyPurse", sheetId: "hero-b", op: "take", coins: { gp: 1 } }])
    assert.throws(() => P.act(a, c), e => e.refusal.status === 403 && e.refusal.code === "NOT_YOUR_CHARACTER");
  const gone = t => { try { P.act(t, c); } catch (e) { return e.message; } };
  assert.equal(gone({ type: "partyTake", id: "s", sheetId: "hero-a" }), gone({ type: "partyTake", id: "nothing", sheetId: "hero-a" }), "a hidden thing answers as one that is not there");
  for (const type of ["partyLoot", "partyCoins", "partySplit", "partyXp", "sessionNote", "goalShow"]) assert.throws(() => P.act({ type }, c), e => e.refusal.code === "DM_REQUIRED", type);
  assert.throws(() => P.act({ type: "partyTake", id: "r", sheetId: "npc-01" }, ctx({ party })), /Choose a hero/);
});
test("coins: an even split keeps the remainder, and no coin is made or lost", () => {
  const party = { coins: { gp: 10, sp: 1, cp: 7 } }, r = P.act({ type: "partySplit", heroes: ["hero-a", "hero-b", "hero-a"] }, ctx({ party }));
  assert.deepEqual(r.party.coins, { sp: 1, cp: 1 }); assert.deepEqual(r.sheets.map(s => s.coins), [{ cp: 3, gp: 5 }, { cp: 3, gp: 5 }]);
  assert.throws(() => P.act({ type: "partySplit", heroes: ["hero-a", "hero-b"] }, ctx({ party: r.party })), /too few coins/);
  assert.throws(() => P.act({ type: "partySplit", heroes: ["hero-a"] }, ctx()), /no coins/); assert.throws(() => P.act({ type: "partySplit", heroes: ["hero-a", "nobody"] }, ctx({ party })), /heroes in the game/);
  let c = ctx({ dm: false, party }); const take = P.act({ type: "partyPurse", sheetId: "hero-a", op: "take", coins: { gp: 4 } }, c);
  assert.deepEqual([take.party.coins.gp, take.sheets[0].coins], [6, { gp: 4 }]);
  for (const coins of [{ gp: 11 }, { gp: -1 }, { gp: 0.5 }, { gp: "1" }, { xx: 1 }, {}, null, { gp: 0 }]) assert.throws(() => P.act({ type: "partyPurse", sheetId: "hero-a", op: "take", coins }, c));
  c = ctx({ dm: false, party: take.party, sheets: take.sheets });
  assert.throws(() => P.act({ type: "partyPurse", sheetId: "hero-a", op: "put", coins: { gp: 5 } }, c), /Ash only has 4 gp/);
  const back = P.act({ type: "partyPurse", sheetId: "hero-a", op: "put", coins: { gp: 4 } }, c); assert.deepEqual(back.party.coins, party.coins); assert.ok(!("coins" in back.sheets[0]));
  // a purse that would hold too much refuses the whole split
  const rich = ctx({ party: { coins: { gp: 2 } } }); rich.sheets[1].coins = { gp: P.LIMITS.coins }; assert.throws(() => P.act({ type: "partySplit", heroes: ["hero-a", "hero-b"] }, rich), /more gp than/);
  // hidden coins are not split and not seen
  const hid = P.act({ type: "partyCoins", op: "add", coins: { pp: 3 } }, ctx()); assert.deepEqual([hid.party, hid.chat, P.view(hid.party, {})], [{ stash: { pp: 3 } }, [], {}]);
  assert.deepEqual(P.act({ type: "partyCoins", op: "show" }, ctx({ party: hid.party })).party, { coins: { pp: 3 } });
});
test("experience: the 2014 thresholds, a hint and never a level; a hero counts from the start of its level", () => {
  assert.deepEqual([P.XP_LEVELS.length, P.XP_LEVELS[1], P.XP_LEVELS[4], P.XP_LEVELS[19]], [20, 300, 6500, 355000]);
  let r = P.act({ type: "partyXp", heroes: ["hero-a", "hero-b"], xp: 301, split: true }, ctx());
  assert.deepEqual(r.sheets.map(s => [s.level, s.xp]), [[1, 150], [3, 1050]]); assert.match(r.message, /150 each; 1 left over/);
  r = P.act({ type: "partyXp", heroes: ["hero-a"], xp: 300 }, ctx()); assert.deepEqual([r.sheets[0].level, r.message], [1, "Can level up: Ash."]);
  assert.deepEqual(P.xpView(r.sheets[0]), { xp: 300, level: 1, next: 300, need: 0, ready: true });
  assert.deepEqual([P.xpView({ level: 5 }), P.xpView({ level: 20, xp: 400000 }).next, P.xpView({ level: 20, xp: 400000 }).ready], [null, null, false]);
  assert.equal(P.act({ type: "partyXp", heroes: ["hero-b"], xp: -5000 }, ctx()).sheets[0].xp, 0);
  for (const xp of [0, 1.5, "300", null, 1e9]) assert.throws(() => P.act({ type: "partyXp", heroes: ["hero-a"], xp }, ctx()));
  assert.throws(() => P.act({ type: "partyXp", heroes: ["hero-a", "hero-b"], xp: 1, split: true }, ctx()), /too little/);
});
test("session notes are dated and limited, and goals are told by title, read-aloud and whether they are done", () => {
  let r = P.act({ type: "sessionNote", op: "add", date: "2026-03-01", title: "One", text: "They met\r\nthe miller." }, ctx()); const id = r.party.notes[0].id;
  assert.equal(r.party.notes[0].text, "They met\nthe miller."); assert.deepEqual(r.chat, []);
  for (const a of [{ date: "2026-02-30", text: "x" }, { date: "yesterday", text: "x" }, { date: "2026-03-01", text: " " }, { date: "2026-03-01", text: "x".repeat(4001) }]) assert.throws(() => P.act({ type: "sessionNote", op: "add", ...a }, ctx()));
  r = P.act({ type: "sessionNote", op: "edit", id, date: "2026-03-02", text: "Changed" }, ctx({ party: r.party })); assert.deepEqual(r.party.notes, [{ id, date: "2026-03-02", text: "Changed" }]);
  assert.deepEqual(P.view(r.party, {}), {}); assert.deepEqual(P.afterReset({ ...r.party, coins: { gp: 1 }, goals: ["g"] }), r.party);
  assert.equal(P.act({ type: "sessionNote", op: "remove", id }, ctx({ party: r.party })).party, null);
  const long = { notes: Array.from({ length: 15 }, (_, i) => ({ id: "n" + i, date: "2026-03-01", text: "x".repeat(4000) })) }; assert.throws(() => P.act({ type: "sessionNote", op: "add", date: "2026-03-01", text: "y" }, ctx({ party: long })), /Remove an old one/);
  const events = { areas: [{ id: "a", title: "Goals: The end", events: [{ id: "g1", title: "Find it", type: "Goal", readAloud: "Please find it.", trigger: "secret" }, { id: "g2", title: "Never told", type: "Goal" }, { id: "e", title: "A fight", type: "Encounter" }] }] };
  r = P.act({ type: "goalShow", event: "g1" }, ctx({ events })); assert.deepEqual(P.view(r.party, { events, status: { g1: "resolved" } }), { party: { goals: [{ title: "Find it", text: "Please find it.", done: true }] } });
  assert.throws(() => P.act({ type: "goalShow", event: "e" }, ctx({ events })), /not in the campaign's events/); assert.equal(P.act({ type: "goalShow", event: "g1", shown: false }, ctx({ events, party: r.party })).party, null);
});
test("a saved list is checked: what cannot be used is left out and said", () => {
  const warned = [], p = P.cleanStored({ items: [{ id: "a", name: "Rope", qty: -4, shown: "yes" }, { id: "a", name: "Twice" }, { name: "No id" }, 7], coins: { gp: "many", sp: 3 }, notes: [{ id: "n", date: "x", text: "y" }], goals: ["g", "g", 5], other: 1 }, m => warned.push(m));
  assert.deepEqual(p, { items: [{ id: "a", name: "Rope", qty: 1 }], goals: ["g"], coins: { sp: 3 } }); assert.equal(warned.length, 2);
  assert.equal(P.cleanStored(undefined), null); assert.equal(P.cleanStored([]), null);
  const sheet = { id: "x", xp: -1, coins: [], carried: "no", gearRev: "1", name: "Ash" }; assert.deepEqual(P.healSheet(sheet), { id: "x", name: "Ash" });
});

// ---------- a running server ----------
const FILE = { version: 1, areas: [{ id: "goals-main", title: "Goals: Main story", events: [
  { id: "goal-well", title: "Find the well", type: "Goal", readAloud: "The village needs water.", trigger: "OPENS-SECRET", play: "PLAY-SECRET", reward: "REWARD-SECRET" }, { id: "goal-queen", title: "HIDDEN-GOAL", type: "Goal" }] }] };
async function table(t, mode) {
  const campaign = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-party-")); t.after(() => fs.rmSync(campaign, { recursive: true, force: true }));
  fs.mkdirSync(path.join(campaign, "content")); fs.writeFileSync(path.join(campaign, "content", "area-events.json"), JSON.stringify(FILE));
  const s = await game(t, { mode, campaign }), safe = mode === "protected", f = { s };
  const dmCookie = safe ? await s.dmLogin() : undefined, pat = safe ? (await s.player(dmCookie, "Pat")).cookie : undefined, sam = safe ? (await s.player(dmCookie, "Sam")).cookie : undefined;
  f.cookies = { dm: dmCookie, pat, sam };
  f.open = async () => { f.dm = await s.screen(dmCookie, "role=dm&name=DM"); f.pat = await s.screen(pat, "role=player&name=Pat&hero=hero-pat1"); f.sam = await s.screen(sam, "role=player&name=Sam&hero=hero-sam1"); };
  await f.open();
  f.act = (who, a) => s.act(f.cookies[who], a, f[who].id);
  f.ok = async (who, a) => { const [status, body] = await f.act(who, a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + JSON.stringify(body)); return body; };
  f.sheet = id => f.dm.state().sheets.find(x => x.id === id); f.party = () => f.dm.state().party || {};
  await f.ok("dm", { type: "sheet", owner: "Pat", sheet: s.sheet("hero-pat1", "Ash") }); await f.ok("dm", { type: "sheet", owner: "Sam", sheet: s.sheet("hero-sam1", "Oak") });
  let marks = 0; f.sync = async () => { const text = "sync " + (++marks); await f.ok("dm", { type: "chat", text }); for (const c of [f.dm, f.pat, f.sam]) await until("the screens are up to date", () => c.raw.includes(`"${text}"`)); };
  await f.open(); // the screens again, now that their heroes are there to be chosen
  await f.sync(); return f;
}
const DM_ONLY = [{ type: "partyLoot", op: "add", name: "Mine" }, { type: "partyCoins", op: "add", coins: { gp: 5 }, shown: true }, { type: "partySplit", heroes: ["hero-pat1"] }, { type: "partyXp", heroes: ["hero-pat1"], xp: 300 },
  { type: "sessionNote", op: "add", date: "2026-03-01", text: "x" }, { type: "goalShow", event: "goal-well" }];
for (const mode of ["trusted", "protected"]) test(mode + ": a player's payload never holds hidden loot, hidden coins, a session note or an untold goal, and a player changes only its own hero", async t => {
  const f = await table(t, mode);
  await f.ok("dm", { type: "partyLoot", op: "add", name: "HIDDEN-LOOT", note: "HIDDEN-NOTE" }); await f.ok("dm", { type: "partyLoot", op: "add", name: "Rope", qty: 2, shown: true });
  await f.ok("dm", { type: "partyCoins", op: "add", coins: { pp: 777 } }); await f.ok("dm", { type: "partyCoins", op: "add", coins: { gp: 20 }, shown: true });
  await f.ok("dm", { type: "sessionNote", op: "add", date: "2026-03-01", title: "NOTE-TITLE", text: "NOTE-TEXT" });
  for (const a of DM_ONLY) { const [status, body] = await f.act("pat", { ...a, role: "dm" }); assert.deepEqual([status, body.error.code], [403, "DM_REQUIRED"], a.type); }
  const rope = f.party().items.find(x => x.name === "Rope") || (await f.sync(), f.party().items.find(x => x.name === "Rope")), secret = f.party().items.find(x => x.name === "HIDDEN-LOOT");
  for (const a of [{ type: "partyTake", id: rope.id, sheetId: "hero-sam1" }, { type: "partyPut", sheetId: "hero-sam1", index: 0, key: "Rope" }, { type: "partyPurse", sheetId: "hero-sam1", op: "take", coins: { gp: 1 } }]) {
    const [status, body] = await f.act("pat", a); assert.deepEqual([status, body.error.code], [403, "NOT_YOUR_CHARACTER"], a.type); }
  assert.equal((await f.act("pat", { type: "partyTake", id: secret.id, sheetId: "hero-pat1" }))[0], 400);
  await f.ok("pat", { type: "partyTake", id: rope.id, sheetId: "hero-pat1", qty: 1 }); await f.ok("pat", { type: "partyPurse", sheetId: "hero-pat1", op: "take", coins: { gp: 4 } });
  // a player's own sheet save cannot write the purse, the points or the things
  await f.ok("pat", { type: "sheet", sheet: { ...f.s.sheet("hero-pat1", "Ash"), coins: { pp: 99999 }, xp: 355000, carried: [{ name: "Wish", qty: 9 }] } });
  await f.sync();
  assert.deepEqual([f.sheet("hero-pat1").coins, f.sheet("hero-pat1").xp, f.sheet("hero-pat1").carried], [{ gp: 4 }, undefined, [{ name: "Rope", qty: 1 }]]);
  assert.deepEqual(f.pat.state().party, { items: [{ id: rope.id, name: "Rope", qty: 1 }], coins: { gp: 16 } });
  assert.deepEqual(f.party().notes.map(x => x.text), ["NOTE-TEXT"]);
  // a goal: told by its read-aloud, done when the DM marks it
  await f.ok("dm", { type: "areaEventReadAloud", event: "goal-well" }); await f.ok("dm", { type: "areaEvent", event: "goal-well", status: "resolved" }); await f.sync();
  assert.deepEqual(f.pat.state().party.goals, [{ title: "Find the well", text: "The village needs water.", done: true }]);
  // what a player can read again later: a fresh screen with the whole log, and everything both players were ever sent
  const again = await f.s.screen(f.cookies.pat, "role=player&name=Pat&hero=hero-pat1");
  for (const raw of [f.pat.raw, f.sam.raw, again.raw]) for (const word of ["HIDDEN-LOOT", "HIDDEN-NOTE", '"pp"', "NOTE-TITLE", "NOTE-TEXT", "HIDDEN-GOAL", "OPENS-SECRET", "PLAY-SECRET", "REWARD-SECRET", "goal-queen", "stash", secret.id]) assert.ok(!raw.includes(word), "a player was sent " + word);
  for (const p of ["/api/v1/game/state", "/api/v1/game/backups"]) { const [status, body] = await f.s.req(p, { cookie: f.cookies.pat, headers: { "x-connection": f.pat.id } }); assert.equal(status, 403, p); assert.ok(!JSON.stringify(body).includes("NOTE")); }
  // the DM gives the hidden thing: now, and only now, it is on the hero's sheet
  await f.ok("dm", { type: "partyTake", id: secret.id, sheetId: "hero-pat1" }); await f.sync(); assert.ok(f.pat.raw.includes("HIDDEN-LOOT")); assert.ok(!f.pat.raw.includes("NOTE-TEXT"));
});
test("two people who click at once: one gets the thing, the coins add up, nothing is doubled or lost", async t => {
  const f = await table(t, "trusted");
  await f.ok("dm", { type: "partyLoot", op: "add", name: "Crown", shown: true }); await f.ok("dm", { type: "partyLoot", op: "add", name: "Torch", qty: 10, shown: true }); await f.ok("dm", { type: "partyCoins", op: "add", coins: { gp: 100 }, shown: true }); await f.sync();
  const [crown, torch] = f.party().items, own = { pat: "hero-pat1", sam: "hero-sam1" };
  const both = await Promise.all(["pat", "sam"].map(w => f.act(w, { type: "partyTake", id: crown.id, sheetId: own[w] })));
  assert.deepEqual(both.map(r => r[0]).sort(), [204, 400]); assert.match(JSON.stringify(both), /Somebody else may have been first/);
  const tries = await Promise.all(Array.from({ length: 16 }, (_, i) => ["pat", "sam"][i % 2]).flatMap(w => [f.act(w, { type: "partyTake", id: torch.id, sheetId: own[w], qty: 1 }), f.act(w, { type: "partyPurse", sheetId: own[w], op: "take", coins: { gp: 9 } })]));
  assert.equal(tries.filter(r => r[0] === 204).length, 10 + 11); await f.sync();
  const heroes = () => Object.values(own).map(f.sheet), count = (name, list) => (list || []).filter(x => x.name === name).reduce((s, x) => s + x.qty, 0), all = name => count(name, f.party().items) + heroes().reduce((s, h) => s + count(name, h.carried), 0);
  const gold = () => ((f.party().coins || {}).gp || 0) + heroes().reduce((s, h) => s + ((h.coins || {}).gp || 0), 0);
  assert.deepEqual([all("Crown"), all("Torch"), gold(), f.party().items], [1, 10, 100, undefined]);
  // the same put sent twice
  const at = h => { const i = (f.sheet(h).carried || []).findIndex(x => x.name === "Torch"); return { index: i, key: "Torch", qty: f.sheet(h).carried[i].qty }; }, put = { type: "partyPut", sheetId: "hero-pat1", ...at("hero-pat1") };
  const twice = await Promise.all([f.act("pat", put), f.act("pat", put)]); assert.deepEqual(twice.map(r => r[0]).sort(), [204, 400]); await f.sync(); assert.equal(all("Torch"), 10);
});
test("a hero of the guided builder: a rules item keeps its numbers both ways, and an open builder does not undo a transfer", async t => {
  const f = await table(t, "trusted"), build = { version: 1, ruleset: "5e-2014", race: { id: "human" }, backgroundId: "acolyte", baseAbilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, abilityMethod: "standard", advancement: [{ classId: "fighter" }], subclasses: {}, choices: { skills: {}, tools: {}, options: {} },
    equipment: [{ id: "longsword", name: "Moonblade", attackBonus: 2 }, { id: "torch", quantity: 3, equipped: false }], spells: [] };
  await f.ok("pat", { type: "sheet", sheet: { id: "hero-built", name: "Birch", build } });
  await f.ok("pat", { type: "playing", id: "hero-built", connection: f.pat.id }); await f.sync();
  const opened = structuredClone(f.sheet("hero-built")); assert.ok(opened.attacks.some(a => a.name === "Moonblade"), JSON.stringify(opened.attacks));
  assert.deepEqual(P.gear(opened).map(x => [x.key, x.name, x.qty, x.worn || ""]), [["longsword", "Moonblade", 1, "in use"], ["torch", "Torch", 3, ""]]);
  await f.ok("pat", { type: "partyPut", sheetId: "hero-built", index: 0, key: "longsword" }); await f.ok("pat", { type: "partyPut", sheetId: "hero-built", index: 0, key: "torch", qty: 2 }); await f.sync();
  assert.ok(!f.sheet("hero-built").attacks.some(a => a.name === "Moonblade")); assert.deepEqual(f.pat.state().party.items.map(x => [x.name, x.qty]), [["Moonblade", 1], ["Torch", 2]]); assert.ok(f.pat.state().party.items.every(x => !("entry" in x)), "the builder row stays on the server");
  // a builder opened before that saves its own copy: the sword is not doubled
  const sheet = { ...opened, name: "Birch II", rev: f.sheet("hero-built").rev };
  const told = await f.ok("pat", { type: "sheet", sheet, buildRev: opened.rev }); assert.match(told.message, /equipment is kept as it is now/); await f.sync();
  assert.deepEqual([f.sheet("hero-built").name, P.gear(f.sheet("hero-built")).map(x => [x.name, x.qty])], ["Birch II", [["Torch", 1]]]);
  const sword = f.party().items.find(x => x.name === "Moonblade"); await f.ok("pat", { type: "partyTake", id: sword.id, sheetId: "hero-built" });
  await f.ok("dm", { type: "partyLoot", op: "add", name: "shield", note: "Dented" }); await f.ok("dm", { type: "partyLoot", op: "add", name: "Torch" }); await f.sync();
  for (const x of f.party().items.filter(x => !x.shown)) await f.ok("dm", { type: "partyTake", id: x.id, sheetId: "hero-built" }); await f.sync();
  const eq = f.sheet("hero-built").build.equipment; assert.deepEqual(eq, [{ id: "torch", quantity: 2, equipped: false }, { id: "longsword", name: "Moonblade", attackBonus: 2, equipped: false }, { id: "shield", note: "Dented", equipped: false }]);
  assert.match(f.sheet("hero-built").inventory, /Shield - Dented \(carried\)/);
  // a builder that has seen all of it saves what it likes
  const now = structuredClone(f.sheet("hero-built")); delete now.build.equipment[1].equipped; await f.ok("pat", { type: "sheet", sheet: now, buildRev: now.rev }); await f.sync(); assert.ok(f.sheet("hero-built").attacks.some(a => a.name === "Moonblade"));
  // a hand-filled hero rebuilt in the builder brings its things along
  await f.ok("pat", { type: "playing", id: "hero-pat1", connection: f.pat.id });
  await f.ok("dm", { type: "partyLoot", op: "add", name: "Lucky coin" }); await f.sync(); await f.ok("dm", { type: "partyTake", id: f.party().items.find(x => x.name === "Lucky coin").id, sheetId: "hero-pat1" }); await f.sync();
  const { carried, ...ash } = f.sheet("hero-pat1"); await f.ok("pat", { type: "sheet", sheet: { ...ash, build: { ...build, equipment: [] } } }); await f.sync();
  assert.deepEqual([f.sheet("hero-pat1").build.equipment, f.sheet("hero-pat1").carried], [[{ name: "Lucky coin", equipped: false }], undefined]);
});
test("it is saved with the game and kept over a restart, a level and a sheet patch; a reset keeps the notes and the heroes' things", async t => {
  const f = await table(t, "trusted");
  await f.ok("dm", { type: "partyLoot", op: "add", name: "Rope", shown: true }); await f.ok("dm", { type: "sessionNote", op: "add", date: "2026-03-01", text: "Remember" }); await f.ok("dm", { type: "goalShow", event: "goal-well" });
  await f.ok("dm", { type: "partyCoins", op: "add", coins: { gp: 5 }, shown: true }); await f.ok("dm", { type: "partySplit", heroes: ["hero-pat1", "hero-sam1"] });
  assert.match((await f.ok("dm", { type: "partyXp", heroes: ["hero-pat1"], xp: 1800 })).message, /Can level up: Ash/); await f.sync();
  assert.equal(f.sheet("hero-pat1").level, 3, "nobody levels up by itself"); await f.ok("dm", { type: "partyLoot", op: "add", name: "Lamp" }); await f.sync();
  await f.ok("dm", { type: "partyTake", id: f.party().items.find(x => x.name === "Lamp").id, sheetId: "hero-pat1" });
  await f.ok("pat", { type: "sheetPatch", id: "hero-pat1", patch: { notes: "Hello" } }); await f.ok("dm", { type: "levelUp" }); await f.ok("pat", { type: "sheetClasses", id: "hero-pat1", classes: [{ classId: "fighter", level: 4 }] }); await f.sync();
  const kept = h => [h.level, h.notes, h.coins, h.xp, h.carried]; assert.deepEqual(kept(f.sheet("hero-pat1")), [4, "Hello", { gp: 2 }, 2700, [{ name: "Lamp", qty: 1 }]]);
  const party = f.party(); await until("it is saved", () => { const saved = JSON.parse(fs.readFileSync(f.s.stateFile, "utf8")); return saved.chat.some(e => /^sync 3$/.test(e.text)) && saved.sheets.some(s => s.id === "hero-pat1" && s.level === 4); }); await f.s.stop(); await f.s.start(); await f.open(); await f.sync();
  assert.deepEqual(f.party(), party); assert.deepEqual(kept(f.sheet("hero-pat1")), [4, "Hello", { gp: 2 }, 2700, [{ name: "Lamp", qty: 1 }]]);
  await f.ok("dm", { type: "campaignReset" }); await f.sync();
  assert.deepEqual(f.party(), { notes: party.notes }); assert.deepEqual(kept(f.sheet("hero-pat1")), [4, "Hello", { gp: 2 }, 2700, [{ name: "Lamp", qty: 1 }]]); assert.ok(!("party" in f.pat.state()));
});
test("a game saved before the party's list loads without any of it, sheets unchanged", async t => {
  const f = await table(t, "trusted"); await f.s.stop();
  const old = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "saves", "v0.5.0.json"), "utf8")); fs.writeFileSync(f.s.stateFile, JSON.stringify(old)); await f.s.start();
  const dm = await f.s.screen(undefined, "role=dm&name=DM"), st = dm.state(); assert.ok(!("party" in st)); assert.ok(old.sheets.length);
  for (const was of old.sheets) { const now = st.sheets.find(x => x.id === was.id); for (const k of ["coins", "xp", "carried", "gearRev"]) assert.ok(!(k in now), k); assert.deepEqual([now.inventory, now.build, now.level, now.hp], [was.inventory, was.build, was.level, was.hp]); }
});
