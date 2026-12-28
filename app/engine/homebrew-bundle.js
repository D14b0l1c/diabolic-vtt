"use strict";
// One ZIP with several things of the Workshop in it (docs/workshop.md, "One file with everything"). Pure: it writes nothing.
//   homebrew.json          what is in it, in the order to take it in, and of each collection which versions it was made with
//   collections/*.json     installed collections, each the file it would be alone
//   rooms.zip, drawings.zip   as engine/homebrew-rooms.js makes them
// Each part is a file the Workshop takes by itself: a bundle is opened, and its parts are looked at and installed one by one as if they had
// been sent one by one. Nothing in a bundle is believed: a part must have the checksum it is listed with, and is then checked like any file.
const crypto = require("node:crypto");
const Package = require("./campaign-package.js");
const Contract = require("./content-contract.js");
const Rooms = require("./homebrew-rooms.js");

const FORMAT = "diabolic-vtt-bundle", VERSION = 1, LIST = "homebrew.json";
const LIMITS = Object.freeze({ parts: 100, collectionBytes: 10 * 1024 * 1024 });
const ROOMS = Object.freeze({ maps: "rooms.zip", drawings: "drawings.zip" });
const sha = v => crypto.createHash("sha256").update(v).digest("hex");
const isRecord = v => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v, max = 120) => typeof v === "string" ? v.replace(/[\p{Cc}\p{Cf}<>]/gu, "").trim().slice(0, max) : "";
const finding = (severity, code, message) => ({ severity, code, path: "", message });

// A collection as the file it is alone, without what a file says of where it was or when it moved (that is not part of its digest).
function fileOf(pack) {
  const without = o => Object.fromEntries(Object.entries(o).filter(([k]) => !Contract.TRANSPORT.includes(k)));
  return Buffer.from(JSON.stringify({ ...without(pack), ...(pack.assets ? { assets: pack.assets.map(({ file, ...asset }) => asset) } : {}) }, null, 2) + "\n");
}

// collections: [{ pack, digest, needs: [{ source, version, digest, withApp }] }], what is needed before what needs it. maps, drawings: { names,
// zip } or null.
function pack({ collections = [], maps = null, drawings = null }) {
  const files = [], parts = [];
  const put = (file, data, about) => { files.push({ name: file, data }); parts.push({ ...about, file, sha256: sha(data) }); };
  collections.forEach(({ pack: p, digest, needs }, i) => put("collections/" + String(i + 1).padStart(2, "0") + "-" + p.source.id + ".json", fileOf(p), { as: "collection", id: p.source.id, ...(p.source.author ? { author: p.source.author } : {}), version: p.packVersion, digest, license: p.license, needs }));
  for (const [as, some] of [["maps", maps], ["drawings", drawings]]) if (some) put(ROOMS[as], some.zip, { as, rooms: some.names });
  const about = ["Homebrew from Diabolic VTT, in the order to take it in:", "", ...parts.map(p => "- " + p.file + ": " + (p.as === "collection" ? p.id + " " + p.version + (p.author ? ", by " + p.author : "") + (p.license.attribution ? ". " + p.license.attribution : "") : p.rooms.join(", "))), "",
    "Choose this ZIP in the Homebrew panel of another game. Each file can also be sent there by itself.", ...(maps || drawings ? [Rooms.STAYS, "Pass on only pictures you may."] : []), ""].join("\n");
  return Package.zip([{ name: LIST, data: Buffer.from(JSON.stringify({ format: FORMAT, schemaVersion: VERSION, parts }, null, 2) + "\n") }, { name: "read-me.txt", data: Buffer.from(about) }, ...files], { top: "homebrew" });
}

// { list, files } of a bundle, or null when the ZIP is something else. Throws what readZip throws.
function read(bytes) {
  const files = new Map(Package.readZip(bytes, Rooms.LIMITS).map(f => [f.name, f.data])), at = [...files.keys()].find(n => n === LIST || /^[^/]+\/homebrew\.json$/.test(n));
  if (!at) return null;
  let list; try { list = JSON.parse(files.get(at).toString("utf8")); } catch { return null; }
  return isRecord(list) && list.format === FORMAT ? { list, get: file => files.get(at.slice(0, -LIST.length) + file) } : null;
}
// What the Workshop shows of a bundle: { findings, parts: [{ n, as, name, version, author, digest, rooms, needs, fault }] }. null: it is none.
function look(bytes) {
  let b; try { b = read(bytes); } catch (e) { if (e instanceof Package.PackageError) return null; throw e; } // (whoever looks at it as rooms says what is wrong)
  if (!b) return null;
  if (b.list.schemaVersion !== VERSION) return { parts: [], findings: [finding("error", "SCHEMA_TOO_NEW", "This file was made by a newer version of the app.")] };
  const rows = Array.isArray(b.list.parts) ? b.list.parts : [];
  if (!rows.length || rows.length > LIMITS.parts || !rows.every(isRecord)) return { parts: [], findings: [finding("error", "BAD_BUNDLE", "The list of what is in this file cannot be read.")] };
  const parts = rows.map((r, n) => {
    const data = partOf(b, r), collection = r.as === "collection", needs = collection && Array.isArray(r.needs) ? r.needs.filter(isRecord).slice(0, 50).map(d => ({ source: text(d.source, 60), version: text(d.version, 60), digest: Contract.isDigest(d.digest) ? d.digest : null, withApp: d.withApp === true })) : [];
    return { n, as: ["collection", "maps", "drawings"].includes(r.as) ? r.as : "unknown", name: collection ? text(r.id, 60) : text(r.file, 60), ...(collection ? { version: text(r.version, 60), author: text(r.author), digest: Contract.isDigest(r.digest) ? r.digest : null, needs } : {}),
      ...(Array.isArray(r.rooms) ? { rooms: r.rooms.slice(0, 100).map(x => text(x, 80)).filter(Boolean) } : {}), ...(typeof data === "string" ? { fault: data } : {}) };
  });
  const there = new Set(parts.map(p => p.digest)), findings = parts.filter(p => p.fault).map(p => finding("error", "BAD_PART", (p.name || "Part " + (p.n + 1)) + ": " + p.fault));
  for (const p of parts) for (const d of p.needs || []) if (!d.withApp && !there.has(d.digest)) findings.push(finding("warning", "NEEDS_MORE", `${p.name} was made with ${d.source} ${d.version}, which is not in this file. It can be installed once that is.`));
  return { parts, findings };
}
// the bytes of a listed part, or what is wrong with it
function partOf(b, r) {
  const fits = r.as === "collection" ? typeof r.file === "string" && /^collections\/[\w.-]+\.json$/.test(r.file) : Object.hasOwn(ROOMS, r.as) && r.file === ROOMS[r.as];
  const data = fits ? b.get(r.file) : null;
  if (!fits) return "This version of the app does not know what it is.";
  if (!data) return "It is not in the ZIP.";
  if (r.as === "collection" && data.length > LIMITS.collectionBytes) return "It is too large.";
  return sha(data) === r.sha256 ? data : "It is not what was put in: it was changed or damaged on the way.";
}
// One part as the file it is: { name, data, rooms }, or null.
function part(bytes, n) {
  const b = read(bytes), r = b && b.list.schemaVersion === VERSION && Array.isArray(b.list.parts) && Number.isInteger(n) ? b.list.parts[n] : null, data = isRecord(r) ? partOf(b, r) : null;
  return Buffer.isBuffer(data) ? { name: r.file.replace(/^.*\//, ""), data, rooms: r.as !== "collection" } : null;
}

module.exports = { pack, look, part, FORMAT, VERSION };
