"use strict";
// The files of a release (tools/distribution/build-release.js), on a small repository of two campaigns. CI makes and checks the
// real ones in its container job.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const Release = require("../../tools/distribution/build-release.js");
const Inventory = require("../../tools/distribution/inventory.js");
const Package = require("../engine/campaign-package.js");

const ROOT = path.join(__dirname, "..", ".."), IMAGE = "example/vtt@sha256:" + "a".repeat(64);
// A release is built from a small repository that the test commits with git. Where git is not installed (the app's own
// container) the tests that build one are skipped and say so.
const NO_GIT = (() => { try { execFileSync("git", ["--version"], { stdio: "pipe" }); return false; } catch { return "git is not installed"; } })();
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
const put = (root, rel, data) => { const f = path.join(root, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === "string" ? data : JSON.stringify(data)); };
// what the image tools make, for this commit
function parts(root, version = "2.0.0") {
  const at = path.join(root, ".."), commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(), manifest = path.join(at, "m.json"), sources = path.join(at, "s.tar");
  fs.writeFileSync(manifest, JSON.stringify({ spdxVersion: "SPDX-2.3", packages: [{ SPDXID: "SPDXRef-Application", versionInfo: version, downloadLocation: "git+https://x@" + commit }] })); fs.writeFileSync(sources, "source");
  return { manifest, sources };
}
function repo(t, version = "2.0.0") {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-release-test-")), root = path.join(base, "repo");
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  put(root, "docker-compose.yml", "      - ./campaigns/one:/packs/one:ro\n      - ./Two:/packs/two:ro\n");
  put(root, "app/package.json", { version });
  for (const f of [...Inventory.NOTICES, "distribution/compose.yaml", "distribution/.env.example", "distribution/packs/README.txt", "distribution/dvtt", "distribution/dvtt.ps1", "docs/selected-campaigns.md", "docs/installer.md", "docs/ready-made-backup.md"]) put(root, f, fs.readFileSync(path.join(ROOT, ...f.split("/")), "utf8"));
  put(root, "campaigns/one/campaign.json", { version: 1, ruleset: "5e-2014", id: "one", title: "The First", features: {} });
  put(root, "campaigns/one/Lairs/Hall.md", "# Hall\n"); put(root, "Two/Lairs/Cellar.md", "# Cellar\n");
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", ...a], { cwd: root, stdio: "pipe" });
  git("init", "-q"); git("add", "-A"); git("commit", "-qm", "start");
  return { base, root, out: path.join(base, "out") };
}
// the names in a ZIP, hidden ones too (readZip refuses those: no campaign has them)
function zipNames(file) { const b = fs.readFileSync(file), end = b.length - 22, out = []; for (let i = 0, p = b.readUInt32LE(end + 16); i < b.readUInt16LE(end + 10); i++) { const n = b.readUInt16LE(p + 28); out.push(b.toString("utf8", p + 46, p + 46 + n)); p += 46 + n; } return out; }

test("a release: the catalog, the bundles and the checksums agree, and it passes its own check", { skip: NO_GIT }, t => {
  const { root, out } = repo(t), { catalog } = Release.buildRelease({ root, out, image: IMAGE, ...parts(root) }), n = Release.names("2.0.0"), { manifest, sources } = Release.parts("2.0.0");
  assert.deepEqual([catalog.catalogFormat, catalog.release, catalog.draft, catalog.image], [1, "2.0.0", false, IMAGE]);
  assert.deepEqual(fs.readdirSync(out).sort(), ["SHA256SUMS", "one.zip", "two.zip", manifest, sources, ...Object.values(n)].sort());
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, n.catalog), "utf8")), catalog);
  for (const p of catalog.packs) { const b = fs.readFileSync(path.join(out, p.asset)); assert.deepEqual([p.downloadBytes, p.sha256, p.ruleset], [b.length, sha(b), "5e-2014"]); assert.match(p.revision, /^[0-9a-f]{32}$/); }
  for (const l of fs.readFileSync(path.join(out, "SHA256SUMS"), "utf8").trim().split("\n")) assert.equal(sha(fs.readFileSync(path.join(out, l.slice(66)))), l.slice(0, 64), l);
  const setup = zipNames(path.join(out, n.setup)), full = zipNames(path.join(out, n.full)), all = zipNames(path.join(out, n.campaigns));
  assert.ok(setup.includes("diabolic-vtt/compose.yaml") && setup.includes("diabolic-vtt/.env.example") && !setup.some(f => /packs\/[^/]+\//.test(f)), "the setup has no campaign");
  for (const f of ["dvtt", "dvtt.ps1", "catalog.json", "The installer.md", "Back up, update and go back.md"]) assert.ok(setup.includes("diabolic-vtt/" + f) && full.includes("diabolic-vtt/" + f), f + " is in both");
  assert.deepEqual(full.filter(f => !setup.includes(f)), catalog.packs.flatMap(p => Package.readZip(fs.readFileSync(path.join(out, p.asset))).map(e => "diabolic-vtt/packs/" + e.name)));
  assert.ok(all.includes("diabolic-vtt/one.zip") && all.includes("diabolic-vtt/two.zip") && !all.some(f => /compose/.test(f)));
  assert.deepEqual(Release.verifyRelease({ root, dir: out }), []);
});

test("a development version, an image without a digest or an uncommitted change makes a draft", { skip: NO_GIT }, t => {
  const dev = repo(t, "2.0.0-dev"); assert.equal(Release.buildRelease({ ...dev, image: IMAGE, ...parts(dev.root, "2.0.0-dev") }).catalog.draft, true);
  const local = repo(t); assert.equal(Release.buildRelease({ ...local, image: "diabolic-vtt:local", ...parts(local.root) }).catalog.draft, true);
  const bare = repo(t), { sources } = parts(bare.root); assert.equal(Release.buildRelease({ ...bare, image: IMAGE, sources }).catalog.draft, true, "without the list of what the image is built on");
  assert.deepEqual(Release.verifyRelease({ root: bare.root, dir: bare.out }), []);
  const changed = repo(t); put(changed.root, "Two/new.md", "x");
  assert.throws(() => Release.buildRelease({ ...changed, image: IMAGE }), /not committed/); assert.deepEqual(fs.existsSync(changed.out) ? fs.readdirSync(changed.out) : [], []);
  assert.equal(Release.buildRelease({ ...changed, image: IMAGE, ...parts(changed.root), allowChanges: true }).catalog.draft, true);
  assert.throws(() => Release.buildRelease({ ...changed, image: IMAGE }), /not empty/);
  for (const image of ["", "a b", "x@sha256:12", "$(x)", "x\nDVTT_PASSPHRASE=1"]) assert.throws(() => Release.buildRelease({ ...changed, image }), /--image/);
});

test("the check finds a changed, missing, extra or rebuilt file", { skip: NO_GIT }, t => {
  const { root, out } = repo(t), n = Release.names("2.0.0"), { manifest, sources } = Release.parts("2.0.0"); Release.buildRelease({ root, out, image: IMAGE, ...parts(root) });
  const check = () => Release.verifyRelease({ root, dir: out }), keep = (f, fn) => { const p = path.join(out, f), was = fs.readFileSync(p), sums = fs.readFileSync(path.join(out, "SHA256SUMS")); fn(p, was); const r = check(); fs.writeFileSync(p, was); fs.writeFileSync(path.join(out, "SHA256SUMS"), sums); return r.join("; "); };
  const resum = () => fs.writeFileSync(path.join(out, "SHA256SUMS"), fs.readdirSync(out).filter(f => f !== "SHA256SUMS").sort().map(f => sha(fs.readFileSync(path.join(out, f))) + "  " + f + "\n").join(""));
  const flip = (p, was) => { const b = Buffer.from(was); b[40] ^= 1; fs.writeFileSync(p, b); };
  assert.match(keep("one.zip", flip), /one\.zip does not match SHA256SUMS/);
  assert.match(keep("one.zip", (p, was) => { flip(p, was); resum(); }), /one\.zip does not match the catalog/, "new checksums do not hide it");
  assert.match(keep(n.full, (p, was) => { flip(p, was); resum(); }), /is not made of these campaigns/);
  assert.match(keep(n.setup, p => fs.rmSync(p)), /diabolic-vtt-setup-2\.0\.0\.zip is missing/);
  assert.match(keep(sources, p => fs.rmSync(p)), /image-sources-2\.0\.0\.tar is missing/);
  assert.match(keep(manifest, (p, was) => { fs.writeFileSync(p, was.toString().replace(/@[0-9a-f]+"/, '@0"')); resum(); }), /not the list of this version and commit/);
  fs.writeFileSync(path.join(out, "notes.txt"), "x"); assert.match(check().join(), /notes\.txt is not part of the release/); fs.rmSync(path.join(out, "notes.txt"));
  assert.match(keep(n.catalog, (p, was) => { const c = JSON.parse(was); c.packs[0].asset = "../one.zip"; fs.writeFileSync(p, JSON.stringify(c)); }), /not a campaign's/);
  assert.deepEqual(check(), []);
});

test("a campaign's monsters are a file of the release when asked for, checked against this checkout", { skip: NO_GIT }, t => {
  const { root, out } = repo(t), folder = "campaigns/winter-wonderland/content/monster-profiles", git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...a], { cwd: root, stdio: "pipe" });
  put(root, "docker-compose.yml", "      - ./campaigns/winter-wonderland:/packs/winter-wonderland:ro\n"); put(root, "campaigns/winter-wonderland/campaign.json", { version: 1, ruleset: "5e-2014", id: "winter-wonderland", title: "Winter", features: {} });
  put(root, folder + "/Ember Imp.json", fs.readFileSync(path.join(ROOT, folder, "Ember Imp.json"), "utf8")); git("add", "-A"); git("commit", "-qm", "winter");
  const { catalog } = Release.buildRelease({ root, out, image: IMAGE, monsters: true }), [c] = catalog.collections, file = path.join(out, "winter-wonderland-monsters.json"), check = () => Release.verifyRelease({ root, dir: out }).join("; ");
  assert.deepEqual([catalog.collections.length, c.asset, c.contents, c.installable, c.sha256], [1, "winter-wonderland-monsters.json", { monster: 1 }, false, sha(fs.readFileSync(file))]);
  assert.equal(check(), "");
  const was = fs.readFileSync(file), sums = path.join(out, "SHA256SUMS"), old = fs.readFileSync(sums, "utf8"), changed = Buffer.from(was.toString("utf8").replace("Ember Imp", "Ember Amp"));
  fs.writeFileSync(file, changed); assert.match(check(), /monsters\.json does not match SHA256SUMS/);
  fs.writeFileSync(sums, old.replace(sha(was), sha(changed))); assert.match(check(), /does not hold the monsters of this checkout/);
  fs.writeFileSync(file, was); fs.writeFileSync(sums, old); assert.equal(check(), "");
  const without = Release.buildRelease({ root, out: path.join(root, "..", "without"), image: IMAGE }); assert.deepEqual([without.catalog.collections, without.files.filter(f => /monsters/.test(f.name))], [[], []]); assert.deepEqual(Release.verifyRelease({ root, dir: path.join(root, "..", "without") }), []);
  put(root, "app/monster-profiles/new.json", {}); assert.throws(() => Release.buildRelease({ root, out: path.join(root, "..", "second"), image: IMAGE }), /not committed \(app\/monster-profiles\/new\.json/);
});

test("arguments", () => {
  assert.equal(Release.parseArgs(["--verify", "x"]).verify, "x");
  for (const bad of [[], ["--out", "x"], ["--verify", "x", "--out", "y"], ["--verify", "x", "--monsters"], ["--publish", "x"]]) assert.throws(() => Release.parseArgs(bad));
});
