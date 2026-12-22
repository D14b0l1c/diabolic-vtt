// Run from repository root: node --test app/tests/stored-groups-and-player-initiative.test.js
// Expedition groups are stored by the server and shown to the players; the server knows which hero each player is playing;
// a group sent into a lair is cued to the players of its heroes; players roll their own initiative into the tracker and end
// their own turn; round numbers follow one convention; a door is done once its group is back; the DM gets an "After the fight"
// checklist. The server's own code is run against a small game; the browser's code against a stand-in page.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8").replace(/\r/g, "");
const server = read("server.js");
const Cues = require("../client/hero-cues.js");
const Expedition = require("../client/expedition.js");
const plain = v => JSON.parse(JSON.stringify(v));
const between = (from, to) => { const i = server.indexOf(from), j = server.indexOf(to, i); assert.ok(i >= 0 && j > i, "marker: " + from); return server.slice(i, j); };
const appRequire = p => require(path.resolve(__dirname, "..", p));
const esc = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const MAPS = [{ url: "/hall", name: "00 Start", cols: 20, width: 1000, height: 1000 },
  { url: "/lair", name: "16 Lair", note: "/content/Lairs/16%20Lair.md", cols: 20, width: 1000, height: 1000 },
  { url: "/den", name: "19 Den", note: "/content/Lairs/19%20Den.md", cols: 20, width: 1000, height: 1000 }];
const MONSTERS = [{ name: "Creature", lair: "/content/Lairs/16%20Lair.md", essence: "Essence of Fear" }, { name: "Beast", lair: "/content/Lairs/19%20Den.md", essence: "Essence of Dread" }];
const DOORS = [{ n: 9, lair: "16 Lair", monster: "Creature", map: "/lair" }, { n: 4, lair: "19 Den", monster: "Beast", map: "/den" }];
const CATALOG = { maps: MAPS, monsters: MONSTERS, doors: DOORS };
const build = (id, extra) => ({ id, name: id, level: 3, hp: 20, hpMax: 20, ...extra });

// the server's state, views, chat, presence, dice, sheets, initiative and actions, with the dice in the test's hands
function game() {
  const state = { map: "/hall", sheets: [], tokens: [], init: {}, visits: {}, grid: {}, groups: [], chat: [], progress: {}, expedition: null,
    campaign: { round: 0, trust: 0, essences: [], clues: [], lockL: null }, encounterRolls: [], monsterCombatRolls: [] };
  const dice = { d20: [], next: [] }; // d20: the doors the Devil's Die rolls · next: every other d20 (initiative), 10 when empty
  const source = [between("// ---------- what each screen may see", "// ---------- character sheets"), between("const num =", "const CONDS ="),
    between("function putSheetToken(", "let saveTimer"), between("function tokenInitMod(", "// ---------- actions ----------"),
    between("function act(a)", "// ---------- http ----------")].join("\n");
  const api = vm.runInNewContext(source + "\n({ act, viewFor, clients, presenceUsers })", {
    state, require: appRequire, save() {}, fs: { writeFileSync() {} }, path, DATA: "/test", GAME_DIR: "/test", CONDS: ["bloodied", "prone"], console,
    crypto: { randomUUID: () => crypto.randomUUID(), randomBytes: n => crypto.randomBytes(n), randomInt: () => (dice.next.length ? dice.next.shift() : 10) },
    catalog: () => CATALOG, roomScenes: () => ({}), validMap: url => MAPS.some(m => m.url === url),
    heroUrl: sh => sh.token || "/letter/" + sh.name[0] + ".svg",
    d: n => (n === 20 && dice.d20.length ? dice.d20.shift() : n === 20 ? 9 : 2), profileOf: () => ({}), lairTwists: () => [],
    Scaling: { build: () => ({ hp: 10, ac: 12, atk: 2, attacks: 1, dmg: "1d6", dc: 10 }) },
  });
  const dm = a => api.act({ ...a, role: "dm", who: "DM" });
  const player = (who, a) => api.act({ ...a, role: "player", who });
  // somebody with the page open
  const join = (name, isDm) => { const c = { id: crypto.randomUUID(), heroId: null, name, dm: !!isDm, got: [], res: { write: s => c.got.push(JSON.parse(s.slice(6))) } }; api.clients.add(c); return c; };
  const sheet = id => state.sheets.find(s => s.id === id);
  const token = id => state.tokens.find(t => t.sheetId === id);
  const texts = () => state.chat.map(e => e.text || (e.roll && e.label));
  // Player one owns Aldric and Brenna, Player two owns Cora. Aldric has a wolf companion whose token is on the map.
  const party = () => {
    dm({ type: "sheet", sheet: build("hero-001", { name: "Aldric", abil: { dex: 14 } }), owner: "Player one" });
    dm({ type: "sheet", sheet: build("hero-002", { name: "Brenna", abil: { dex: 8 } }), owner: "Player one" });
    dm({ type: "sheet", sheet: build("hero-003", { name: "Cora" }), owner: "Player two" });
    dm({ type: "sheet", sheet: build("pet-0001", { name: "Wolf", role: "npc", companionOf: "hero-001" }) });
    dm({ type: "add", map: "/hall", url: "", name: "Wolf", kind: "npc", sheetId: "pet-0001", x: 0.9, y: 0.9 });
  };
  const monster = (map, extra) => { const t = { id: crypto.randomUUID(), name: "Creature", kind: "monster", map, x: 0.2, y: 0.2, size: 1, hidden: false, hp: 10, hpMax: 10, conds: [], ...extra }; state.tokens.push(t); return t; };
  const view = (name, isDm) => plain(api.viewFor({ name, dm: !!isDm }));
  return { state, dice, dm, player, join, sheet, token, texts, party, monster, view, ...api };
}

// ---------- A: stored groups ----------
test("the group number of each hero is stored by the server: DM only, heroes only, 1 to 6", () => {
  const g = game(); g.party();
  assert.deepEqual(g.view("DM", true).teams, { "hero-001": 1, "hero-002": 1, "hero-003": 1 }, "everybody starts in group 1; a companion has no group");
  g.dm({ type: "team", id: "hero-002", group: 2 });
  g.dm({ type: "team", id: "hero-003", group: 99 });
  g.dm({ type: "team", id: "pet-0001", group: 3 });
  g.dm({ type: "team", id: "nobody", group: 3 });
  assert.throws(() => g.player("Player one", { type: "team", id: "hero-001", group: 5 }), /Only the DM can do that/); // a player is refused
  assert.deepEqual(plain(g.state.teams), { "hero-002": 2, "hero-003": 6 });
  // it is part of the saved game: the state file holds it, and a game saved before it existed starts with none
  assert.deepEqual(JSON.parse(JSON.stringify(g.state)).teams, { "hero-002": 2, "hero-003": 6 });
  assert.match(server, /^let state = \{[^\n]*\n\s*teams: \{\}, sent: \[\], fought: \{\},/m);
  // every screen is told, players too
  assert.deepEqual(g.view("Player one").teams, { "hero-001": 1, "hero-002": 2, "hero-003": 6 });
});

test("a stored group goes with a deleted hero and with a hero turned into an NPC; a campaign reset starts the groups over", () => {
  const g = game(); g.party();
  for (const [id, group] of [["hero-001", 2], ["hero-002", 3], ["hero-003", 4]]) g.dm({ type: "team", id, group });
  g.dm({ type: "sheetDelete", id: "hero-003" });
  assert.deepEqual(plain(g.state.teams), { "hero-001": 2, "hero-002": 3 });
  g.dm({ type: "sheet", sheet: { ...plain(g.sheet("hero-002")), role: "npc" }, owner: "DM" });
  assert.deepEqual(plain(g.state.teams), { "hero-001": 2 });
  g.dm({ type: "campaignReset", heroes: "keep" });
  assert.deepEqual([plain(g.state.teams), plain(g.state.sent), plain(g.state.fought)], [{}, [], {}]);
  assert.equal(g.view("Player one").teams["hero-001"], 1);
  g.dm({ type: "team", id: "hero-001", group: 4 });
  g.dm({ type: "campaignReset", heroes: "delete" });
  // the heroes and the companion are gone; the hero that was turned into a plain NPC is the DM's own sheet and is kept
  assert.deepEqual([plain(g.state.teams), g.state.sheets.map(s => s.id)], [{}, ["hero-002"]]);
});

test("a group choice an older DM browser kept is taken over once, without overwriting what the server already has", () => {
  const g = game(); g.party();
  g.dm({ type: "team", id: "hero-001", group: 3 });
  assert.throws(() => g.player("Player one", { type: "teamsImport", teams: { "hero-002": 5 } }), /Only the DM can do that/); // a player is refused
  assert.deepEqual(plain(g.state.teams), { "hero-001": 3 }, "not from a player");
  g.dm({ type: "teamsImport", teams: { "hero-001": 6, "hero-002": 2, "hero-003": "x", "pet-0001": 4, gone: 2 } });
  assert.deepEqual(plain(g.state.teams), { "hero-001": 3, "hero-002": 2 });
  g.dm({ type: "teamsImport", teams: null }); g.dm({ type: "teamsImport", teams: "2" });
  assert.deepEqual(plain(g.state.teams), { "hero-001": 3, "hero-002": 2 });
});

test("the Devil's Die rolls for the stored groups, each keeping its number; a companion is never a member", () => {
  const g = game(); g.party();
  g.dm({ type: "team", id: "hero-001", group: 2 }); g.dm({ type: "team", id: "hero-002", group: 4 }); g.dm({ type: "team", id: "hero-003", group: 2 });
  g.dice.d20.push(9, 4);
  g.dm({ type: "expedition" });
  const ex = g.state.expedition;
  assert.deepEqual(plain(ex.groups.map(x => [x.g, x.d20, x.heroes])), [[2, 9, ["hero-001", "hero-003"]], [4, 4, ["hero-002"]]]);
  assert.equal(JSON.stringify(ex).includes("pet-0001"), false);
  assert.match(g.texts().find(t => /Devil's Die/.test(t)), /expedition round 1 of 10\): Group 2 → door 9, Group 4 → door 4\./);
  // the older forms still work: explicit teams, or just a number of groups
  g.dice.d20.push(4);
  g.dm({ type: "expedition", teams: [["hero-002", "pet-0001"]] });
  assert.deepEqual(plain(g.state.expedition.groups.map(x => [x.g, x.heroes])), [[1, ["hero-002"]]]);
  g.dm({ type: "expedition", groups: 2 });
  assert.deepEqual(plain(g.state.expedition.groups.map(x => [x.g, x.heroes])), [[1, []], [2, []]]);
});

test("players are told their group, and after the roll each group's members, door and lair name: nothing the DM keeps secret", () => {
  const g = game(); g.party();
  g.dm({ type: "team", id: "hero-002", group: 2 });
  assert.equal(g.view("Player one").expedition, null, "before the roll there is no door");
  g.dice.d20.push(9, 4);
  g.dm({ type: "expedition" });
  const v = g.view("Player one");
  assert.deepEqual(v.expedition, { round: 1, groups: [
    { g: 1, heroes: ["hero-001", "hero-003"], door: 9, lair: "16 Lair" }, { g: 2, heroes: ["hero-002"], door: 4, lair: "19 Den" }] });
  assert.deepEqual(Object.keys(v).sort(), ["campaign", "encounterRolls", "expedition", "grid", "groups", "init", "map", "sent", "sheets", "teams", "tokens"]);
  assert.deepEqual(v.campaign, { round: 0 });
  for (const secret of ["d4", "d6", "d20", "Creature", "Beast", "built", "lockL", "visits", "fought", "trust"]) assert.equal(JSON.stringify([v.expedition, v.sent, v.campaign, Object.keys(v)]).includes(secret), false, secret);
  // the DM still gets the whole roll
  const d = g.view("DM", true);
  assert.deepEqual([d.expedition.dest.map(x => [x.n, x.monster, x.groups[0].d4]), d.campaign.lockL], [[[4, "Beast", 2], [9, "Creature", 2]], 3]);
  // in words, for the player's panel, strip and chooser
  assert.equal(Expedition.groupLine(v, "hero-001"), "Group 1 with Cora → Door 9: 16 Lair");
  assert.equal(Expedition.groupLine(v, "hero-002"), "Group 2 (on their own) → Door 4: 19 Den");
  assert.deepEqual(["hero-001", "hero-002"].map(id => Expedition.groupShort(v, id)), ["Group 1 → Door 9", "Group 2 → Door 4"]);
  // before the roll, and for a hero made after it
  const before = { sheets: v.sheets, teams: v.teams, expedition: null };
  assert.equal(Expedition.groupLine(before, "hero-001"), "Group 1 with Cora · waiting for the Devil's Die");
  assert.equal(Expedition.groupLine(before, "hero-002"), "Group 2 (on their own) · waiting for the Devil's Die");
  assert.equal(Expedition.groupShort(before, "hero-002"), "Group 2");
  assert.equal(Expedition.groupLine({ sheets: v.sheets }, "hero-001"), "", "a screen that was told nothing about groups says nothing");
});

// ---------- B: presence ----------
test("the server is told which hero each connected player is playing; it is presence, not saved state", () => {
  const g = game(); g.party();
  const dmScreen = g.join("DM", true), one = g.join("Player one");
  const before = JSON.stringify(g.state);
  g.player("Player one", { type: "playing", id: "hero-002", connection: one.id });
  assert.equal(JSON.stringify(g.state), before, "nothing in the saved game changes");
  assert.equal(one.heroId, "hero-002", "kept on that screen's connection");
  assert.deepEqual(plain(g.presenceUsers()), [{ name: "DM", dm: true }, { name: "Player one", dm: false, playing: "hero-002" }]);
  assert.deepEqual(dmScreen.got.at(-1), { type: "presence", users: [{ name: "DM", dm: true }, { name: "Player one", dm: false, playing: "hero-002" }] });
  assert.equal(dmScreen.got.some(m => m.type === "state"), false, "no state update is sent for it");
  // never an NPC, a monster or a hero that is gone; the DM plays nobody; choosing nobody clears it
  g.player("Player one", { type: "playing", id: "pet-0001", connection: one.id });
  assert.deepEqual(plain(g.presenceUsers())[1], { name: "Player one", dm: false });
  g.player("Player one", { type: "playing", id: "hero-001", connection: one.id });
  g.dm({ type: "playing", id: "hero-003", connection: dmScreen.id });
  assert.equal(dmScreen.heroId, null, "the DM's connection has no hero");
  assert.deepEqual(plain(g.presenceUsers()), [{ name: "DM", dm: true }, { name: "Player one", dm: false, playing: "hero-001" }]);
  g.dm({ type: "sheetDelete", id: "hero-001" });
  assert.deepEqual(plain(g.presenceUsers())[1], { name: "Player one", dm: false });
  // it is forgotten when the player leaves
  g.player("Player one", { type: "playing", id: "hero-002", connection: one.id });
  g.clients.delete(one);
  assert.deepEqual(plain(g.presenceUsers()), [{ name: "DM", dm: true }]);
  assert.throws(() => g.player("Player one", { type: "playing", id: "hero-002", connection: one.id }), /not connected/, "a connection that is gone is not known any more");
  assert.throws(() => g.player("Player one", { type: "playing", id: "hero-002" }), /not connected/, "and neither is no connection at all");
  // the DM's Online list, in words
  const sheets = [{ id: "a", name: "Test Hero A", owner: "Player 1" }, { id: "b", name: "Test Hero B", owner: "Player 1" }, { id: "c", name: "Hero C", owner: "Player 2" }, { id: "w", name: "Wolf", owner: "Player 1", role: "npc" }];
  assert.equal(Cues.presenceLine({ name: "Player 1", playing: "a" }, sheets), "Player 1 (player) — playing Test Hero A (also owns Test Hero B)");
  assert.equal(Cues.presenceLine({ name: "Player 2", playing: "c" }, sheets), "Player 2 (player) — playing Hero C");
  assert.equal(Cues.presenceLine({ name: "Player 2", playing: "a" }, sheets), "Player 2 (player) — playing Test Hero A (Player 1's hero) (also owns Hero C)");
  assert.equal(Cues.presenceLine({ name: "Player 1" }, sheets), "Player 1 (player) — owns Test Hero A, Test Hero B; no hero chosen yet");
  assert.equal(Cues.presenceLine({ name: "Guest" }, sheets), "Guest (player) — no hero yet");
  assert.equal(Cues.presenceLine({ name: "DM", dm: true, playing: "a" }, sheets), "DM (DM)");
  assert.match(read("client/app.js"), /textContent = HeroCues\.presenceLine\(u, state\.sheets\)/);
});

// ---------- C: a group is sent in ----------
test("a group sent into a lair is cued to a player whose active hero is not in it; back in the hall the cue is gone", () => {
  const g = game(); g.party();
  g.dm({ type: "team", id: "hero-002", group: 2 }); // Player one: Aldric in group 1 (with Cora), Brenna alone in group 2
  g.dice.d20.push(9, 4);
  g.dm({ type: "expedition" });
  assert.deepEqual(g.view("Player one").sent, []);
  g.dm({ type: "embark", n: 4 });
  const v = g.view("Player one");
  assert.deepEqual(v.sent.map(x => [x.lair, x.heroes]), [["19 Den", ["hero-002"]]]);
  assert.deepEqual(Object.keys(v.sent[0]).sort(), ["heroes", "key", "lair"]);
  // playing Aldric: Brenna's group went in
  const cues = Cues.sentCues(v, "Player one", "hero-001");
  assert.deepEqual(cues.map(c => [c.hero.name, c.lair, c.key, Cues.sentText(c)]), [["Brenna", "19 Den", "sent|" + v.sent[0].key + "|hero-002", "Brenna's group was sent to 19 Den."]]);
  assert.deepEqual(Cues.sentCues(v, "Player one", "hero-002"), [], "playing the hero who went in: nothing to say");
  assert.deepEqual(Cues.sentCues(v, "Player two", "hero-003"), [], "nobody else's group is cued");
  assert.deepEqual(Cues.sentCues({}, "Player one", null), []);
  // the other door: Aldric and Cora together. Player two has every hero in that one group: nothing extra.
  g.dm({ type: "embark", n: 9 });
  const w = g.view("Player two");
  assert.deepEqual(Cues.sentCues(w, "Player two", "hero-003"), []);
  assert.deepEqual(Cues.sentCues(w, "Player one", "hero-001").map(c => c.hero.name), ["Brenna"]);
  assert.deepEqual(Cues.sentCues(w, "Player one", "hero-002").map(c => c.hero.name), ["Aldric"]);
  // one hero walks out: the group is still in. Everyone back in the hall: no cues left.
  g.dm({ type: "room", id: "hero-003", url: "/hall" });
  assert.equal(g.view("Player one").sent.length, 2);
  g.dm({ type: "map", url: "/hall" });
  assert.deepEqual(g.view("Player one").sent, []);
  // a lair group opened by hand, without the Devil's Die, is cued the same way; the next round clears it
  g.dm({ type: "campaign", round: 1 });
  g.dm({ type: "lairGroupOpen", map: "/lair", monster: "Creature", members: ["hero-002"], manual: true });
  assert.deepEqual(g.view("Player one").sent.map(x => [x.lair, x.heroes]), [["16 Lair", ["hero-002"]]]);
  g.dm({ type: "campaign", round: 2 });
  assert.deepEqual(g.view("Player one").sent, []);
  // a deleted hero leaves its group
  g.dm({ type: "lairGroupOpen", map: "/den", monster: "Beast", members: ["hero-001", "hero-003"], manual: true });
  g.dm({ type: "sheetDelete", id: "hero-003" });
  assert.deepEqual(g.view("Player one").sent.map(x => x.heroes), [["hero-001"]]);
});

// ---------- D: initiative ----------
// Aldric (DEX 14, +2), Brenna (DEX 8, -1) and the wolf in the lair with a shown and a hidden monster
function fight(g) {
  g.party();
  g.dm({ type: "room", id: "hero-001", url: "/lair" }); g.dm({ type: "room", id: "hero-002", url: "/lair" });
  g.monster("/lair", { name: "Creature 1" }); g.monster("/lair", { name: "Creature 2", hidden: true });
  return { order: () => g.state.init["/lair"].order, it: () => g.state.init["/lair"] };
}
test("the DM asks for initiative: everyone but the heroes is rolled, each hero waits for its player's own roll", () => {
  const g = game(), f = fight(g);
  assert.equal(Cues.initMod(g.sheet("hero-001")), 2);
  assert.deepEqual([{ abil: { dex: 8 } }, { abil: { dex: 20 } }, {}, null].map(Cues.initMod), [-1, 5, 0, 0]);
  assert.match(between("function tokenInitMod(", "function initEntry("), /require\("\.\/client\/hero-cues\.js"\)\.initMod\(sh\)/, "the server uses the same one function");
  assert.throws(() => g.player("Player one", { type: "initAsk", map: "/lair" }), /Only the DM can do that/); // a player is refused
  assert.equal(g.state.init["/lair"], undefined, "only the DM opens it");
  g.dice.next.push(12, 5, 17); // the wolf, Creature 1, Creature 2 in token order
  g.dm({ type: "initAsk", map: "/lair" });
  assert.equal(f.it().waiting, true);
  assert.deepEqual(plain(f.order().map(o => [o.name, o.value, !!o.pending])), [["Creature 2", 19, false], ["Wolf", 12, false], ["Creature 1", 7, false], ["Aldric", null, true], ["Brenna", null, true]]);
  assert.ok(g.texts().includes("Roll initiative! Waiting for: Aldric, Brenna."));
  assert.equal(plain(g.state.fought)["/lair"], true);
  // what a player sees: heroes waiting, a shown monster without its value; the hidden one is not in the list at all
  const seen = g.view("Player one").init["/lair"];
  assert.equal(seen.waiting, true);
  assert.deepEqual(seen.order.map(o => [o.name, o.value, o.pending, o.hidden]), [["Wolf", 12, undefined, undefined], ["Creature 1", undefined, undefined, undefined], ["Aldric", undefined, true, undefined], ["Brenna", undefined, true, undefined]]);
  assert.equal(JSON.stringify(seen).includes("Creature 2"), false);
  assert.deepEqual(["hero-001", "hero-002", "hero-003"].map(id => Cues.initNeed(g.view("Player one"), g.sheet(id)).need), ["ask", "ask", "none"]);
  // nobody has a turn while rolls are awaited: no Next, no Previous, no End my turn, no turn cue
  const turn = f.it().turn;
  g.dm({ type: "initNext", map: "/lair" }); g.dm({ type: "initPrev", map: "/lair" }); g.player("Player one", { type: "initDone", map: "/lair", sheetId: "hero-001" });
  assert.deepEqual([f.it().turn, f.it().round, f.it().waiting], [turn, 1, true]);
  assert.deepEqual(Cues.turns(g.view("Player one")), []);
  // Player one rolls for Brenna: d20 8, -1
  g.dice.next.push(8);
  g.player("Player one", { type: "initMine", sheetId: "hero-002" });
  const b = f.order().find(o => o.name === "Brenna");
  assert.deepEqual([b.value, b.die, b.pending, f.it().waiting], [7, 8, undefined, true]);
  const rolled = g.state.chat.at(-1);
  assert.deepEqual([rolled.who, rolled.label, rolled.roll.total, rolled.roll.expr], ["Player one", "Brenna: Initiative", 7, "1d20-1"]);
  assert.deepEqual(Cues.initNeed(g.view("Player one"), g.sheet("hero-002")), { need: "rolled", map: "/lair", value: 7 });
  // a second tap changes nothing
  g.dice.next.push(20);
  g.player("Player one", { type: "initMine", sheetId: "hero-002" });
  assert.equal(b.value, 7); g.dice.next.length = 0;
  // an NPC, a hero with no token in a fight and an unknown sheet roll nothing
  for (const sheetId of ["pet-0001", "hero-003", "nobody"]) g.player("Player two", { type: "initMine", sheetId });
  assert.equal(f.order().length, 5);
  // the last roll comes in: sorted, the fight begins with the first in the order
  g.dice.next.push(15);
  g.player("Player one", { type: "initMine", sheetId: "hero-001" });
  assert.equal(f.it().waiting, undefined);
  assert.deepEqual(f.order().map(o => [o.name, o.value]), [["Creature 2", 19], ["Aldric", 17], ["Wolf", 12], ["Creature 1", 7], ["Brenna", 7]], "a tie goes to the higher modifier");
  assert.deepEqual([f.it().turn, f.it().round], [0, 1]);
  assert.equal(g.texts().at(-1), "Everyone has rolled initiative. The fight begins!");
  // monster values never reach a player, before or after
  // (the hidden Creature 2 is first in the order and is up: it is not in the players' list, which says only that a hidden enemy acts)
  assert.deepEqual(g.view("Player one").init["/lair"].order.map(o => o.value), [17, 12, undefined, 7]);
  assert.deepEqual([g.view("Player one").init["/lair"].turn, g.view("Player one").init["/lair"].hiddenTurn], [-1, true]);
  assert.equal(JSON.stringify(g.view("Player one").init).includes("Creature 2"), false);
});

test("the DM can roll for whoever is missing, type a value for them, or roll for everyone as before", () => {
  const g = game(), f = fight(g);
  g.dm({ type: "initAsk", map: "/lair" });
  assert.throws(() => g.player("Player one", { type: "initFill", map: "/lair" }), /Only the DM can do that/); // a player is refused
  assert.equal(f.it().waiting, true, "not a player's button");
  // a typed value answers for a waiting hero
  g.dm({ type: "initSet", map: "/lair", id: f.order().find(o => o.name === "Aldric").id, value: 21 });
  assert.deepEqual([f.order()[0].name, f.order()[0].value, f.order()[0].pending, f.it().waiting], ["Aldric", 21, undefined, true]);
  // one click for the rest
  g.dice.next.push(4);
  g.dm({ type: "initFill", map: "/lair" });
  assert.deepEqual([f.it().waiting, f.order().some(o => o.pending), f.order().find(o => o.name === "Brenna").value], [undefined, false, 3]);
  assert.ok(g.texts().includes("Initiative: Brenna 3 (d20 4-1)"));
  // taking the last waiting hero out of the order also starts the fight
  g.dm({ type: "initAsk", map: "/lair" });
  g.dm({ type: "initFill", map: "/lair" }); g.dm({ type: "initAsk", map: "/lair" });
  for (const o of f.order().filter(o => o.pending)) g.dm({ type: "initRemove", map: "/lair", id: o.id });
  assert.deepEqual([f.it().waiting, f.order().length, f.it().turn], [undefined, 3, 0]);
  // "Roll initiative for everyone here" is unchanged: nobody waits
  g.dm({ type: "initRoll", map: "/lair" });
  assert.deepEqual([f.it().waiting, f.order().length, f.order().some(o => o.pending || o.value === null)], [undefined, 5, false]);
  // a hero whose token arrives during a fight joins with its player's roll, and the turn stays where it was
  g.dm({ type: "initNext", map: "/lair" });
  const up = f.order()[f.it().turn].id;
  g.dm({ type: "room", id: "hero-003", url: "/lair" });
  assert.equal(Cues.initNeed(g.view("Player two"), g.sheet("hero-003")).need, "join");
  g.dice.next.push(20);
  g.player("Player two", { type: "initMine", sheetId: "hero-003" });
  assert.deepEqual([f.order()[0].name, f.order()[0].value, f.order().length, f.order()[f.it().turn].id], ["Cora", 20, 6, up]);
  // with no hero to wait for, asking is simply rolling
  g.dm({ type: "initEnd", map: "/lair" });
  g.monster("/den");
  g.dm({ type: "initAsk", map: "/den" });
  assert.deepEqual([g.state.init["/den"].waiting, g.state.init["/den"].order.length], [undefined, 1]);
  assert.deepEqual(Cues.initNeed(g.view("Player one"), g.sheet("hero-001")), { need: "none" });
});

test("End my turn: only while that hero is up, and then exactly like the DM's Next; the DM keeps every control", () => {
  const g = game(), f = fight(g);
  g.dm({ type: "initAsk", map: "/lair" });
  g.dice.next.push(19, 3);
  g.dm({ type: "initFill", map: "/lair" }); // Aldric 21, Brenna 2; the others 12
  assert.deepEqual(f.order().map(o => o.name), ["Aldric", "Creature 1", "Creature 2", "Wolf", "Brenna"]);
  const at = () => [f.order()[f.it().turn].name, f.it().round];
  // not for a hero who is not up, not for the wrong room, not for somebody's companion
  g.player("Player one", { type: "initDone", map: "/lair", sheetId: "hero-002" });
  g.player("Player one", { type: "initDone", map: "/den", sheetId: "hero-001" });
  g.player("Player one", { type: "initDone", map: "/lair", sheetId: "pet-0001" });
  assert.deepEqual(at(), ["Aldric", 1]);
  g.player("Player one", { type: "initDone", map: "/lair", sheetId: "hero-001" });
  assert.deepEqual(at(), ["Creature 1", 1]);
  // a second tap does not skip the monster, and nobody ends a monster's or a companion's turn
  g.player("Player one", { type: "initDone", map: "/lair", sheetId: "hero-001" });
  assert.deepEqual(at(), ["Creature 1", 1]);
  g.dm({ type: "initNext", map: "/lair" }); g.dm({ type: "initNext", map: "/lair" });
  g.player("Player one", { type: "initDone", map: "/lair", sheetId: "pet-0001" });
  assert.deepEqual(at(), ["Wolf", 1]);
  g.dm({ type: "initNext", map: "/lair" });
  // the last in the order: the round goes up, as with Next
  g.player("Player one", { type: "initDone", map: "/lair", sheetId: "hero-002" });
  assert.deepEqual(at(), ["Aldric", 2]);
  // the DM's previous, set and remove still work
  g.dm({ type: "initPrev", map: "/lair" });
  assert.deepEqual(at(), ["Brenna", 1]);
  g.dm({ type: "initSet", map: "/lair", id: f.order()[4].id, value: 30 });
  assert.deepEqual([f.order()[0].name, ...at()], ["Brenna", "Brenna", 1]);
  g.dm({ type: "initRemove", map: "/lair", id: f.order()[0].id });
  assert.equal(f.order().length, 4);
  g.dm({ type: "initEnd", map: "/lair" });
  assert.equal(g.state.init["/lair"], undefined);
});

// the initiative strip above the map, drawn by the browser's own code
function strip(state, { dm = false, who = "Player one", playing = null } = {}) {
  const source = read("client/initiative.js"), bar = { innerHTML: "", hidden: true, handlers: {}, getBoundingClientRect: () => ({ bottom: 0 }), contains: () => false,
    querySelector: () => ({ querySelector: () => null, getBoundingClientRect: () => ({}) }), addEventListener(type, fn) { this.handlers[type] = fn; } };
  const style = { setProperty() {}, removeProperty() {} }, sent = [], els = { "#initBar": bar };
  const other = () => ({ style, clientTop: 0, getBoundingClientRect: () => ({ top: 0 }), addEventListener() {} });
  const ctx = vm.createContext({ $: sel => els[sel] || (els[sel] = other()), state, viewMap: () => "/lair", isDM: () => dm, esc, HeroCues: Cues,
    me: { name: who }, playing: () => state.sheets.find(s => s.id === playing) || null, screenName: () => who, mySheet: sh => !!sh && sh.id === playing, send: a => sent.push(plain(a)), confirm: () => true, alertLog() {},
    document: { activeElement: null, documentElement: { style, setAttribute() {}, removeAttribute() {} } }, window: { addEventListener() {} } });
  vm.runInContext(source, ctx);
  vm.runInContext("renderInit()", ctx);
  return { html: bar.innerHTML, sent, click: data => bar.handlers.click({ target: { dataset: data, closest: () => null } }), ask: () => vm.runInContext('$("#initAsk").onclick()', ctx) };
}
test("the initiative strip: waiting heroes, the DM's one click for the missing, a player's End my turn", () => {
  const g = game(), f = fight(g);
  g.dm({ type: "initAsk", map: "/lair" });
  const waitingDm = strip(g.view("DM", true), { dm: true });
  assert.match(waitingDm.html, /<span class="rnd">Waiting for initiative rolls<\/span><span class="ctl"><button data-a="initFill"/);
  assert.equal(waitingDm.html.includes('data-a="initNext"'), false);
  assert.equal(waitingDm.html.includes('class="ini now'), false, "nobody is up yet");
  assert.equal((waitingDm.html.match(/value="" placeholder="…"/g) || []).length, 2);
  waitingDm.click({ a: "initFill" });
  assert.deepEqual(waitingDm.sent, [{ type: "initFill", map: "/lair" }]);
  waitingDm.ask();
  assert.deepEqual(waitingDm.sent.at(-1), { type: "initAsk", map: "/lair" });
  const waitingPlayer = strip(g.view("Player one"), { playing: "hero-001" });
  assert.equal((waitingPlayer.html.match(/<b class="waiting">waiting<\/b>/g) || []).length, 2);
  assert.equal(/\?\?\?|Creature 2|hidden enemy/.test(waitingPlayer.html), false);
  assert.equal(/data-a=|data-end=|type="number"/.test(waitingPlayer.html), false);
  // the fight is on and Aldric is up
  g.dice.next.push(19, 3);
  g.dm({ type: "initFill", map: "/lair" });
  const mine = strip(g.view("Player one"), { playing: "hero-002" });
  assert.match(mine.html, /<span class="rnd">Round 1<\/span><span class="ctl"><button data-end="hero-001" class="next">End my turn<\/button><\/span>/, "any hero of mine, not only the one on screen");
  mine.click({ end: "hero-001" });
  assert.deepEqual(mine.sent, [{ type: "initDone", map: "/lair", sheetId: "hero-001" }]);
  assert.equal(strip(g.view("Player two"), { who: "Player two", playing: "hero-003" }).html.includes("End my turn"), false, "not somebody else's turn");
  assert.equal(strip(g.view("Player two"), { who: "Player two", playing: "hero-001" }).html.includes("End my turn"), true, "the hero picked to play counts, as everywhere");
  const dmNow = strip(g.view("DM", true), { dm: true });
  assert.ok(dmNow.html.includes('data-a="initNext"') && !dmNow.html.includes("End my turn") && !dmNow.html.includes("initFill"));
  // a monster's turn: no button
  g.dm({ type: "initNext", map: "/lair" });
  assert.equal(strip(g.view("Player one"), { playing: "hero-001" }).html.includes("End my turn"), false);
  void f;
});

// ---------- E: one convention for round numbers ----------
test("round numbers: the clock counts finished rounds, every label and announcement names the round being played", () => {
  assert.deepEqual([0, 1, 2, 9].map(Expedition.roundLabel), ["Expedition round 1 of 10", "Expedition round 2 of 10", "Expedition round 3 of 10", "Expedition round 10 of 10"]);
  assert.deepEqual([10, 11, undefined].map(Expedition.roundLabel), ["All 10 expedition rounds are played", "All 10 expedition rounds are played", "Expedition round 1 of 10"]);
  assert.deepEqual([0, 2, 10].map(Expedition.roundNow), [1, 3, 10]);
  const g = game(); g.party();
  // the die and the clock agree: with no round finished, both say round 1
  g.dm({ type: "expedition" });
  assert.match(g.texts().find(t => /Devil's Die/.test(t)), /\(expedition round 1 of 10\)/);
  assert.equal(g.state.expedition.round, Expedition.roundNow(g.state.campaign.round));
  g.dm({ type: "campaign", round: 1, announce: true });
  assert.equal(g.texts().at(-1), "🕰 The Grandfather Clock strikes. Expedition round 2 of 10.");
  g.dm({ type: "expedition" });
  assert.match(g.texts().findLast(t => /Devil's Die/.test(t)), /\(expedition round 2 of 10\)/);
  g.dm({ type: "campaign", round: 10, announce: true });
  assert.equal(g.texts().at(-1), "🕰 The Grandfather Clock strikes. All 10 expedition rounds are played.");
  g.dm({ type: "campaign", round: 0, reset: true });
  assert.equal(g.texts().at(-1), "🔒 Clock reset to 7:00 PM (expedition round 1 of 10).");
  // every place the browser shows it goes through the same label
  const app = read("client/app.js"), story = read("client/story.js"), player = read("client/player.js");
  assert.match(app, /\$\("#clock"\)\.textContent = `[^`]*\$\{Expedition\.roundLabel\(r\)\}`/);
  assert.match(story, /class="clock-now">🕰 <b>\$\{time\}<\/b> · <b>\$\{Expedition\.roundLabel\(r\)\}<\/b>/);
  assert.match(story, /"all rounds played" : "round " \+ Expedition\.roundNow\(i\) \+ " of " \+ Expedition\.ROUNDS/);
  assert.match(story, /<small>\(expedition round \$\{ex\.round\} of \$\{Expedition\.ROUNDS\}, L \$\{ex\.L\}\)<\/small>/);
  assert.match(player, /Expedition\.roundLabel\(\(state\.campaign \|\| \{\}\)\.round\)/);
  for (const [name, text] of [["app.js", app], ["story.js", story], ["server.js", server]]) assert.equal(/Round \$\{r\}\/10|<\/b>\/10|round 0\b|Expedition round \$\{c\.round\}/.test(text), false, name);
});

// ---------- F and G: the DM's expedition box ----------
function trackerPage(state, store = {}) {
  const element = () => ({ innerHTML: "", handlers: {}, options: [], contains: () => false, addEventListener(type, fn) { this.handlers[type] = fn; } });
  const els = {}, box = els["#tracker"] = element(), sent = [], answers = [];
  const ctx = vm.createContext({ $: sel => els[sel] || (els[sel] = element()), document: { activeElement: null, addEventListener() {} }, state, catalog: { monsters: [], maps: MAPS, notes: [] },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    Expedition, esc, viewMap: () => "/hall", isDM: () => true, confirm: () => true, jumpTo() {}, Promise,
    send: a => { sent.push(plain(a)); const r = Promise.resolve({ ok: answers.length ? answers.shift() : true }); return r; } });
  vm.runInContext(read("client/story.js"), ctx);
  return { box, sent, store, answers, ctx, die: () => vm.runInContext("dieBox(state.campaign || {})", ctx), run: code => vm.runInContext(code, ctx) };
}
test("a door is done for the round once its group went in and is back: nothing more to send", () => {
  const g = game(); g.party();
  g.dm({ type: "team", id: "hero-002", group: 2 });
  g.dice.d20.push(9, 4);
  g.dm({ type: "expedition" });
  const door = n => g.state.expedition.dest.find(x => x.n === n), html = () => trackerPage(g.view("DM", true)).die();
  const part = (text, n) => text.split('<div class="door').find(p => p.includes(`<b>Door ${n}</b>`));
  assert.deepEqual([door(9).sent, door(9).back], [undefined, undefined]);
  assert.match(part(html(), 9), /^ "><b>Door 9<\/b>[\s\S]*data-embark="9">Send them in and go there</);
  g.dm({ type: "embark", n: 9 });
  assert.deepEqual([door(9).sent, door(9).back, door(4).sent], [true, false, undefined]);
  assert.equal(part(html(), 9).includes("data-embark"), false);
  g.dm({ type: "encounter", map: "/lair", monster: "Creature" });
  // one of the two walks out: not back yet
  g.dm({ type: "room", id: "hero-003", url: "/hall" });
  assert.deepEqual([door(9).sent, door(9).back], [true, false]);
  // "Send all heroes here" back to the start
  g.dm({ type: "map", url: "/hall" });
  assert.deepEqual([door(9).sent, door(9).back, door(9).built], [true, true, true]);
  const done = part(html(), 9);
  assert.match(done, /^ done"><b>Door 9<\/b>/);
  assert.match(done, /Done for this round: the group went in and is back\./);
  assert.match(done, /Encounter built\./);
  assert.equal(/data-embark|data-go|data-build/.test(done), false, "no second 'Send them in' for a door that is done");
  assert.match(part(html(), 4), /data-embark="4">Send them in and go there</, "the other door is still to do");
  // heroes the DM moved in one by one count as sent too, and coming back as back
  g.dm({ type: "room", id: "hero-002", url: "/den" });
  assert.deepEqual([door(4).sent, door(4).back], [true, false]);
  g.dm({ type: "room", id: "hero-002", url: "/hall" });
  assert.deepEqual([door(4).sent, door(4).back], [true, true]);
  // sent in again: it is open again
  g.dm({ type: "embark", n: 4 });
  assert.deepEqual([door(4).sent, door(4).back], [true, false]);
  assert.deepEqual(Expedition.doorState(plain(door(4)), g.state.sheets, "/den"), { ids: ["hero-002"], inside: true, here: true, back: false, sent: true });
  assert.deepEqual(Expedition.doorState({ map: "/den", groups: [{ heroes: [] }] }, g.state.sheets, "/hall"), { ids: [], inside: false, here: false, back: false, sent: false });
  // a new roll starts with clean doors
  g.dm({ type: "campaign", round: 1 });
  g.dm({ type: "expedition" });
  assert.equal(g.state.expedition.dest.some(x => x.sent || x.back), false);
});

test("Who goes together: each hero with its player, companions listed under their hero and never selectable", () => {
  const g = game(); g.party();
  g.dm({ type: "team", id: "hero-002", group: 3 });
  const v = g.view("DM", true);
  assert.deepEqual(Expedition.teamRows(v.sheets, v.teams).map(r => [r.name, r.owner, r.group, r.companions]),
    [["Aldric", "Player one", 1, ["Wolf"]], ["Brenna", "Player one", 3, []], ["Cora", "Player two", 1, []]]);
  assert.equal(Expedition.groupCount(v.sheets, v.teams), 2);
  const p = trackerPage(v), html = p.die();
  assert.match(html, /<label class="team"><span>Aldric <small class="team-owner">Player one<\/small><\/span><select data-team="hero-001">/);
  assert.match(html, /<\/select><\/label><div class="team-comp">↳ Wolf <small>companion, goes with Aldric<\/small><\/div><label class="team"><span>Brenna/);
  assert.match(html, /<select data-team="hero-002">[^]*?<option value="3" selected>Group 3<\/option>/);
  assert.equal(html.includes('data-team="pet-0001"'), false);
  assert.equal((html.match(/data-team=/g) || []).length, 3);
  assert.match(html, /Roll the Devil's Die \(2 groups\)/);
  // changing a number is an action to the server, not a note in the browser
  p.box.handlers.change({ target: { dataset: { team: "hero-003" }, value: "4", blur() {} } });
  assert.deepEqual(p.sent, [{ type: "team", id: "hero-003", group: 4 }]);
  assert.deepEqual(p.store, {});
  // the roll sends no teams of its own: the stored numbers decide
  p.box.handlers.click({ target: { dataset: { a: "dieRoll" } } });
  assert.deepEqual(p.sent.at(-1), { type: "expedition" });
  assert.equal(read("client/story.js").includes('localStorage.setItem("dvtt-teams"'), false);
});

test("the browser hands an old stored group choice to the server once and forgets it only when the server took it", async () => {
  const old = JSON.stringify({ "hero-001": 2, "hero-002": 3 });
  const p = trackerPage({ sheets: [{ id: "hero-001" }], campaign: {} }, { "dvtt-teams": old });
  p.answers.push(false); // the server did not take it
  p.run("migrateTeams()"); p.run("migrateTeams()");
  await new Promise(r => setImmediate(r));
  assert.deepEqual(p.sent, [{ type: "teamsImport", teams: { "hero-001": 2, "hero-002": 3 } }], "sent once per page");
  assert.equal(p.store["dvtt-teams"], old, "kept for the next visit");
  const q = trackerPage({ sheets: [{ id: "hero-001" }], campaign: {} }, { "dvtt-teams": old });
  q.run("migrateTeams()");
  await new Promise(r => setImmediate(r));
  assert.equal(q.sent.length, 1);
  assert.equal("dvtt-teams" in q.store, false);
  // nothing stored, or nothing usable: nothing is sent
  for (const store of [{}, { "dvtt-teams": "{}" }, { "dvtt-teams": "not json" }]) {
    const r = trackerPage({ sheets: [{ id: "hero-001" }], campaign: {} }, store);
    r.run("migrateTeams()");
    assert.deepEqual([r.sent, "dvtt-teams" in r.store], [[], false]);
  }
  // before the heroes are known it waits
  const early = trackerPage({ sheets: [], campaign: {} }, { "dvtt-teams": old });
  early.run("migrateTeams()");
  assert.deepEqual(early.sent, []);
  assert.match(read("client/story.js"), /if \(!isDM\(\)\) return;\n  migrateTeams\(\);/);
});

// ---------- H: after the fight ----------
test("After the fight: each step is marked from the game state, lair by lair, until the next round", () => {
  const g = game(); g.party();
  const af = at => Expedition.afterFight(g.view("DM", true), CATALOG, at);
  assert.equal(af("/lair"), null, "nothing was fought yet");
  g.dm({ type: "lairGroupOpen", map: "/lair", monster: "Creature", members: ["hero-001", "hero-002"], manual: true });
  assert.equal(af("/lair"), null, "an encounter that is only built is not a fight yet");
  g.dm({ type: "initAsk", map: "/lair" });
  assert.deepEqual(plain(g.view("DM", true).fought), { "/lair": true });
  let a = af("/lair");
  assert.deepEqual(a.hall, { url: "/hall", name: "00 Start" });
  assert.deepEqual([a.here.name, a.here.monster, a.here.essence, a.here.fightOver, a.here.defeated, a.here.essenceDone, a.here.back, a.ready], ["16 Lair", "Creature", "Essence of Fear", false, 0, false, false, false]);
  assert.deepEqual([a.here.heroes.map(h => h.name), a.waiting], [["Aldric", "Brenna"], ["16 Lair"]]);
  // step 1: the monsters fall, the fight is ended
  for (const t of g.state.tokens.filter(t => t.kind === "monster")) g.dm({ type: "update", id: t.id, hp: 0 });
  assert.deepEqual([af("/lair").here.fightOver, af("/lair").here.defeated], [false, 2]);
  g.dm({ type: "initEnd", map: "/lair", removeDefeated: true });
  assert.deepEqual([af("/lair").here.fightOver, af("/lair").here.defeated, af("/lair").ready], [true, 0, false]);
  // step 2: the Essence is ticked in the campaign tracker
  g.dm({ type: "campaign", essences: ["Essence of Fear"] });
  assert.equal(af("/lair").here.essenceDone, true);
  // step 3: the existing move, for exactly the heroes in this lair
  for (const h of af("/lair").here.heroes) g.dm({ type: "room", id: h.id, url: a.hall.url });
  a = af("/lair");
  assert.deepEqual([a.here.back, a.here.heroes, a.waiting, a.ready], [true, [], [], true]);
  assert.equal(g.sheet("hero-003").room, "/hall", "nobody else was moved");
  // seen from the hall: one line per lair fought in, and the same step 4
  const hall = af("/hall");
  assert.deepEqual([hall.here, hall.lairs.map(l => [l.name, l.fightOver, l.back, l.essenceDone]), hall.ready], [null, [["16 Lair", true, true, true]], true]);
  // another group is still out: the clock waits
  g.dm({ type: "lairGroupOpen", map: "/den", monster: "Beast", members: ["hero-003"], manual: true });
  assert.deepEqual([af("/hall").ready, af("/hall").waiting, af("/hall").lairs.length], [false, ["19 Den"], 1]);
  g.dm({ type: "initRoll", map: "/den" });
  assert.deepEqual(af("/hall").lairs.map(l => [l.name, l.fightOver, l.back]), [["16 Lair", true, true], ["19 Den", false, false]]);
  g.dm({ type: "room", id: "hero-003", url: "/hall" });
  assert.deepEqual([af("/hall").ready, af("/hall").waiting], [false, ["19 Den"]], "its fight is still running");
  g.dm({ type: "initEnd", map: "/den" });
  assert.equal(af("/hall").ready, true);
  // step 4: the clock strikes and the checklist is put away
  g.dm({ type: "campaign", round: 1, announce: true });
  assert.deepEqual([plain(g.view("DM", true).fought), af("/hall"), af("/lair")], [{}, null, null]);
  // a door of this round's Devil's Die whose group has not been in yet also keeps the clock waiting
  g.dm({ type: "team", id: "hero-002", group: 2 });
  g.dice.d20.push(9, 4);
  g.dm({ type: "expedition" });
  g.dm({ type: "embark", n: 9 }); g.dm({ type: "encounter", map: "/lair", monster: "Creature" }); g.dm({ type: "initRoll", map: "/lair" });
  g.dm({ type: "initEnd", map: "/lair" }); g.dm({ type: "map", url: "/hall" });
  assert.deepEqual([af("/hall").ready, af("/hall").waiting], [false, ["19 Den (not done yet)"]]);
  g.dm({ type: "embark", n: 4 });
  assert.deepEqual(af("/hall").waiting, ["19 Den"]);
  g.dm({ type: "map", url: "/hall" });
  assert.deepEqual([af("/hall").ready, af("/hall").waiting], [true, []]);
  // the last round has no next one
  g.dm({ type: "campaign", round: 10 });
  g.dm({ type: "lairGroupOpen", map: "/lair", monster: "Creature", members: ["hero-001"], manual: true });
  g.dm({ type: "initRoll", map: "/lair" }); g.dm({ type: "initEnd", map: "/lair" }); g.dm({ type: "map", url: "/hall" });
  assert.deepEqual([af("/hall").ready, af("/hall").waiting], [false, []]);
  // the page: the checklist replaces the old "After battle" paragraph and uses the existing controls
  const html = read("client/index.html"), guide = read("client/lair-combat-guide.js");
  assert.ok(html.includes('<div id="afterFight"></div>') && !html.includes("After battle"));
  assert.match(guide, /send\(endCombatAction\(viewMap\(\)\)\)/);
  assert.match(guide, /for\(const h of af\.here\.heroes\)send\(\{type:"room",id:h\.id,url:af\.hall\.url\}\)/);
  assert.match(guide, /send\(\{type:"campaign",round:\(\(state\.campaign\|\|\{\}\)\.round\|\|0\)\+1,announce:true\}\)/);
  assert.match(guide, /\$\("#roomCheckUse"\)\.onclick\(\)/);
  assert.equal(/DC \d|Wisdom|Dexterity save/.test(guide.slice(guide.indexOf("// ----- after the fight"))), false, "no bottling rule is written into the app");
});

// the checklist as the DM's page draws it
test("the After the fight checklist is drawn with done and to-do marks and short buttons", () => {
  const box = { innerHTML: "", handlers: {}, addEventListener(type, fn) { this.handlers[type] = fn; } }, sent = [], jumps = [];
  const other = () => ({ hidden: false, checked: true, textContent: "", title: "", disabled: false, style: {}, onchange() {}, onclick() {}, open: false, scrollIntoView() {} });
  const els = {}, state = { sheets: [], tokens: [], init: {}, fought: {}, campaign: { round: 0, essences: [] } };
  const ctx = vm.createContext({ $: sel => (sel === "#afterFight" ? box : els[sel] || (els[sel] = other())), state, catalog: CATALOG, Expedition, esc, isDM: () => true,
    viewMap: () => ctx.at, at: "/lair", send: a => { sent.push(plain(a)); return Promise.resolve({ ok: true }); }, jumpTo: url => jumps.push(url), confirm: () => true,
    endCombatAction: map => ({ type: "initEnd", map }), roomCheckRows: () => [{ label: "Force the door" }, { label: "Bottle the Essence" }] });
  vm.runInContext(read("client/lair-combat-guide.js"), ctx);
  const draw = () => { vm.runInContext("renderLairCombatGuide()", ctx); return box.innerHTML; };
  assert.match(draw(), /After the fight a short checklist appears here/);
  const hero = { id: "hero-001", name: "Aldric", room: "/lair" };
  Object.assign(state, { sheets: [hero], fought: { "/lair": true }, init: { "/lair": { round: 2, turn: 0, order: [{ id: "i", name: "Aldric" }] } },
    tokens: [{ id: "m", map: "/lair", kind: "monster", hp: 0, hpMax: 5 }] });
  let html = draw();
  assert.match(html, /<h4>After the fight<\/h4><div class="af-step"><span class="af-mark ">○ to do<\/span> <b>1\. End the fight<\/b><br><button class="mini" data-af="end">End the fight<\/button> <button class="mini" data-af="clear">Remove defeated \(1\)<\/button>/);
  assert.match(html, /○ to do<\/span> <b>2\. The Essence appears<\/b>[^]*data-af="bottle"[^]*<input type="checkbox" data-af-ess="Essence of Fear" > Essence of Fear is bottled/);
  assert.match(html, /○ to do<\/span> <b>3\. Send the group back to 00 Start<\/b><br><button class="mini enc" data-af="back">Send back: Aldric<\/button>/);
  assert.match(html, /○ not yet<\/span> <b>4\. All groups back: next round<\/b><br><small>Still busy: 16 Lair\.<\/small>/);
  const click = data => box.handlers.click({ target: { dataset: data } });
  click({ af: "end" }); click({ af: "back" }); click({ af: "next" });
  assert.deepEqual(sent, [{ type: "initEnd", map: "/lair" }, { type: "room", id: "hero-001", url: "/hall" }], "the clock cannot be struck while a group is out");
  box.handlers.change({ target: { dataset: { afEss: "Essence of Fear" }, checked: true } });
  assert.deepEqual(sent.at(-1), { type: "campaign", essences: ["Essence of Fear"] });
  click({ af: "bottle" });
  assert.equal(els["#roomCheckPick"].value, "1", "the campaign's own Essence check is picked, whatever its rule is");
  // everything done
  hero.room = "/hall"; state.init = {}; state.tokens = []; state.campaign.essences = ["Essence of Fear"];
  html = draw();
  assert.equal((html.match(/class="af-mark ok">✓ done</g) || []).length, 3);
  assert.match(html, /● ready<\/span> <b>4\. All groups back: next round<\/b><br><button class="mini enc" data-af="next">Next round \(clock strikes\)<\/button>/);
  assert.match(html, /data-af="hall">Go to 00 Start</);
  click({ af: "next" }); click({ af: "hall" });
  assert.deepEqual([sent.at(-1), jumps], [{ type: "campaign", round: 1, announce: true }, ["/hall"]]);
  // from the hall
  ctx.at = "/hall";
  html = draw();
  assert.match(html, /<b>16 Lair<\/b> <button class="mini" data-af-go="\/lair">Go there<\/button><br><small>Fight: over · Group: back<\/small>/);
  assert.match(html, /<b>All groups back: next round<\/b>/);
  assert.equal(els["#lcSetup"].hidden, true, "no 'before combat' steps in a room that is not a lair");
});

// ---------- hidden monsters in the players' tracker ----------
// Brenna in the den and Cora in the lair, each with one shown monster and some hidden ones. Initiative, highest first:
// hidden A, the hero, the shown monster, then the other hidden ones.
function hiddenFight(g, map, heroId, hidden) {
  g.dm({ type: "room", id: heroId, url: map });
  g.monster(map, { name: "Shown" });
  for (let i = 0; i < hidden; i++) g.monster(map, { name: "Lurker " + (i + 1), hidden: true });
  g.dice.next.push(18, 12, 20, ...[8, 6, 4].slice(0, hidden - 1)); // the hero, Shown, Lurker 1, the other Lurkers
  g.dm({ type: "initRoll", map });
  return { it: () => g.state.init[map], seen: who => g.view(who).init[map], cur: () => g.state.init[map].order[g.state.init[map].turn] };
}
const trackerShape = it => ({ keys: Object.keys(it).sort(), round: it.round, turn: it.turn, entries: it.order.map(o => [Object.keys(o).sort(), !!o.hero, o.value === undefined]) });
test("players are not told how many hidden monsters are in a fight: two fights with 1 and 4 hidden look the same", () => {
  const g = game(); g.party();
  const one = hiddenFight(g, "/den", "hero-002", 1), four = hiddenFight(g, "/lair", "hero-003", 4);
  assert.deepEqual([one.it().order.length, four.it().order.length], [3, 6]);
  g.dm({ type: "initNext", map: "/lair" }); g.dm({ type: "initNext", map: "/den" }); // past the first hidden one: the heroes are up
  assert.deepEqual([one.cur().name, four.cur().name], ["Brenna", "Cora"]);
  const a = one.seen("Player one"), b = four.seen("Player one");
  assert.deepEqual(trackerShape(a), trackerShape(b));
  assert.deepEqual(trackerShape(a), { keys: ["order", "round", "turn"], round: 1, turn: 0, entries: [[["hero", "id", "name", "tokenId", "value"], true, false], [["hero", "id", "name", "tokenId"], false, true]] });
  assert.deepEqual([a.order.map(o => o.name), b.order.map(o => o.name)], [["Brenna", "Shown"], ["Cora", "Shown"]]);
  // nothing of a hidden entry or its token reaches a player: no name, no entry id, no token id, no "???"
  const sent = JSON.stringify(g.view("Player one"));
  for (const o of [...one.it().order, ...four.it().order].filter(o => o.hidden)) assert.equal(sent.includes(o.id) || sent.includes(o.tokenId), false, o.name);
  assert.equal(/Lurker|\?\?\?|hiddenTurn/.test(sent), false);
  // the DM's view is the tracker itself
  assert.deepEqual(g.view("DM", true).init, plain(g.state.init));
});

test("a hidden enemy's turn is one marker with no id, name or place; it shows only during that turn", () => {
  const g = game(); g.party();
  const f = hiddenFight(g, "/lair", "hero-003", 4);
  const hiddenViews = [];
  for (let step = 0; step < 13; step++) { // two rounds and one turn more
    const cur = f.cur(), seen = f.seen("Player two"), html = strip(g.view("Player two"), { who: "Player two", playing: "hero-003" }).html;
    assert.equal(seen.round, f.it().round, "the round number is the real one");
    assert.deepEqual(seen.order.map(o => o.name), ["Cora", "Shown"], "the visible order never changes");
    if (cur.hidden) {
      assert.deepEqual([seen.turn, seen.hiddenTurn], [-1, true]);
      assert.match(html, /<span class="rnd">Round \d<\/span><span class="hid-turn" title="hidden enemy">A hidden enemy acts<\/span>/);
      assert.equal(html.includes('class="ini now'), false, "nobody in the list is marked as up");
      assert.deepEqual(Cues.turns(g.view("Player two")).filter(t => t.map === "/lair"), []);
      hiddenViews.push(JSON.stringify({ ...seen, round: 0 }));
    } else {
      assert.deepEqual([seen.order[seen.turn].name, seen.hiddenTurn], [cur.name, undefined]);
      assert.equal(html.includes("hidden enemy"), false);
      assert.match(html, new RegExp('class="ini now[^>]*>\\s*<img[^>]*><span class="nm">' + cur.name + "<"));
    }
    g.dm({ type: "initNext", map: "/lair" });
  }
  assert.equal(hiddenViews.length, 9);
  assert.equal(new Set(hiddenViews).size, 1, "which hidden enemy acts, and where it stands, cannot be told apart");
  // the DM's strip is as before: every entry, the hidden ones marked
  const dmHtml = strip(g.view("DM", true), { dm: true }).html;
  assert.equal((dmHtml.match(/class="ini [^"]*hid/g) || []).length, 4);
  assert.equal(dmHtml.includes("hidden enemy"), false);
});

test("a revealed monster appears in the players' order at its real place; hiding it again takes it out", () => {
  const g = game(); g.party();
  const f = hiddenFight(g, "/lair", "hero-003", 4), names = () => f.seen("Player two").order.map(o => o.name);
  const token = name => g.state.tokens.find(t => t.name === name);
  g.dm({ type: "update", id: token("Lurker 1").id, hidden: false });
  assert.deepEqual(names(), ["Lurker 1", "Cora", "Shown"]);
  assert.deepEqual([f.seen("Player two").turn, f.seen("Player two").hiddenTurn], [0, undefined], "it is up, and now everybody sees that");
  g.dm({ type: "update", id: token("Lurker 3").id, hidden: false });
  assert.deepEqual(names(), ["Lurker 1", "Cora", "Shown", "Lurker 3"]);
  assert.equal(f.seen("Player two").order[3].value, undefined, "a monster's value stays the DM's");
  g.dm({ type: "update", id: token("Lurker 1").id, hidden: true });
  assert.deepEqual([names(), f.seen("Player two").turn, f.seen("Player two").hiddenTurn], [["Cora", "Shown", "Lurker 3"], -1, true]);
});

test("turn cues and End my turn work for a hero whose turn comes between hidden ones", () => {
  const g = game(); g.party();
  const f = hiddenFight(g, "/lair", "hero-003", 4);
  // Lurker 1 (hidden) is up: no cue, no button, and the hero cannot end somebody else's turn
  assert.deepEqual(Cues.turnCues(g.view("Player two"), "Player two", "hero-003"), []);
  assert.equal(strip(g.view("Player two"), { who: "Player two", playing: "hero-003" }).html.includes("End my turn"), false);
  g.player("Player two", { type: "initDone", map: "/lair", sheetId: "hero-003" });
  assert.equal(f.cur().name, "Lurker 1");
  g.dm({ type: "initNext", map: "/lair" });
  // Cora is up, straight after a hidden one
  const cue = Cues.turnCues(g.view("Player two"), "Player two", "hero-003");
  assert.deepEqual(cue.map(c => [c.hero.name, c.map, c.round]), [["Cora", "/lair", 1]]);
  const mine = strip(g.view("Player two"), { who: "Player two", playing: "hero-003" });
  assert.match(mine.html, /<button data-end="hero-003" class="next">End my turn<\/button>/);
  mine.click({ end: "hero-003" });
  assert.deepEqual(mine.sent, [{ type: "initDone", map: "/lair", sheetId: "hero-003" }]);
  g.player("Player two", { type: "initDone", map: "/lair", sheetId: "hero-003" });
  assert.equal(f.cur().name, "Shown");
  // through the hidden ones at the end of the round and the one at the start of the next: Cora again, with a new cue
  for (let i = 0; i < 5; i++) g.dm({ type: "initNext", map: "/lair" });
  assert.deepEqual([f.cur().name, f.it().round], ["Cora", 2]);
  const again = Cues.turnCues(g.view("Player two"), "Player two", "hero-003");
  assert.equal(again.length, 1);
  assert.notEqual(again[0].key, cue[0].key, "a dismissed banner comes back for the new turn");
  assert.deepEqual(Cues.initNeed(g.view("Player two"), g.sheet("hero-003")).need, "rolled");
});
