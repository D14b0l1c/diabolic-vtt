// Run from repository root: node --test app/tests/campaign-export-roundtrip.test.js
// Every campaign the library exports can be imported again. A campaign folder may hold files a campaign does not have (the
// Halloween pack keeps two view files of the DM's note-taking tool under Planning/Views); the export leaves them out and says
// so, instead of writing a ZIP the import then refuses whole. Found by the Phase 11 integration test.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Package = require("../engine/campaign-package.js");

const STARTER = path.join(__dirname, "..", "..", "VTT Engine", "Starter Campaign");
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-export-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test("files a campaign does not have are left out of the export, named, and the ZIP imports again", t => {
  const dir = tmp(t), pack = path.join(dir, "pack");
  fs.cpSync(STARTER, pack, { recursive: true });
  fs.mkdirSync(path.join(pack, "Planning", "Views"), { recursive: true });
  fs.writeFileSync(path.join(pack, "Planning", "Views", "Lairs.base"), "views:\n  - type: table\n");
  fs.writeFileSync(path.join(pack, "Planning", "tool.exe"), "MZ");
  const out = path.join(dir, "pack.zip");
  const written = Package.exportZip(pack, out, { top: "starter-campaign" });
  assert.deepEqual(written.left, ["Planning/Views/Lairs.base", "Planning/tool.exe"]);
  const names = Package.readZip(fs.readFileSync(out)).map(e => e.name);
  assert.ok(!names.some(n => /\.(base|exe)$/.test(n)), "nothing an import refuses is packed");
  assert.equal(names.length, written.files);
  const back = Package.importZip(fs.readFileSync(out), { customDir: path.join(dir, "custom") });
  assert.equal(back.id, "starter-campaign");
  // a folder with nothing to leave out: nothing is said
  assert.deepEqual(Package.exportZip(STARTER, path.join(dir, "plain.zip"), { top: "starter-campaign" }).left, []);
});

test("a pack without campaign.json is exported with the one it is given; one with its own keeps it", t => {
  const dir = tmp(t), pack = path.join(dir, "pack");
  fs.cpSync(STARTER, pack, { recursive: true });
  const own = fs.readFileSync(path.join(pack, "campaign.json"));
  const given = { version: 1, ruleset: "5e-2014", id: "given-pack", title: "Given", features: { essence: true } };
  Package.exportZip(pack, path.join(dir, "a.zip"), { top: "starter-campaign", manifest: given });
  assert.deepEqual(Package.readZip(fs.readFileSync(path.join(dir, "a.zip"))).find(e => e.name === "starter-campaign/campaign.json").data, own, "its own is kept");
  fs.rmSync(path.join(pack, "campaign.json"));
  assert.throws(() => Package.importZip((Package.exportZip(pack, path.join(dir, "b.zip"), { top: "starter-campaign" }), fs.readFileSync(path.join(dir, "b.zip"))), { customDir: path.join(dir, "c1") }), /no campaign.json/);
  const w = Package.exportZip(pack, path.join(dir, "c.zip"), { top: "starter-campaign", manifest: given });
  const names = Package.readZip(fs.readFileSync(path.join(dir, "c.zip"))).map(e => e.name);
  assert.equal(names.filter(n => n === "starter-campaign/campaign.json").length, 1);
  assert.equal(w.files, names.length);
  const back = Package.importZip(fs.readFileSync(path.join(dir, "c.zip")), { customDir: path.join(dir, "c2") });
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "c2", back.id, "campaign.json"), "utf8")).title, "Given");
});

// What the library's export route does for the two shipped packs (the Halloween one has no campaign.json).
test("both shipped campaigns export to a ZIP the import takes", { timeout: 300000 }, t => {
  const dir = tmp(t);
  for (const id of ["halloween-haunted-mansion", "winter-wonderland"]) {
    const pack = path.join(__dirname, "..", "..", "campaigns", id);
    if (!fs.existsSync(pack)) continue;
    const out = path.join(dir, id + ".zip");
    const written = Package.exportZip(pack, out, { top: id, manifest: { version: 1, ruleset: "5e-2014", id, title: id, features: {} } });
    assert.ok(fs.statSync(out).size <= Package.LIMITS.zipBytes, id + ": the ZIP is within the import limit (" + fs.statSync(out).size + " bytes)");
    const back = Package.importZip(fs.readFileSync(out), { customDir: path.join(dir, "custom") });
    assert.equal(back.files, written.files, id + ": every packed file comes back");
    fs.rmSync(out, { force: true });
  }
});

test("a ZIP that holds one name as a file and as a folder is refused in words, and nothing of it is kept", t => {
  const dir = tmp(t), custom = path.join(dir, "custom"), manifest = require("../engine/campaign-manifest.js").unwritten({ id: "two-ways", title: "Two ways" });
  const zip = Package.zip([["campaign.json", JSON.stringify(manifest)], ["Lairs/a.md", "# A"], ["Lairs/a.md/b.md", "# B"]].map(([name, text]) => ({ name, data: Buffer.from(text) })), { top: "two-ways" });
  assert.throws(() => Package.importZip(zip, { customDir: custom }), e => e instanceof Package.PackageError && /Lairs\/a\.md both as a file and as a folder/.test(e.message) && !e.message.includes(dir));
  assert.ok(!fs.existsSync(custom) || !fs.readdirSync(custom).length, "nothing is left behind");
});

test("a ZIP whose monster profile has attacks or powers that are no list is refused in words, not with a server error", t => {
  const dir = tmp(t), custom = path.join(dir, "custom"), profile = "content/monster-profiles/Goblin Scout.json";
  const read = (rel = "") => fs.readdirSync(path.join(STARTER, rel), { withFileTypes: true }).flatMap(e => e.isDirectory() ? read(path.posix.join(rel, e.name)) : [{ name: path.posix.join(rel, e.name), data: fs.readFileSync(path.join(STARTER, rel, e.name)) }]);
  const own = JSON.parse(fs.readFileSync(path.join(STARTER, profile), "utf8"));
  for (const wrong of [{ attacks: 7 }, { attacks: "claw" }, { attacks: {} }, { attacks: [null] }, { powers: 7 }, { powers: [null] }]) {
    const zip = Package.zip(read().map(f => f.name === profile ? { name: f.name, data: Buffer.from(JSON.stringify({ ...own, ...wrong })) } : f), { top: "starter-campaign" });
    assert.throws(() => Package.importZip(zip, { customDir: custom }), e => e instanceof Package.PackageError && e.code === "INVALID_CAMPAIGN" && e.details.some(d => /The creature profile Goblin Scout\.json cannot be used/.test(d)), JSON.stringify(wrong));
  }
  assert.ok(!fs.existsSync(custom) || !fs.readdirSync(custom).length, "nothing is left behind");
});
