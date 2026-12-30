#!/usr/bin/env node
// The files of one release, for a maintainer to look at and publish by hand (docs/release-downloads.md):
//
//   <id>.zip                          each official campaign (build-packs.js)
//   <id>-monsters.json                with --monsters only: the monsters of a campaign as a collection of their own (monster-collections.js)
//   catalog-<version>.json            what the release holds: the image, and each campaign's and collection's version, size and checksum
//   diabolic-vtt-setup-<version>.zip  the Compose file, settings, installer, catalog and an empty packs folder
//   diabolic-vtt-full-<version>.zip   the same with every campaign already unpacked in packs/
//   diabolic-vtt-campaigns-<version>.zip  every campaign ZIP, the catalog and the licence notices
//   diabolic-vtt-<version>.spdx.json  what the image is built on (image-manifest.js)
//   diabolic-vtt-image-sources-<version>.tar  the source code that goes with the image (image-sources.js)
//   diabolic-vtt-character-builder-<version>.html  the Character Builder as one file (build-character-file.js)
//   SHA256SUMS                        the checksum of each of these files
//
//   node tools/distribution/build-release.js --out <new folder outside the repository> --image <image@sha256:...>
//        --manifest <file> --sources <file> [--monsters] [--allow-changes]
//   node tools/distribution/build-release.js --verify <folder>      check a finished folder, from a checkout of its commit
//
// The bundles hold the very files the single campaigns do. A release is marked "draft" while its version is a development one,
// its image has no digest, the list or the source code of the image is not given, or something was not committed: such a folder is for trying out and must not be published.
// It publishes nothing. Exits 0, 1 when it cannot be built or a check fails, 2 on bad usage. Node built-ins only.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const Build = require("./build-packs.js");
const Monsters = require("./monster-collections.js");
const CharacterFile = require("./build-character-file.js");

const ROOT = path.resolve(__dirname, "..", "..");
const ENGINE = path.join(ROOT, "app", "engine");
const GameLibrary = require(path.join(ENGINE, "game-library.js"));
const CampaignPackage = require(path.join(ENGINE, "campaign-package.js"));
const CATALOG_FORMAT = 1, TOP = "diabolic-vtt/", IMAGE = /^[a-z0-9][a-z0-9._/:-]*(@sha256:[0-9a-f]{64})?$/;

const shaFile = f => { const h = crypto.createHash("sha256"), fd = fs.openSync(f, "r"), b = Buffer.alloc(1 << 20); try { for (let n; (n = fs.readSync(fd, b, 0, b.length, null)) > 0;) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); } return h.digest("hex"); };
const json = v => JSON.stringify(v, null, 2) + "\n";
const names = v => ({ catalog: "catalog-" + v + ".json", setup: "diabolic-vtt-setup-" + v + ".zip", full: "diabolic-vtt-full-" + v + ".zip", campaigns: "diabolic-vtt-campaigns-" + v + ".zip" });
// the rest of a release; the first two are made from the image and handed in
const parts = v => ({ manifest: "diabolic-vtt-" + v + ".spdx.json", sources: "diabolic-vtt-image-sources-" + v + ".tar", characters: "diabolic-vtt-character-builder-" + v + ".html" });

function catalogOf(list, version, image, collections, whole) {
  return { catalogFormat: CATALOG_FORMAT, release: version, draft: /-dev\b/.test(version) || !image.includes("@sha256:") || list.uncommittedChanges || !whole, commit: list.commit, image,
    packs: list.packs.map(p => ({ id: p.id, title: p.title, revision: p.fingerprint, schemaVersion: p.schemaVersion, ruleset: p.ruleset, asset: p.file, downloadBytes: p.downloadBytes, expandedBytes: p.expandedBytes, files: p.files, sha256: p.sha256, requires: ["play"], noticeFiles: p.notices })), collections };
}

// The three bundles, made in `to` from the campaign ZIPs in `from`, the catalog and the repository's distribution folder.
function bundles(root, from, to, catalog) {
  const n = names(catalog.release), entry = (name, data) => ({ name: TOP + name, read: () => (typeof data === "function" ? data() : Buffer.from(data)) });
  const text = rel => fs.readFileSync(path.join(root, ...rel.split("/")), "utf8").replace(/\r\n/g, "\n");
  const settings = text("distribution/.env.example"), line = "\nDVTT_IMAGE=\n"; if (!settings.includes(line)) throw new Error("distribution/.env.example has no empty DVTT_IMAGE line");
  const page = name => text("docs/" + name).replace(/\]\((?!https?:|#)([^)#]+)(#[^)]*)?\)/g, (_, f, a = "") => "](https://github.com/D14b0l1c/diabolic-vtt/blob/" + catalog.commit + "/docs/" + f + a + ")"); // its links lead to the repository
  const legal = Object.entries(Build.notices(root)).map(([name, data]) => entry(name, data));
  const setup = [entry("compose.yaml", text("distribution/compose.yaml")), entry(".env.example", settings.replace(line, () => "\nDVTT_IMAGE=" + catalog.image + "\n")), entry("catalog.json", json(catalog)),
    entry("dvtt", text("distribution/dvtt")), entry("dvtt.ps1", text("distribution/dvtt.ps1")), entry("How to set up.md", page("selected-campaigns.md")), entry("The installer.md", page("installer.md")), entry("Back up, update and go back.md", page("ready-made-backup.md")), entry("packs/README.txt", text("distribution/packs/README.txt")), ...legal];
  CampaignPackage.writeZip(path.join(to, n.setup), setup);
  // one campaign's files are in memory at a time: each is read again when its first entry is written
  let open = { id: "", files: new Map() };
  const unpack = p => { if (open.id !== p.id) open = { id: p.id, files: new Map(CampaignPackage.readZip(fs.readFileSync(path.join(from, p.asset))).map(e => [e.name, e.data])) }; return open.files; };
  const packed = catalog.packs.flatMap(p => [...unpack(p).keys()].map(name => entry("packs/" + name, () => unpack(p).get(name))));
  CampaignPackage.writeZip(path.join(to, n.full), [...setup, ...packed]);
  CampaignPackage.writeZip(path.join(to, n.campaigns), [entry("catalog.json", json(catalog)), ...legal, ...catalog.packs.map(p => entry(p.asset, () => fs.readFileSync(path.join(from, p.asset))))]);
  return [n.setup, n.full, n.campaigns];
}

function buildRelease({ root = ROOT, out, image, allowChanges = false, monsters: withMonsters = false, ...given }) {
  if (!IMAGE.test(image || "")) throw new Error("--image must name an image, for example registry/name@sha256:<digest>");
  if (fs.existsSync(out) && fs.readdirSync(out).length) throw new Error("the output folder is not empty");
  const version = JSON.parse(fs.readFileSync(path.join(root, "app", "package.json"), "utf8")).version;
  const extra = Object.entries(parts(version)).filter(([k]) => (k === "characters" ? root === ROOT : given[k])); // the Character Builder is made from this checkout
  for (const [k] of extra) if (given[k] && !fs.statSync(given[k]).size) throw new Error("--" + k + " is an empty file");
  const list = Build.buildPacks({ root, out, allowChanges });
  try {
    // a campaign's own folder was looked at with the campaign; a collection's may lie in the application
    const monsters = withMonsters ? Monsters.buildCollections(root, list.packs.map(p => p.id)) : [], loose = Build.uncommitted(root, Monsters.COLLECTIONS.map(c => c.folder));
    if (loose.length && !allowChanges) throw new Error("the repository has files that are not committed (" + loose.slice(0, 5).join(", ") + ")");
    const catalog = catalogOf({ ...list, uncommittedChanges: list.uncommittedChanges || loose.length > 0 }, version, image, monsters.map(m => m.entry), Boolean(given.manifest && given.sources));
    for (const [k, name] of extra) if (given[k]) fs.copyFileSync(given[k], path.join(out, name)); else fs.writeFileSync(path.join(out, name), CharacterFile.build().html);
    for (const m of monsters) fs.writeFileSync(path.join(out, m.entry.asset), m.bytes);
    fs.rmSync(path.join(out, "packs.json")); // the catalog says it all
    fs.writeFileSync(path.join(out, names(version).catalog), json(catalog));
    const made = [...catalog.packs.map(p => p.asset), ...catalog.collections.map(c => c.asset), ...extra.map(([, name]) => name), names(version).catalog, ...bundles(root, out, out, catalog)].sort();
    fs.writeFileSync(path.join(out, "SHA256SUMS"), made.map(f => shaFile(path.join(out, f)) + "  " + f + "\n").join(""));
    return { catalog, files: made.map(f => ({ name: f, bytes: fs.statSync(path.join(out, f)).size })) };
  } catch (e) { for (const f of fs.readdirSync(out)) fs.rmSync(path.join(out, f), { recursive: true, force: true }); throw e; } // it was empty before
}

// Every choice of the campaigns, from none to all, as the library lists it: the problems found.
function selectionProblems(dirs, scratch) {
  const ids = Object.keys(dirs), problems = [];
  for (let mask = 0; mask < 1 << ids.length; mask++) {
    const chosen = ids.filter((_, i) => mask >> i & 1), packs = path.join(scratch, "choice-" + mask); fs.mkdirSync(packs);
    for (const id of chosen) { fs.mkdirSync(path.join(packs, id)); fs.copyFileSync(path.join(dirs[id], "campaign.json"), path.join(packs, id, "campaign.json")); }
    const got = GameLibrary.create({ dataDir: path.join(scratch, "data-" + mask), contentDir: path.join(scratch, "none"), packsDir: packs }).campaigns().map(c => c.ref).sort(), want = chosen.map(id => "mounted/" + id).sort();
    if (got.join() !== want.join()) problems.push("with " + (chosen.join(" and ") || "no campaign") + " the library lists " + (got.join(", ") || "nothing"));
  }
  return problems;
}

// The list of what the image is built on must be of this release: its version and commit.
function manifestProblems(file, catalog) {
  let m; try { m = JSON.parse(fs.readFileSync(file, "utf8")); } catch { return ["cannot be read"]; }
  const app = (m.packages || []).find(p => p.SPDXID === "SPDXRef-Application");
  return m.spdxVersion !== "SPDX-2.3" || !app || app.versionInfo !== catalog.release || !String(app.downloadLocation).endsWith("@" + catalog.commit) ? ["is not the list of this version and commit"] : [];
}

// The problems of a finished folder: [] when every file is the one the catalog and SHA256SUMS name, every campaign can be
// imported and mounted, and the bundles hold exactly these campaigns.
function verifyRelease({ root = ROOT, dir }) {
  const problems = [], here = fs.readdirSync(dir).sort(), found = here.filter(f => /^catalog-.+\.json$/.test(f));
  if (found.length !== 1) return ["there is " + (found.length ? "more than one" : "no") + " catalog"];
  let catalog; try { catalog = JSON.parse(fs.readFileSync(path.join(dir, found[0]), "utf8")); } catch (e) { return [found[0] + " cannot be read: " + e.message]; }
  if (catalog.catalogFormat !== CATALOG_FORMAT || !Array.isArray(catalog.packs) || !IMAGE.test(catalog.image || "") || found[0] !== names(catalog.release).catalog) return [found[0] + " is not a catalog this tool reads"];
  if (catalog.packs.some(p => !/^[a-z0-9][a-z0-9-]*$/.test(p.id) || p.asset !== p.id + ".zip")) return ["the catalog names a file that is not a campaign's"];
  if (!Array.isArray(catalog.collections) || catalog.collections.some(c => !/^[a-z0-9][a-z0-9-]*$/.test(c.id) || c.asset !== c.id + ".json")) return ["the catalog names a file that is not a collection's"];
  const n = names(catalog.release), others = parts(catalog.release), want = [...catalog.packs.map(p => p.asset), ...catalog.collections.map(c => c.asset), ...Object.values(others).filter(f => here.includes(f) || (f === others.characters ? root === ROOT : !catalog.draft)), ...Object.values(n)].sort();
  for (const f of want) if (!here.includes(f)) problems.push(f + " is missing");
  for (const f of here) if (f !== "SHA256SUMS" && !want.includes(f)) problems.push(f + " is not part of the release");
  let sums = ""; try { sums = fs.readFileSync(path.join(dir, "SHA256SUMS"), "utf8"); } catch { problems.push("SHA256SUMS is missing"); }
  const listed = new Map(sums.split("\n").filter(Boolean).map(l => [l.slice(66), l.slice(0, 64)]));
  if (sums && [...listed.keys()].sort().join() !== want.join()) problems.push("SHA256SUMS does not list the files of the release");
  if (problems.length) return problems;
  const actual = new Map(want.map(f => [f, shaFile(path.join(dir, f))]));
  for (const f of want) if (actual.get(f) !== listed.get(f)) problems.push(f + " does not match SHA256SUMS");
  for (const p of catalog.packs) if (actual.get(p.asset) !== p.sha256 || fs.statSync(path.join(dir, p.asset)).size !== p.downloadBytes) problems.push(p.asset + " does not match the catalog");
  if (here.includes(others.manifest)) problems.push(...manifestProblems(path.join(dir, others.manifest), catalog).map(p => others.manifest + " " + p));
  if (here.includes(others.characters) && root === ROOT && fs.readFileSync(path.join(dir, others.characters), "utf8") !== CharacterFile.build().html) problems.push(others.characters + " is not made of this checkout's files");
  let collections; try { collections = catalog.collections.length ? Monsters.buildCollections(root, catalog.packs.map(p => p.id)) : []; } catch (e) { return ["the monsters of this checkout cannot be made into collections: " + e.message]; }
  if (json(collections.map(c => c.entry)) !== json(catalog.collections)) problems.push("the catalog's collections are not the monsters of this checkout");
  for (const c of collections) if (actual.has(c.entry.asset) && actual.get(c.entry.asset) !== c.entry.sha256) problems.push(c.entry.asset + " does not hold the monsters of this checkout");
  if (problems.length) return problems;
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-release-check-"));
  try {
    const dirs = {}, packs = path.join(scratch, "packs");
    for (const p of catalog.packs) {
      const bytes = fs.readFileSync(path.join(dir, p.asset));
      try { CampaignPackage.importZip(bytes, { customDir: path.join(scratch, "custom") }); } catch (e) { problems.push(p.asset + " cannot be imported: " + e.message); continue; }
      for (const e of CampaignPackage.readZip(bytes)) { const f = path.join(packs, ...e.name.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, e.data); }
      dirs[p.id] = path.join(packs, p.id);
      if (!fs.existsSync(dirs[p.id]) || GameLibrary.fingerprint(dirs[p.id]) !== p.revision) problems.push(p.asset + " is not the version the catalog names");
    }
    if (problems.length) return problems;
    problems.push(...selectionProblems(dirs, scratch));
    const again = path.join(scratch, "bundles"); fs.mkdirSync(again); // the same inputs give the same bytes, so a bundle is checked by making it again
    for (const f of bundles(root, dir, again, catalog)) if (shaFile(path.join(again, f)) !== actual.get(f)) problems.push(f + " is not made of these campaigns and this checkout's files");
    return problems;
  } finally { fs.rmSync(scratch, { recursive: true, force: true }); }
}

function parseArgs(argv) {
  const o = { out: "", image: "", verify: "", manifest: "", sources: "", monsters: false, allowChanges: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--allow-changes") { o.allowChanges = true; continue; }
    if (a === "--monsters") { o.monsters = true; continue; }
    if (!["--out", "--image", "--verify", "--manifest", "--sources"].includes(a)) throw new Error("unknown argument: " + a);
    const v = argv[++i]; if (!v || v.startsWith("--")) throw new Error(a + " needs a value"); o[a.slice(2)] = v;
  }
  if (o.verify ? o.out || o.image || o.manifest || o.sources || o.monsters || o.allowChanges : !o.out || !o.image) throw new Error("give --out and --image, or --verify alone");
  return o;
}

module.exports = { CATALOG_FORMAT, names, parts, buildRelease, verifyRelease, selectionProblems, parseArgs };

if (require.main === module) {
  let o; try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  try {
    if (o.verify) {
      const problems = verifyRelease({ dir: o.verify });
      for (const p of problems) console.error("FAIL " + p);
      if (problems.length) process.exitCode = 1; else console.log("ok   every file is the one the catalog names, every choice of campaigns works, and nothing is from another checkout");
    } else {
      const r = buildRelease(o);
      for (const f of r.files) console.log(String(f.bytes).padStart(12) + " bytes  " + f.name);
      if (r.catalog.draft) console.log("DRAFT: for trying out, not for publishing (a development version, an image without a digest, no --manifest or --sources, or uncommitted changes)");
    }
  } catch (e) { console.error("FAIL " + e.message); process.exitCode = 1; }
}
