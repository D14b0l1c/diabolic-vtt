#!/usr/bin/env node
// Distribution inventory: what the application and each official campaign weigh, and whether each campaign stands on its own
// (docs/distribution-inventory.md). It only reads the repository; what it unpacks goes to a temporary folder it deletes.
//
//   node tools/distribution/inventory.js            the report as text
//   node tools/distribution/inventory.js --json     the same as JSON
//   node tools/distribution/inventory.js --check    exit 1 when there is a problem (it is printed either way)
//   node tools/distribution/inventory.js --no-zip   leave out the ZIP and import measurements (faster)
//
// The official campaigns are the packs docker-compose.yml mounts under /packs: there is no second list to keep.
// A problem would break a separate download: a file the export leaves out that nobody has accepted, a reference to a file the
// pack does not hold, a link into another campaign, two names that differ only in case, or a ZIP the import refuses.
// Exits 0, 1 with --check and a problem, 2 on bad usage. Node built-ins only.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = path.resolve(__dirname, "..", "..");
const ENGINE = path.join(ROOT, "app", "engine");
const GameLibrary = require(path.join(ENGINE, "game-library.js"));
const CampaignPackage = require(path.join(ENGINE, "campaign-package.js"));
const CampaignManifest = require(path.join(ENGINE, "campaign-manifest.js"));
const CreatureProfiles = require(path.join(ENGINE, "creature-profiles.js"));

// Files an export leaves out on purpose. They are views of a note-taking tool, which the tabletop never reads.
const ACCEPTED_OMISSIONS = Object.freeze({
  "halloween-haunted-mansion": ["Planning/Views/Lairs.base", "Planning/Views/Monsters.base"],
});
const NOTICES = Object.freeze(["LICENSE", "LICENSE-CONTENT", "LICENSE-SRD.md", "THIRD-PARTY-NOTICES.md", "ASSET-LICENSES.md"]);
const APP_PARTS = Object.freeze(["package.json", "version.js", "server.js", "openapi.json", "client", "engine", "storage", "monster-profiles", "catalogs", "installer", "base-image-licenses"]); // what app/Dockerfile copies from app/

const sha = b => crypto.createHash("sha256").update(b).digest("hex");
const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const decode = v => { try { return decodeURIComponent(v); } catch { return v; } };

// The packs of docker-compose.yml: [{ folder, source }], folder being the name under /packs.
function officialPacks(compose) {
  const out = [];
  for (const line of String(compose).split(/\r?\n/)) {
    const m = line.match(/^\s*-\s*["']?\.\/(.+?):\/packs\/([^/:"']+)(?::ro)?["']?\s*(?:#.*)?$/);
    if (m) out.push({ folder: m[2], source: m[1] });
  }
  return out;
}

// Every file under dir with its size, hidden files and links included (the library and the export skip those).
function everyFile(dir, rel = "", out = []) {
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? rel + "/" + e.name : e.name;
    if (e.isDirectory()) everyFile(dir, r, out);
    else out.push({ rel: r, link: e.isSymbolicLink(), bytes: e.isFile() ? fs.statSync(path.join(dir, r)).size : 0 });
  }
  return out;
}

// What an export leaves out of a pack: other kinds of file (exportZip) and links. Hidden files (an editor's own settings) are
// only counted: the library never reads them either.
const isHidden = rel => /(^|\/)\./.test(rel);
const leftOut = dir => everyFile(dir).filter(f => !isHidden(f.rel) && (f.link || !CampaignPackage.ALLOWED.test(f.rel))).map(f => f.rel).sort();

// The files a pack's JSON names: "/content/<path>" addresses, and plain paths of a file in a folder of the pack.
function jsonReferences(value, out = []) {
  if (typeof value === "string") {
    if (value.startsWith("/content/")) out.push(decode(value.slice(9).split(/[?#]/)[0]));
    else if (/^[^/:]+\/[^:]*\.(md|json|png|jpe?g|webp|gif)$/i.test(value)) out.push(value);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) { if (!Array.isArray(value)) jsonReferences(k, out); jsonReferences(v, out); }
  }
  return out;
}

// The files a note names, code left out: wiki links by name or path, and relative Markdown links resolved from the note.
// outside: the link climbs out of the pack.
function noteLinks(rel, text) {
  const out = [], prose = text.replace(/^```[\s\S]*?^```/gm, "").replace(/`[^`\n]*`/g, "");
  for (const m of prose.matchAll(/\[\[([^\]|#\n]+)/g)) { const t = m[1].trim().replace(/\\$/, "").trim(); if (t) out.push({ wiki: true, target: t }); }
  for (const m of prose.matchAll(/\]\((<[^>\n]+>|[^)\s]+)/g)) {
    const raw = m[1].replace(/^<|>$/g, "");
    if (/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(raw)) continue;
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(rel), decode(raw.split(/[?#]/)[0])));
    out.push({ wiki: false, target, outside: target.startsWith("../") });
  }
  return out;
}

// The creatures a pack's notes describe (server.js catalog: the notes of Monsters/ and Villain/ with that type).
function creatures(dir, names) {
  return names.filter(n => /^(Monsters|Villain)\/[^/]+\.md$/.test(n) && /^type:\s*"?(monster|villain)"?\s*$/m.test(fs.readFileSync(path.join(dir, n), "utf8")))
    .map(n => path.posix.basename(n, ".md"));
}
function profileNames(dir) {
  let list = []; try { list = fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort(); } catch {}
  return new Map(list.map(f => [CreatureProfiles.key(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).name), f]));
}

// The library's own entry for a pack mounted under this folder name: what a host sees today.
function mountedEntry(dir, folder, scratch) {
  const packs = path.join(scratch, "packs");
  fs.mkdirSync(packs, { recursive: true });
  const at = path.join(packs, folder);
  fs.mkdirSync(at);
  // only the files the entry is made from: the library reads nothing else for it
  for (const f of ["campaign.json", "content/theme.json"]) if (isFile(path.join(dir, f))) { fs.mkdirSync(path.dirname(path.join(at, f)), { recursive: true }); fs.copyFileSync(path.join(dir, f), path.join(at, f)); }
  if (!fs.readdirSync(at).length && GameLibrary.walk(dir).length) fs.writeFileSync(path.join(at, "note.md"), ""); // the library does not list an empty folder
  return GameLibrary.create({ dataDir: path.join(scratch, "data"), contentDir: path.join(scratch, "none"), packsDir: packs }).campaigns()[0] || null;
}

// Export and import a pack as the library's routes do (server.js libraryPackageRoute), and compare what comes back.
// extra: what a download adds to the pack (build-packs.js); keep: a function given the ZIP before it is thrown away.
function measureZip(dir, entry, scratch, { extra, keep } = {}) {
  const file = path.join(scratch, "pack.zip"), data = path.join(scratch, "imported"), customDir = path.join(data, "campaigns", "custom");
  const manifest = CampaignManifest.unwritten({ ...entry, schemaVersion: GameLibrary.SCHEMA_VERSION }), limit = CampaignPackage.LIMITS.zipBytes;
  let made; try { made = CampaignPackage.exportZip(dir, file, { top: entry.id, manifest, extra }); } catch (e) { return { error: "export: " + e.message }; }
  const out = { bytes: made.bytes, sha256: sha(fs.readFileSync(file)), files: made.files, limit, freeBytes: limit - made.bytes, madeManifest: !isFile(path.join(dir, "campaign.json")) };
  if (keep) keep(file);
  let back; try { back = CampaignPackage.importZip(fs.readFileSync(file), { customDir }); } catch (e) { return { ...out, error: "import: " + [e.message, ...(e.details || [])].join(" ") }; }
  const copy = path.join(customDir, back.id), got = GameLibrary.create({ dataDir: data, contentDir: path.join(scratch, "none") }).campaign("custom/" + back.id);
  const on = f => CampaignManifest.FEATURES.filter(k => !f || f[k]).join(); // no switches: everything is on
  const vision = d => { const m = CampaignManifest.loadManifest(d); return !m || m.visionAtStart; }; // server.js visionAtStart
  const changed = GameLibrary.walk(dir).filter(r => r !== "campaign.json" && !(isFile(path.join(copy, r)) ? fs.readFileSync(path.join(copy, r)).equals(fs.readFileSync(path.join(dir, r))) : made.left.includes(r)));
  const same = { id: got && got.id === entry.id, title: got && got.title === entry.title, features: got && on(got.features) === on(entry.features), vision: vision(copy) === vision(dir), theme: got && JSON.stringify(got.theme) === JSON.stringify(entry.theme), files: !changed.length };
  return { ...out, import: { warnings: back.warnings, differs: Object.keys(same).filter(k => !same[k]) } };
}

function inventory(root = ROOT, { zip = true, accepted = ACCEPTED_OMISSIONS } = {}) {
  const problems = [], say = (who, what) => problems.push(who + ": " + what);
  const size = list => list.reduce((n, f) => n + f.bytes, 0);
  const appDir = path.join(root, "app"), parts = [], known = new Map(); // known: content hash -> where it is
  const remember = (where, dir, files) => { for (const f of files) if (!f.link) { const h = sha(fs.readFileSync(path.join(dir, f.rel))); if (!known.has(h)) known.set(h, []); known.get(h).push({ where, rel: f.rel, bytes: f.bytes }); } };
  for (const p of APP_PARTS) {
    const at = path.join(appDir, p); if (!fs.existsSync(at)) continue;
    const files = isFile(at) ? [{ rel: p, bytes: fs.statSync(at).size }] : everyFile(at).map(f => ({ ...f, rel: p + "/" + f.rel }));
    parts.push({ name: p, files: files.length, bytes: size(files) }); remember("app", appDir, files);
  }
  const builtIn = profileNames(path.join(appDir, "monster-profiles"));
  const sources = officialPacks(fs.readFileSync(path.join(root, "docker-compose.yml"), "utf8"));
  if (!sources.length) say("docker-compose.yml", "no campaign is mounted under /packs");
  const read = [];
  for (const s of sources) {
    const dir = path.join(root, ...s.source.split("/"));
    if (!fs.existsSync(dir)) { say(s.folder, "its folder " + s.source + " does not exist"); continue; }
    const files = everyFile(dir), used = GameLibrary.walk(dir);
    read.push({ ...s, dir, files, used, set: new Set(used) }); remember(s.folder, dir, files);
  }
  const packs = read.map(p => {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-inventory-"));
    try {
      const entry = mountedEntry(p.dir, p.folder, scratch);
      if (!entry) { say(p.folder, "the library does not list it"); return null; }
      const id = entry.id;
      if (id !== p.folder) say(id, "it is mounted as " + p.folder + ", which is not its id");
      const hidden = p.files.filter(f => isHidden(f.rel)).length, left = leftOut(p.dir), ok = accepted[id] || [];
      for (const r of left) if (!ok.includes(r)) say(id, "the export leaves out " + r);
      for (const r of ok) if (!left.includes(r)) say(id, "the accepted omission " + r + " is no longer left out: remove it from the list");
      const lower = new Map();
      for (const r of p.used) { const k = r.toLowerCase(); if (lower.has(k)) say(id, r + " and " + lower.get(k) + " differ only in case"); else lower.set(k, r); }
      // references: the files the tabletop's JSON names, then the links of the notes
      let references = 0; const outside = new Set();
      for (const f of p.used.filter(r => /\.json$/i.test(r))) {
        let v; try { v = JSON.parse(fs.readFileSync(path.join(p.dir, f), "utf8")); } catch (e) { say(id, f + " is not JSON: " + e.message); continue; }
        for (const target of jsonReferences(v)) {
          references++; if (p.set.has(target)) continue;
          const near = lower.get(target.toLowerCase());
          say(id, f + " names " + target + (near ? ", which is spelled " + near : ", which the pack does not hold"));
        }
      }
      const base = list => new Set(list.flatMap(r => [path.posix.basename(r), path.posix.basename(r, ".md")]).map(n => n.toLowerCase())), mine = base(p.used), others = read.filter(o => o !== p).map(o => ({ o, names: base(o.used) }));
      for (const f of p.used.filter(r => /\.md$/i.test(r))) for (const l of noteLinks(f, fs.readFileSync(path.join(p.dir, f), "utf8"))) {
        const name = path.posix.basename(l.target).toLowerCase();
        if (l.wiki) { if (mine.has(name)) continue; const hit = others.find(x => x.names.has(name)); if (hit) say(id, f + " links to [[" + l.target + "]], a note of " + hit.o.folder); }
        else if (l.outside) {
          const full = path.posix.normalize(path.posix.join(p.source, l.target)), hit = others.find(x => full === x.o.source || full.startsWith(x.o.source + "/"));
          if (hit) say(id, f + " links to " + full + ", in " + hit.o.folder); else outside.add(f + " -> " + full);
        }
      }
      const own = profileNames(path.join(p.dir, "content", "monster-profiles"));
      const borrowed = creatures(p.dir, p.used).map(n => CreatureProfiles.key(n)).filter(k => !own.has(k) && builtIn.has(k)).map(k => builtIn.get(k));
      const folders = new Map();
      for (const f of p.files) { const k = f.rel.includes("/") ? f.rel.split("/")[0] : "(top)"; folders.set(k, (folders.get(k) || 0) + f.bytes); }
      let z = null;
      if (zip) {
        z = measureZip(p.dir, entry, scratch);
        if (z.error) say(id, z.error); else for (const k of z.import.differs) say(id, "its " + k + " changed on the way through a ZIP");
      }
      return { id, title: entry.title, source: p.source, manifest: p.set.has("campaign.json"), files: p.files.length, bytes: size(p.files), folders: [...folders].map(([name, bytes]) => ({ name, bytes })).sort((a, b) => b.bytes - a.bytes),
        fingerprint: GameLibrary.fingerprint(p.dir), longestName: Math.max(0, ...p.used.map(r => (id + "/" + r).length)), nameLimit: CampaignPackage.LIMITS.nameChars, leftOut: left, hidden, references, outsideLinks: [...outside].sort(),
        builtInProfiles: [...new Set(borrowed)].sort(), notices: NOTICES.filter(n => p.set.has(n)), zip: z };
    } finally { fs.rmSync(scratch, { recursive: true, force: true }); }
  }).filter(Boolean);
  // the same bytes in more than one place: across the parts (shared), and twice within one pack (repeated)
  const shared = [], repeated = {};
  for (const list of known.values()) {
    if (new Set(list.map(x => x.where)).size > 1) shared.push({ bytes: list[0].bytes, at: list.map(x => x.where + ": " + x.rel) });
    for (const w of new Set(list.map(x => x.where))) { const n = list.filter(x => x.where === w).length - 1; if (n > 0 && w !== "app") repeated[w] = (repeated[w] || 0) + n * list[0].bytes; }
  }
  for (const p of packs) p.repeatedBytes = repeated[read.find(r => r.source === p.source).folder] || 0;
  return { app: { files: parts.reduce((n, p) => n + p.files, 0), bytes: size(parts), parts }, notices: NOTICES.filter(n => isFile(path.join(root, n))).map(n => ({ name: n, bytes: fs.statSync(path.join(root, n)).size })), packs, shared, problems };
}

const n = v => String(v).replace(/\B(?=(\d{3})+$)/g, " ");
function report(r) {
  const out = ["Application (what app/Dockerfile copies from app/): " + r.app.files + " files, " + n(r.app.bytes) + " bytes"];
  for (const p of r.app.parts) out.push("  " + p.name + ": " + n(p.bytes));
  for (const p of r.packs) {
    out.push("", p.title + " (" + p.id + "), " + p.source, "  " + p.files + " files, " + n(p.bytes) + " bytes" + (p.repeatedBytes ? ", of which " + n(p.repeatedBytes) + " repeat another file of the pack" : ""));
    out.push("  largest folders: " + p.folders.slice(0, 4).map(f => f.name + " " + n(f.bytes)).join(", "), "  campaign.json: " + (p.manifest ? "yes" : "no, the export writes one"), "  fingerprint: " + p.fingerprint);
    if (p.zip && !p.zip.error) out.push("  ZIP: " + n(p.zip.bytes) + " bytes, " + n(p.zip.freeBytes) + " below the import limit; imported unchanged: " + (p.zip.import.differs.length ? "no (" + p.zip.import.differs.join(", ") + ")" : "yes"), ...p.zip.import.warnings.map(w => "  import warning: " + w));
    out.push("  left out of the export: " + (p.leftOut.join(", ") || "nothing") + (p.hidden ? " (and " + p.hidden + " hidden files)" : ""), "  longest name in the ZIP: " + p.longestName + " of " + p.nameLimit + " characters", "  files named by its JSON: " + p.references);
    out.push("  creature profiles it takes from the application: " + (p.builtInProfiles.length || "none"), "  links to files outside the pack: " + (p.outsideLinks.join("; ") || "none"), "  licence notices in the pack: " + (p.notices.join(", ") || "none"));
  }
  out.push("", "The same file in more than one part: " + (r.shared.length ? "" : "none"));
  for (const s of r.shared) out.push("  " + n(s.bytes) + " bytes: " + s.at.join(" = "));
  out.push("", r.problems.length ? "Problems:" : "No problems.", ...r.problems.map(p => "  " + p));
  return out.join("\n");
}

module.exports = { ACCEPTED_OMISSIONS, APP_PARTS, NOTICES, everyFile, leftOut, mountedEntry, measureZip, officialPacks, jsonReferences, noteLinks, inventory, report };

if (require.main === module) {
  const args = process.argv.slice(2), bad = args.find(a => !["--json", "--check", "--no-zip"].includes(a));
  if (bad) { console.error("unknown argument: " + bad); process.exit(2); }
  const r = inventory(ROOT, { zip: !args.includes("--no-zip") });
  console.log(args.includes("--json") ? JSON.stringify(r, null, 2) : report(r));
  if (args.includes("--check") && r.problems.length) process.exitCode = 1;
}
