// Run from repository root: node --test app/tests/storage/heroes-beside.test.js
"use strict";
// The saved heroes with games in files and BUILDERS=1: in their files and in the database, with nothing of it in a table's way.
const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { apiFixture, until } = require("../api-test-kit.js");
const Beside = require("../../storage/heroes-beside.js"), Files = require("../../storage/beside-files.js"), SavedHeroes = require("../../engine/saved-heroes.js");
const Heroes = require("../../storage/repositories/saved-heroes.js"), { joinHero } = require("../../storage/compat/documents.js");

const GAME = { id: "one", name: "The first game" };
const sheet = (id, over) => ({ id, name: "Tessaly Reed", cls: "Wizard 1", hp: 7, hpMax: 7, ...over });
function folder(t) { const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-heroes-")); t.after(() => fs.rmSync(root, { recursive: true, force: true })); return root; }
// what the database of a data folder has: { id: hero }
async function kept(data) {
  const storage = await Files.store(data), repo = Heroes.create(storage), out = {};
  try { for (const { heroId } of await repo.listHeroes()) out[heroId] = JSON.parse(joinHero(await repo.readHero(heroId))); } finally { await storage.close(); }
  return out;
}
function setup(data, over = {}) {
  const warned = [], dir = path.join(data, "saved-heroes"); let beside = null;
  const heroes = SavedHeroes.create({ dir, alsoIn: e => beside && beside.save(e) });
  beside = Beside.create({ open: () => Files.store(data), warn: m => warned.push(m), heroes: { all: heroes.everyone, bringBack: heroes.bringBack }, ...over });
  const files = () => fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => path.join(dir, f));
  return { heroes, beside, warned, files };
}

test("heroes that were there, new ones, changes and removals are all in the database, as they are in their files", async t => {
  const data = folder(t), before = SavedHeroes.create({ dir: path.join(data, "saved-heroes") });
  before.sync([{ sheet: sheet("old"), player: "Ana" }], GAME);
  const a = setup(data); await a.beside.start();
  a.heroes.sync([{ sheet: sheet("new"), player: "Ben" }, { sheet: sheet("old", { name: "Tessaly Marsh" }), player: "Ana" }, { sheet: sheet("gone"), player: "Ana" }], GAME);
  a.heroes.remove("gone"); await a.beside.close();
  const there = await kept(data);
  assert.deepEqual(Object.keys(there).sort(), ["gone", "new", "old"]); assert.equal(there.old.sheet.name, "Tessaly Marsh"); assert.equal(there.gone.removed, true); assert.deepEqual(there.gone.sheet, {});
  for (const file of a.files()) { const e = JSON.parse(fs.readFileSync(file, "utf8")); assert.deepEqual(there[e.id], e); }
  assert.deepEqual(a.warned, []);
});

test("what was changed without the switch counts, a hero whose file is lost or damaged comes back, and what a later version adds is kept", async t => {
  const data = folder(t), a = setup(data); await a.beside.start();
  a.heroes.sync(["x", "y", "z"].map(id => ({ sheet: sheet(id), player: "Ana" })), GAME); await a.beside.close();
  const off = SavedHeroes.create({ dir: path.join(data, "saved-heroes") }); off.sync([{ sheet: sheet("x", { name: "Renamed" }), player: "Ana" }], GAME);
  for (const file of a.files()) {
    const e = JSON.parse(fs.readFileSync(file, "utf8"));
    if (e.id === "x") fs.writeFileSync(file, JSON.stringify({ ...e, waiting: { two: { what: "add", player: "Ben" } } })); else if (e.id === "y") fs.unlinkSync(file); else fs.writeFileSync(file, "{ broken");
  }
  const b = setup(data); await b.beside.start();
  assert.deepEqual(b.heroes.list().map(e => e.id).sort(), ["x", "y", "z"]); await b.beside.close();
  const there = await kept(data); assert.equal(there.x.sheet.name, "Renamed"); assert.deepEqual(there.x.waiting, { two: { what: "add", player: "Ben" } });
  assert.equal(b.files().length, 3); for (const file of b.files()) { const e = JSON.parse(fs.readFileSync(file, "utf8")); assert.deepEqual(there[e.id], e); }
});

test("a database that fails keeps no hero from its file, and gets what it missed when it is back", async t => {
  const data = folder(t); let broken = true;
  const a = setup(data, { again: 20, open: async () => { if (broken) throw Error("no database today"); return Files.store(data); } });
  await a.beside.start(); a.heroes.sync([{ sheet: sheet("x"), player: "Ana" }], GAME); a.heroes.sync([{ sheet: sheet("y"), player: "Ana" }], GAME);
  assert.equal(a.files().length, 2); await new Promise(r => setTimeout(r, 100)); assert.equal(a.warned.length, 1, "said once"); assert.match(a.warned[0], /in their files.*no database today/);
  broken = false; await new Promise(r => setTimeout(r, 100)); await a.beside.close();
  assert.deepEqual(Object.keys(await kept(data)).sort(), ["x", "y"]);
});

test("one hero that the database refuses holds up no other", async t => {
  const data = folder(t), a = setup(data, { open: async () => { const s = await Files.store(data), { StorageError } = require("../../storage/contract.js");
    return { ...s, call: (op, args) => (op === "hero.put" && args.heroId === "bad" ? Promise.reject(new StorageError("CONSTRAINT", "too odd")) : s.call(op, args)) }; } });
  await a.beside.start(); a.heroes.sync([{ sheet: sheet("bad"), player: "Ana" }, { sheet: sheet("good"), player: "Ana" }], GAME); await a.beside.close();
  assert.deepEqual(Object.keys(await kept(data)), ["good"]); assert.equal(a.warned.length, 1); assert.equal(a.files().length, 2);
});

// (told to stop as Docker does it; Windows has no such signal)
test("a server with BUILDERS=1 has the heroes of the running game in the database when it stops", { skip: process.platform === "win32" }, async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), dir = path.join(f.data, "saved-heroes");
  await f.action({ type: "sheet", sheet: { id: "hero-one-01", name: "Tessaly Reed", cls: "Wizard", level: 1, hp: 7, hpMax: 7 } }, "Player One", "player");
  await until("the hero is saved", () => fs.existsSync(dir) && fs.readdirSync(dir).some(x => x.endsWith(".json"))); await f.s.stop();
  const [file] = fs.readdirSync(dir).filter(x => x.endsWith(".json")), text = fs.readFileSync(path.join(dir, file), "utf8");
  assert.deepEqual(await kept(f.data), { "hero-one-01": JSON.parse(text) });
  fs.unlinkSync(path.join(dir, file)); fs.unlinkSync(f.stateFile); // the game and the file are lost, the database is not
  await f.s.start(); await until("the hero is back", () => fs.existsSync(path.join(dir, file))); assert.equal(fs.readFileSync(path.join(dir, file), "utf8"), text);
});
