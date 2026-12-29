// Run from repository root: node --test app/tests/character-builder-server.test.js
// A sheet may carry a build record. The running server serves the rules engine to the browser, checks and size-limits the
// build, derives the sheet's numbers from it on every save, keeps play state, honours overrides, and leaves a sheet without a
// build exactly as it was.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { spawn } = require("node:child_process");
const { deriveSheet } = require("../engine/derive-sheet.js");
const BuildSheet = require("../engine/build-sheet.js");
const { actionHeaders, said } = require("./server-test-kit.js"); // actions carry the sender's connection, as the page sends them

const app = path.join(__dirname, "..");
const SRD_DIR = path.join(app, "catalogs", "srd-5.1");
const srd = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"].map(f => [f, JSON.parse(fs.readFileSync(path.join(SRD_DIR, f + ".json"), "utf8"))]));
const plain = v => JSON.parse(JSON.stringify(v));

// The server takes a free port itself (PORT=0) and says which; a port found free beforehand could be taken by another test
// file before the server opened it. It is given twenty seconds to start, as the suite runs many servers at once.
async function start() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "builder-server-"));
  fs.mkdirSync(path.join(root, "content")); fs.mkdirSync(path.join(root, "data"));
  const child = spawn(process.execPath, [path.join(app, "server.js")], { env: { ...process.env, PORT: "0", CONTENT_DIR: path.join(root, "content"), DATA_DIR: path.join(root, "data"), BOOKS_DIR: path.join(root, "no-books") } });
  const out = { text: "" };
  child.stdout.on("data", d => { out.text += d; }); child.stderr.on("data", d => { out.text += d; });
  let base;
  for (const end = Date.now() + 20000; Date.now() < end && !/ on :\d+/.test(out.text);) await new Promise(r => setTimeout(r, 50));
  base = "http://127.0.0.1:" + (out.text.match(/ on :(\d+)/) || [])[1];
  const stop = async () => { await new Promise(r => { if (child.exitCode !== null) return r(); child.once("exit", r); child.kill(); }); fs.rmSync(root, { recursive: true, force: true }); };
  if (!/ on :\d+/.test(out.text)) { await stop(); throw new Error("the server did not start: " + out.text); }
  // the first message of the event stream carries the whole state
  const hello = async (role = "dm") => {
    const ac = new AbortController(), r = await fetch(base + "/api/events?role=" + role + "&name=Tester", { signal: ac.signal });
    const reader = r.body.getReader(); let text = "";
    while (!text.includes("\n\n")) { const { value, done } = await reader.read(); if (done) break; text += Buffer.from(value).toString("utf8"); }
    ac.abort();
    return JSON.parse(text.slice(text.indexOf("data: ") + 6, text.indexOf("\n\n"))).state;
  };
  return { base, out, stop, hello,
    post: async a => { const r = await fetch(base + "/api/action", { method: "POST", headers: await actionHeaders(base, a.role, a.who), body: JSON.stringify(a) }); return [r.status, said(await r.text())]; },
    sheet: async id => (await hello()).sheets.find(s => s.id === id) };
}

const fighter = extra => ({ version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Dwarvish", "Giant"] },
  baseAbilities: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 }, advancement: [{ classId: "fighter" }],
  choices: { skills: { fighter: ["Athletics", "Perception"] }, options: { fighter: { "fighting-style": ["defense"] } } },
  equipment: ["chain-mail", "shield", "longsword"], ...extra });
const legacy = () => ({ id: "legacy-1", name: "Old Hand", cls: "Fighter", race: "Human", level: 3, hp: 20, hpMax: 28, ac: 17, speed: 30, hitDice: "3d10",
  abil: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 }, saves: { str: true, con: true }, skills: { Athletics: 1 }, attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }],
  death: { s: 0, f: 0 }, features: "Second Wind", spells: "", inventory: "Rope", notes: "A note" });

let server;
test.before(async () => { server = await start(); });
test.after(async () => { await server.stop(); });

test("GET /engine/bundle.js: the engine for the browser, revalidated with an ETag, and it derives what the server derives", async () => {
  const r = await fetch(server.base + "/engine/bundle.js"), text = await r.text(), etag = r.headers.get("etag");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /^text\/javascript/);
  assert.equal(r.headers.get("cache-control"), "no-cache");
  assert.match(etag, /^"[0-9a-f]{40}"$/);
  const again = await fetch(server.base + "/engine/bundle.js", { headers: { "If-None-Match": etag } });
  assert.equal(again.status, 304);
  assert.equal(await again.text(), "");
  assert.equal((await fetch(server.base + "/engine/bundle.js", { headers: { "If-None-Match": '"other"' } })).status, 200);
  const page = vm.createContext({ structuredClone }); // what a browser page has; no require, module or process
  vm.runInContext(text, page);
  const E = vm.runInContext("DiabolicEngine", page);
  assert.deepEqual(Object.keys(E).sort(), ["abilities", "build", "buildSheet", "backgrounds", "classes", "contentEffects", "derive", "effects", "featureNotes", "heroGrowth", "heroSpells", "homebrewClass", "itemEffects", "multiclass", "options", "races", "spellcasting", "subclasses", "contentCatalog", "rulesCatalog", "rulesets", "contentContract", "contentOrigins", "heroFile", "classText", "legacyLevel"].sort());
  assert.equal(vm.runInContext("DeriveSheet === DiabolicEngine.derive", page), true);
  page.build = fighter(); page.catalogs = BuildSheet.catalogsFor(srd, []);
  const inPage = plain(vm.runInContext("DeriveSheet.deriveSheet(build, catalogs)", page));
  assert.deepEqual(inPage, plain(deriveSheet(fighter(), BuildSheet.catalogsFor(srd, []))));
  assert.equal(inPage.ac.value, 19);
  assert.deepEqual(vm.runInContext("DiabolicEngine.abilities.STANDARD.slice()", page).length, 6);
});

test("a sheet without a build is stored exactly as before and is never converted", async () => {
  assert.equal((await server.post({ type: "sheet", who: "Ann", sheet: legacy() }))[0], 204);
  const s = await server.sheet("legacy-1");
  assert.deepEqual(Object.keys(s).sort(), ["abil", "ac", "attacks", "cls", "conditions", "death", "features", "hitDice", "hp", "hpMax", "id", "insp", "inventory", "level", "name", "notes", "owner", "race", "rev", "room", "saves", "skills", "speed", "spellAbil", "spells", "temp", "token"].sort());
  for (const [k, v] of Object.entries(legacy())) assert.deepEqual(s[k], k === "saves" ? { str: true, dex: false, con: true, int: false, wis: false, cha: false } : v, k);
  // build: null is no build
  await server.post({ type: "sheet", who: "Ann", sheet: { ...legacy(), build: null, play: { used: { "slot:1": 2 } } } });
  const again = await server.sheet("legacy-1");
  assert.equal("build" in again, false); assert.equal("play" in again, false);
  assert.equal(again.ac, 17);
  // the party-wide level up raises its level and its hit points (a d10 class with Constitution 14: 6 + 2), and never adds a build
  await server.post({ type: "levelUp", who: "DM", role: "dm" });
  const up = await server.sheet("legacy-1");
  assert.deepEqual([up.level, up.hpMax, up.hp, up.hitDice, up.ac, "build" in up], [4, 36, 28, "4d10", 17, false]);
});

test("a build is checked: what the engine cannot read, or what is too large, is refused and nothing is stored", async () => {
  const bad = [
    [{ ...fighter(), version: 2 }, /Unsupported character build version/],
    [{ ...fighter(), advancement: [{ classId: "artificer" }] }, /Unknown core class/],
    [{ ...fighter(), advancement: [] }, /Invalid advancement history/],
    [{ ...fighter(), baseAbilities: { str: 40, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, /Invalid str/],
    [{ ...fighter(), race: { id: "Not An Id" } }, /Invalid race/],
    [{ ...fighter(), equipment: "longsword" }, /Invalid equipment/],
    [{ ...fighter(), overrides: { ac: "high" } }, /Invalid overrides/],
    [{ ...fighter(), equipment: Array.from({ length: 401 }, () => "dagger") }, /too long/],
    [{ ...fighter(), equipment: Array.from({ length: 300 }, (_, i) => ({ id: "dagger", name: "A dagger with a very long name indeed, number " + i + " of a great many daggers in this pack" })) }, /too large/],
    ["fighter", /Invalid build/],
  ];
  for (const [build, reason] of bad) {
    const [status, text] = await server.post({ type: "sheet", who: "Ann", sheet: { id: "refused-1", name: "Nobody", build } });
    assert.equal(status, 400, JSON.stringify(build).slice(0, 80));
    assert.match(text, /^Character build not saved: /);
    assert.match(text, reason);
  }
  assert.equal(await server.sheet("refused-1"), undefined);
  // unknown keys are dropped, known ones are kept
  await server.post({ type: "sheet", who: "Ann", sheet: { id: "cleaned-1", name: "Tidy", build: { ...fighter(), junk: { a: 1 }, abilityMethod: "standard", inventoryNotes: "15 gp" } } });
  const s = await server.sheet("cleaned-1");
  assert.equal("junk" in s.build, false);
  assert.equal(s.build.abilityMethod, "standard");
  assert.match(s.inventory, /15 gp$/);
  assert.ok(JSON.stringify(s.build).length < BuildSheet.BUILD_LIMIT);
});

test("on save the numbers come from the build, and every existing field is filled", async () => {
  // what the client sends for a new guided character: hit points far above any maximum, which the server brings down to it
  assert.deepEqual(await server.post({ type: "sheet", who: "Ann", sheet: { id: "built-1", name: "Brakka", hp: 999, ac: 3, hpMax: 1, level: 9, cls: "typed", build: fighter() } }), [204, ""]);
  const s = await server.sheet("built-1");
  assert.deepEqual([s.cls, s.race, s.level, s.ac, s.hpMax, s.hp, s.speed, s.hitDice], ["Fighter 1", "Human", 1, 19, 12, 12, 30, "1d10"]);
  assert.deepEqual(s.abil, { str: 16, dex: 14, con: 15, int: 11, wis: 13, cha: 9 });
  assert.deepEqual(s.saves, { str: true, dex: false, con: true, int: false, wis: false, cha: false });
  assert.deepEqual([s.skills.Athletics, s.skills.Perception, s.skills.Insight, s.skills.Religion, s.skills.Stealth], [1, 1, 1, 1, 0]);
  assert.deepEqual(s.attacks[0], { name: "Longsword", hit: 5, dmg: "1d8+3 slashing" });
  assert.deepEqual(s.classes, [{ classId: "fighter", level: 1 }]);
  assert.match(s.features, /Second Wind \(1 \/ short or long rest\)/);
  assert.match(s.inventory, /Chain Mail/i);
  assert.deepEqual(s.play, { used: {} });
  assert.equal(s.owner, "Ann");
  // the hero's token, initiative and the level display read those same fields
  const state = await server.hello();
  assert.ok(state.tokens.some(t => t.sheetId === "built-1"));
});

test("play state is kept: hit points, temporary hit points, death saves and what was used are only brought into range", async () => {
  const cleric = n => ({ ...fighter(), baseAbilities: { str: 10, dex: 10, con: 14, int: 10, wis: 15, cha: 12 }, advancement: Array.from({ length: n }, () => ({ classId: "cleric" })),
    subclasses: { cleric: "life" }, choices: { skills: { cleric: ["History", "Medicine"] } }, equipment: ["scale-mail", "shield", "mace"] });
  await server.post({ type: "sheet", who: "Ann", sheet: { id: "play-1", name: "Sister Ro", hp: 999, build: cleric(5) } });
  let s = await server.sheet("play-1");
  assert.deepEqual([s.level, s.hpMax, s.hp], [5, 38, 38]); // 8 + 4 x 5, +2 Constitution a level
  // hurt, with temporary hit points, a death save and slots and a feature used
  await server.post({ type: "sheet", who: "Ann", sheet: { ...s, hp: 11, temp: 4, death: { s: 1, f: 2 }, play: { used: { "slot:1": 3, "slot:3": 9, "slot:7": 1, "f:class:cleric:channel-divinity": 1, nonsense: 4 } } } });
  s = await server.sheet("play-1");
  assert.deepEqual([s.hp, s.temp, s.death], [11, 4, { s: 1, f: 2 }]);
  assert.deepEqual(s.play, { used: { "slot:1": 3, "slot:3": 2, "f:class:cleric:channel-divinity": 1 } }); // level 3 slots: only 2; no level 7 slots
  // a level gained in the builder: the maximum rises, current hit points do not
  await server.post({ type: "sheet", who: "Ann", sheet: { ...s, build: cleric(6) } });
  s = await server.sheet("play-1");
  assert.deepEqual([s.level, s.hpMax, s.hp, s.temp, s.play.used["slot:1"]], [6, 45, 11, 4, 3]);
  // levels taken away: hit points and used slots come down to the new maximums and no further
  await server.post({ type: "sheet", who: "Ann", sheet: { ...s, hp: 40, build: cleric(2) } });
  s = await server.sheet("play-1");
  assert.deepEqual([s.level, s.hpMax, s.hp], [2, 17, 17]);
  assert.deepEqual(s.play, { used: { "slot:1": 3, "f:class:cleric:channel-divinity": 1 } });
  // the party-wide level up adds a level of the starting class to the build and heals nobody
  await server.post({ type: "sheet", who: "Ann", sheet: { ...s, hp: 9 } });
  await server.post({ type: "levelUp", who: "DM", role: "dm" });
  s = await server.sheet("play-1");
  assert.deepEqual([s.level, s.build.advancement.length, s.cls, s.hpMax, s.hp], [3, 3, "Cleric 3", 24, 9]);
});

test("overrides win over the derived numbers, and an ability override carries through", async () => {
  await server.post({ type: "sheet", who: "Ann", sheet: { id: "over-1", name: "Tuned", hp: 999, build: fighter({ overrides: { ac: 21, hpMax: 30, speed: 40, "abilities.str": 20 } }) } });
  const s = await server.sheet("over-1");
  assert.deepEqual([s.ac, s.hpMax, s.hp, s.speed, s.abil.str], [21, 30, 30, 40, 20]);
  assert.deepEqual(s.attacks[0], { name: "Longsword", hit: 7, dmg: "1d8+5 slashing" });
  // taking the overrides away brings the derived numbers back
  await server.post({ type: "sheet", who: "Ann", sheet: { ...s, build: fighter() } });
  const back = await server.sheet("over-1");
  assert.deepEqual([back.ac, back.hpMax, back.hp, back.speed, back.abil.str], [19, 12, 12, 30, 16]);
});

test("campaign content added at the table is derived like SRD content; taking the build off leaves a hand-filled sheet", async () => {
  assert.equal((await server.post({ type: "customAdd", who: "Ann", entry: { kind: "weapon", name: "Moon Blade", category: "martial", weaponKind: "melee", damage: "1d10", damageType: "radiant", attackBonus: 1, damageBonus: 1 } }))[0], 204);
  assert.equal((await server.post({ type: "customAdd", who: "Ann", entry: { kind: "feat", name: "Hardy", abilityBonus: { con: 1 }, hpPerLevel: 2 } }))[0], 204);
  assert.equal((await server.post({ type: "customAdd", who: "DM", role: "dm", entry: { kind: "magic-item", name: "Ring of Warding", attunement: true, acBonus: 1, saveBonus: 1, dmOnly: true } }))[0], 204);
  const list = async kind => (await (await fetch(server.base + "/api/rules-catalog?role=dm&kind=" + kind)).json()).options.find(o => o.source === "custom");
  const blade = await list("weapon"), hardy = await list("feat"), ring = await list("magic-item");
  assert.deepEqual(hardy.abilityBonus, { con: 1 });
  const build = fighter({ equipment: ["chain-mail", blade.id, { id: ring.id, attuned: true }], feats: [hardy.id] });
  await server.post({ type: "sheet", who: "Ann", sheet: { id: "custom-1", name: "Lune", hp: 999, build } });
  let s = await server.sheet("custom-1");
  assert.deepEqual(s.attacks[0], { name: "Moon Blade", hit: 6, dmg: "1d10+4 radiant" });
  assert.deepEqual([s.abil.con, s.hpMax, s.ac], [16, 15, 18]); // 10 + 3 Constitution + 2 Hardy; chain mail 16 + Defense 1 + ring 1
  assert.match(s.features, /Hardy/);
  // the same sheet sent back without its build is an ordinary sheet again, with the numbers it had
  const { build: gone, play, ...rest } = s;
  await server.post({ type: "sheet", who: "Ann", sheet: { ...rest, ac: 12 } });
  s = await server.sheet("custom-1");
  assert.deepEqual(["build" in s, "play" in s, s.ac, s.hpMax, s.attacks[0].name], [false, false, 12, 15, "Moon Blade"]);
});

test("a new built hero sent without hit points starts at its maximum; one sent with them keeps them", async () => {
  // found by the Phase 11 live test: a hero made through the API, without hp, started at the plain sheet's 10 of 12
  assert.deepEqual(await server.post({ type: "sheet", who: "Ann", sheet: { id: "built-nohp", name: "Edda", build: fighter() } }), [204, ""]);
  let s = await server.sheet("built-nohp");
  assert.deepEqual([s.hpMax, s.hp], [12, 12]);
  assert.deepEqual(await server.post({ type: "sheet", who: "Ann", sheet: { id: "built-hurt", name: "Edda Two", hp: 5, build: fighter() } }), [204, ""]);
  assert.equal((await server.sheet("built-hurt")).hp, 5);
  // a hero already in the game sent again without hit points is neither healed nor hurt
  s = await server.sheet("built-hurt");
  const { hp: _hp, ...rest } = s;
  assert.deepEqual(await server.post({ type: "sheet", who: "Ann", sheet: rest }), [204, ""]);
  assert.equal((await server.sheet("built-hurt")).hp, 5);
});
