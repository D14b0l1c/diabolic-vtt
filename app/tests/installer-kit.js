"use strict";
// What the installer's tests share: small releases, an installation folder, and ways to run the installer's steps.
//
// Loaded with node -r (INSTALLER_TEST_STOP or INSTALLER_TEST_FULL set) this file breaks the file system of that process: at the
// given change it is killed, halfway through the write or the removal, or the disk is full from there on.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");

if (process.env.INSTALLER_TEST_STOP || process.env.INSTALLER_TEST_FULL) {
  const stop = Number(process.env.INSTALLER_TEST_STOP || 0), full = Number(process.env.INSTALLER_TEST_FULL || 0); let n = 0;
  const { writeFileSync, rmSync, readdirSync } = fs, die = () => process.kill(process.pid, "SIGKILL");
  const wrap = (name, half) => { const real = fs[name]; fs[name] = (...a) => {
    n++;
    if (stop && n === stop) { half?.(...a); die(); for (;;); }
    if (full && n >= full && ["writeFileSync", "mkdirSync"].includes(name)) throw Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" });
    return real(...a);
  }; };
  wrap("writeFileSync", (f, data) => writeFileSync(f, Buffer.from(data).subarray(0, Buffer.from(data).length >> 1)));
  wrap("rmSync", f => { let p = f; for (;;) { let in_; try { in_ = readdirSync(p); } catch { break; } if (!in_.length) break; p = path.join(p, in_[0]); } if (p !== f) rmSync(p, { recursive: true, force: true }); });
  wrap("renameSync"); wrap("mkdirSync"); wrap("unlinkSync");
}

const Package = require("../engine/campaign-package.js");
const { fingerprint } = require("../engine/game-library.js");
const { sha256 } = require("../installer/source.js");
const APP = path.join(__dirname, ".."), CLI = path.join(APP, "installer", "cli.js"), VERSION = require("../package.json").version;

const put = (dir, rel, data) => { const f = path.join(dir, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === "string" ? data : JSON.stringify(data)); };
// every file under a folder with its content: two equal answers are two equal folders
const tree = (dir, skip = () => false, rel = "") => (fs.existsSync(path.join(dir, rel)) ? fs.readdirSync(path.join(dir, rel), { withFileTypes: true }) : []).sort((a, b) => (a.name < b.name ? -1 : 1))
  .flatMap(e => { const r = rel ? rel + "/" + e.name : e.name; return skip(r) ? [] : e.isDirectory() ? [r + "/", ...tree(dir, skip, r)] : [r + " " + sha256(fs.readFileSync(path.join(dir, r)))]; });

// A folder of release files as build-release.js makes it, of campaigns { id: text }: another text is another revision.
function release(dir, campaigns, { version = VERSION, image = "example/vtt:1", change = c => c } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const packs = Object.entries(campaigns).map(([id, words]) => {
    const from = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-pack-")), file = path.join(dir, id + ".zip");
    try {
      put(from, "campaign.json", { version: 1, ruleset: "5e-2014", id, title: "The " + id, schemaVersion: 1, features: {} });
      put(from, "00 Campaign Home.md", "# " + words + "\n"); put(from, "Lairs/Great Hall.md", "# Hall\n" + words + "\n");
      Package.exportZip(from, file, { top: id });
      const bytes = fs.readFileSync(file);
      return { id, title: "The " + id, revision: fingerprint(from), schemaVersion: 1, ruleset: "5e-2014", asset: id + ".zip", downloadBytes: bytes.length, expandedBytes: 400, files: 3, sha256: sha256(bytes), requires: ["play"], noticeFiles: [] };
    } finally { fs.rmSync(from, { recursive: true, force: true }); }
  });
  const text = JSON.stringify(change({ catalogFormat: 1, release: version, draft: false, commit: "0".repeat(40), image, packs }), null, 2) + "\n", name = "catalog-" + version + ".json";
  fs.writeFileSync(path.join(dir, name), text);
  fs.writeFileSync(path.join(dir, "SHA256SUMS"), [name, ...packs.map(p => p.asset)].map(f => sha256(fs.readFileSync(path.join(dir, f))) + "  " + f + "\n").join(""));
  return dir;
}

// A folder with a space in its name, gone after the test: base, and in it the installation's own folder.
function place(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt installer ")), install = path.join(base, "my table");
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  put(install, "compose.yaml", "services: {}\n"); put(install, "packs/README.txt", "campaigns go here\n");
  return { base, install };
}

// One step of the installer in a process of its own: { code, out }. code is null when it was killed.
const step = (install, from, words, { env = {}, image = "example/vtt:1" } = {}) => new Promise(done => {
  const broken = Object.keys(env).length ? ["-r", __filename] : [];
  execFile(process.execPath, [...broken, CLI, words[0], "--install", install, ...(from ? ["--release", from] : []), "--image", image, ...words.slice(1)], { env: { ...process.env, ...env } },
    (e, stdout, stderr) => done({ code: e ? (typeof e.code === "number" ? e.code : null) : 0, out: stdout + stderr }));
});
// The steps in the launcher's order, without a tabletop: the answer of the one that ended it.
async function change(install, from, words, options) {
  const p = await step(install, from, ["prepare", ...words], options); if (p.code !== 10) return p;
  for (const s of ["switch", "commit"]) { const r = await step(install, "", [s], options); if (r.code !== 0) return r; }
  return p;
}

module.exports = { APP, CLI, VERSION, put, tree, release, place, step, change };
