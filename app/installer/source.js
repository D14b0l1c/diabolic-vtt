"use strict";
// Where the installer gets campaigns from (docs/installer.md). A source is three things:
//
//   catalog()     { catalog, digest }: the checked catalog of the release and its SHA-256
//   check(pack)   throws when that campaign's ZIP cannot be had: asked while planning, before anything is changed
//   read(pack)    the bytes of the ZIP, checked against the catalog
//
// folderSource is the only one: a folder with the files of a release. One that downloads would answer the same three. The
// checksums find a damaged or mixed up file. They do not prove who made it: whoever can replace the ZIP can replace the catalog.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { SCHEMA_VERSION } = require("../engine/game-library.js");
const { LIMITS } = require("../engine/campaign-package.js");

const FORMAT = 1, CATALOG_BYTES = 1e6;
const ID = /^[a-z0-9][a-z0-9-]{0,79}$/, SHA = /^[0-9a-f]{64}$/;
const FEATURES = ["play"]; // what a campaign may ask of this application
const sha256 = b => crypto.createHash("sha256").update(b).digest("hex");
const text = (v, n) => typeof v === "string" && v.length > 0 && v.length <= n && !/[\u0000-\u001f\u007f]/.test(v);
const size = v => Number.isSafeInteger(v) && v >= 0;

// Everything the installer relies on is checked here, before any other file is opened or changed.
function checkCatalog(raw) {
  const bad = why => { throw new Error("The catalog cannot be used: " + why + "."); };
  if (!raw || raw.catalogFormat !== FORMAT || !Array.isArray(raw.packs)) bad("it is not a catalog this installer reads (a newer release needs a newer application image)");
  if (!text(raw.release, 60) || !/^[a-z0-9][a-z0-9._/:-]*(@sha256:[0-9a-f]{64})?$/.test(raw.image)) bad("it names no release or no image");
  const seen = new Set();
  for (const p of raw.packs) {
    if (!p || !ID.test(p.id) || seen.has(p.id)) bad("a campaign has no usable id, or is listed twice");
    seen.add(p.id);
    if (p.asset !== p.id + ".zip") bad(p.id + " names a file that is not its own");
    if (!text(p.title, 200) || !/^[0-9a-f]{32}$/.test(p.revision) || !SHA.test(p.sha256) || !size(p.downloadBytes) || !size(p.expandedBytes)) bad("the entry of " + p.id + " is incomplete");
    if (!Number.isSafeInteger(p.schemaVersion) || p.schemaVersion < 1 || p.schemaVersion > SCHEMA_VERSION || p.ruleset !== "5e-2014") bad(p.id + " is made for another version of the application");
    // a campaign never brings another one along: it may only ask for a part of the application
    for (const r of Array.isArray(p.requires) ? p.requires : [undefined]) if (!FEATURES.includes(r)) bad(p.id + " needs something this application does not have (" + String(r).slice(0, 60) + ")");
  }
  return raw;
}

function parseCatalog(bytes) {
  let raw; try { raw = JSON.parse(bytes.toString("utf8")); } catch { throw new Error("The catalog cannot be used: it is damaged."); }
  return { catalog: checkCatalog(raw), digest: sha256(bytes) };
}

function readLimited(file, limit, name) {
  let st; try { st = fs.statSync(file); } catch (e) { throw new Error(e.code === "ENOENT" ? name + " is not in the folder of release files." : name + " cannot be read (" + e.code + ")."); }
  if (!st.isFile() || st.size > limit) throw new Error(name + " is not the file the release has.");
  return fs.readFileSync(file);
}

// dir: the output of tools/distribution/build-release.js, or the unpacked download with every campaign. It need not hold the
// ZIPs of campaigns nobody asked for.
function folderSource(dir) {
  const read = pack => {
    const bytes = readLimited(path.join(dir, pack.asset), LIMITS.zipBytes, pack.asset);
    if (bytes.length !== pack.downloadBytes || sha256(bytes) !== pack.sha256) throw new Error(pack.asset + " does not match the catalog: it is damaged or from another release. Get it again.");
    return bytes;
  };
  return {
    read, check: pack => { read(pack); },
    catalog() {
      const found = fs.readdirSync(dir).filter(f => /^catalog(-.+)?\.json$/.test(f));
      if (found.length !== 1) throw new Error("The folder of release files holds " + (found.length ? "more than one catalog: keep each release in a folder of its own." : "no catalog-<version>.json."));
      const bytes = readLimited(path.join(dir, found[0]), CATALOG_BYTES, found[0]);
      let sums = ""; try { sums = fs.readFileSync(path.join(dir, "SHA256SUMS"), "utf8"); } catch (e) { if (e.code !== "ENOENT") throw e; }
      const line = sums.split(/\r?\n/).find(l => l.slice(66) === found[0]);
      if (line && line.slice(0, 64) !== sha256(bytes)) throw new Error(found[0] + " does not match SHA256SUMS: it is damaged. Get it again.");
      return parseCatalog(bytes);
    },
  };
}

module.exports = { FORMAT, ID, checkCatalog, parseCatalog, folderSource, sha256 };
