"use strict";
// The text of a release page (tools/distribution/release-notes.js): this release's own files and numbers, and commands that exist.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Notes = require("../../tools/distribution/release-notes.js");
const Release = require("../../tools/distribution/build-release.js");

const ROOT = path.join(__dirname, "..", ".."), IMAGE = "ghcr.io/d14b0l1c/diabolic-vtt@sha256:" + "a".repeat(64);
const catalog = { release: "9.8.7", image: IMAGE, packs: [{ id: "one", title: "The First", asset: "one.zip" }] };
const files = ["one.zip", "SHA256SUMS", ...Object.values(Release.names("9.8.7")), ...Object.values(Release.parts("9.8.7"))];
const text = Notes.notes({ catalog, sizes: Object.fromEntries(files.map((f, i) => [f, 1000 * 10 ** (i % 6)])), changelog: "# Changelog\n\n## [Unreleased]\n\n## [9.8.7] - 2030-01-01\n\nThe first words.\n\n### Added\n\n- Much\n\n## [9.8.6]\n\nOlder.\n" });

test("it names every file of the release, its image and its own pages, and nothing unknown", () => {
  for (const f of files) assert.ok(text.includes("`" + f + "`"), f);
  assert.ok(text.startsWith("The first words.\n\nEverything")); assert.doesNotMatch(text, /Much|Older|undefined|NaN/);
  assert.equal(text.split(IMAGE).length, 3, "to check it, and for .env");
  for (const [, page] of text.matchAll(/blob\/v9\.8\.7\/([^)#]+)/g)) assert.ok(fs.existsSync(path.join(ROOT, page)), page);
  assert.ok(text.length < 100000, "GitHub takes 125 000 letters");
  assert.throws(() => Notes.opening("## [1.0.0]\n", "9.8.7"), /no section/);
});

test("the workflow it tells people to check the signature against is the one that signs", () => {
  const [, file] = /--signer-workflow D14b0l1c\/diabolic-vtt\/(\S+\.yml)`/.exec(text);
  if (fs.existsSync(path.join(ROOT, ".github"))) assert.match(fs.readFileSync(path.join(ROOT, file), "utf8"), /uses: actions\/attest@/);
});
