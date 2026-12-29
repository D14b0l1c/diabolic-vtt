#!/usr/bin/env node
// The source code that has to go with an image: of every Alpine package under the GPL, LGPL or MPL in it, the archives Alpine built
// it from, with Alpine's build instructions and patches (docs/image-contents.md). One .tar, published beside the release.
//
//   node tools/distribution/image-sources.js --out <file.tar> --image <image> [--image <the same version for another processor>]
//
// The image says which packages and which commit of Alpine's build instructions. Those name each archive with its SHA-512, and every
// file is checked against that. Nothing of what is downloaded is run. The instructions come from Alpine's
// mirror on GitHub (github.com/alpinelinux/aports; Alpine's own server turns programs away), the archives from distfiles.alpinelinux.org.
// Exits 0, 1 when a file cannot be had or is not the right one, 2 on bad usage. Needs Docker, git, tar and a network; Node built-ins only.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const Manifest = require("./image-manifest.js");

const NEEDS_SOURCE = /^(A|L)?GPL-|^MPL-/, SAFE = /^[A-Za-z0-9_][A-Za-z0-9._+-]*$/;
const tar = args => execFileSync("tar", args, { maxBuffer: 1 << 28 });

// [{ origin, version, commit, packages }] of every package that asks for its source, one for each source package.
function wanted(founds) {
  const all = new Map();
  for (const p of founds.flatMap(f => Manifest.alpinePackages(f.apk))) {
    if (!Manifest.licenseIds(p.license).some(id => NEEDS_SOURCE.test(id))) continue;
    if (!SAFE.test(p.origin) || !SAFE.test(p.version)) throw new Error("a package with an unusable name: " + p.name);
    const key = p.origin + "-" + p.version + " " + p.commit, one = all.get(key) || { origin: p.origin, version: p.version, commit: p.commit, packages: new Set() };
    one.packages.add(p.name + " (" + p.license + ")"); all.set(key, one);
  }
  return [...all.values()].map(o => ({ ...o, packages: [...o.packages].sort() })).sort((a, b) => (a.origin < b.origin ? -1 : 1));
}

// The files a build instruction names, with their checksums. It is a shell script; it is read as text.
function checksums(apkbuild) {
  const block = /^sha512sums="([^"$`]*)"/m.exec(apkbuild);
  const lines = block ? block[1].split("\n").map(l => l.trim()).filter(Boolean).map(l => /^([0-9a-f]{128}) +(\S+)$/.exec(l)) : [];
  if (lines.some(m => !m || !SAFE.test(m[2]))) throw new Error("the list of checksums cannot be read");
  return lines.map(([, sha512, name]) => ({ sha512, name }));
}

async function download(url) {
  for (let left = 3; ; left--) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(600000) }); if (!r.ok) throw new Error("answered " + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { if (left <= 1) throw new Error(url + ": " + (e.cause?.message || e.message)); await new Promise(done => setTimeout(done, 5000)); }
  }
}

// Alpine's folder main/<origin> at a commit, as a .tar: only that commit and that folder are fetched, into the empty repository `git`.
function recipes(git) {
  const run = args => execFileSync("git", ["-C", git, ...args], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "inherit"] });
  run(["init", "-q"]); run(["remote", "add", "origin", "https://github.com/alpinelinux/aports.git"]); run(["config", "remote.origin.promisor", "true"]); run(["config", "remote.origin.partialclonefilter", "blob:none"]);
  return (commit, origin) => { run(["fetch", "-q", "--depth=1", "--filter=blob:none", "origin", commit]); return run(["archive", "--format=tar", "--prefix=aports/", commit, "main/" + origin]); };
}

// Puts everything into `dir`, one folder for each source package, and returns their names.
async function collect({ founds, dir, recipe, get = download, say = () => {} }) {
  const release = /^\d+\.\d+/.exec(founds[0].alpine)?.[0]; if (!release || founds.some(f => f.alpine !== founds[0].alpine)) throw new Error("the images are not built on the same Alpine release");
  const list = wanted(founds);
  for (const o of list) {
    const into = path.join(dir, o.origin + "-" + o.version), kept = path.join(into, "aports-" + o.origin + ".tar"); fs.mkdirSync(into);
    fs.writeFileSync(kept, recipe(o.commit, o.origin));
    const entries = tar(["-tf", kept]).toString().split("\n"), inside = name => entries.find(e => e === "aports/main/" + o.origin + "/" + name);
    const build = inside("APKBUILD"); if (!build) throw new Error(o.origin + ": there is no build instruction at that commit");
    const script = tar(["-xOf", kept, build]).toString(), value = name => (new RegExp("^" + name + "=(.*)$", "m").exec(script)?.[1] || "").replace(/["']/g, "").trim(), version = value("pkgver") + "-r" + value("pkgrel");
    if (version !== o.version) throw new Error(o.origin + ": the build instruction is of " + version + ", and the image has " + o.version);
    for (const f of checksums(script)) {
      const own = inside(f.name), bytes = own ? tar(["-xOf", kept, own]) : await get("https://distfiles.alpinelinux.org/distfiles/v" + release + "/" + f.name);
      if (crypto.createHash("sha512").update(bytes).digest("hex") !== f.sha512) throw new Error(o.origin + ": " + f.name + " is not the file Alpine built from");
      if (!own) { fs.writeFileSync(path.join(into, f.name), bytes); say("     " + o.origin + ": " + f.name + ", " + bytes.length + " bytes"); }
    }
  }
  fs.writeFileSync(path.join(dir, "README.txt"), "Source code of the packages under the GPL, LGPL and MPL in the Diabolic VTT container image. They are Alpine Linux " + founds[0].alpine + "'s, unchanged.\n" +
    "Each folder has the archives Alpine built the package from, and aports-<name>.tar with Alpine's build instructions (APKBUILD) and patches.\n" +
    "To build one: unpack aports-<name>.tar on Alpine Linux and run abuild in its folder (https://wiki.alpinelinux.org/wiki/Creating_an_Alpine_package).\n\n" +
    list.map(o => o.origin + "-" + o.version + ", commit " + o.commit + "\n" + o.packages.map(p => "  " + p + "\n").join("")).join("\n"));
  return list.map(o => o.origin + "-" + o.version);
}

module.exports = { wanted, checksums, collect };

if (require.main === module) (async () => {
  let o; try { o = Manifest.parseArgs(process.argv.slice(2)); if (!o.out) throw new Error("give --out"); } catch (e) { console.error(e.message); process.exitCode = 2; return; }
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-image-sources-")), top = "diabolic-vtt-image-sources";
  try {
    const dir = path.join(scratch, top), git = path.join(scratch, "git"); fs.mkdirSync(dir); fs.mkdirSync(git);
    const made = await collect({ founds: o.images.map(i => Manifest.look(i).found), dir, recipe: recipes(git), say: console.log });
    tar(["--sort=name", "--mtime=@0", "--owner=0", "--group=0", "--numeric-owner", "--mode=u=rwX,go=rX", "-C", scratch, "-cf", path.resolve(o.out), top]);
    console.log("ok   the source of " + made.join(", ") + ": " + fs.statSync(o.out).size + " bytes");
  } catch (e) { console.error("FAIL " + e.message); process.exitCode = 1; }
  finally { fs.rmSync(scratch, { recursive: true, force: true }); }
})();
