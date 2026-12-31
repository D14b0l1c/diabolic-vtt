// Run from repository root: node --test app/tests/storage/content-details.test.js
// The tables for each kind beside the definitions: every entry of every shipped collection has its rows, made from its data and from
// nothing else; collections share the tables and are never mixed; lists by kind, and what a player is not told; the upgrade of an
// older database, stopped in the middle or not; and the people and monsters with a class of the content contract.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Contract = require("../../engine/content-contract.js");
const ImportFormats = require("../../engine/import-formats.js");
const Npc = require("../../engine/npc.js");
const Statblock = require("../../engine/monster-statblock.js");
const Packs = require("../../engine/built-in-packs.js");
const Classes = require("../../engine/classes-2014.js");
const Races = require("../../engine/races-2014.js");
const Details = require("../../storage/sqlite/details.js");
const Migrations = require("../../storage/sqlite/migrations/index.js");
const Repository = require("../../storage/repositories/content.js");
const Games = require("../../storage/repositories/games.js");
const BuiltIn = require("../../storage/built-in.js");
const { installed, opened, raw, refusal } = require("./storage-kit.js");

const ROOT = path.join(__dirname, "../../.."), json = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const loaded = Object.fromEntries(BuiltIn.load().map(c => [c.id, c])), WINTER = "winter-wonderland", HALLOWEEN = "halloween-haunted-mansion", SRD = "srd-5-1";
const absent = id => !loaded[id].pack && "the campaign is not in this checkout";
const pack = (source, version, entries, more = {}) => ({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: source }, packVersion: version, ruleset: "5e-2014", license: { id: "CC0-1.0", redistribution: "allowed" }, entries, ...more });
const all = (db, sql, ...values) => db.prepare(sql).all(...values).map(r => ({ ...r }));
const names = found => found.map(e => e.name);

// An open database with these shipped collections and one game. publish() keeps a pack of somebody and answers its release.
async function library(t, shipped = [], options = {}) {
  const { dir, file } = await installed(t, options), storage = await opened(t, dir), repo = Repository.create(storage), releases = {}, creators = {};
  if (!options.steps) await Games.create(storage).addGame({ gameId: "main", layout: "root", ruleset: "5e-2014" });
  for (const r of await BuiltIn.publishAll(storage, shipped.map(id => loaded[id]))) { assert.equal(r.status, "published", r.problems.join()); releases[r.id] = r.release; }
  const publish = async (value, author = "Harbor Lab") => {
    creators[author] ??= (await repo.addCreator({ principal: "dm", name: author })).creatorId;
    const r = await repo.publish(value, { principal: "dm", creatorId: creators[author] });
    assert.equal(r.status, "published", JSON.stringify(r.findings));
    return r.release;
  };
  const use = async (ids, choose) => { const r = await repo.setGameReleases({ principal: "dm", gameId: "main", releases: ids, choose }); assert.notEqual(r.status, "refused", JSON.stringify(r.findings)); };
  const find = (kind, filters, more = {}) => repo.findDefinitions({ gameId: "main", role: "dm", kind, filters, limit: 1000, ...more });
  return { dir, file, storage, repo, releases, publish, use, find };
}
const rowsPer = (file, release) => raw(file, db => Object.fromEntries(Details.TABLES.map(n => [n, db.prepare(`SELECT count(*) AS n FROM ${n} WHERE release_id = ?`).get(release).n]).filter(([, n]) => n)));
const entry = (kind, id, data = {}, more = {}) => ({ kind, id, name: id, data, ...more });

// ---------- the standard and the columns ----------
test("every field of the standard sheets has a column or was decided to have none, and its example fills its column", () => {
  // the detail tables are of step 4, and what a condition does came with the step for own NPCs and conditions;
  // what a thing of any kind does, the hazards and what a campaign made up came with step 9
  const columns = {}, sql = Migrations.loadMigrations().filter(m => ["content-details", "own-npcs-and-conditions", "effects-and-hazards"].includes(m.name)).map(m => m.sql).join("\n");
  for (const [, table, body] of sql.matchAll(/CREATE TABLE (\w+) \(\n([^]*?)\n\)/g)) if (!/^ {2}game_id /m.test(body)) columns[table] = [...body.matchAll(/^ {2}([a-z_]+) (?:TEXT|INTEGER|REAL)/gm)].map(m => m[1]);
  for (const kind of ImportFormats.KINDS) {
    const standard = ImportFormats.of(kind), { fields, tables } = Details.KINDS[kind];
    // name and dmOnly are columns of definitions
    assert.deepEqual(standard.map(f => f.key).filter(k => k !== "name" && k !== "dmOnly" && !Object.hasOwn(fields, k)), [], `${kind}: decide in sqlite/details.js whether this field gets a column`);
    assert.deepEqual(Object.keys(fields).filter(k => !standard.some(f => f.key === k)), [], `${kind}: no such field in import-formats.js`);
    for (const [field, to] of Object.entries(fields)) for (const c of [to].flat().filter(Boolean)) { const [table, column] = c.split("."); assert.ok(tables.includes(table) && columns[table].includes(column), `${kind} ${field}: ${c}`); }
    // each field alone, with the value its sheet gives as an example (a level of a class needs the class)
    for (const f of standard.filter(f => fields[f.key])) {
      const [a, b] = f.key.split("/"), data = { ...((f.key === "classLevel" || (kind === "npc" && f.key === "level")) && { class: "wizard" }), [a]: b ? { [b]: f.example } : f.example }, rows = Details.rowsOf(kind, data);
      assert.ok([fields[f.key]].flat().some(c => rows.some(([t, r]) => `${t}.${Object.keys(r).find(k => c === t + "." + k && r[k] !== null)}` === c)), `${kind} ${f.key}: ${JSON.stringify(f.example)} is in none of its columns`);
    }
  }
  assert.deepEqual(Object.keys(Details.KINDS).filter(k => !Contract.KINDS.includes(k)), []);
  assert.deepEqual(Object.keys(columns).sort(), [...Details.TABLES, "release_details"].sort());
});

test("a value goes to the column that means it, and one that does not fit leaves it empty", () => {
  const row = (kind, data, table) => Details.rowsOf(kind, data).filter(([t]) => t === (table ?? Details.KINDS[kind].tables[0])).map(([, r]) => r), one = (...a) => row(...a)[0];
  const s = one("spell", { level: 0, school: "Evocation", components: ["V", "M"], duration: "1 minute", concentration: true, save: "dex" });
  assert.deepEqual([s.level, s.school, s.verbal, s.somatic, s.material, s.concentration, s.ritual, s.save, s.range], [0, "evocation", 1, 0, 1, 1, 0, "dex", null]);
  const m = one("monster", { size: "Large", type: "Dragon", ac: 17, speed: "30 ft., climb 20 ft., fly 60 ft. (hover)", cr: "1/4", senses: "darkvision 60 ft., passive Perception 14", abilities: { str: 18 }, class: "Wizard", classLevel: 9 });
  assert.deepEqual([m.form, m.size, m.type, m.walk, m.climb, m.fly, m.swim, m.hover, m.challenge_num, m.challenge_den, m.darkvision, m.passive_perception, m.str, m.dex, m.class, m.class_level], ["stat-block", "large", "dragon", 30, 20, 60, null, 1, 1, 4, 60, 14, 18, null, "wizard", 9]);
  assert.deepEqual(["1/8", "1/2", 0, "30", "1/3", "3/4", "31", "x"].map(cr => { const r = one("monster", { cr }); return [r.challenge_num, r.challenge_den]; }), [[1, 8], [1, 2], [0, 1], [30, 1], ...Array(4).fill([null, null])]);
  assert.deepEqual([one("item", { cost: { amount: 1, unit: "sp" }, weight: "1\u00bd lb." }).cost_copper, one("item", { cost: { amount: 1, unit: "sp" }, weight: "1\u00bd lb." }).weight, one("item", { cost: { amount: 0.5, unit: "cp" } }).cost_copper], [10, 1.5, null]);
  assert.deepEqual(row("magic-item", { rarity: ["Rare", "legendary", "rare"] }, "magic_item_rarities").map(r => r.rarity), ["rare", "legendary"]);
  const w = one("weapon", { range: [30, 120], category: "Martial", properties: ["Thrown"], versatile: "1d10" });
  assert.deepEqual([w.range_normal, w.range_long, w.category, w.versatile], [30, 120, "martial", "1d10"]);
  assert.deepEqual([one("npc", { race: "Human", class: "warlock", level: 5, sheet: { ac: 13, hpMax: 40 } })].map(n => [n.race, n.class, n.level, n.ac, n.hp, n.stats]), [["Human", "warlock", 5, 13, 40, "sheet"]]);
  assert.equal(one("npc", { level: 5 }).level, null, "a level of no class");
});

test("whatever a pack holds in its data is kept, exported with its digest, and never refused by a detail table", async t => {
  const { repo, storage, publish } = await library(t);
  const values = [null, true, -1, 0.5, 9e15, "", " ", "x", "TINY", "a\u0000B", "\u0130X", "1/2", [], [null, 1, "x", "X", " ", {}, [5, 1]], { max: -3, str: 99, type: "full", kind: "rounds", rounds: 0, amount: 1e14, unit: "pp", name: "x", level: 99 }];
  const entries = [];
  for (const kind of Object.keys(Details.KINDS)) {
    const fields = [...Object.keys(Details.KINDS[kind].fields ?? {}).map(f => f.split("/")[0]), "form", "profile", "subraceOf", "levels", "race", "class", "level", "classLevel", "statBlock", "sheet", "monster", "bonus", "duration"];
    values.forEach((v, i) => entries.push(entry(kind, "all-" + i, Object.fromEntries(fields.map(f => [f, v]))), entry(kind, "mixed-" + i, Object.fromEntries(fields.map((f, n) => [f, values[(n * 7 + i) % values.length]])))));
    entries.push(entry(kind, "empty"));
    for (const form of ["levels", "formula", "later"]) if (kind === "monster") for (const [i, profile] of [...values, { attacks: [null, { name: "Bite" }], powers: [{ name: "x", level: -1, kind: "y" }], abilities: 5, type: "Large" }].entries()) entries.push(entry(kind, form + "-" + i, { form, profile }));
  }
  const odd = pack("odd", "1.0.0", entries), release = await publish(odd);
  assert.equal((await repo.exportRelease(release, { principal: "dm" })).digest, Contract.packDigest(odd));
  assert.deepEqual(await repo.checkDetails(), { ok: true, releases: [], wrong: [] });
  assert.equal((await storage.call("database.check")).ok, true);
});

// ---------- the shipped collections ----------
test("the SRD: a row for every entry of every file and for the rules in the engine, and what they say", async t => {
  const { file, repo, storage, use, find, releases } = await library(t, [SRD]), files = Object.fromEntries(fs.readdirSync(path.join(ROOT, "app/catalogs/srd-5.1")).filter(f => f.endsWith(".json")).map(f => [f.slice(0, -5), json("app/catalogs/srd-5.1/" + f)]));
  await use([releases[SRD]]);
  const races = Object.values(Races.raceData()), sum = list => list.reduce((n, x) => n + x, 0), count = (list, k) => sum(list.map(x => (x[k] || []).length));
  const kinds = loaded[SRD].pack.entries.reduce((n, e) => ({ ...n, [e.kind]: (n[e.kind] || 0) + 1 }), {});
  const want = { race_details: races.length + sum(races.map(r => Object.keys(r.subraces || {}).length)), class_details: Classes.listClasses().length, subclass_details: kinds.subclass, background_details: 1, feat_details: files.feats.length, condition_details: files.conditions.length,
    spell_details: files.spells.length, spell_classes: count(files.spells, "classes"), item_details: sum(["gear", "tools", "packs", "mounts-vehicles"].map(f => files[f].length)), magic_item_details: files["magic-items"].length,
    magic_item_rarities: sum(files["magic-items"].map(m => [m.rarity].flat().length)), weapon_details: files.weapons.length, weapon_properties: count(files.weapons, "properties"), armor_details: files.armor.length, monster_details: files.monsters.length,
    monster_features: sum(["traits", "actions", "reactions", "legendaryActions"].map(k => count(files.monsters, k))) };
  const { race_traits, class_features, ...there } = rowsPer(file, releases[SRD]);
  assert.deepEqual(there, want);
  assert.ok(race_traits > races.length && class_features > 100);
  assert.deepEqual([want.race_details, want.class_details, want.subclass_details], [13, 12, 12]);
  // the lists against the files
  const level = await find("spell", { level: 3, class: "wizard" });
  assert.deepEqual(names(level).sort(), files.spells.filter(s => s.level === 3 && s.classes.some(c => c.toLowerCase() === "wizard")).map(s => s.name).sort());
  const school = files.spells[0].school;
  assert.deepEqual(names(await find("spell", { school, ritual: true })).sort(), files.spells.filter(s => s.school === school && s.ritual).map(s => s.name).sort());
  assert.deepEqual(names(await find("monster", { challenge: "1/4", type: "beast" })).sort(), files.monsters.filter(m => String(m.cr) === "1/4" && m.type === "beast").map(m => m.name).sort());
  const value = cr => String(cr).split("/").map(Number).reduce((a, b) => a / b);
  assert.deepEqual(names(await find("monster", { challengeFrom: "1/2", challengeTo: "2", size: "Large" })).sort(), files.monsters.filter(m => value(m.cr) >= 0.5 && value(m.cr) <= 2 && m.size.toLowerCase() === "large").map(m => m.name).sort());
  assert.deepEqual(names(await find("magic-item", { rarity: "legendary" })).sort(), files["magic-items"].filter(m => [m.rarity].flat().includes("legendary")).map(m => m.name).sort());
  assert.deepEqual(names(await find("subrace", { race: "elf" })), ["High Elf"]);
  assert.deepEqual(names(await find("subclass", { class: "wizard" })).length, 1);
  assert.deepEqual(names(await find("spell", {}, { text: "FIREB" })), files.spells.filter(s => /fireb/i.test(s.name)).map(s => s.name));
  assert.deepEqual([(await find("spell", {}, { limit: 5 })).length, names(await find("spell", {}, { limit: 1, offset: 1 }))], [5, names(await find("spell", {}, { limit: 2 })).slice(1)]);
  const wizard = (await find("class")).find(c => c.name === "Wizard");
  assert.deepEqual([wizard.details.hit_die, wizard.details.casting_type, wizard.details.casting_ability, wizard.lists.class_features[0].level], [6, "full", "int", 1]);
  for (const [kind, filters] of [["spell", { level: "3" }], ["spell", { level: 10 }], ["spell", { rarity: "rare" }], ["monster", { challenge: "1/3" }], ["spell", { ritual: 1 }], ["map", {}], ["spell", { constructor: "x" }]]) await assert.rejects(find(kind, filters), refusal("INVALID_ARGUMENT"), JSON.stringify(filters));
  assert.deepEqual([(await repo.checkDetails()).ok, (await storage.call("database.check")).ok], [true, true]);
});

test("the SRD pack names no race, class, path or background that the engine's own list does not have", () => {
  const of = kind => loaded[SRD].pack.entries.filter(e => e.kind === kind).map(e => e.id).sort();
  assert.deepEqual(of("race"), ["dragonborn", "dwarf", "elf", "gnome", "half-elf", "half-orc", "halfling", "human", "tiefling"]);
  assert.deepEqual(of("class"), Classes.listClasses().map(c => c.id).sort());
  assert.deepEqual([of("subrace").length, of("subclass").length, of("background")], [4, 12, ["acolyte"]]);
});

test("a later version holds every entry of the first as it was, so a file that asks for the first gets it", { skip: absent(WINTER) || absent(HALLOWEEN) }, () => {
  // the digests of the entries as they were first published; the monsters of Winter Wonderland as they are since 1.0.1
  const FIRST = { [WINTER]: [23, "sha256:b406dd96952c7625e4526110f22c428ecd8dc6b0b8818d0b56b98d373ac96670"], [HALLOWEEN]: [20, "sha256:3af0a28f681ebe88f15efa2a9d92afe7846e41c82df57db2d1aae666fb35316c"], [SRD]: [1119, "sha256:5caa91f7dc138992fafa66eac19f036d52e7c221562e2c44c0ad4bcae380452f"] };
  const LATER = ["race", "subrace", "class", "subclass", "background"];
  for (const [id, [n, digest]] of Object.entries(FIRST)) {
    const entries = loaded[id].pack.entries.filter(e => id === SRD ? !LATER.includes(e.kind) : e.kind === "monster");
    assert.deepEqual([entries.length, Contract.digestOf(Contract.canonicalJson(entries))], [n, digest], id + ": an entry of the first version changed, so HOLDS in built-in-packs.js is no longer true");
    assert.ok(Packs.accepts(id, [id === SRD ? "5.1-1" : id === WINTER ? "1.0.1" : "1.0.0"], loaded[id].version) && !Packs.accepts(id, ["9"], loaded[id].version));
  }
  assert.ok(!Packs.accepts("harbor-lab", ["1.0.0"], "1.1.0"));
});

test("the campaigns: each has what its files hold, under its own release, and nothing of the other", { skip: absent(WINTER) || absent(HALLOWEEN) }, async t => {
  const { file, repo, use, find, releases } = await library(t, [WINTER, HALLOWEEN, SRD]);
  const content = (id, f) => json(`campaigns/${id}/content/${f}.json`), of = (id, kind) => loaded[id].pack.entries.filter(e => e.kind === kind);
  const written = id => content(id, "collection").entries, people = id => content(id, "game-start").sheets.filter(s => s.role === "npc").map(s => s.name);
  for (const id of [WINTER, HALLOWEEN]) {
    assert.deepEqual(of(id, "npc").map(e => e.name).sort(), [...new Set([...people(id), ...written(id).filter(e => e.kind === "npc").map(e => e.name)])].sort());
    assert.ok([...of(id, "npc"), ...of(id, "monster")].every(e => e.dmOnly === true), "nobody the players have not met is told");
    const rows = rowsPer(file, releases[id]);
    assert.deepEqual([rows.monster_details, rows.npc_details, rows.item_details, rows.feat_details], [of(id, "monster").length, of(id, "npc").length, of(id, "item").length, of(id, "feat").length || undefined]);
  }
  assert.equal(of(WINTER, "feat").length, content(WINTER, "lore-boosts").books.filter(b => b.stages.some(s => s.stage === "mastered")).length);
  for (const e of content(HALLOWEEN, "rules-catalog").entries) assert.ok(of(HALLOWEEN, e.kind).some(x => x.id === e.id && x.name === e.name), e.id);
  for (const f of ["room-materials"]) for (const id of [WINTER, HALLOWEEN]) for (const name of Object.keys(content(id, f).itemCards || {})) assert.ok(loaded[id].pack.entries.some(e => e.name === name), name);
  // a game has only the collections it uses, whatever else is in the same tables
  const from = async kind => [...new Set((await find(kind)).map(e => e.sourceId))].sort();
  await use([releases[HALLOWEEN]]);
  assert.deepEqual([await from("npc"), await from("monster"), await from("spell")], [[HALLOWEEN], [HALLOWEEN], []]);
  await use([releases[HALLOWEEN], releases[SRD]]); // the DM adds the SRD to a Halloween game
  assert.deepEqual([await from("npc"), await from("monster"), await from("spell")], [[HALLOWEEN], [HALLOWEEN, SRD], [SRD]]);
  await use([releases[WINTER]]);
  assert.deepEqual([await from("npc"), await from("monster"), await from("feat")], [[WINTER], [WINTER], [WINTER]]);
  assert.deepEqual(await find("npc", {}, { gameId: "g-0000000000" }), [], "a game that uses nothing");
  // a player: no person, no monster, no feat of an unread book, and the same when nobody says who asks
  for (const role of ["player", undefined]) {
    for (const kind of ["npc", "monster", "feat"]) assert.deepEqual(await find(kind, {}, { role }), [], kind);
    const secret = new Set(loaded[WINTER].pack.entries.filter(e => e.dmOnly).map(e => e.name)), seen = names([...await find("item", {}, { role }), ...await find("magic-item", {}, { role })]);
    assert.ok(seen.length && seen.every(n => !secret.has(n)));
  }
  assert.equal((await repo.checkDetails()).ok, true);
});

test("the race and class of the campaigns' people are found, and a monster with a class", async t => {
  const { publish, use, find } = await library(t), own = pack("pier", "1.0.0", [entry("npc", "ada", { race: "Half-Elf", class: "wizard", level: 3 }), entry("npc", "bo", { race: "Human" }, { dmOnly: true }), entry("monster", "ghoul", { type: "undead" }), entry("monster", "ghoul-mage", { type: "undead", class: "wizard", classLevel: 5 })]);
  await use([await publish(own)]);
  assert.deepEqual([names(await find("npc", { race: "half-elf" })), names(await find("npc", { class: "Wizard" })), names(await find("npc", { race: "human" })), names(await find("npc", { race: "human" }, { role: "player" }))], [["ada"], ["ada"], ["bo"], []]);
  assert.deepEqual((await find("monster", { class: "wizard" })).map(m => [m.name, m.details.class_level]), [["ghoul-mage", 5]]);
});

// ---------- kept apart ----------
test("two campaigns whose collections and entries have the same ids do not mix; one updated or taken out leaves the other", async t => {
  const { file, storage, repo, publish, use, find } = await library(t), monster = (type, more = []) => [entry("monster", "warden", { type }), ...more];
  const ours = await publish(pack("keep", "1.0.0", monster("fey")), "Harbor Lab"), theirs = await publish(pack("keep", "1.0.0", monster("undead")), "Tide House"), other = await publish(pack("mill", "1.0.0", monster("giant")), "Tide House");
  const seen = async () => (await find("monster")).map(m => [m.key, m.details.type, m.releaseId]);
  const K = "hb-keep:monster:warden", M = "hb-mill:monster:warden";
  await use([ours, other]);
  assert.deepEqual((await seen()).sort(), [[K, "fey", ours], [M, "giant", other]]);
  await use([ours, theirs], { [K]: theirs }); // both, and the DM said which one the key means
  assert.deepEqual(await seen(), [[K, "undead", theirs]]);
  assert.deepEqual(await find("monster", { type: "fey" }), []);
  const kept = rowsPer(file, theirs), next = await publish(pack("keep", "1.1.0", monster("celestial", [entry("monster", "page", { type: "fey" })])), "Harbor Lab");
  assert.deepEqual((await seen()), [[K, "undead", theirs]], "publishing changes no game");
  await use([next, other]);
  assert.deepEqual((await seen()).sort(), [["hb-keep:monster:page", "fey", next], [K, "celestial", next], [M, "giant", other]]);
  await use([other]);
  assert.deepEqual(await seen(), [[M, "giant", other]]);
  assert.deepEqual(rowsPer(file, theirs), kept);
  assert.equal((await repo.checkDetails()).ok, true);
});

// ---------- upgrade, damage ----------
const DROP = db => { // the tables of every step after the third
  const later = Migrations.loadMigrations().filter(m => m.version > 3).flatMap(m => [...m.sql.matchAll(/^CREATE TABLE (\w+)/gm)].map(x => x[1]));
  db.exec("PRAGMA foreign_keys = OFF"); for (const n of [...new Set(later.reverse())]) db.exec(`DROP TABLE ${n}`);
};
// A database as the program before step 4 left it, with releases in it: made by today's, then taken back to step 3.
async function before(t, shipped, packs = []) {
  const at = await library(t, shipped), exported = {};
  for (const p of packs) at.releases[p.source.id] = await at.publish(p);
  await at.use(Object.values(at.releases));
  for (const [id, r] of Object.entries(at.releases)) exported[id] = (await at.repo.exportRelease(r, { principal: Object.hasOwn(Packs.COLLECTIONS, id) ? BuiltIn.PRINCIPAL : "dm" })).text;
  await at.storage.close();
  raw(at.file, db => { DROP(db); db.exec("DELETE FROM schema_migrations WHERE version > 3; PRAGMA user_version = 3"); });
  return { ...at, exported };
}

test("a database of step 3 is upgraded when asked, and gets the rows of the releases it has; what they export is the same", async t => {
  const at = await before(t, [SRD, ...(absent(HALLOWEEN) ? [] : [HALLOWEEN])], [pack("pier", "1.0.0", [entry("npc", "ada", { race: "Elf" })])]);
  await assert.rejects(opened(t, at.dir), refusal("SCHEMA_OUTDATED"));
  const storage = await opened(t, at.dir, { migrate: true }), repo = Repository.create(storage);
  assert.deepEqual([storage.health().applied, storage.health().schemaVersion], [[4, 5, 6, 7, 8, 9, 10, 11, 12], 12]);
  assert.deepEqual(await repo.checkDetails(), { ok: true, releases: [], wrong: [] });
  assert.equal((await storage.call("database.check")).ok, true);
  assert.deepEqual(names(await repo.findDefinitions({ gameId: "main", role: "dm", kind: "npc", filters: { race: "elf" } })), ["ada"]);
  for (const [id, r] of Object.entries(at.releases)) assert.equal((await repo.exportRelease(r, { principal: Object.hasOwn(Packs.COLLECTIONS, id) ? BuiltIn.PRINCIPAL : "dm" })).text, at.exported[id]);
  await storage.close();
  const rows = rowsPer(at.file, at.releases[SRD]);
  assert.equal(rows.spell_details, loaded[SRD].kinds.spell);
});

test("a stop while the rows are made leaves no release half done, and the next start goes on", async t => {
  for (const fault of ["exit-at:INSERT INTO npc_details", "exit-at:INSERT INTO release_details", "exit-before-commit", "exit-after-commit"]) {
    const at = await before(t, [], [pack("mill", "1.0.0", [entry("npc", "ada", { race: "Elf" })]), pack("pier", "1.0.0", [entry("npc", "bo"), entry("spell", "mist", { classes: ["Bard"] })])]);
    await assert.rejects(opened(t, at.dir, { fault, migrate: true }), fault);
    raw(at.file, db => {
      const done = new Set(all(db, "SELECT release_id AS r FROM release_details").map(x => x.r));
      for (const r of Object.values(at.releases)) assert.equal(db.prepare("SELECT count(*) AS n FROM npc_details WHERE release_id = ?").get(r).n, Number(done.has(r)), fault);
      assert.ok(done.size < 2, fault);
    });
    const storage = await opened(t, at.dir, { migrate: true }), repo = Repository.create(storage);
    assert.deepEqual(await repo.checkDetails(), { ok: true, releases: [], wrong: [] }, fault);
    await storage.close();
  }
});

test("a stop while a release is published leaves neither its definitions nor its rows", async t => {
  const { dir, file, storage, repo } = await library(t), { creatorId } = await repo.addCreator({ principal: "dm", name: "Harbor Lab" }), value = pack("pier", "1.0.0", [entry("npc", "ada")]);
  await storage.close();
  const bad = await opened(t, dir, { fault: "exit-at:INSERT INTO release_details" });
  await assert.rejects(Repository.create(bad).publish(value, { principal: "dm", creatorId }));
  await bad.close();
  raw(file, db => assert.deepEqual(["definitions", "npc_details", "release_details"].map(n => db.prepare(`SELECT count(*) AS n FROM ${n}`).get().n), [0, 0, 0]));
  assert.equal((await Repository.create(await opened(t, dir)).publish(value, { principal: "dm", creatorId })).status, "published");
});

test("the rows of a release cannot be changed; one that is missing or different all the same is named, and is made again", async t => {
  const { dir, file, storage, publish } = await library(t), r = await publish(pack("pier", "1.0.0", [entry("npc", "ada", { race: "Elf" }), entry("spell", "mist", { level: 1, classes: ["bard"] }), entry("condition", "wet")]));
  await storage.close();
  raw(file, db => {
    for (const sql of ["DELETE FROM npc_details", "UPDATE npc_details SET race = 'Orc'", "UPDATE release_details SET format = 2", `INSERT INTO spell_classes VALUES ('${r}', 'hb-pier:spell:mist', 'wizard')`, "INSERT OR REPLACE INTO npc_details SELECT * FROM npc_details",
      `INSERT INTO npc_details (release_id, public_id) VALUES ('${r}', 'hb-pier:spell:mist')`]) assert.throws(() => db.exec(sql), e => (e.errcode & 0xff) === 19, sql);
    const guards = all(db, "SELECT name, sql FROM sqlite_schema WHERE type = 'trigger' AND tbl_name IN ('npc_details', 'spell_classes', 'spell_details')");
    for (const g of guards) db.exec(`DROP TRIGGER ${g.name}`);
    db.exec("DELETE FROM npc_details; UPDATE spell_details SET level = 2");
    for (const g of guards) db.exec(g.sql);
  });
  let s = await opened(t, dir);
  assert.deepEqual(await Repository.create(s).checkDetails(), { ok: false, releases: [], wrong: [{ releaseId: r, key: "hb-pier:npc:ada" }, { releaseId: r, key: "hb-pier:spell:mist" }] });
  await s.close();
  raw(file, db => db.exec("DELETE FROM release_details")); // the line away: made again at the next start
  s = await opened(t, dir);
  assert.deepEqual(await Repository.create(s).checkDetails(), { ok: true, releases: [], wrong: [] });
});

// ---------- people, and monsters with a class ----------
test("an NPC has a name and may have the rest; what cannot be is said", () => {
  const check = data => Contract.checkPack(pack("pier", "1.0.0", [entry("npc", "ada", data)]), { validators: { npc: Npc.validate } }), codes = data => check(data).findings.map(f => [f.code, f.path]);
  for (const data of [{}, { race: "Human" }, { race: "Elf", class: "wizard", level: 3, subclass: "School of Evocation", role: "Keeper", size: "Medium", text: "x" }, { monster: "srd-5-1:monster:mage" }, { sheet: { ac: 12 } }]) assert.deepEqual(codes(data), [], JSON.stringify(data));
  for (const [data, code, at] of [[{ level: 3 }, "FIELD_MISSING", "/data/class"], [{ class: "wizard", level: 21 }, "BAD_VALUE", "/data/level"], [{ race: 5 }, "BAD_VALUE", "/data/race"], [{ size: "big" }, "BAD_VALUE", "/data/size"], [{ monster: "srd-5-1:item:rope" }, "BAD_VALUE", "/data/monster"],
    [{ monster: "srd-5-1:monster:mage", sheet: {} }, "BAD_VALUE", "/data/monster"], [{ mood: "calm" }, "UNKNOWN_FIELD", "/data/mood"]]) assert.deepEqual(codes(data), [[code, at]], JSON.stringify(data));
  assert.ok(codes({ statBlock: {} }).every(([, at]) => at.startsWith("/data/statBlock")) && codes({ statBlock: {} }).length);
  assert.deepEqual(Npc.fromSheet({ race: "Human", cls: "Warlock (The Fiend)", level: 5 }), { race: "Human", class: "warlock", subclass: "The Fiend", level: 5, sheet: { race: "Human", cls: "Warlock (The Fiend)", level: 5 } });
  assert.deepEqual(Npc.fromSheet({ cls: "Familiar of Ada", level: 5 }).role, "Familiar of Ada");
});

test("a monster may have a class with a level, and one without is as it was", () => {
  const block = { name: "Ghoul Mage", size: "Medium", type: "undead", ac: 12, hp: 22, speed: "30 ft.", cr: "1", abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, errors = more => Statblock.check({ ...block, ...more }).findings.filter(f => f.severity === "error").map(f => f.path);
  assert.deepEqual(errors({}), []);
  assert.deepEqual(errors({ class: "wizard", classLevel: 5 }), []);
  assert.deepEqual(errors({ class: "wizard" }), []);
  assert.deepEqual(errors({ classLevel: 5 }), ["/data/class"]);
  assert.deepEqual(errors({ class: "wizard", classLevel: 21 }), ["/data/classLevel"]);
  assert.ok(!Object.hasOwn(Statblock.check(block).data ?? {}, "class"));
  // the monster builder has no box for them, and does not lose them
  const Builder = require("../../client/monster-builder.js"), own = Statblock.check({ ...block, class: "wizard", classLevel: 5 }).data, form = Builder.valuesOf(Builder.openWith(own));
  const { data } = Builder.dataFromForm(Object.fromEntries(Object.entries(form).map(([k, v]) => [k, String(v)])), null, own);
  assert.deepEqual([data.class, data.classLevel], ["wizard", 5]);
});
