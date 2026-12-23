// Run from repository root: node --test app/tests/dm-character-build.test.js
// The DM's character builder: a sheet is for a player (a hero), or it is an NPC (perhaps a hero's companion) or a monster
// the DM built by hand. Checked against the server's own code and the role helpers the browser uses.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8").replace(/\r/g, "");
const server = read("server.js");
const rolesFile = path.join(__dirname, "../client/sheet-roles.js");
const Roles = fs.existsSync(rolesFile) ? require(rolesFile) : {};
const plain = v => JSON.parse(JSON.stringify(v));
const sheets = server.slice(server.indexOf("const num ="), server.indexOf("const CONDS ="));
const appRequire = p => require(path.resolve(__dirname, "..", p));

const { cleanSheet } = vm.runInNewContext(sheets + "\n({ cleanSheet })", { crypto, state: { sheets: [], campaign: {} }, require: appRequire });
const old = { id: "hero-123", name: "Hero", cls: "Fighter", level: 5, hp: 30, hpMax: 44, ac: 16 };

// the server's sheet and action code, run against a small game
function game() {
  const state = { map: "/hall", sheets: [], tokens: [], init: {}, visits: {}, grid: {}, campaign: {}, expedition: null, chat: [] };
  const placed = [];
  const act = vm.runInNewContext(sheets + "\n" + server.slice(server.indexOf("function act(a)"), server.indexOf("// ---------- http ----------")) + "\nact", {
    state, crypto, require: appRequire, save() {}, broadcastState() {}, broadcast() {}, chat() {},
    fs: { writeFileSync() {} }, path, DATA: "/test", GAME_DIR: "/test",
    catalog: () => ({ maps: [{ url: "/hall", name: "Hall" }, { url: "/lair", name: "Lair" }], monsters: [], doors: [{ n: 1 }] }),
    validMap: url => url === "/hall" || url === "/lair",
    heroUrl: sh => sh.token || "/letter/" + sh.name[0] + ".svg",
    putSheetToken(sh, map) {
      placed.push(sh.id);
      let t = state.tokens.find(t => t.sheetId === sh.id);
      if (!t) state.tokens.push(t = { id: "tok-" + sh.id, sheetId: sh.id, kind: "player", hidden: false });
      t.map = map;
    },
    d: () => 1,
  });
  const dm = a => act({ ...a, role: "dm", who: "DM" });
  const player = (who, a) => act({ ...a, role: "player", who });
  const sheet = id => state.sheets.find(s => s.id === id);
  return { state, placed, dm, player, sheet };
}
const build = (id, extra) => ({ id, name: id, level: 3, hp: 20, hpMax: 20, ...extra });

test("cleanSheet keeps only the roles npc and monster; everything else is a hero", () => {
  assert.equal(cleanSheet({ ...old, role: "npc" }).role, "npc");
  assert.equal(cleanSheet({ ...old, role: "monster" }).role, "monster");
  for (const role of ["hero", "", "NPC", "villain", "player", "dm", 1, true, null, undefined, {}, ["npc"], "monster "]) {
    const s = cleanSheet({ ...old, role });
    assert.equal(Object.hasOwn(s, "role"), false, "role " + JSON.stringify(role));
    assert.equal(Roles.role(s), "hero");
  }
  assert.deepEqual(Roles.ROLES, ["hero", "npc", "monster"]);
  assert.equal(Roles.role({ role: "monster" }), "monster");
  assert.equal(Roles.role({ role: "boss" }), "hero");
  assert.equal(Roles.role(undefined), "hero");
});

test("an old sheet without a role is a hero and is cleaned exactly as before", () => {
  const s = cleanSheet(old);
  assert.equal(Object.hasOwn(s, "role"), false);
  assert.equal(Object.hasOwn(s, "companionOf"), false);
  assert.equal(Roles.isHero(s), true);
  // no new field appears on a hero, whatever role a request carries
  assert.deepEqual(plain(cleanSheet({ ...old, role: "hero", companionOf: "hero-999" })), plain(s));
  assert.deepEqual(plain(cleanSheet(plain(s))), plain(s));
  for (const [key, value] of Object.entries(old)) assert.equal(s[key], value);
});

test("companionOf is kept only on an NPC and only as a sane sheet id", () => {
  assert.equal(cleanSheet({ ...old, id: "npc-001", role: "npc", companionOf: "hero-123" }).companionOf, "hero-123");
  const drop = (extra, why) => assert.equal(Object.hasOwn(cleanSheet({ ...old, id: "npc-001", ...extra }), "companionOf"), false, why);
  drop({ role: "monster", companionOf: "hero-123" }, "a monster is nobody's companion");
  drop({ role: "hero", companionOf: "hero-123" }, "a hero is nobody's companion");
  drop({ companionOf: "hero-123" }, "no role");
  drop({ role: "npc", companionOf: "npc-001" }, "its own id");
  for (const bad of ["", "abc", "x".repeat(41), "bad id!", "<b>hero-123</b>", 123456, null, ["hero-123"], { id: "hero-123" }]) drop({ role: "npc", companionOf: bad }, JSON.stringify(bad));
  const s = cleanSheet({ ...old, id: "npc-001", role: "npc", companionOf: "hero-123" });
  assert.deepEqual(plain(cleanSheet(plain(s))), plain(s));
});

test("the monsters' level is the heroes' average to the nearest whole, not the highest", () => {
  const state = { sheets: [], campaign: {} };
  const { cleanSheet, partyL, monsterL } = vm.runInNewContext(sheets + "\n({ cleanSheet, partyL, monsterL })", { crypto, state, require: appRequire });
  state.sheets = [10, 4, 4, 4].map((level, i) => cleanSheet({ ...old, id: "hero-avg" + i, level }));
  assert.deepEqual([partyL(), monsterL()], [6, 6], "5.5 rounds up");
  assert.equal(require("../client/sheet-roles.js").partyLevel(state.sheets), 6);
});

test("NPC and monster sheets never count toward the scaling level", () => {
  const state = { sheets: [], campaign: {} };
  const { cleanSheet, partyL, monsterL } = vm.runInNewContext(sheets + "\n({ cleanSheet, partyL, monsterL })", { crypto, state, require: appRequire });
  const hero = cleanSheet({ ...old, level: 3 });
  const npc = cleanSheet({ ...old, id: "npc-001", level: 12, role: "npc" });
  const companion = cleanSheet({ ...old, id: "npc-002", level: 15, role: "npc", companionOf: hero.id });
  const monster = cleanSheet({ ...old, id: "mon-001", level: 20, role: "monster" });
  state.sheets = [npc, monster, companion];
  assert.equal(partyL(), 1, "no heroes: level 1, as with no sheets at all");
  state.sheets = [hero, npc, monster, companion];
  assert.equal(partyL(), 3);
  assert.equal(monsterL(), 3);
  // the browser's copy of the same rule
  assert.equal(Roles.partyLevel(state.sheets), 3);
  assert.equal(Roles.partyLevel([npc, monster]), 1);
  assert.equal(Roles.partyLevel([]), 1);
  assert.deepEqual(Roles.heroes(state.sheets).map(s => s.id), [hero.id]);
});

test("the player's hero picker offers heroes only, and not the DM's own", () => {
  const list = [
    { id: "h1", name: "Hero one", owner: "Player one" }, { id: "h2", name: "Hero two", owner: "Player two" },
    { id: "h3", name: "DM hero", owner: "DM" }, { id: "n1", name: "Guide", owner: "DM", role: "npc" },
    { id: "n2", name: "Pet", owner: "Player one", role: "npc", companionOf: "h1" }, { id: "m1", name: "Brute", owner: "Player one", role: "monster" },
  ];
  assert.deepEqual(Roles.pickable(list, new Set(["DM"])).map(s => s.id), ["h1", "h2"]);
  assert.deepEqual(Roles.pickable(list, new Set()).map(s => s.id), ["h1", "h2", "h3"]);
  const player = read("client/player.js");
  assert.match(player, /mine = SheetRoles\.pickable\(sheets, dms\)/);
  // "playing" (the owner fallback and the remembered choice) and the sheet dropdowns also see heroes only
  assert.match(read("client/app.js"), /function playing\(\) \{ const s = SheetRoles\.heroes\(state\.sheets\)/);
  const list2 = read("client/sheet.js");
  assert.match(list2, /Who are you playing\?<\/option>` \+ party\.map\(/);
  assert.match(list2, /party = SheetRoles\.heroes\(sheets\)/);
});

test("the DM's list groups heroes with their companions, then NPCs, then monsters", () => {
  const h1 = { id: "h1", name: "Hero one" }, h2 = { id: "h2", name: "Hero two" };
  const pet = { id: "n1", name: "Pet", role: "npc", companionOf: "h2" }, mount = { id: "n2", name: "Mount", role: "npc", companionOf: "h2" };
  const guide = { id: "n3", name: "Guide", role: "npc" }, orphan = { id: "n4", name: "Stray", role: "npc", companionOf: "gone-1" };
  const ofMonster = { id: "n5", name: "Minion", role: "npc", companionOf: "m1" }, brute = { id: "m1", name: "Brute", role: "monster" };
  const all = [pet, brute, h1, guide, mount, h2, orphan, ofMonster];
  const g = Roles.groups(all);
  assert.deepEqual(g.heroes.map(x => [x.sheet.id, x.companions.map(c => c.id)]), [["h1", []], ["h2", ["n1", "n2"]]]);
  // a companion whose hero is gone, or is not a hero, is simply a plain NPC
  assert.deepEqual(g.npcs.map(s => s.id), ["n3", "n4", "n5"]);
  assert.deepEqual(g.monsters.map(s => s.id), ["m1"]);
  // every sheet is listed exactly once
  assert.equal(g.heroes.length + g.heroes.reduce((n, x) => n + x.companions.length, 0) + g.npcs.length + g.monsters.length, all.length);
  assert.equal(Roles.companionHero(pet, all), h2);
  assert.equal(Roles.companionHero(orphan, all), null);
  assert.equal(Roles.companionHero(guide, all), null);
  assert.deepEqual(Roles.companions({ ...h2 }, all).map(s => s.id), ["n1", "n2"], "matched by id, so a copy of the hero sheet works");
  assert.deepEqual(Roles.companions(brute, all), []);
  assert.deepEqual(Roles.groups(undefined), { heroes: [], npcs: [], monsters: [] });
});

test("the builder's assignment: a player's hero carries no role, an NPC or monster is the DM's", () => {
  assert.deepEqual(Roles.assign({ role: "hero", owner: "  Player one " }), { sheet: {}, owner: "Player one" });
  assert.deepEqual(Roles.assign({ role: "npc", owner: "Player one" }), { sheet: { role: "npc" }, owner: "" });
  assert.deepEqual(Roles.assign({ role: "npc", companionOf: "hero-123" }), { sheet: { role: "npc", companionOf: "hero-123" }, owner: "" });
  assert.deepEqual(Roles.assign({ role: "monster", companionOf: "hero-123" }), { sheet: { role: "monster" }, owner: "" });
  assert.deepEqual(Roles.assign({}), { sheet: {}, owner: "" });
  assert.deepEqual(Roles.assign(), { sheet: {}, owner: "" });
  // known players: connected or owning a hero, never a DM, never through an NPC or monster sheet
  const users = [{ name: "DM", dm: true }, { name: "Player one" }];
  const list = [{ id: "h1", owner: "Player two" }, { id: "h2", owner: "DM" }, { id: "n1", owner: "Someone", role: "npc" }, { id: "h3", owner: "Player one" }];
  assert.deepEqual(Roles.players(users, list), ["Player one", "Player two"]);
  assert.deepEqual(Roles.players(undefined, undefined), []);
  // tokens: heroes and NPCs (companions too) are visible, monsters start hidden
  assert.deepEqual(Roles.tokenFor({}), { kind: "player", hidden: false });
  assert.deepEqual(Roles.tokenFor({ role: "npc", companionOf: "h1" }), { kind: "npc", hidden: false });
  assert.deepEqual(Roles.tokenFor({ role: "monster" }), { kind: "monster", hidden: true });
});

test("a sheet the DM builds for a named player belongs to that player", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: build("hero-001"), owner: "Player one" });
  assert.equal(g.sheet("hero-001").owner, "Player one");
  assert.equal(Object.hasOwn(g.sheet("hero-001"), "role"), false);
  assert.deepEqual(g.placed, ["hero-001"], "their hero walks onto the map, as when they build it themselves");
  // without a name it is the DM's own sheet, as before, and nothing is placed
  g.dm({ type: "sheet", sheet: build("hero-002") });
  assert.equal(g.sheet("hero-002").owner, "DM");
  // an NPC and a monster are the DM's, and get no hero token
  g.dm({ type: "sheet", sheet: build("npc-0001", { role: "npc", companionOf: "hero-001" }) });
  g.dm({ type: "sheet", sheet: build("mon-0001", { role: "monster" }) });
  assert.deepEqual([g.sheet("npc-0001").owner, g.sheet("npc-0001").role, g.sheet("npc-0001").companionOf], ["DM", "npc", "hero-001"]);
  assert.deepEqual([g.sheet("mon-0001").owner, g.sheet("mon-0001").role], ["DM", "monster"]);
  assert.deepEqual(g.placed, ["hero-001"]);
  // a player cannot name another owner or hand out a role
  g.player("Player two", { type: "sheet", sheet: build("hero-003", { role: "monster" }), owner: "Player one" });
  assert.equal(g.sheet("hero-003").owner, "Player two");
  assert.equal(Object.hasOwn(g.sheet("hero-003"), "role"), false);
});

test("the DM can change the assignment later and it round-trips; a player's edit keeps it", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: build("char-001"), owner: "Player one" });
  const send = (extra, owner) => g.dm({ type: "sheet", sheet: { ...plain(g.sheet("char-001")), ...extra }, ...(owner ? { owner } : {}) });
  const now = () => { const s = g.sheet("char-001"); return [s.role || "hero", s.companionOf || "", s.owner]; };
  send({ role: "monster" }, "DM");
  assert.deepEqual(now(), ["monster", "", "DM"]);
  assert.equal(g.state.tokens.find(t => t.sheetId === "char-001").kind, "monster", "a token already on the map follows the new role");
  send({ role: "npc", companionOf: "hero-777" });
  assert.deepEqual(now(), ["npc", "hero-777", "DM"]);
  // a player saving the sheet (hit points, say) cannot change or lose the assignment
  g.player("Player one", { type: "sheet", sheet: { ...plain(g.sheet("char-001")), hp: 7, role: "hero", companionOf: "hero-888" } });
  assert.deepEqual(now(), ["npc", "hero-777", "DM"]);
  assert.equal(g.sheet("char-001").hp, 7);
  g.player("Player one", { type: "sheet", sheet: { id: "char-001", name: "char-001", level: 3, hp: 9, hpMax: 20 } });
  assert.deepEqual(now(), ["npc", "hero-777", "DM"]);
  send({ companionOf: "" });
  assert.deepEqual(now(), ["npc", "", "DM"]);
  send({ role: "hero" }, "Player two");
  assert.deepEqual(now(), ["hero", "", "Player two"]);
  assert.equal(Object.hasOwn(g.sheet("char-001"), "role"), false);
  assert.equal(g.state.tokens.find(t => t.sheetId === "char-001").kind, "player");
  // an ordinary DM edit leaves the owner alone
  send({ hp: 5 });
  assert.deepEqual(now(), ["hero", "", "Player two"]);
});

test("party actions leave NPC and monster sheets alone", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: build("hero-001"), owner: "Player one" });
  g.dm({ type: "sheet", sheet: build("npc-0001", { role: "npc", companionOf: "hero-001" }) });
  g.dm({ type: "sheet", sheet: build("mon-0001", { role: "monster", level: 9 }) });
  // +1 level to all
  g.dm({ type: "levelUp" });
  assert.deepEqual(g.state.sheets.map(s => s.level), [4, 3, 9]);
  // the whole party moves; a single sheet is sent to a room; a hero token is placed
  g.placed.length = 0;
  g.dm({ type: "map", url: "/lair" });
  assert.deepEqual(g.placed, ["hero-001"]);
  // the companion travels with its hero (it is not placed as a hero is); the monster sheet stays where it was
  assert.deepEqual(g.state.sheets.map(s => s.room), ["/lair", "/lair", "/hall"]);
  g.dm({ type: "room", id: "mon-0001", url: "/lair" });
  g.dm({ type: "place", id: "npc-0001" });
  assert.deepEqual(g.placed, ["hero-001"]);
  assert.equal(g.sheet("mon-0001").room, "/hall");
  // expedition teams
  g.dm({ type: "expedition", teams: [["hero-001", "npc-0001"], ["mon-0001"]] });
  assert.deepEqual(plain(g.state.expedition.groups.map(x => x.heroes)), [["hero-001"]]);
  assert.equal(g.state.expedition.L, 4, "locked at the highest hero level");
});

test("the DM's token for an NPC or monster sheet is linked to it; a reset takes it off the map but keeps the sheet", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: build("hero-001"), owner: "Player one" });
  g.dm({ type: "sheet", sheet: build("mon-0001", { role: "monster", name: "Brute", hp: 4 }) });
  g.dm({ type: "add", map: "/hall", url: "", name: "ignored", ...Roles.tokenFor(g.sheet("mon-0001")), sheetId: "mon-0001", x: 0.5, y: 0.5 });
  const t = g.state.tokens.find(t => t.sheetId === "mon-0001");
  assert.deepEqual([t.kind, t.hidden, t.name, t.url, t.map], ["monster", true, "Brute", "/letter/B.svg", "/hall"]);
  assert.equal(Object.hasOwn(t, "hpMax"), false, "health comes from the sheet, as for a hero token");
  g.dm({ type: "campaignReset", heroes: "keep" });
  assert.deepEqual(g.state.tokens.map(t => t.sheetId), ["hero-001"]);
  assert.deepEqual(g.state.sheets.map(s => [s.id, s.role || "hero", s.hp]), [["hero-001", "hero", 20], ["mon-0001", "monster", 20]]);
});

test("the DM's control opens the players' builder, and building for someone never changes who the DM plays", () => {
  const html = read("client/index.html"), player = read("client/player.js");
  assert.match(html, /<button id="buildChar" class="mini dm-only"[^>]*>Build a character<\/button>/);
  assert.ok(html.indexOf('<script src="sheet-roles.js">') > 0 && html.indexOf('<script src="sheet-roles.js">') < html.indexOf('<script src="app.js">'));
  // one builder: the DM's button calls the same function with an option
  assert.match(player, /\$\("#buildChar"\)\.onclick = \(\) => \{ if \(isDM\(\)\) heroWizard\(\{ dm: true \}\); \};/);
  assert.equal(player.split("function heroWizard(").length, 2);
  assert.match(player, /Who is this for\?/);
  const go = player.slice(player.indexOf('if (t.id === "wzGo")'), player.indexOf('box.querySelector("#wzName").select()'));
  const sent = go.indexOf("await send("), dmDone = go.indexOf("if (dm) { box.remove(); return"), remembers = go.indexOf("switchHero(s.id)");
  assert.ok(sent > 0 && dmDone > sent && remembers > dmDone, "the DM path returns before the playing choice is stored");
  assert.equal(go.split("switchHero(").length, 2);
  assert.equal(go.includes('localStorage.setItem("dvtt-play"'), false, "the choice is stored by the one switch function");
  assert.match(go, /owner: target\.owner/);
});
