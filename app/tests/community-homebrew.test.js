// Run from repository root: node --test app/tests/community-homebrew.test.js
// The community homebrew (homebrew/): each creator's collection can be installed as it is, credits its creator in every entry, says that
// it is not under the project's licenses, and is the file the table in homebrew/README.md names.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const ContentContract = require("../engine/content-contract.js");
const { validators } = require("../engine/homebrew-kinds.js");

const root = path.join(__dirname, "..", "..", "homebrew");
const read = rel => fs.readFileSync(path.join(root, rel), "utf8").replace(/\r/g, "");
const creators = fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);

test("each creator's folder holds the collection and its notice, and nothing but the creator's own files beside them", () => {
  assert.ok(creators.length > 0);
  for (const id of creators) assert.deepEqual(fs.readdirSync(path.join(root, id)).filter(f => f !== "original-cards").sort(), ["LICENSE.md", "collection.json"], id);
});

for (const id of creators) test("the collection of " + id, () => {
  const text = read(id + "/collection.json"), pack = JSON.parse(text), page = read("README.md");
  const errors = ContentContract.checkPack(pack, { validators }).findings.filter(f => f.severity === "error");
  assert.deepEqual(errors, [], "it can be installed as it is");
  assert.equal(pack.source.id, id);
  assert.equal(pack.license.redistribution, "not-allowed");
  assert.match(pack.license.attribution, /^Created by .+\. Used with permission\. Original creator: https:\/\//);
  for (const e of pack.entries) {
    const credit = e.kind === "monster" ? e.data.source.attribution : e.data.text;
    assert.match(credit, new RegExp("Created by " + pack.source.author + "\\. Original post: https://www\\.instagram\\.com/\\S+$"), e.name);
  }
  assert.ok(read(id + "/LICENSE.md").includes(pack.source.author) && /is \*\*not\*\* covered by Diabolic VTT's own licenses/.test(read(id + "/LICENSE.md")));
  const row = page.split("\n").find(l => l.includes(`](${id}/collection.json)`));
  assert.ok(row, "homebrew/README.md lists it");
  assert.ok(row.includes(`| ${pack.packVersion} |`), "with its version");
  assert.ok(row.includes(createHash("sha256").update(text).digest("hex")), "and its checksum: update the table when the file changes");
});

for (const id of creators) test("the original cards of " + id + ": every picture is listed with its creator and its post, and nothing else lies there", () => {
  const dir = path.join(root, id, "original-cards"); if (!fs.existsSync(dir)) return;
  const pack = JSON.parse(read(id + "/collection.json")), page = read(id + "/original-cards/README.md"), files = fs.readdirSync(dir).filter(f => f !== "README.md");
  const names = new Set(pack.entries.map(e => e.name)), listed = new Set();
  for (const row of page.split("\n").filter(l => /\]\([^)]+\.webp\)/.test(l))) {
    const [, name, pictures, who, post] = row.split("|").map(s => s.trim());
    assert.ok(names.has(name), name + " is in the collection");
    assert.equal(who, pack.source.author, name); assert.match(post, /^\[Post\]\(https:\/\/www\.instagram\.com\/\S+\)$/, name);
    for (const m of pictures.matchAll(/\]\(([^)]+)\)/g)) listed.add(m[1]);
  }
  assert.deepEqual([...listed].sort(), files.sort());
  for (const f of files) {
    const b = fs.readFileSync(path.join(dir, f));
    assert.ok(b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP", f); assert.ok(b.length < 300000, f + " is a small web copy");
  }
});
