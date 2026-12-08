// Run from repository root: node --test app/tests/sheet-role-tokens.test.js
// The map token of a sheet the DM reassigns between hero, NPC and monster, and where sheet tokens land when they are placed.
// Checked against the server's own code: the sheet rules, the token placing and the actions, run against a small game.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const server = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8").replace(/\r/g, "");
const Roles = require("../client/sheet-roles.js");
const plain = v => JSON.parse(JSON.stringify(v));
const between = (from, to) => server.slice(server.indexOf(from), server.indexOf(to, server.indexOf(from)));
const appRequire = p => require(path.resolve(__dirname, "..", p));
const MAPS = [{ url: "/hall", name: "Hall", cols: 20, width: 1000, height: 1000 }, { url: "/lair", name: "Lair", cols: 20, width: 1000, height: 500 }];

function game(scenes = {}) {
  const state = { map: "/hall", sheets: [], tokens: [], init: {}, visits: {}, grid: {}, groups: [], campaign: {}, expedition: null, chat: [],
    encounterRolls: [], monsterCombatRolls: [] };
  const source = [between("const num =", "const CONDS ="), between("function putSheetToken(", "let saveTimer"),
    between("const isMonster =", "function send("), between("function tokenInitMod(", "// ---------- actions ----------"),
    between("function act(a)", "// ---------- http ----------")].join("\n");
  const { act, viewFor } = vm.runInNewContext(source + "\n({ act, viewFor })", {
    state, crypto, require: appRequire, save() {}, broadcastState() {}, broadcast() {}, chat() {},
    fs: { writeFileSync() {} }, path, DATA: "/test",
    catalog: () => ({ maps: MAPS, monsters: [], doors: [] }), roomScenes: () => scenes,
    validMap: url => MAPS.some(m => m.url === url),
    heroUrl: sh => sh.token || "/letter/" + sh.name[0] + ".svg",
  });
  const dm = a => act({ ...a, role: "dm", who: "DM" });
  const player = (who, a) => act({ ...a, role: "player", who });
  const sheet = id => state.sheets.find(s => s.id === id);
  const token = id => state.tokens.find(t => t.sheetId === id);
  // what the DM's "Place token here" sends for an NPC or monster sheet
  const place = (id, map, at = {}) => dm({ type: "add", map, url: "", name: sheet(id).name, ...Roles.tokenFor(sheet(id)), sheetId: id, x: 0.5, y: 0.5, ...at });
  // what the sheet's "Assigned as" and "Player" controls send
  const assign = (id, role, owner) => {
    const s = plain(sheet(id)); delete s.role; delete s.companionOf; if (role !== "hero") s.role = role;
    dm({ type: "sheet", sheet: s, ...(role !== "hero" ? { owner: "DM" } : owner ? { owner } : {}) });
  };
  const sees = (who, id) => viewFor({ dm: false, name: who }).tokens.some(t => t.sheetId === id);
  return { state, dm, player, sheet, token, place, assign, sees };
}
const build = (id, extra) => ({ id, name: id, level: 3, hp: 20, hpMax: 20, ...extra });

test("a monster sheet reassigned to a player's hero gets a hero's token: shown, the player's own, in the hero's room", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: build("made-001", { role: "monster", name: "Brute" }) });
  g.place("made-001", "/lair");
  const t = g.token("made-001");
  assert.deepEqual([t.kind, t.hidden, t.owner, t.map], ["monster", true, "DM", "/lair"]);
  assert.equal(g.sees("Player one", "made-001"), false);
  g.assign("made-001", "hero");
  g.assign("made-001", "hero", "Player one");
  assert.equal(g.token("made-001"), t, "the same token stays on the map");
  assert.deepEqual([t.kind, t.hidden, t.owner], ["player", false, "Player one"]);
  assert.equal(g.sheet("made-001").owner, "Player one");
  assert.equal(g.sheet("made-001").room, t.map, "the hero is in the room its token stands in");
  assert.equal(g.sees("Player one", "made-001"), true, "the player sees their hero");
  g.player("Player one", { type: "move", id: t.id, x: 0.25, y: 0.75 });
  assert.deepEqual([t.x, t.y], [0.25, 0.75], "and can move it");
  // exactly what a hero built for a player in the ordinary way gets
  g.dm({ type: "sheet", sheet: build("hero-002", { name: "Cora" }), owner: "Player two" });
  const n = g.token("hero-002");
  assert.deepEqual([t.kind, t.hidden, t.owner === g.sheet("made-001").owner], [n.kind, n.hidden, n.owner === g.sheet("hero-002").owner]);
  assert.deepEqual(Object.keys(n).filter(k => !Object.hasOwn(t, k)), [], "no part of a hero token is missing");
});

test("handing a hero to another player hands over its token", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: build("hero-001", { name: "Aldric" }), owner: "Player one" });
  assert.equal(g.token("hero-001").owner, "Player one");
  g.assign("hero-001", "hero", "Player two");
  assert.equal(g.sheet("hero-001").owner, "Player two");
  assert.equal(g.token("hero-001").owner, "Player two");
  assert.deepEqual([g.token("hero-001").kind, g.token("hero-001").hidden], ["player", false]);
});

test("a reassigned sheet's token is shown or hidden as a new token for that role would be", () => {
  for (const [from, to] of [["hero", "monster"], ["hero", "npc"], ["npc", "monster"], ["monster", "npc"], ["npc", "hero"], ["monster", "hero"]]) {
    const g = game(), id = "made-001";
    g.dm({ type: "sheet", sheet: build(id, from === "hero" ? {} : { role: from }), ...(from === "hero" ? { owner: "Player one" } : {}) });
    if (from !== "hero") g.place(id, "/hall");
    g.dm({ type: "initRoll", map: "/hall" });
    const t = g.token(id), want = Roles.tokenFor(to === "hero" ? {} : { role: to });
    g.assign(id, to, "Player one");
    assert.deepEqual([t.kind, t.hidden], [want.kind, want.hidden], from + " to " + to);
    assert.equal(g.sees("Player one", id), !want.hidden, from + " to " + to);
    assert.equal(g.state.init["/hall"].order.find(o => o.tokenId === t.id).hidden, want.hidden, "the turn order follows, " + from + " to " + to);
    // a monster stays the DM's to move
    const before = [t.x, t.y];
    g.player("Player one", { type: "move", id: t.id, x: 0.1, y: 0.1 });
    assert.deepEqual([t.x, t.y], to === "hero" ? [0.1, 0.1] : before, from + " to " + to);
  }
});

test("a save that does not change the role leaves the token's hidden state alone", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: build("mon-0001", { role: "monster", name: "Brute" }) });
  g.place("mon-0001", "/hall");
  const m = g.token("mon-0001");
  g.dm({ type: "update", id: m.id, hidden: false }); // the DM reveals the monster
  g.dm({ type: "sheet", sheet: { ...plain(g.sheet("mon-0001")), hp: 12, name: "Brute the Elder" }, owner: "DM" });
  assert.deepEqual([m.kind, m.hidden, m.name], ["monster", false, "Brute the Elder"]);
  g.dm({ type: "sheet", sheet: build("hero-001", { name: "Aldric" }), owner: "Player one" });
  const h = g.token("hero-001");
  g.dm({ type: "update", id: h.id, hidden: true }); // the DM hides a hero
  g.player("Player one", { type: "sheet", sheet: { ...plain(g.sheet("hero-001")), hp: 5 } });
  // a player's save cannot reassign the sheet, so it cannot change the token either
  g.player("Player one", { type: "sheet", sheet: { ...plain(g.sheet("mon-0001")), role: "npc" } });
  assert.deepEqual([h.kind, h.hidden, h.owner], ["player", true, "Player one"]);
  assert.deepEqual([m.kind, m.hidden, m.owner], ["monster", false, "DM"]);
});
