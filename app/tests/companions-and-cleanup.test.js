// Run from repository root: node --test app/tests/companions-and-cleanup.test.js
// A companion travels with its hero through every action that changes a hero's room, without ever counting as party.
// Monsters left behind are cleared conservatively. Chat lines name the hero and the room, announce a revealed monster's fall
// and tell a player what the DM's damage or healing did. Checked against the server's own code, run against a small game.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const server = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8").replace(/\r/g, "");
const plain = v => JSON.parse(JSON.stringify(v));
const between = (from, to) => server.slice(server.indexOf(from), server.indexOf(to, server.indexOf(from)));
const appRequire = p => require(path.resolve(__dirname, "..", p));
const MAPS = [{ url: "/hall", name: "00 Start", cols: 20, width: 1000, height: 1000 },
  { url: "/lair", name: "16 Lair", note: "/content/Lairs/16%20Lair.md", cols: 20, width: 1000, height: 1000 },
  { url: "/den", name: "19 Den", note: "/content/Lairs/19%20Den.md", cols: 20, width: 1000, height: 1000 }];
const MONSTER = { name: "Creature", lair: "/content/Lairs/16%20Lair.md" };

function game() {
  const state = { map: "/hall", sheets: [], tokens: [], init: {}, visits: {}, grid: {}, groups: [], campaign: { round: 0 }, expedition: null, chat: [],
    encounterRolls: [], monsterCombatRolls: [], progress: {} };
  const said = [];
  const source = [between("const num =", "const CONDS ="), between("function putSheetToken(", "let saveTimer"),
    between("const isMonster =", "function send("), between("function tokenInitMod(", "// ---------- actions ----------"),
    between("function act(a)", "// ---------- http ----------")].join("\n");
  const { act, viewFor } = vm.runInNewContext(source + "\n({ act, viewFor })", {
    state, crypto, require: appRequire, save() {}, broadcastState() {}, broadcast() {}, chat: e => said.push(e),
    fs: { writeFileSync() {} }, path, DATA: "/test", GAME_DIR: "/test", CONDS: ["bloodied", "prone"],
    catalog: () => ({ maps: MAPS, monsters: [MONSTER], doors: [{ n: 1, lair: "16 Lair", monster: "Creature", map: "/lair" }] }), roomScenes: () => ({}),
    validMap: url => MAPS.some(m => m.url === url),
    heroUrl: sh => sh.token || "/letter/" + sh.name[0] + ".svg",
    d: () => 1, profileOf: () => ({}), lairTwists: () => [],
    Scaling: { build: () => ({ hp: 10, ac: 12, atk: 2, attacks: 1, dmg: "1d6", dc: 10 }) },
  });
  const dm = a => act({ ...a, role: "dm", who: "DM" });
  const player = (who, a) => act({ ...a, role: "player", who });
  const sheet = id => state.sheets.find(s => s.id === id);
  const token = id => state.tokens.find(t => t.sheetId === id);
  const texts = () => said.map(e => e.text);
  // a party: one hero with a companion whose token the DM has placed, and a second hero
  const party = () => {
    dm({ type: "sheet", sheet: build("hero-001", { name: "Aldric" }), owner: "Player one" });
    dm({ type: "sheet", sheet: build("hero-002", { name: "Brenna" }), owner: "Player two" });
    dm({ type: "sheet", sheet: build("pet-0001", { name: "Wolf", role: "npc", companionOf: "hero-001", level: 9 }) });
    dm({ type: "add", map: "/hall", url: "", name: "Wolf", kind: "npc", sheetId: "pet-0001", x: 0.9, y: 0.9 });
  };
  // a campaign monster token, as the monster list places it
  const monster = (map, extra) => { const t = { id: crypto.randomUUID(), name: "Creature", kind: "monster", map, x: 0.2, y: 0.2, size: 1, hidden: false, hp: 10, hpMax: 10, conds: [], ...extra }; state.tokens.push(t); return t; };
  return { state, said, texts, dm, player, sheet, token, party, monster, viewFor };
}
const build = (id, extra) => ({ id, name: id, level: 3, hp: 20, hpMax: 20, ...extra });
// one grid square of a 20-column square map
const SQ = 1 / 20;
function besideHero(g, map) {
  const h = g.token("hero-001"), c = g.token("pet-0001");
  assert.equal(g.sheet("pet-0001").room, map, "the companion's sheet is in the hero's room");
  assert.equal(c.map, map, "the companion's token is on the hero's map");
  assert.ok(Math.abs(c.x - h.x) <= SQ * 1.01 && Math.abs(c.y - h.y) <= SQ * 1.01, "the companion stands next to its hero");
  for (const o of g.state.tokens) if (o !== c && o.map === map) assert.ok(Math.abs(o.x - c.x) > SQ * 0.9 || Math.abs(o.y - c.y) > SQ * 0.9, "on a square of its own");
  assert.deepEqual([c.kind, c.sheetId], ["npc", "pet-0001"], "it is still the companion's own token");
}

test("a companion follows its hero when the whole party is moved and when the hero is sent to a room", () => {
  const g = game(); g.party();
  g.dm({ type: "map", url: "/lair" });
  besideHero(g, "/lair");
  g.dm({ type: "room", id: "hero-001", url: "/den" });
  besideHero(g, "/den");
  assert.equal(g.sheet("hero-002").room, "/lair", "the other hero stays");
  // sending the other hero moves nobody's companion
  g.dm({ type: "room", id: "hero-002", url: "/hall" });
  besideHero(g, "/den");
});

test("a companion follows its hero through a door, into a lair group and back to the first room on a campaign reset", () => {
  const g = game(); g.party();
  g.dm({ type: "expedition", teams: [["hero-001"]] });
  g.dm({ type: "embark", n: 1 });
  assert.equal(g.sheet("hero-001").room, "/lair");
  besideHero(g, "/lair");
  // back to the hall and elsewhere, as the party did
  g.dm({ type: "map", url: "/hall" });
  besideHero(g, "/hall");
  g.state.expedition = null;
  g.dm({ type: "lairGroupOpen", map: "/lair", monster: "Creature", members: ["hero-001"], manual: true });
  assert.equal(g.sheet("hero-001").room, "/lair");
  besideHero(g, "/lair");
  g.dm({ type: "campaignReset", heroes: "keep" });
  assert.equal(g.sheet("hero-001").room, "/hall");
  besideHero(g, "/hall");
  assert.equal(g.state.tokens.some(t => !t.sheetId), false, "the reset still takes the monsters off the map");
});

test("a companion whose token was never placed moves by sheet only; other NPC and monster sheets never move", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: build("hero-001"), owner: "Player one" });
  g.dm({ type: "sheet", sheet: build("pet-0001", { role: "npc", companionOf: "hero-001" }) });
  g.dm({ type: "sheet", sheet: build("npc-0001", { role: "npc" }) });
  g.dm({ type: "sheet", sheet: build("stray-01", { role: "npc", companionOf: "gone-0001" }) });
  g.dm({ type: "sheet", sheet: build("mon-0001", { role: "monster" }) });
  g.dm({ type: "add", map: "/hall", url: "", name: "Guide", kind: "npc", sheetId: "npc-0001", x: 0.5, y: 0.5 });
  g.dm({ type: "map", url: "/lair" });
  assert.deepEqual(g.state.sheets.map(s => s.room), ["/lair", "/lair", "/hall", "/hall", "/hall"]);
  assert.equal(g.token("pet-0001"), undefined, "no token is made for a companion the DM never placed");
  assert.equal(g.token("npc-0001").map, "/hall", "a plain NPC's token stays");
});

test("a companion never counts toward the party level or the expedition groups", () => {
  const g = game(); g.party();
  assert.equal(g.viewFor({ dm: true, name: "DM" }).campaign.partyL, 3, "the level 9 companion is not the party");
  g.dm({ type: "levelUp" });
  assert.deepEqual(g.state.sheets.map(s => s.level), [4, 4, 9]);
  g.dm({ type: "expedition", teams: [["hero-001", "pet-0001"], ["hero-002"]] });
  assert.deepEqual(plain(g.state.expedition.groups.map(x => x.heroes)), [["hero-001"], ["hero-002"]]);
  assert.equal(g.state.expedition.L, 4);
});

test("the hero's player may move the companion's token; another player may not", () => {
  const g = game(); g.party();
  const c = g.token("pet-0001"), at = () => [c.x, c.y], start = at();
  g.player("Player two", { type: "move", id: c.id, x: 0.1, y: 0.1 });
  assert.deepEqual(at(), start, "not this player's companion");
  g.player("Player one", { type: "move", id: c.id, x: 0.3, y: 0.4 });
  assert.deepEqual(at(), [0.3, 0.4]);
  g.dm({ type: "move", id: c.id, x: 0.6, y: 0.6 });
  assert.deepEqual(at(), [0.6, 0.6]);
  // a plain NPC's token and a monster stay the DM's
  const m = g.monster("/hall");
  g.player("Player one", { type: "move", id: m.id, x: 0.7, y: 0.7 });
  assert.deepEqual([m.x, m.y], [0.2, 0.2]);
  // a companion of a hero that is gone belongs to nobody
  g.dm({ type: "sheetDelete", id: "hero-001" });
  g.player("Player one", { type: "move", id: c.id, x: 0.1, y: 0.1 });
  assert.deepEqual(at(), [0.6, 0.6]);
});

test("removing defeated monsters takes only campaign monsters at 0 HP in that room", () => {
  const g = game(); g.party();
  g.dm({ type: "room", id: "hero-001", url: "/lair" });
  g.state.sheets[0].hp = 0;
  const dead = g.monster("/lair", { name: "Creature 1", hp: 0 }), boss = g.monster("/lair", { name: "Boss", kind: "villain", hp: -3 });
  const alive = g.monster("/lair", { name: "Creature 2", hp: 4 }), elsewhere = g.monster("/den", { name: "Creature 3", hp: 0 });
  const npc = g.monster("/lair", { name: "Guide", kind: "npc", hp: 0 }), noHp = g.monster("/lair", { name: "Prop", hp: undefined, hpMax: undefined });
  g.state.init["/lair"] = { round: 2, turn: 1, order: [{ id: "a", tokenId: dead.id, name: "Creature 1" }, { id: "b", tokenId: alive.id, name: "Creature 2" }] };
  const before = g.state.tokens.length;
  assert.throws(() => g.player("Player one", { type: "removeDefeated", map: "/lair" }), /Only the DM can do that/); // a player is refused
  assert.equal(g.state.tokens.length, before, "only the DM may");
  g.dm({ type: "removeDefeated", map: "/lair" });
  const left = new Set(g.state.tokens.map(t => t.id));
  assert.deepEqual([dead, boss].map(t => left.has(t.id)), [false, false]);
  assert.deepEqual([alive, elsewhere, npc, noHp].map(t => left.has(t.id)), [true, true, true, true]);
  assert.ok(g.token("hero-001") && g.token("pet-0001"), "a hero at 0 HP and a companion stay");
  assert.deepEqual(plain(g.state.init["/lair"].order.map(o => o.id)), ["b"], "the tracker loses the removed monster");
  assert.equal(g.state.init["/lair"].turn, 0, "and still points at the creature whose turn it was");
  assert.match(g.texts().at(-1), /Removed 2 defeated monsters: Creature 1, Boss\./);
  assert.equal(g.said.at(-1).secret, true);
});

test("ending a fight removes the defeated only when the DM says so", () => {
  const g = game();
  const a = g.monster("/lair", { hp: 0 });
  g.state.init["/lair"] = { round: 1, turn: 0, order: [{ id: "a", tokenId: a.id, name: "Creature" }] };
  g.dm({ type: "initEnd", map: "/lair" });
  assert.equal(g.state.init["/lair"], undefined);
  assert.equal(g.state.tokens.length, 1, "End alone leaves the tokens");
  g.state.init["/lair"] = { round: 1, turn: 0, order: [] };
  g.dm({ type: "initEnd", map: "/lair", removeDefeated: true });
  assert.equal(g.state.tokens.length, 0);
});

test("when the clock strikes, lairs the heroes have left lose their monsters and trackers; nothing else is touched", () => {
  const g = game(); g.party();
  g.dm({ type: "room", id: "hero-002", url: "/den" });
  g.state.visits = { "16 Lair": { count: 1, twists: [], open: false }, "19 Den": { count: 1, twists: [], open: true } };
  const old = [g.monster("/lair", { name: "Creature 1", hp: 0 }), g.monster("/lair", { name: "Creature 2", hp: 7, hidden: true })];
  const npc = g.monster("/lair", { name: "Guide", kind: "npc" });
  g.dm({ type: "sheet", sheet: build("mon-0001", { role: "monster", name: "Brute" }) });
  g.dm({ type: "add", map: "/lair", url: "", name: "Brute", kind: "monster", hidden: true, sheetId: "mon-0001", x: 0.5, y: 0.5 });
  const inDen = g.monster("/den", { name: "Creature 3", hp: 0 }), inHall = g.monster("/hall", { name: "Creature 4" });
  g.state.init["/lair"] = { round: 3, turn: 0, order: [{ id: "a", tokenId: old[1].id, name: "Creature 2" }] };
  g.state.init["/den"] = { round: 1, turn: 0, order: [{ id: "b", tokenId: inDen.id, name: "Creature 3" }] };
  const has = t => g.state.tokens.some(x => x.id === t.id);
  // moving the clock back clears nothing
  g.state.campaign.round = 2;
  g.dm({ type: "campaign", round: 1 });
  assert.deepEqual(old.map(has), [true, true]);
  g.dm({ type: "campaign", round: 2, announce: true });
  assert.deepEqual(old.map(has), [false, false], "the empty lair's monsters are gone, defeated or not");
  assert.equal(g.state.init["/lair"], undefined, "and its tracker");
  assert.ok(has(npc) && g.token("mon-0001"), "an NPC token and a hand-built monster's token stay");
  assert.ok(has(inDen) && g.state.init["/den"], "a lair with a hero in it is not touched");
  assert.ok(has(inHall), "a room no encounter was built in is not touched");
  assert.ok(g.token("hero-001") && g.token("hero-002") && g.token("pet-0001"));
  assert.ok(g.texts().some(t => /Monsters cleared from lairs the heroes have left: 16 Lair \(2\)\./.test(t)));
  // a hero standing in a lair whose visit is closed (token only, sheet elsewhere) still protects it
  const late = g.monster("/lair", { name: "Creature 5" });
  g.token("hero-001").map = "/lair";
  g.dm({ type: "campaign", round: 3 });
  assert.ok(has(late));
});

test("chat lines name the hero and the room", () => {
  const g = game();
  g.player("Player one", { type: "sheet", sheet: build("hero-001", { name: "Aldric" }) });
  assert.equal(g.texts().at(-1), "Player one created the hero Aldric.");
  g.dm({ type: "sheet", sheet: build("hero-002", { name: "Brenna" }), owner: "Player two" });
  assert.equal(g.texts().at(-1), "DM created the hero Brenna for Player two.");
  g.dm({ type: "sheet", sheet: build("mon-0001", { name: "Secret brute", role: "monster" }) });
  assert.doesNotMatch(g.texts().at(-1), /Secret brute/, "a hand-built monster is not named to the players");
  g.dm({ type: "map", url: "/lair" });
  assert.equal(g.texts().at(-1), "The whole party moves to Lair.", "a Devil's Die lair by its title: its number would tell the players its door");
  g.dm({ type: "room", id: "hero-001", url: "/den" });
  assert.equal(g.texts().at(-1), "Aldric is sent to 19 Den.");
});

test("a revealed monster dropping to 0 HP is announced to everyone; a hidden one is not", () => {
  const g = game();
  const shown = g.monster("/lair", { name: "Creature 1" }), hidden = g.monster("/lair", { name: "Creature 2", hidden: true });
  g.dm({ type: "update", id: shown.id, hp: 4 });
  assert.equal(g.said.length, 0, "still standing");
  g.dm({ type: "update", id: shown.id, hp: -2 });
  assert.deepEqual(plain(g.said), [{ sys: true, text: "Creature 1 falls!" }], "public: no secret, no addressee");
  g.dm({ type: "update", id: shown.id, hp: -5 });
  assert.equal(g.said.length, 1, "said once");
  g.dm({ type: "update", id: hidden.id, hp: 0 });
  assert.equal(g.said.length, 1, "nothing for a hidden monster");
  // the damage box says it too
  const other = g.monster("/lair", { name: "Creature 3" });
  g.dm({ type: "encounterHP", map: "/lair", tokenId: other.id, mode: "damage", amount: 10 });
  assert.ok(g.said.some(e => e.text === "Creature 3 falls!" && !e.secret));
  // players see that it is down, and its hit points while "Players see monster HP" is on (the lair is one the players have been in: a lair not yet revealed is not
  // named to them at all)
  g.state.discovered = { rooms: ["/lair"], creatures: [] };
  const seen = g.viewFor({ dm: false, name: "Player one" }).tokens;
  assert.deepEqual(plain(seen.map(t => [t.name, t.down === true, "hp" in plain(t)])), [["Creature 1", true, true], ["Creature 3", true, true]]);
  g.state.monsterHp = false; // the DM's switch off: no numbers
  assert.deepEqual(plain(g.viewFor({ dm: false, name: "Player one" }).tokens.map(t => [t.name, t.down === true, "hp" in plain(t)])), [["Creature 1", true, false], ["Creature 3", true, false]]);
  delete g.state.monsterHp;
});

test("a player is told, privately, what the DM's damage or healing did to their hero", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: build("hero-001", { name: "Aldric", hp: 8 }), owner: "Player one" });
  g.said.length = 0;
  g.dm({ type: "encounterHP", map: "/hall", sheetId: "hero-001", mode: "damage", amount: 6 });
  const note = g.said.find(e => e.hpNote);
  assert.deepEqual(plain(note), { sys: true, to: ["Player one"], hpNote: "damage", text: "Aldric: you take 6 damage (2 HP left)." });
  g.dm({ type: "encounterHP", map: "/hall", sheetId: "hero-001", mode: "heal", amount: 5 });
  assert.equal(g.said.filter(e => e.hpNote).at(-1).text, "Aldric: you are healed for 5 (7 HP now).");
  // a monster's attack the DM confirms
  g.state.monsterCombatRolls.push({ id: "roll-1", status: "pending", sheetId: "hero-001", map: "/hall", monster: "Creature" });
  g.dm({ type: "monsterCombatResolve", id: "roll-1", amount: 7 });
  assert.deepEqual([g.said.at(-1).secret, g.said.filter(e => e.hpNote).at(-1).text], [true, "Aldric: you take 7 damage (0 HP left)."]);
  assert.deepEqual(plain(g.said.filter(e => e.hpNote).map(e => e.to)), [["Player one"], ["Player one"], ["Player one"]]);
});
