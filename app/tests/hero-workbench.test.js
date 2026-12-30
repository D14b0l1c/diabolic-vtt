// Run from repository root: node --test app/tests/hero-workbench.test.js
// The Character Builder page's heroes on the server (docs/character-builder.md): made, changed, copied, deleted, and put in a
// game or a campaign with no screen joined; a game that is closed is never written into; what play did to a hero stays.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const HeroFile = require("../engine/hero-file.js");
const SavedHeroes = require("../engine/saved-heroes.js");
const CampaignHeroes = require("../engine/campaign-heroes.js");
const PartyLedger = require("../engine/party-ledger.js");
const { apiFixture, until } = require("./api-test-kit.js");
const { game } = require("./auth-kit.js");
const AddTo = require("../client/add-to.js");
const { fetchTimed } = require("./server-test-kit.js");

const PAGE = { "x-builder": "characters" };
const build = (levels = 2, equipment = [{ id: "shortsword", equipped: true }]) => ({ version: 1, ruleset: "5e-2014", race: { id: "human" }, backgroundId: null, baseAbilities: { str: 10, dex: 15, con: 14, int: 12, wis: 13, cha: 8 }, abilityMethod: "standard",
  advancement: Array.from({ length: levels }, () => ({ classId: "rogue" })), subclasses: {}, choices: { skills: { rogue: ["Stealth", "Perception", "Acrobatics", "Deception"] }, tools: {}, options: {} }, equipment, spells: [] });
const fileOf = sheet => JSON.stringify(HeroFile.write({ sheet, catalogs: {}, picture: null }));
function page(f, headers = {}) {
  const h = { ...PAGE, ...headers }, ask = async (method, p, body) => { const r = await fetchTimed(f.base + p, { method, headers: h, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) }), text = await r.text(); return { status: r.status, out: text ? JSON.parse(text) : null, code: text && (JSON.parse(text).error || {}).code }; };
  return { ask, list: async () => (await ask("GET", "/api/saved-heroes")).out.heroes, one: async id => (await ask("GET", "/api/saved-heroes")).out.heroes.find(x => x.id === id),
    make: async sheet => (await ask("POST", "/api/saved-heroes/import?step=apply", fileOf(sheet))).out, file: async id => (await ask("GET", `/api/saved-heroes/${id}/file`)).out };
}
const start = async (f, name) => { const camps = await (await f.get("/api/library/campaigns")).json(); const r = await f.post("/api/games", { campaign: camps[0].ref, name }); assert.equal(r.status, 201, await r.clone().text()); return (await r.json()); };

test("a hero is made, changed, renamed, copied and deleted with no game joined", { timeout: 120000 }, async t => {
  const f = await apiFixture(t), p = page(f);
  assert.equal((await f.get("/api/saved-heroes")).status, 403, "only the builder page or a joined screen");
  const made = await p.make({ id: "hero-odo-01", name: "Odo", notes: "a promise", build: build() });
  assert.deepEqual([made.id, made.state], ["hero-odo-01", "new"]);
  const row = await p.one("hero-odo-01");
  assert.deepEqual([row.level, row.games, row.waiting, row.mayDelete], [2, [], [], true]);
  const file = await p.file("hero-odo-01");
  file.hero.name = "Odo Fenn"; file.hero.build.advancement.push({ classId: "rogue" });
  const put = await p.ask("PUT", `/api/saved-heroes/hero-odo-01?base=${encodeURIComponent(row.updatedAt)}`, file);
  assert.equal(put.status, 200, JSON.stringify(put.out));
  const now = await p.one("hero-odo-01");
  assert.deepEqual([now.name, now.level, now.updatedAt], ["Odo Fenn", 3, put.out.updatedAt]);
  assert.equal((await p.file("hero-odo-01")).hero.notes, "a promise");
  assert.equal((await p.ask("PUT", `/api/saved-heroes/hero-odo-01?base=${encodeURIComponent(row.updatedAt)}`, file)).code, "HERO_CHANGED", "an older copy never goes over a newer one");
  assert.equal((await p.ask("PUT", "/api/saved-heroes/hero-none-1", file)).code, "NO_HERO");
  assert.equal((await p.ask("PUT", "/api/saved-heroes/hero-odo-01", "{")).status, 400);
  assert.equal((await p.make({ id: "hero-odo-02", name: "Odo Fenn (copy)", build: build(3) })).state, "new");
  assert.equal((await p.ask("DELETE", "/api/saved-heroes/hero-odo-01")).status, 204);
  assert.deepEqual((await p.list()).map(h => h.id), ["hero-odo-02"]);
});

test("into the open game and changed there from the page: damage, coins and the party's things stay", { timeout: 120000 }, async t => {
  const f = await apiFixture(t), p = page(f), id = "hero-odo-01";
  await p.make({ id, name: "Odo", build: build() });
  const games = (await p.ask("GET", "/api/games")).out;
  assert.equal((await p.ask("POST", `/api/saved-heroes/${id}/add`, { game: games.running })).code, "NO_PLAYER");
  const added = await p.ask("POST", `/api/saved-heroes/${id}/add`, { game: games.running, player: "Player One" });
  assert.equal(added.status, 200, JSON.stringify(added.out)); assert.match(added.out.message, /played by Player One/);
  const dm = await f.screen("dm", "Test DM"), sheet = () => dm.last("state").state.sheets.find(s => s.id === id);
  await f.action({ type: "sheetHp", id, mode: "damage", amount: 5 });
  await until("the damage", () => dm.last("state") && sheet().hp === sheet().hpMax - 5);
  const row = await p.one(id);
  assert.deepEqual([row.inGame, row.games.map(g => g.open)], [true, [true]]);
  const file = await p.file(id); file.hero.name = "Odo Fenn"; file.hero.build.advancement.push({ classId: "rogue" }); file.hero.build.equipment.push({ id: "leather", equipped: true });
  const at = `/api/saved-heroes/${id}?base=${encodeURIComponent(row.updatedAt)}`;
  assert.equal((await p.ask("PUT", at, file)).code, "HERO_IN_GAMES", "it is asked first");
  const put = await p.ask("PUT", at + "&games=change", file);
  assert.equal(put.out.changed.length, 1, JSON.stringify(put.out));
  await until("the change", () => sheet().name === "Odo Fenn");
  assert.deepEqual([sheet().level, sheet().hp, sheet().owner, sheet().build.equipment.length], [3, sheet().hpMax - 5, "Player One", 2]);
  assert.equal(dm.last("state").state.tokens.find(x => x.sheetId === id).name, "Odo Fenn");
  // played on: the page sees the newer hero, and its older copy is refused
  await f.action({ type: "sheetPatch", id, patch: { notes: "met the king" } });
  await until("the note", () => sheet().notes === "met the king");
  assert.equal((await p.ask("PUT", `/api/saved-heroes/${id}?base=${encodeURIComponent(put.out.updatedAt)}&games=change`, file)).code, "HERO_CHANGED");
  assert.equal((await p.file(id)).hero.notes, "met the king");
});

test("a closed game is not touched: the hero goes in, and changes there, when it is opened", { timeout: 240000 }, async t => {
  const f = await apiFixture(t), p = page(f), id = "hero-odo-01";
  await p.make({ id, name: "Odo", build: build() });
  const one = (await start(f, "First")).game, two = (await start(f, "Second")).game, state = path.join(f.data, "games", one.id, "state.json"), before = fs.readFileSync(state, "utf8");
  const later = await p.ask("POST", `/api/saved-heroes/${id}/add`, { game: one.id, player: "Player One" });
  assert.equal(later.out.state, "later", JSON.stringify(later.out));
  assert.deepEqual((await p.one(id)).waiting, [{ name: "First", what: "add" }]);
  assert.equal(fs.readFileSync(state, "utf8"), before);
  const open = async g => { const r = await f.post("/api/join", { code: g.joinCode }); assert.equal(r.status, 200, await r.text()); };
  await open(one);
  let row = await p.one(id); assert.deepEqual([row.inGame, row.waiting, row.games], [true, [], [{ name: "First", open: true }]]);
  await open(two);
  row = await p.one(id); assert.deepEqual([row.inGame, row.games], [false, [{ name: "First", open: false }]]);
  const file = await p.file(id); file.hero.name = "Odo Fenn";
  const put = await p.ask("PUT", `/api/saved-heroes/${id}?games=change`, file);
  assert.deepEqual(put.out.later, ["First"]);
  assert.match(fs.readFileSync(state, "utf8"), /"name":"Odo"/);
  await open(one);
  await until("saved with the change", () => /"name":"Odo Fenn"/.test(fs.readFileSync(state, "utf8")));
  row = await p.one(id); assert.deepEqual([row.name, row.waiting, row.updatedAt], ["Odo Fenn", [], put.out.updatedAt]);
});

test("a passphrase keeps the page to players of the open game: its code, its own heroes to delete, no campaign", { timeout: 120000 }, async t => {
  const f = await apiFixture(t, { env: { DM_PASSPHRASE: "correct horse battery" } }), dm = page(f, { "x-dm-key": "correct horse battery" });
  const camps = (await dm.ask("GET", "/api/library/campaigns")).out, game = (await dm.ask("POST", "/api/games", { campaign: camps[0].ref, name: "Friday" })).out.game;
  assert.equal((await page(f).ask("GET", "/api/saved-heroes")).code, "JOIN_REQUIRED");
  assert.equal((await page(f, { "x-game-key": "ZZZZZZ" }).ask("GET", "/api/saved-heroes")).code, "JOIN_REQUIRED");
  const anna = page(f, { "x-game-key": game.joinCode, "x-player": "Anna" }), ben = page(f, { "x-game-key": game.joinCode, "x-player": "Ben" });
  await anna.make({ id: "hero-odo-01", name: "Odo", build: build() });
  assert.equal((await dm.one("hero-odo-01")).player, "Anna");
  assert.equal((await ben.ask("DELETE", "/api/saved-heroes/hero-odo-01")).code, "NOT_YOUR_CHARACTER");
  assert.equal((await anna.ask("POST", "/api/saved-heroes/hero-odo-01/add", { campaign: camps[0].ref })).code, "DM_REQUIRED");
  assert.equal((await anna.ask("POST", "/api/saved-heroes/hero-odo-01/add", { game: game.id })).out.state, "added");
  assert.equal((await anna.ask("DELETE", "/api/saved-heroes/hero-odo-01")).status, 204);
});

test("in protected mode a signed-in player finds the open game and puts a hero of their own in it", { timeout: 120000 }, async t => {
  const s = await game(t), dm = await s.dmLogin(), anna = await s.player(dm, "Anna");
  const ask = (cookie, method, p, body) => s.req(p, { cookie, method, body, headers: PAGE });
  assert.equal((await ask(anna.cookie, "POST", "/api/saved-heroes/import?step=apply", fileOf({ id: "hero-odo-01", name: "Odo", build: build() })))[0], 200);
  assert.equal((await ask(anna.cookie, "GET", "/api/games"))[0], 403, "the list of games stays the DM's");
  const [status, running] = await ask(anna.cookie, "GET", "/api/games/running"); assert.equal(status, 200, JSON.stringify(running));
  const [place] = AddTo.places({ games: null, running, campaigns: null });
  assert.deepEqual([place.running, place.asksCode], [true, false]);
  const [, added] = await ask(anna.cookie, "POST", "/api/saved-heroes/hero-odo-01/add", { game: place.id, player: "" });
  assert.equal(added.state, "added", JSON.stringify(added));
  const screen = await s.screen(anna.cookie), odo = screen.state().sheets.find(x => x.id === "hero-odo-01");
  assert.equal(odo && odo.owner, "Anna");
  assert.equal((await ask(undefined, "GET", "/api/games/running"))[0], 401);
});

test("a hero in a campaign of one's own: offered in its games, each time a new hero; built-in campaigns refuse", { timeout: 240000 }, async t => {
  const f = await apiFixture(t), p = page(f), id = "hero-odo-01";
  await p.make({ id, name: "Odo", build: build() });
  const camps = (await p.ask("GET", "/api/library/campaigns")).out;
  assert.equal((await p.ask("POST", `/api/saved-heroes/${id}/add`, { campaign: camps[0].ref })).code, "READ_ONLY_CAMPAIGN");
  const own = (await p.ask("POST", "/api/library/campaigns", { title: "Reef" })).out;
  assert.equal((await p.ask("POST", `/api/saved-heroes/${id}/add`, { campaign: own.ref })).out.state, "added");
  assert.equal((await p.ask("POST", `/api/saved-heroes/${id}/add`, { campaign: own.ref })).out.state, "same");
  const work = (await p.ask("POST", "/api/games", { campaign: own.ref, mode: "authoring" })).out;
  assert.equal((await p.ask("POST", `/api/games/${work.game.id}/save-to-library`)).status !== 500, true);
  const saved = await fetchTimed(f.base + `/api/games/${work.game.id}/save-to-library`, { method: "POST", headers: { "x-game-key": work.dmKey } });
  assert.equal(saved.status, 200, await saved.text());
  const play = await p.ask("POST", "/api/games", { campaign: own.ref, name: "Dive" }); assert.equal(play.status, 201, JSON.stringify(play.out));
  const one = await f.screen("player", "Player One", "&code=" + play.out.game.joinCode), h = { "x-connection": one.id };
  const { ready } = await (await f.get("/api/saved-heroes", h)).json();
  assert.deepEqual(ready.map(r => [r.name, r.level]), [["Odo", 2]]);
  const ids = [];
  for (let i = 0; i < 2; i++) { const r = await f.post("/api/action", { type: "heroLoad", ready: ready[0].file }, h); assert.equal(r.status, 200, await r.clone().text()); ids.push((await r.json()).id); }
  assert.equal(new Set([id, ...ids]).size, 3);
  assert.equal((await f.post("/api/action", { type: "heroLoad", ready: "../campaign.json" }, h)).status, 400);
});

test("the store: a change waits with the hero as it was, a game's play is not lost, pictures are kept while something waits for them", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-bench-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const lib = SavedHeroes.create({ dir }), sheet = over => ({ id: "hero-1", name: "Odo", level: 1, hpMax: 9, ...over }), pic = c => ({ bytes: Buffer.from(c), ext: "png" });
  const push = (s, id) => lib.sync([{ sheet: s, player: "P", picture: null }], { id, name: id });
  push(sheet(), "a"); push(sheet(), "b");
  const one = lib.get("hero-1").updatedAt;
  lib.change("hero-1", { sheet: sheet({ level: 2 }), picture: pic("two") }, { base: one }); lib.wait("hero-1", "a", "change"); lib.wait("hero-1", "b", "change");
  const two = lib.get("hero-1").picture;
  assert.ok(lib.change("hero-1", { sheet: sheet({ level: 9 }) }, { base: one }).changed, "changed since");
  push(sheet(), "a"); assert.equal(lib.get("hero-1").sheet.level, 2, "the old sheet of a game that has not taken the change yet counts for nothing");
  lib.settle("hero-1", "a"); lib.forget("hero-1", "a"); push(sheet({ level: 2 }), "a"); push(sheet({ level: 3 }), "a");
  assert.deepEqual([lib.get("hero-1").sheet.level, lib.get("hero-1").picture], [3, ""]);
  assert.ok(fs.existsSync(lib.pictureFile(two)), "game b still waits for it");
  const [w] = SavedHeroes.create({ dir }).waitingFor("b"); assert.deepEqual([w.what, w.sheet.level, w.picture], ["change", 2, two]);
  lib.settle("hero-1", "b"); assert.ok(!fs.existsSync(lib.pictureFile(two))); assert.equal("waiting" in lib.get("hero-1"), false);
  lib.wait("hero-1", "c", "add", "Anna"); lib.wait("hero-1", "c", "change"); assert.equal(lib.waitingFor("c")[0].player, "Anna");
});

test("the party's things are told apart from the hero's own", () => {
  const equipment = [{ id: "longsword", equipped: true }, { id: "longsword", equipped: false }, { id: "torch", equipped: false, quantity: 5 }], loot = [{ key: "longsword", qty: 1 }, { key: "torch", qty: 3 }];
  assert.deepEqual(PartyLedger.withoutLoot(equipment, loot), [{ id: "longsword", equipped: true }, { id: "torch", equipped: false, quantity: 2 }]);
  assert.deepEqual(PartyLedger.onlyLoot(equipment, loot), [{ id: "longsword", equipped: false }, { id: "torch", equipped: false, quantity: 3 }]);
  assert.deepEqual(PartyLedger.onlyLoot(equipment, []), []);
});

test("the page: another class or level of a hand-filled hero moves what follows from it, and refuses what cannot be", { timeout: 120000 }, async t => {
  const vm = require("node:vm"), f = await apiFixture(t), page = vm.createContext({ console, structuredClone, StandardSheet: require("../client/standard-sheet.js"), BuilderCore: { esc: String } });
  vm.runInContext(await (await f.get("/engine/bundle.js")).text(), page); vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "client", "hero-editor.js"), "utf8"), page);
  const go = (sheet, rows) => { Object.assign(page, { sheet, rows }); return JSON.parse(vm.runInContext("JSON.stringify(HeroEditor.withClasses(sheet, rows))", page)); };
  const hand = { id: "h", name: "Odo", cls: "Cleric 3", level: 3, hpMax: 18, abil: { con: 10 }, attacks: [], notes: "" };
  const { sheet } = go(hand, [{ classId: "cleric", level: 5 }, { classId: "wizard", level: 1 }]);
  assert.deepEqual([sheet.cls, sheet.level, sheet.hpMax, sheet.hitDice, sheet.spellAbil], ["Cleric 5 / Wizard 1", 6, 32, "5d8 + 1d6", "wis"]);
  assert.equal(go({ ...hand, spellAbil: "cha" }, [{ classId: "cleric", level: 3 }]).sheet.spellAbil, "cha", "what is chosen stays");
  for (const rows of [[], [{ classId: "cleric", level: 21 }], [{ classId: "cleric", level: 1.5 }], [{ classId: "cleric", level: 1 }, { classId: "cleric", level: 1 }]]) assert.ok(go(hand, rows).error);
});

test("the game's list shows a campaign's ready-made heroes, escaped, and nothing when there are none", () => {
  const { ready } = require("../client/saved-heroes.js"), esc = s => String(s).replace(/</g, "&lt;").replace(/"/g, "&quot;");
  assert.equal(ready(undefined, esc), "");
  const html = ready([{ file: 'a".hero.json', name: "<b>Odo", cls: "", level: 2 }], esc);
  assert.match(html, /data-ready="a&quot;\.hero\.json"/); assert.match(html, /&lt;b>Odo/); assert.match(html, /Hero · Level 2/);
});

test("a campaign folder holds hero files only, each once, and no more than its limit", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-camp-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.deepEqual(CampaignHeroes.list(dir), []);
  const one = fileOf({ id: "hero-1", name: "Odo", level: 1, hpMax: 9 });
  assert.deepEqual(CampaignHeroes.add(dir, "Odo.hero.json", one), { file: "Odo.hero.json", same: false });
  const later = JSON.parse(one); later.exportedAt = "2030-01-01T00:00:00.000Z";
  assert.equal(CampaignHeroes.add(dir, "Odo.hero.json", JSON.stringify(later)).same, true);
  assert.equal(CampaignHeroes.add(dir, "Odo.hero.json", fileOf({ id: "hero-1", name: "Odo", level: 2, hpMax: 9 })).file, "Odo 2.hero.json");
  fs.writeFileSync(path.join(dir, "heroes", "Bad.hero.json"), "{}"); fs.writeFileSync(path.join(dir, "secret.json"), "{}");
  assert.deepEqual(CampaignHeroes.list(dir).map(h => h.level).sort(), [1, 2]);
  assert.equal(CampaignHeroes.read(dir, "../secret.json"), null);
  for (let i = 3; i <= CampaignHeroes.LIMIT - 0; i++) try { CampaignHeroes.add(dir, "Odo.hero.json", fileOf({ id: "hero-1", name: "Odo", level: 3, hpMax: i })); } catch (e) { assert.equal(e.code, "CAMPAIGN_FULL"); }
  assert.throws(() => CampaignHeroes.add(dir, "Odo.hero.json", fileOf({ id: "hero-1", name: "Last", level: 3, hpMax: 99 })), { code: "CAMPAIGN_FULL" });
});

test("Save to library keeps the ready-made heroes that were added while the Create session was open", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-carry-")); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const from = path.join(root, "library"), to = path.join(root, "session");
  CampaignHeroes.add(from, "Odo.hero.json", fileOf({ id: "hero-1", name: "Odo", level: 1, hpMax: 9 })); CampaignHeroes.add(to, "Mia.hero.json", fileOf({ id: "hero-2", name: "Mia", level: 1, hpMax: 9 }));
  CampaignHeroes.carryOver(from, to);
  assert.deepEqual(CampaignHeroes.list(to).map(h => h.name).sort(), ["Mia", "Odo"]);
});
