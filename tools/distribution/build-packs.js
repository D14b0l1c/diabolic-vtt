#!/usr/bin/env node
// One ZIP for each official campaign, to download without the application (docs/campaign-downloads.md).
//
//   node tools/distribution/build-packs.js --out <folder outside the repository> [--pack <id>]... [--allow-changes]
//
// Each ZIP holds one folder named by the campaign's id: the campaign as the repository has it, a campaign.json when it has
// none, and the licence notices in licenses/. It can be unpacked into a server's packs folder or imported on the dashboard;
// both are tried here before a ZIP is kept. packs.json, written beside them, says what each one is.
// The same commit gives the same bytes, so a build is refused while the repository holds uncommitted changes, or a campaign a
// file git does not know; --allow-changes builds all the same, and packs.json says so. Nothing is overwritten or published.
// Exits 0, 1 when a campaign cannot be built (nothing is written then), 2 on bad usage. Node built-ins only.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const Inventory = require("./inventory.js");

const ROOT = path.resolve(__dirname, "..", "..");
const ENGINE = path.join(ROOT, "app", "engine");
const GameLibrary = require(path.join(ENGINE, "game-library.js"));
const CampaignPackage = require(path.join(ENGINE, "campaign-package.js"));
const CampaignManifest = require(path.join(ENGINE, "campaign-manifest.js"));
const FORMAT = 1;

// The licence notices as files of a campaign: an import takes no file without an ending, so those get .txt.
function notices(root) {
  return Object.fromEntries(Inventory.NOTICES.map(n => ["licenses/" + (path.extname(n) ? n : n + ".txt"), fs.readFileSync(path.join(root, n))]));
}

// What git says is not committed: a changed file anywhere, or a file it does not know in one of the folders. Hidden files are
// left out: they never reach a ZIP.
function uncommitted(root, folders) {
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64e6 });
  const changed = git("diff", "--name-only", "-z", "HEAD").split("\0");
  const unknown = git("ls-files", "--others", "-z", "--", ...folders).split("\0");
  return [...new Set([...changed, ...unknown.filter(f => !/(^|\/)\./.test(f))])].filter(Boolean).sort();
}

// The ZIP unpacked as a host would into its packs folder, and what the library makes of it: [] when it is the campaign it was.
function mountProblems(bytes, entry, scratch) {
  const packs = path.join(scratch, "unpacked");
  for (const e of CampaignPackage.readZip(bytes)) { const f = path.join(packs, ...e.name.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, e.data, { flag: "wx" }); }
  const list = GameLibrary.create({ dataDir: path.join(scratch, "host"), contentDir: path.join(scratch, "none"), packsDir: packs }).campaigns(), got = list[0];
  if (list.length !== 1) return { problems: ["it is listed as " + list.length + " campaigns when mounted"] };
  return { dir: got.dir, problems: ["ref", "title", "schemaVersion", "templateVersion"].filter(k => got[k] !== entry[k]).map(k => "its " + k + " changed when mounted") };
}

function buildPacks({ root = ROOT, out, only = [], allowChanges = false }) {
  const rel = path.relative(fs.realpathSync(root), path.resolve(out));
  if (!rel || !(rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel))) throw new Error("--out must be outside the repository");
  const sources = Inventory.officialPacks(fs.readFileSync(path.join(root, "docker-compose.yml"), "utf8"));
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(), changes = uncommitted(root, sources.map(s => s.source));
  if (changes.length && !allowChanges) throw new Error("the repository has files that are not committed (" + changes.slice(0, 5).join(", ") + (changes.length > 5 ? " and " + (changes.length - 5) + " more" : "") + ")");
  const extra = notices(root), scratch = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-packs-")), packs = [], known = [];
  fs.mkdirSync(out, { recursive: true });
  const stage = fs.mkdtempSync(path.join(out, ".building-"));
  try {
    for (const s of sources) {
      const dir = path.join(root, ...s.source.split("/")), work = path.join(scratch, s.folder); fs.mkdirSync(work);
      const entry = Inventory.mountedEntry(dir, s.folder, work); if (!entry) throw new Error(s.folder + ": the library does not list it");
      known.push(entry.id); if (only.length && !only.includes(entry.id)) continue;
      const fail = why => { throw new Error(entry.id + ": " + why); };
      if (entry.id !== s.folder) fail("it is mounted as " + s.folder + ", which is not its id");
      const left = Inventory.leftOut(dir), wrong = left.filter(r => !(Inventory.ACCEPTED_OMISSIONS[entry.id] || []).includes(r));
      if (wrong.length) fail("the ZIP would leave out " + wrong.join(", "));
      const file = entry.id + ".zip"; if (fs.existsSync(path.join(out, file))) fail(file + " is already in the output folder");
      const zip = Inventory.measureZip(dir, entry, work, { extra, keep: f => fs.copyFileSync(f, path.join(stage, file)) });
      if (zip.error) fail(zip.error);
      if (zip.import.differs.length) fail("its " + zip.import.differs.join(", ") + " changed on the way through the ZIP");
      const mounted = mountProblems(fs.readFileSync(path.join(stage, file)), entry, work); if (mounted.problems.length) fail(mounted.problems.join("; "));
      packs.push({ id: entry.id, title: entry.title, ruleset: CampaignManifest.loadManifest(mounted.dir).ruleset, schemaVersion: entry.schemaVersion, file, downloadBytes: zip.bytes,
        expandedBytes: Inventory.everyFile(mounted.dir).reduce((n, f) => n + f.bytes, 0), files: zip.files, sha256: zip.sha256, fingerprint: GameLibrary.fingerprint(mounted.dir), leftOut: left, notices: Object.keys(extra) });
      fs.rmSync(work, { recursive: true, force: true });
    }
    const unknown = only.filter(id => !known.includes(id)); if (unknown.length) throw new Error("there is no official campaign " + unknown.join(", ") + " (there are " + known.join(", ") + ")");
    if (fs.existsSync(path.join(out, "packs.json"))) throw new Error("packs.json is already in the output folder");
    const list = { format: FORMAT, commit, uncommittedChanges: changes.length > 0, packs };
    fs.writeFileSync(path.join(stage, "packs.json"), JSON.stringify(list, null, 2) + "\n");
    for (const f of [...packs.map(p => p.file), "packs.json"]) fs.renameSync(path.join(stage, f), path.join(out, f)); // the list last: with it, the folder is complete
    return list;
  } finally { fs.rmSync(stage, { recursive: true, force: true }); fs.rmSync(scratch, { recursive: true, force: true }); }
}

function parseArgs(argv) {
  const o = { out: "", only: [], allowChanges: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { const v = argv[++i]; if (!v || v.startsWith("--")) throw new Error(a + " needs a value"); return v; };
    if (a === "--out") o.out = next(); else if (a === "--pack") o.only.push(next()); else if (a === "--allow-changes") o.allowChanges = true;
    else throw new Error("unknown argument: " + a);
  }
  if (!o.out) throw new Error("--out is needed");
  return o;
}

module.exports = { FORMAT, notices, uncommitted, buildPacks, parseArgs };

if (require.main === module) {
  let o; try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message + "\nusage: node tools/distribution/build-packs.js --out <folder> [--pack <id>]... [--allow-changes]"); process.exit(2); }
  try {
    const list = buildPacks(o);
    for (const p of list.packs) console.log(p.file + "  " + p.downloadBytes + " bytes  sha256 " + p.sha256);
  } catch (e) { console.error("NOT BUILT  " + e.message); process.exitCode = 1; }
}
