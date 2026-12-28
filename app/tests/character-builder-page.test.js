// Run from repository root: node --test app/tests/character-builder-page.test.js
// The Character Builder page (docs/character-builder.md): a hero made with no game is worked out in the browser exactly as the
// server works it out, keeps the entries its maker added, and goes into a game whole.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Shelf = require("../client/hero-shelf.js");
const { apiFixture } = require("./api-test-kit.js");
const CLIENT = path.join(__dirname, "..", "client");

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==";
const build = equipment => ({ version: 1, ruleset: "5e-2014", race: { id: "human" }, backgroundId: null, baseAbilities: { str: 10, dex: 15, con: 14, int: 12, wis: 13, cha: 8 }, abilityMethod: "standard",
  advancement: [{ classId: "rogue" }, { classId: "rogue" }], subclasses: {}, choices: { skills: { rogue: ["Stealth", "Perception", "Acrobatics", "Deception"] }, tools: {}, options: {} }, equipment, spells: [] });

test("a sheet on the shelf holds only a sheet's own parts, each of its kind", () => {
  const s = Shelf.tidy({ id: "hero-1", name: "  ", level: 99, ac: "18", hpMax: 12.4, owner: "Player One", token: "x", notes: { a: 1 }, abil: { str: 99, __proto__x: 1 }, skills: { Stealth: 2, Arcana: 7 }, attacks: [null, { name: "Bow", hit: "5", dmg: 6 }], build: "no" });
  assert.deepEqual([s.name, s.level, s.ac, s.hpMax, s.notes], ["New hero", 20, undefined, 12, ""]);
  assert.deepEqual([s.abil.str, s.skills.Stealth, s.skills.Arcana], [30, 2, 0]);
  assert.deepEqual(s.attacks, [{ name: "Bow", hit: 0, dmg: "6" }]);
  for (const k of ["owner", "token", "build"]) assert.equal(k in s, false, k);
});

test("a picture is shown only when it is one; a copy is a hero of its own; the same hero is recognized", () => {
  assert.match(Shelf.pictureSrc({ type: "image/png", data: png }), /^data:image\/png;base64,/);
  for (const p of [null, { type: "image/svg+xml", data: png }, { type: "image/png", data: 'x" onerror="' }, { url: "https://example.com/x.png" }]) assert.equal(Shelf.pictureSrc(p), "");
  const one = { id: "hero-1", updatedAt: "a", sheet: { id: "hero-1", name: "Quill", level: 2 }, picture: null }, two = Shelf.copyOf(one, "hero-2", "b");
  assert.deepEqual([two.id, two.sheet.id, two.sheet.name, one.sheet.name], ["hero-2", "hero-2", "Quill (copy)", "Quill"]);
  assert.equal(Shelf.same(one, { id: "other", sheet: { level: 2, name: "Quill", id: "other" }, picture: null }), true);
  assert.equal(Shelf.same(one, two), false);
});

test("made without a game, then brought into one: the numbers are the server's own and the added weapon is there", { timeout: 120000 }, async t => {
  const f = await apiFixture(t), kept = new Map(), own = [];
  const page = vm.createContext({ console, structuredClone, Response, URL, setTimeout, clearTimeout, document: { querySelector: () => ({}) }, fetch: p => f.get(p) });
  const run = (code, name) => vm.runInContext(code, page, { filename: name });
  run(await (await f.get("/engine/bundle.js")).text(), "bundle.js");
  for (const file of ["sheet-sync.js", "hero-shelf.js"]) run(fs.readFileSync(path.join(CLIENT, file), "utf8"), file);
  // the browser's store, in memory
  page.HeroShelf.own = async () => own; page.HeroShelf.putOwn = async x => { own.splice(0, own.length, ...x); };
  page.Characters = { record: id => kept.get(id) || null, keep: async r => { kept.set(r.id, r); } };
  run(fs.readFileSync(path.join(CLIENT, "characters-host.js"), "utf8"), "characters-host.js");
  const send = async a => { page.a = a; return run("send(a)"); };

  assert.equal((await send({ type: "customAdd", entry: { kind: "weapon", name: "Moon Blade", weaponKind: "melee", category: "simple", damage: "1d8", damageType: "slashing", attackBonus: 1 } })).status, 204);
  const blade = (await run('BuilderLists.options("weapon")')).find(o => o.name === "Moon Blade").id;
  const id = "hero-page-01";
  assert.equal((await send({ type: "sheet", sheet: { id, name: "Quill", notes: "a promise", build: build([{ id: blade, equipped: true }, { id: "leather", equipped: true }]) } })).status, 204);
  kept.get(id).picture = { type: "image/png", data: png };
  const bad = await send({ type: "sheet", sheet: { id: "hero-page-02", name: "X", build: { version: 1, ruleset: "5e-2024" } } });
  assert.equal(bad.status, 400); assert.equal(kept.has("hero-page-02"), false, "a build that cannot be read is not kept");
  assert.equal((await send({ type: "heroLoad", id })).status, 400, "nothing of a game is done here");

  page.r = kept.get(id);
  const text = JSON.stringify(await run("HeroShelf.file(r, DiabolicEngine)"));
  assert.match(JSON.parse(text).attribution, /System Reference Document 5\.1/);
  assert.deepEqual(JSON.parse(text).content, [{ id: blade, name: "Moon Blade" }]);
  const one = await f.screen("player", "Player One"), h = { "x-connection": one.id };
  const got = await f.post("/api/saved-heroes/import?step=apply", text, h), said = await got.json();
  assert.deepEqual([got.status, said.state, said.missing, said.picture], [200, "new", [], true]);
  assert.equal((await f.post("/api/action", { type: "heroLoad", id }, h)).status, 200);
  const dm = await f.screen("dm", "Test DM"), there = dm.hello.state.sheets.find(s => s.id === id), here = JSON.parse(JSON.stringify(kept.get(id).sheet));
  for (const k of ["name", "cls", "race", "level", "ac", "hpMax", "speed", "abil", "saves", "skills", "attacks", "features", "inventory", "notes"]) assert.deepEqual(there[k], here[k], k);
  assert.ok(there.attacks.some(a => a.name === "Moon Blade"));
});
