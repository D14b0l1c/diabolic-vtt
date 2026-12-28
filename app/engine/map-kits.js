"use strict";
// The art kits a drawn room may use (docs/map-kits.md): folders of pictures, app/client/map-kits/<id>/<version>/, each described by
// its kit.json. A kit is checked once, when the server starts; one that is wrong is left out and said on the console.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/, VERSION = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/, FILE = /^[a-z0-9][a-z0-9-]{0,39}\.(png|webp)$/;
const KINDS = Object.freeze(["ground", "floor", "wall", "door", "window", "prop"]);
const REDISTRIBUTION = Object.freeze(["allowed", "with-attribution", "not-allowed", "unknown"]);
const LIMITS = Object.freeze({ assets: 2000, assetBytes: 5e6, side: 4096, squares: 40 });
// which kinds each thing of a drawing may name
const USES = Object.freeze({ floor: ["ground", "floor"], path: ["ground", "floor"], roof: ["ground", "floor"], wall: ["wall"], opening: ["door", "window"], prop: ["prop"] });
const text = (v, max) => typeof v === "string" && v.trim() && v.length <= max && !/[\x00-\x1f\x7f<>]/.test(v);

// license: { id, url, attribution, redistribution }; a missing redistribution is "unknown": private use only
function checkLicense(l) {
  if (!l || typeof l !== "object" || !text(l.id, 80)) throw new Error("the license has no id");
  const redistribution = l.redistribution === undefined ? "unknown" : l.redistribution;
  if (!REDISTRIBUTION.includes(redistribution)) throw new Error("redistribution is " + REDISTRIBUTION.join(", "));
  if (l.url !== undefined && !(text(l.url, 300) && /^https:\/\//.test(l.url))) throw new Error("the license's url must begin with https://");
  if (l.attribution !== undefined && !text(l.attribution, 300)) throw new Error("the attribution is 1 to 300 characters");
  return { id: l.id, ...(l.url ? { url: l.url } : {}), ...(l.attribution ? { attribution: l.attribution } : {}), redistribution };
}
// size(bytes): { width, height } of a picture, or null
function readKit(dir, id, version, size) {
  const kit = JSON.parse(fs.readFileSync(path.join(dir, "kit.json"), "utf8"));
  if (kit.formatVersion !== 1 || kit.id !== id || kit.version !== version) throw new Error("kit.json is not for this folder");
  if (!text(kit.name, 80) || !text(kit.creator, 80)) throw new Error("a kit needs a name and a creator");
  if (!Array.isArray(kit.assets) || !kit.assets.length || kit.assets.length > LIMITS.assets) throw new Error("a kit holds 1 to " + LIMITS.assets + " pictures");
  const seen = new Set();
  const assets = kit.assets.map(a => {
    const wrong = why => { throw new Error((a && a.id) + ": " + why); };
    if (!a || !ID.test(a.id) || seen.has(a.id)) wrong("the id is missing, wrong or used twice"); seen.add(a.id);
    if (!KINDS.includes(a.kind) || !text(a.name, 80) || !FILE.test(a.file)) wrong("the kind, the name or the file is wrong");
    if (!Array.isArray(a.squares) || a.squares.length !== 2 || !a.squares.every(n => Number.isFinite(n) && n > 0 && n <= LIMITS.squares)) wrong("squares must be its width and height on the map");
    const bytes = fs.readFileSync(path.join(dir, a.file)), is = size(bytes);
    if (bytes.length > LIMITS.assetBytes || bytes.length !== a.bytes || a.digest !== "sha256:" + crypto.createHash("sha256").update(bytes).digest("hex")) wrong("the file is not the one kit.json describes");
    if (!is || is.width !== a.width || is.height !== a.height || Math.max(is.width, is.height) > LIMITS.side) wrong("the picture's size is wrong");
    return Object.freeze({ id: a.id, name: a.name, kind: a.kind, url: "/map-kits/" + id + "/" + version + "/" + a.file, digest: a.digest, mime: a.file.endsWith(".png") ? "image/png" : "image/webp", bytes: a.bytes, width: a.width, height: a.height, squares: [...a.squares] });
  });
  return Object.freeze({ id, version, name: kit.name, creator: kit.creator, license: checkLicense(kit.license), assets: Object.freeze(assets) });
}
// ----- the DM's own pictures, used as art: a kit of the project's own, made of those that say what they are -----
const OWN = "my-pictures", ART_SIDE = 4096, artId = a => "p" + a.digest.slice(7, 27);
// what the DM says a picture is: { kind, squares }
function checkArt(art, asset) {
  const wrong = why => { throw new Error(why); };
  if (!art || typeof art !== "object" || Array.isArray(art) || Object.keys(art).some(k => !["kind", "squares"].includes(k))) wrong("say what kind it is and how many squares it covers");
  if (!KINDS.includes(art.kind)) wrong("a picture is used as " + KINDS.join(", "));
  if (!Array.isArray(art.squares) || art.squares.length !== 2 || !art.squares.every(n => Number.isFinite(n) && n >= .1 && n <= LIMITS.squares)) wrong("squares are its width and height on the map, 0.1 to " + LIMITS.squares);
  if (Math.max(asset.width, asset.height) > ART_SIDE || asset.bytes > LIMITS.assetBytes) wrong("a picture used as art may be at most " + ART_SIDE + " px a side and " + LIMITS.assetBytes / 1e6 + " MB");
  return { kind: art.kind, squares: [...art.squares] };
}
const ownKit = assets => ({ id: OWN, version: "1.0.0", name: "My pictures", creator: "", assets: assets.filter(a => a.art).map(a => ({ id: artId(a), name: a.name, kind: a.art.kind, digest: a.digest, mime: a.mime, bytes: a.bytes, width: a.width, height: a.height, squares: a.art.squares })) });
function load(root, { size, warn = () => {} }) {
  const kits = [], folders = dir => { try { return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort(); } catch { return []; } };
  for (const id of folders(root).filter(n => ID.test(n) && n !== OWN)) for (const version of folders(path.join(root, id)).filter(n => VERSION.test(n)))
    try { kits.push(readKit(path.join(root, id, version), id, version, size)); } catch (e) { warn("The map kit " + id + " " + version + " was left out: " + e.message); }
  return Object.freeze(kits);
}

// What a drawing names that is not there: [{ id: the thing's id, name }]. was: the drawing before the edit. What was missing
// already is let be, so a room drawn with a kit that is gone can still be opened and changed.
function missing(kits, scene, was) {
  const versions = s => new Map(s ? s.packRefs.map(p => [p.id, p.version]) : []), now = versions(scene), before = versions(was);
  const named = e => e.kind === "prop" ? e.asset : e.kind === "opening" ? e.style : e.material;
  const old = new Map(was ? was.entities.map(e => [e.id, named(e)]) : []), found = new Map(), out = [];
  for (const [id, version] of now) {
    const kit = kits.find(k => k.id === id && k.version === version);
    if (kit) for (const a of kit.assets) found.set(id + "/" + a.id, a.kind);
    else if (before.get(id) !== version) out.push({ name: id + " " + version });
  }
  for (const e of scene.entities) {
    const name = named(e); if (!name || !USES[e.kind]) continue;
    const kinds = e.kind === "opening" ? [e.type] : USES[e.kind], id = name.split("/")[0];
    if (!kinds.includes(found.get(name)) && !(old.get(e.id) === name && before.get(id) === now.get(id))) out.push({ id: e.id, name });
  }
  return out;
}

module.exports = { OWN, artId, checkArt, ownKit, KINDS, LIMITS, REDISTRIBUTION, checkLicense, load, missing };
