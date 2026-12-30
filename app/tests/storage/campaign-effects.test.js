// Run from repository root: node --test app/tests/storage/campaign-effects.test.js
// What the campaigns publish, in the tables: what a thing does is in columns that can be asked for; a game and a homebrew file that name a
// thing by the kind it had before still find it, while the lists have it once; a player's list has nothing of the DM's; and step 9 of
// the database leaves the games as they were.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Contract = require("../../engine/content-contract.js");
const ContentEffects = require("../../engine/content-effects.js");
const Migrations = require("../../storage/sqlite/migrations/index.js");
const Repository = require("../../storage/repositories/content.js");
const Games = require("../../storage/repositories/games.js");
const BuiltIn = require("../../storage/built-in.js");
const { installed, opened, raw } = require("./storage-kit.js");

const WINTER = "winter-wonderland", HALLOWEEN = "halloween-haunted-mansion", loaded = Object.fromEntries(BuiltIn.load().map(c => [c.id, c]));
const skip = (!loaded[WINTER].pack || !loaded[HALLOWEEN].pack) && "a campaign is not in this checkout", names = list => list.map(e => e.name).sort();
const all = (db, sql, ...values) => db.prepare(sql).all(...values).map(r => ({ ...r }));

// the pack of 1.1.0, from the entries it had
function earlier(id) {
  const were = require("../fixtures/campaign-entries-1.1.0.json")[id], { pack } = loaded[id];
  return { id, version: "1.1.0", problems: [], pack: { ...pack, packVersion: "1.1.0", license: { ...pack.license, attribution: pack.license.attribution.replace("items, magic items, feats, powers, traps and rules", "items and feats") }, entries: pack.entries.filter(e => Object.hasOwn(were, e.kind + ":" + e.id)) } };
}
async function library(t, collections) {
  const at = await installed(t), storage = await opened(t, at.dir), repo = Repository.create(storage);
  await Games.create(storage).addGame({ gameId: "main", layout: "root", ruleset: "5e-2014" });
  const releases = [];
  for (const c of collections) for (const r of await BuiltIn.publishAll(storage, [c])) { assert.equal(r.status, "published", r.problems.join()); releases.push(r.release); }
  return { ...at, storage, repo, releases, use: ids => repo.setGameReleases({ principal: "dm", gameId: "main", releases: ids }), find: (kind, role = "dm") => repo.findDefinitions({ gameId: "main", role, kind, limit: 1000 }) };
}

test("what gives an ability score, a resistance or a die at a level is one question to the tables, for things of any kind", { skip }, async t => {
  const { file, releases: [halloween, winter] } = await library(t, [loaded[HALLOWEEN], loaded[WINTER]]);
  raw(file, db => {
    const about = (release, where, ...values) => all(db, `SELECT DISTINCT d.kind, d.name FROM definition_effects e JOIN definition_effect_subjects s USING (release_id, public_id, position) JOIN definitions d USING (release_id, public_id) WHERE e.release_id = ? AND ${where} ORDER BY d.name`, release, ...values);
    assert.deepEqual(about(halloween, "e.operation = 'add' AND s.subject = 'ability.str' AND e.choose IS NULL"), [{ kind: "magic-item", name: "Candy of Strength" }, { kind: "mechanic", name: "Trick of Weakness" }]);
    assert.deepEqual(about(halloween, "e.mode = 'resistance' AND s.subject = 'necrotic'").map(r => r.name), ["Essence of Corruption", "Essence of Torment"]);
    assert.deepEqual(about(winter, "e.operation = 'condition' AND s.subject = 'frightened'").map(r => [r.kind, r.name]), [["ability", "Aura of Lost Hope"], ["trap", "Whispers of Despair"]]);
    assert.deepEqual(all(db, "SELECT amount, lowest, highest, used_up, stacks, duration_kind, event, source_file FROM definition_effects WHERE public_id = 'halloween-haunted-mansion:magic-item:candy-of-strength'"),
      [{ amount: 1, lowest: 1, highest: 30, used_up: 1, stacks: "cumulative", duration_kind: "event", event: "campaign-end", source_file: "Handouts/Tricks-or-Treats.md" }]);
    assert.deepEqual(all(db, "SELECT level, dice FROM definition_effect_levels WHERE public_id = 'winter-wonderland:ability:black-star-aegis' AND dice IS NOT NULL ORDER BY level"), [{ level: 5, dice: "3d6" }, { level: 11, dice: "4d6" }, { level: 17, dice: "5d6" }]);
    // the feats came in 1.1.0 with their benefits in stages: they have rows as they are
    assert.ok(all(db, "SELECT DISTINCT public_id FROM definition_effects WHERE release_id = ? AND public_id LIKE '%:feat:%'", winter).length === 30);
    assert.deepEqual(all(db, "SELECT kind, count(*) AS n FROM hazard_details GROUP BY release_id, kind ORDER BY n"), [{ kind: "trap", n: 2 }, { kind: "trap", n: 51 }]);
    for (const [release, id] of [[halloween, HALLOWEEN], [winter, WINTER]]) assert.equal(all(db, "SELECT count(*) AS n FROM definition_effects WHERE release_id = ?", release)[0].n, loaded[id].pack.entries.reduce((n, e) => n + ContentEffects.rows(e.kind, e.data).filter(([table]) => table === "definition_effects").length, 0));
  });
});

test("a candy by its old key: the game that has it goes on, the new version gives the same, and the list has it once", { skip }, async t => {
  const old = earlier(HALLOWEEN), { repo, releases: [first, second], use, find } = await library(t, [old, loaded[HALLOWEEN]]), key = HALLOWEEN + ":item:candy-of-strength";
  const read = async release => { const { data, name, dmOnly } = await repo.readDefinition({ key, releaseId: release }, { principal: BuiltIn.PRINCIPAL }); return { data, name, dmOnly }; };
  await use([first]);
  assert.ok(names(await find("item")).includes("Candy of Strength") && !(await find("magic-item")).length);
  await use([second]); // the DM takes the new version in the same game
  assert.deepEqual(await read(second), await read(first));
  assert.deepEqual([names(await find("item")).filter(n => /^(Candy|Trick|Essence of)/.test(n)), (await find("magic-item")).filter(e => /^Candy/.test(e.name)).length, (await find("mechanic")).filter(e => /Trick/.test(e.name)).length], [[], 11, 11]);
  assert.ok(names(await find("item")).includes("Essence Vial"));
  // somebody's file that builds on 1.1.0 and names the item is published on the new version alone
  const { creatorId } = await repo.addCreator({ principal: "dm", name: "Harbor Lab" });
  const mine = { format: Contract.FORMAT, schemaVersion: 1, source: { id: "sweet-shop" }, packVersion: "1.0.0", ruleset: "5e-2014", license: { id: "CC0-1.0", redistribution: "allowed" }, dependencies: [{ source: HALLOWEEN, versions: ["1.1.0"] }], entries: [{ kind: "item", id: "candy-tin", name: "Candy Tin", data: { candy: key } }] };
  const done = await repo.publish(mine, { principal: "dm", creatorId, references: { item: ({ data }) => [{ ref: data.candy, relation: "contains", path: "/data/candy" }] } });
  assert.equal(done.status, "published", JSON.stringify(done.findings));
  assert.notEqual((await use([second, done.release])).status, "refused");
  assert.ok(names(await find("item")).includes("Candy Tin"));
});

test("a player's lists of the new kinds have the candy and the relics, and nothing of the DM's", { skip }, async t => {
  const { releases: [halloween, winter], use, find } = await library(t, [loaded[HALLOWEEN], loaded[WINTER]]);
  const seen = async role => Object.fromEntries(await Promise.all(["ability", "trap", "mechanic", "magic-item", "feat", "npc"].map(async k => [k, (await find(k, role)).length])));
  await use([halloween]);
  assert.deepEqual([await seen("player"), await seen()], [{ ability: 0, trap: 0, mechanic: 11, "magic-item": 11, feat: 0, npc: 0 }, { ability: 27, trap: 51, mechanic: 66, "magic-item": 31, feat: 0, npc: 4 }]);
  await use([winter]);
  assert.deepEqual([await seen("player"), await seen()], [{ ability: 0, trap: 0, mechanic: 0, "magic-item": 5, feat: 0, npc: 0 }, { ability: 71, trap: 2, mechanic: 49, "magic-item": 41, feat: 30, npc: 31 }]);
});

test("step 9 changes no row of any table that was there, and writes in none of a game", async t => {
  const { dir, file } = await installed(t, { steps: 8 }), tables = db => all(db, "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map(r => r.name);
  const rows = (db, list) => Object.fromEntries(list.filter(n => n !== "schema_migrations").map(n => [n, all(db, `SELECT * FROM ${n}`)]));
  let before;
  raw(file, db => { db.exec("INSERT INTO rulesets VALUES ('5e-2014', 'Test', 'srd-5-1'); INSERT INTO games (game_id, ruleset_id, layout, metadata) VALUES ('main', '5e-2014', 'root', '{}'); INSERT INTO snapshots VALUES ('main', 1, 0, '{\"tokens\":[1]}')"); before = rows(db, tables(db)); });
  const { sql } = Migrations.loadMigrations().find(m => m.version === 9);
  raw(file, db => { db.exec(sql); assert.deepEqual(rows(db, Object.keys(before)), before); });
  const touched = [...sql.matchAll(/\b(?:INSERT INTO|UPDATE|DELETE FROM|DROP TABLE|ALTER TABLE)\s+(\w+)/g)].map(m => m[1]).filter(n => !/^(definition_effect|hazard_details|campaign_details)/.test(n) && n !== "ON");
  assert.deepEqual(touched, []);
  assert.ok(dir);
});
