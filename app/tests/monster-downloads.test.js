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
  fs.cpSync(path.join(ROOT, c.folder), path.join(root, c.folder), { recursive: true });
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
  assert.deepEqual(Monsters.buildCollections(ROOT, ["starter-campaign"]), []);
});

// A label is published once: a changed monster under a label that is out already would be refused by every database that has it.
// When this fails because the monsters changed on purpose, raise the collection's version in app/engine/built-in-packs.js and
// write the new label and digest here.
test("each version label still means the same monsters", () => {
  const known = {
    "halloween-haunted-mansion": ["1.0.0", "sha256:f7d1002b070253e7e005f8c42275c49e6efbae61383e6167fdabfe3ba8e433cf"],
    "winter-wonderland": ["1.0.0", "sha256:4e9934015698853bd2b25ee736cf36ee0dce9420fb65c83c60338aa161099da1"],
  };
  for (const c of Monsters.COLLECTIONS) { const { entry } = Monsters.buildCollection(ROOT, c); assert.deepEqual([entry.packVersion, entry.digest], known[c.campaign], c.campaign); }
});

test("the digest changes with a monster, and not with how its file is laid out", t => {
  const c = of("winter-wonderland"), { root, dir } = copy(t, c), file = path.join(dir, "Ember Imp.json"), first = Monsters.buildCollection(root, c), imp = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify(imp) + "\r\n"); assert.ok(Monsters.buildCollection(root, c).bytes.equals(first.bytes));
  fs.writeFileSync(file, JSON.stringify({ ...imp, speed: "35 ft." })); assert.notEqual(Monsters.buildCollection(root, c).entry.digest, first.entry.digest);
});

test("a monster that would not play is refused by name", t => {
  const winter = of("winter-wonderland"), w = copy(t, winter); fs.writeFileSync(path.join(w.dir, "Ember Imp.json"), JSON.stringify({ name: "Ember Imp" }));
  assert.throws(() => Monsters.buildCollection(w.root, winter), /winter-wonderland:monster:ember-imp/);
  const halloween = of("halloween-haunted-mansion"), h = copy(t, halloween), ghoul = JSON.parse(fs.readFileSync(path.join(h.dir, "ghoul.json"), "utf8")); delete ghoul.baseAttributes.str;
  fs.writeFileSync(path.join(h.dir, "ghoul.json"), JSON.stringify(ghoul)); assert.throws(() => Monsters.buildCollection(h.root, halloween), /halloween-haunted-mansion:monster:ghoul/);
  fs.writeFileSync(path.join(h.dir, "ghoul.json"), "{"); assert.throws(() => Monsters.buildCollection(h.root, halloween), /ghoul\.json cannot be read/);
});
