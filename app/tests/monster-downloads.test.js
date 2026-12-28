"use strict";
// The monsters of a campaign as a download of their own (tools/distribution/monster-collections.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Monsters = require("../../tools/distribution/monster-collections.js");
const Contract = require("../engine/content-contract.js");

const ROOT = path.join(__dirname, "..", "..");
const of = id => Monsters.COLLECTIONS.find(c => c.campaign === id);
function copy(t, c) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-monsters-")); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(path.join(ROOT, c.folder), path.join(root, c.folder), { recursive: true }); fs.copyFileSync(path.join(ROOT, "LICENSE"), path.join(root, "LICENSE"));
  return { root, dir: path.join(root, c.folder) };
}

test("every monster is in the file whole, and the catalog's line says what the file is", () => {
  for (const [id, count] of [["halloween-haunted-mansion", 20], ["winter-wonderland", 23]]) {
    const c = of(id), { bytes, entry } = Monsters.buildCollection(ROOT, c), pack = JSON.parse(bytes);
    const files = fs.readdirSync(path.join(ROOT, c.folder)).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(ROOT, c.folder, f), "utf8")));
    const byName = list => [...list].sort((a, b) => (a.name < b.name ? -1 : 1));
    assert.equal(files.length, count); assert.deepEqual(byName(pack.entries.map(e => e.data.profile)), byName(files));
    assert.ok(pack.entries.every(e => e.dmOnly && e.data.form === c.form && e.name === e.data.profile.name));
    assert.deepEqual([entry.contents, entry.installable, entry.downloadBytes, entry.packVersion], [{ monster: count }, false, bytes.length, pack.packVersion]);
    assert.equal(entry.digest, Contract.packDigest(pack, { builtIn: true }));
    assert.ok(Contract.mayRedistribute(pack.license)); assert.match(pack.license.attribution, /System Reference Document 5\.1/);
  }
  assert.match(JSON.parse(Monsters.buildCollection(ROOT, of("halloween-haunted-mansion")).bytes).license.attribution, /Permission is hereby granted/);
  assert.deepEqual(Monsters.buildCollections(ROOT, ["starter-campaign"]), []);
});

test("the version changes with a monster, and not with how its file is laid out", t => {
  const c = of("winter-wonderland"), { root, dir } = copy(t, c), file = path.join(dir, "Ember Imp.json"), first = Monsters.buildCollection(root, c), imp = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify(imp).replace(/$/, "\r\n")); assert.ok(Monsters.buildCollection(root, c).bytes.equals(first.bytes));
  fs.writeFileSync(file, JSON.stringify({ ...imp, speed: "35 ft." })); const next = Monsters.buildCollection(root, c).entry;
  assert.notEqual(next.packVersion, first.entry.packVersion); assert.notEqual(next.digest, first.entry.digest);
});

test("a monster that would not play is refused by name", t => {
  const winter = of("winter-wonderland"), w = copy(t, winter); fs.writeFileSync(path.join(w.dir, "Ember Imp.json"), JSON.stringify({ name: "Ember Imp" }));
  assert.throws(() => Monsters.buildCollection(w.root, winter), /winter-wonderland:monster:ember-imp/);
  const halloween = of("halloween-haunted-mansion"), h = copy(t, halloween), ghoul = JSON.parse(fs.readFileSync(path.join(h.dir, "ghoul.json"), "utf8")); delete ghoul.baseAttributes.str;
  fs.writeFileSync(path.join(h.dir, "ghoul.json"), JSON.stringify(ghoul)); assert.throws(() => Monsters.buildCollection(h.root, halloween), /halloween-haunted-mansion:monster:ghoul/);
  fs.writeFileSync(path.join(h.dir, "ghoul.json"), "{"); assert.throws(() => Monsters.buildCollection(h.root, halloween), /ghoul\.json cannot be read/);
});
