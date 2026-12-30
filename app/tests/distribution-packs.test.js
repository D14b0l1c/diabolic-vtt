"use strict";
// The campaign downloads (tools/distribution/build-packs.js) and the ZIP they are made with (engine/campaign-package.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const Build = require("../../tools/distribution/build-packs.js");
const Inventory = require("../../tools/distribution/inventory.js");
const Package = require("../engine/campaign-package.js");
const Manifest = require("../engine/campaign-manifest.js");
const GameLibrary = require("../engine/game-library.js");

const STARTER = path.join(__dirname, "..", "..", "VTT Engine", "Starter Campaign");
// The build asks git which commit it is and what is not committed. Where git is not installed (the app's own container), or
// this copy of the repository is not a checkout git can read, the tests that build are skipped and say so.
const ROOT = path.join(__dirname, "..", "..");
const gitWorks = (...a) => { try { execFileSync("git", a, { cwd: ROOT, stdio: "pipe" }); return true; } catch { return false; } };
const NO_GIT = gitWorks("--version") ? false : "git is not installed";
const NO_CHECKOUT = NO_GIT || (gitWorks("rev-parse", "HEAD") ? false : "this copy of the repository is not a git checkout");
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
const put = (root, rel, data) => { const f = path.join(root, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === "string" ? data : JSON.stringify(data)); };
function tmp(t) { const d = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-packs-test-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; }
// a small repository with two campaigns, one of them without campaign.json, committed
function repo(t) {
  const base = tmp(t), root = path.join(base, "repo"), git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", ...a], { cwd: root, stdio: "pipe" });
  put(root, "docker-compose.yml", "      - ./campaigns/one:/packs/one:ro\n      - ./Two:/packs/two:ro\n");
  put(root, ".gitignore", "ignored.md\n");
  for (const n of Inventory.NOTICES) put(root, n, "notice " + n);
  put(root, "campaigns/one/campaign.json", { version: 1, ruleset: "5e-2014", id: "one", title: "The First", templateVersion: 3, features: { essence: true } });
  put(root, "campaigns/one/Lairs/Hall.md", "# Hall\n");
  put(root, "Two/Lairs/Cellar.md", "# Cellar\n");
  git("init", "-q"); git("add", "-A"); git("commit", "-qm", "start");
  return { root, git, out: path.join(base, "out"), base };
}

test("the shipped campaigns build, and each ZIP is what packs.json says", { timeout: 300000, skip: NO_CHECKOUT }, t => {
  const out = tmp(t), list = Build.buildPacks({ out, allowChanges: true }), total = Object.keys(Build.notices(path.join(__dirname, "..", ".."))).length;
  assert.deepEqual(list.packs.map(p => p.id).sort(), ["halloween-haunted-mansion", "starter-campaign", "winter-wonderland"]);
  assert.deepEqual(fs.readdirSync(out).sort(), [...list.packs.map(p => p.file), "packs.json"].sort());
  for (const p of list.packs) {
    const bytes = fs.readFileSync(path.join(out, p.file)), names = Package.readZip(bytes).map(e => e.name);
    assert.deepEqual([bytes.length, sha(bytes), names.length], [p.downloadBytes, p.sha256, p.files], p.id);
    assert.ok(names.every(n => n.startsWith(p.id + "/")), p.id + ": one folder, named by its id");
    assert.equal(names.filter(n => n.startsWith(p.id + "/licenses/")).length, total, p.id + " carries the notices");
  }
});

test("one commit gives the same bytes in any time zone, at any time", { skip: NO_GIT }, t => {
  const { root, out, base } = repo(t), build = (to, TZ) => execFileSync(process.execPath, ["-e", "require(process.argv[1]).buildPacks({ root: process.argv[2], out: process.argv[3] })", require.resolve("../../tools/distribution/build-packs.js"), root, to], { env: { ...process.env, TZ } });
  build(out, "Asia/Tokyo"); fs.utimesSync(path.join(root, "Two", "Lairs", "Cellar.md"), 1, 1); build(path.join(base, "again"), "America/Los_Angeles");
  for (const f of ["one.zip", "two.zip", "packs.json"]) assert.ok(fs.readFileSync(path.join(out, f)).equals(fs.readFileSync(path.join(base, "again", f))), f);
  const zip = fs.readFileSync(path.join(out, "one.zip"));
  assert.deepEqual([zip.readUInt16LE(10), zip.readUInt16LE(12)], [0, (46 << 9) | (1 << 5) | 1], "1 January 2026, 00:00");
});

test("a download can be unpacked into the packs folder or imported, and is the campaign it was", { skip: NO_GIT }, t => {
  const { root, out, base } = repo(t), list = Build.buildPacks({ root, out });
  assert.equal(list.uncommittedChanges, false); assert.match(list.commit, /^[0-9a-f]{40}$/);
  const packs = path.join(base, "packs"), data = path.join(base, "data");
  for (const p of list.packs) {
    for (const e of Package.readZip(fs.readFileSync(path.join(out, p.file)))) { const f = path.join(packs, ...e.name.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, e.data); }
    Package.importZip(fs.readFileSync(path.join(out, p.file)), { customDir: path.join(data, "campaigns", "custom") });
  }
  const library = GameLibrary.create({ dataDir: data, contentDir: path.join(base, "none"), packsDir: packs }), all = library.campaigns();
  assert.deepEqual(all.map(c => [c.ref, c.title]), [["mounted/one", "The First"], ["mounted/two", "Two"], ["custom/one", "The First"], ["custom/two", "Two"]]);
  assert.equal(all[0].templateVersion, 3);
  assert.equal(all[1].features.essence, true); assert.equal(Manifest.loadManifest(all[1].dir).visionAtStart, true, "a pack without campaign.json starts with vision on");
  for (const p of list.packs) assert.equal(library.fingerprint(path.join(packs, p.id)), p.fingerprint);
});

test("a build is refused, and leaves nothing behind, when it could not be repeated or would lose something", { skip: NO_GIT }, t => {
  const { root, git, out } = repo(t), refused = (re, o = {}) => { assert.throws(() => Build.buildPacks({ root, out, ...o }), re); assert.deepEqual(fs.existsSync(out) ? fs.readdirSync(out) : [], []); };
  refused(/outside the repository/, { out: path.join(root, "dist") });
  refused(/no official campaign three \(there are one, two\)/, { only: ["one", "three"] });
  put(root, "Two/ignored.md", "a file git ignores"); refused(/not committed \(Two\/ignored\.md\)/);
  assert.equal(Build.buildPacks({ root, out, only: ["two"], allowChanges: true }).uncommittedChanges, true);
  assert.deepEqual(fs.readdirSync(out).sort(), ["packs.json", "two.zip"]);
  assert.throws(() => Build.buildPacks({ root, out, only: ["two"], allowChanges: true }), /two\.zip is already in the output folder/);
  assert.throws(() => Build.buildPacks({ root, out, only: ["one"], allowChanges: true }), /packs\.json is already/);
  fs.rmSync(out, { recursive: true }); fs.rmSync(path.join(root, "Two", "ignored.md"));
  put(root, "Two/.obsidian/app.json", "{}"); assert.deepEqual(Build.uncommitted(root, ["Two"]), [], "an editor's hidden folder is no matter");
  put(root, "campaigns/one/Lairs/Hall.md", "# Changed\n"); refused(/not committed \(campaigns\/one\/Lairs\/Hall\.md\)/); git("checkout", "--", ".");
  put(root, "campaigns/one/Board.base", "view"); git("add", "-A"); git("commit", "-qm", "a view"); refused(/^Error: one: the ZIP would leave out Board\.base$/);
});

test("arguments", () => {
  assert.deepEqual(Build.parseArgs(["--out", "x", "--pack", "a", "--pack", "b"]), { out: "x", only: ["a", "b"], allowChanges: false });
  for (const bad of [[], ["--out"], ["--out", "--pack"], ["--out", "x", "--force"]]) assert.throws(() => Build.parseArgs(bad));
});

test("extra files of a ZIP: only what a campaign may hold, and never over a file it has", t => {
  const dir = tmp(t), zip = (extra, name) => Package.exportZip(STARTER, path.join(dir, name), { top: "starter-campaign", extra });
  zip({ "licenses/A.txt": Buffer.from("a") }, "ok.zip");
  assert.equal(Package.readZip(fs.readFileSync(path.join(dir, "ok.zip"))).find(e => e.name === "starter-campaign/licenses/A.txt").data.toString(), "a");
  for (const name of ["LICENSE", "../out.txt", "a//b.txt", "Campaign.json", "run.js"]) assert.throws(() => zip({ [name]: Buffer.from("x") }, "bad.zip"), Package.PackageError, name);
  assert.deepEqual(fs.readdirSync(dir), ["ok.zip"]);
});

test("a copy of a campaign without campaign.json says how it plays: every feature, and vision at the start", t => {
  const base = tmp(t); put(base, "packs/old-pack/Lairs/Hall.md", "# Hall\n");
  const library = GameLibrary.create({ dataDir: path.join(base, "data"), contentDir: path.join(base, "none"), packsDir: path.join(base, "packs") });
  const m = Manifest.loadManifest(library.duplicateCampaign("mounted/old-pack", "Mine").dir);
  assert.deepEqual([m.title, m.visionAtStart, Object.values(m.features).every(Boolean)], ["Mine", true, true]);
});
