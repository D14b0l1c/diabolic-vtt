"use strict";
// A campaign as one ZIP file, to carry it to another deployment (docs/campaign-creator.md, Export and import).
//
//   exportZip(dir, file)   every file of a campaign folder, in a folder named by the campaign's id, written to `file`
//   readZip(buffer)        the files of a ZIP, every name checked and every size and checksum verified
//   importZip(buffer, ...) a ZIP becomes a custom campaign of the library, only if it passes validatePack
//
// A ZIP is untrusted input. Nothing is written to a path the archive chooses: every name must be a plain relative path of
// allowed parts, no entry may be encrypted, a link or larger than its declared size, and the archive as a whole is capped
// (entries, bytes). The campaign is first unpacked beside the library, checked, and only then renamed into place. No ZIP64.
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const crypto = require("node:crypto");
const Creator = require("./campaign-creator.js");
const CampaignManifest = require("./campaign-manifest.js");

const CAMPAIGN_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const LIMITS = Object.freeze({ entries: 5000, bytes: Creator.LIMITS.packBytes, zipBytes: 200e6, nameChars: 240 });
// What a campaign folder holds: notes, structured content, pictures. Anything else (programs, scripts, pages, books) is refused.
const ALLOWED = /\.(md|json|png|jpe?g|webp|gif|txt)$/i;
// What a computer or a note-taking tool puts in a folder by itself. It is never part of a campaign, so it is passed over.
const LEFTOVER = /(^|\/)(__MACOSX\/|\.obsidian\/|(\.DS_Store|Thumbs\.db|desktop\.ini)$)/i;
const SAFE_PART = /^[^\u0000-\u001f\\:*?"<>|]+$/;

class PackageError extends Error { constructor(message, code = "BAD_PACKAGE", status = 400, details = []) { super(message); this.code = code; this.status = status; this.details = details; } }

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

// every regular file under dir (dot entries and links left out), as "/" paths
function files(dir, rel = "", out = []) {
  let es = []; try { es = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of es.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.name.startsWith(".")) continue;
    const r = rel ? rel + "/" + e.name : e.name;
    if (e.isDirectory()) files(dir, r, out); else if (e.isFile()) out.push(r);
  }
  return out;
}
// every entry's time in a ZIP: 1 January 2026, 00:00, in the ZIP's own form (a ZIP holds no time zone), so the same files always
// make the same ZIP, whenever and wherever it is made
const ZIP_TIME = 0, ZIP_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

// Writes a ZIP of entries [{ name, read() -> Buffer }], in that order, piece by piece through put(bytes). What is compressed
// already (pictures, ZIPs) is stored as it is. Returns its size.
function pack(entries, put) {
  const central = [], time = ZIP_TIME, date = ZIP_DATE;
  let offset = 0;
  const write = b => { put(b); offset += b.length; };
  for (const e of entries) {
    const data = e.read(), name = Buffer.from(e.name, "utf8");
    const stored = /\.(png|jpe?g|webp|gif|zip)$/i.test(e.name), packed = stored ? data : zlib.deflateRawSync(data, { level: 6 }), method = stored || packed.length >= data.length ? 0 : 8, body = method ? packed : data, crc = crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(method, 8); h.writeUInt16LE(time, 10); h.writeUInt16LE(date, 12);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26);
    central.push({ name, crc, method, size: body.length, raw: data.length, offset });
    write(h); write(name); write(body);
  }
  const start = offset;
  for (const c of central) {
    const h = Buffer.alloc(46); h.writeUInt32LE(0x02014b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(20, 6); h.writeUInt16LE(0x0800, 8); h.writeUInt16LE(c.method, 10); h.writeUInt16LE(time, 12); h.writeUInt16LE(date, 14);
    h.writeUInt32LE(c.crc, 16); h.writeUInt32LE(c.size, 20); h.writeUInt32LE(c.raw, 24); h.writeUInt16LE(c.name.length, 28); h.writeUInt32LE(c.offset, 42);
    write(h); write(c.name);
  }
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length, 8); end.writeUInt16LE(central.length, 10); end.writeUInt32LE(offset - start, 12); end.writeUInt32LE(start, 16);
  write(end);
  return offset;
}
// The same, written to `file` (a temporary name, then renamed).
function writeZip(file, entries) {
  const tmp = file + "." + crypto.randomBytes(4).toString("hex") + ".tmp", fd = fs.openSync(tmp, "wx");
  try {
    const bytes = pack(entries, b => fs.writeSync(fd, b));
    fs.closeSync(fd); fs.renameSync(tmp, file);
    return bytes;
  } catch (e) { try { fs.closeSync(fd); } catch {} try { fs.unlinkSync(tmp); } catch {} throw e; }
}
// The same in memory, in the folder `top`. files: [{ name, data }]. The same files always give the same bytes.
function zip(files, { top }) {
  const by = new Map(files.map(f => [entryPath(f.name), f.data])), out = [];
  if (by.size !== files.length) throw new PackageError("Two files have the same name.");
  if (files.reduce((n, f) => n + f.data.length, 0) > LIMITS.bytes) throw new PackageError("The campaign is larger than " + Math.round(LIMITS.bytes / 1e6) + " MB.", "TOO_LARGE", 413);
  pack([...by].map(([name, data]) => ({ name: top + "/" + name, read: () => data })), b => out.push(b)); return Buffer.concat(out);
}

// A ZIP of a campaign folder, written to `file`. Only the kinds of file an import takes are packed: anything else in the
// folder (a note-taking tool's own view files, say) is left out, so every export can be imported again. manifest: the
// campaign.json to pack for a folder that has none (a prebuilt pack such as the Halloween campaign), since an import needs one.
// extra: { path: Buffer }, files to pack that the folder does not have (the licence notices of a download). Returns
// { files, bytes, left } (left: what was left out).
function exportZip(dir, file, { top, manifest, extra = {} }) {
  if (!CAMPAIGN_ID.test(top)) throw new PackageError("The campaign has no usable id.");
  const all = files(dir), list = all.filter(r => ALLOWED.test(r)), more = new Map(Object.entries(extra)), left = all.filter(r => !ALLOWED.test(r));
  for (const r of more.keys()) if (!ALLOWED.test(r) || entryPath(r) !== r || list.some(x => x.toLowerCase() === r.toLowerCase())) throw new PackageError("The file " + r + " cannot be added to the campaign.");
  list.push(...more.keys());
  if (manifest && !list.includes("campaign.json")) { more.set("campaign.json", Buffer.from(JSON.stringify(manifest, null, 2) + "\n", "utf8")); list.unshift("campaign.json"); }
  if (list.length > LIMITS.entries) throw new PackageError("The campaign has more than " + LIMITS.entries + " files.", "TOO_MANY", 413);
  let total = 0;
  const entries = list.map(rel => ({ name: top + "/" + rel, read: () => {
    const data = more.has(rel) ? more.get(rel) : fs.readFileSync(path.join(dir, ...rel.split("/")));
    total += data.length; if (total > LIMITS.bytes) throw new PackageError("The campaign is larger than " + Math.round(LIMITS.bytes / 1e6) + " MB.", "TOO_LARGE", 413);
    return data;
  } }));
  return { files: list.length, bytes: writeZip(file, entries), left };
}

// One entry name as a campaign path: plain parts, no "..", no hidden part, no drive letter, no backslash. Returns the path, or throws.
function entryPath(name) {
  if (!name || name.length > LIMITS.nameChars) throw new PackageError("The archive holds a file name that is empty or too long.");
  if (name.startsWith("/") || /^[a-z]:/i.test(name) || name.includes("\\") || /[\u0000-\u001f]/.test(name)) throw new PackageError("The archive holds an unsafe file name (" + name.replace(/[^\x20-\x7e]/g, "?").slice(0, 80) + ").");
  const parts = name.split("/").filter((p, i, a) => !(p === "" && i === a.length - 1));
  if (!parts.length || parts.some(p => !p || p === "." || p === ".." || p.startsWith(".") || !SAFE_PART.test(p))) throw new PackageError("The archive holds an unsafe file name (" + name.replace(/[^\x20-\x7e]/g, "?").slice(0, 80) + ").");
  return parts.join("/");
}
// The files of a ZIP: [{ name, data }]. Directory entries are skipped. Throws a PackageError for anything not plain.
// limits: { files, bytes } for something smaller than a campaign.
function readZip(buf, { files: most = LIMITS.entries, bytes: unpacked = LIMITS.bytes } = {}) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new PackageError("This is not a ZIP file.");
  if (buf.length > LIMITS.zipBytes) throw new PackageError("The ZIP is larger than " + LIMITS.zipBytes / 1e6 + " MB.", "TOO_LARGE", 413);
  let eocd = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new PackageError("This is not a ZIP file.");
  const count = buf.readUInt16LE(eocd + 10), cdSize = buf.readUInt32LE(eocd + 12), cdOffset = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || cdOffset === 0xffffffff) throw new PackageError("ZIP64 archives are not read.");
  if (count > most) throw new PackageError("The ZIP holds more than " + most + " entries.", "TOO_MANY", 413);
  if (cdOffset + cdSize > eocd) throw new PackageError("The ZIP's directory is damaged.");
  const out = [], seen = new Set(); let p = cdOffset, total = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new PackageError("The ZIP's directory is damaged.");
    const flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), attr = buf.readUInt32LE(p + 38), local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nlen); p += 46 + nlen + xlen + clen;
    if (name.endsWith("/") || LEFTOVER.test(name)) continue;
    const rel = entryPath(name), key = rel.toLowerCase();
    if (flags & 1) throw new PackageError("The ZIP holds an encrypted file (" + rel.slice(0, 80) + ").");
    if (((attr >>> 16) & 0xf000) === 0xa000) throw new PackageError("The ZIP holds a link (" + rel.slice(0, 80) + "): links are not part of a campaign.");
    if (seen.has(key)) throw new PackageError("The ZIP holds " + rel.slice(0, 80) + " twice.");
    seen.add(key);
    if (method !== 0 && method !== 8) throw new PackageError("The ZIP holds a file stored in a way that is not read (" + rel.slice(0, 80) + ").");
    total += usize; if (total > unpacked) throw new PackageError("The ZIP unpacks to more than " + Math.round(unpacked / 1e6) + " MB.", "TOO_LARGE", 413);
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) throw new PackageError("The ZIP is damaged (" + rel.slice(0, 80) + ").");
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    if (start + csize > buf.length) throw new PackageError("The ZIP is damaged (" + rel.slice(0, 80) + ").");
    const raw = buf.subarray(start, start + csize);
    let data; try { data = method === 0 ? Buffer.from(raw) : zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, usize) }); } catch { throw new PackageError("The ZIP is damaged or lies about a size (" + rel.slice(0, 80) + ")."); }
    if (data.length !== usize || crc32(data) !== crc) throw new PackageError("The ZIP is damaged (" + rel.slice(0, 80) + ": its checksum is wrong).");
    out.push({ name: rel, data });
  }
  // a name that is a file and also the folder of another file cannot be unpacked
  for (const { name } of out) for (let at = name.indexOf("/"); at > 0; at = name.indexOf("/", at + 1)) if (seen.has(name.slice(0, at).toLowerCase())) throw new PackageError("The ZIP holds " + name.slice(0, at).slice(0, 80) + " both as a file and as a folder.");
  return out;
}

// Take a campaign from a ZIP into `customDir` (the library's custom folder). It must hold one campaign (at the top or inside one
// folder), only the kinds of file a campaign has, and pass validatePack. It is unpacked beside the library and renamed into place
// under a free id (the one it has, else -2, -3 ...). available: as for validatePack. title: what to call it, in place of its own
// title; a folder of campaign notes with no campaign.json, or a campaign.json with no title, needs one (NEEDS_TITLE). leave: files
// a campaign does not have are left out and named, where otherwise the ZIP is refused. Nothing left out is ever written.
// Returns { id, title, description, warnings, files, summary (validatePack's counts), second (its id was taken), left }.
const FOLDERS = /^(Lairs|Monsters|NPCs|Handouts|Handout Notes|content)\//;
function importZip(buf, { customDir, taken = () => false, available, title = "", leave = false }) {
  const all = readZip(buf); if (!all.length) throw new PackageError("The ZIP is empty.");
  const first = all.map(e => e.name.split("/")[0]); let strip = 0;
  if (all.every(e => e.name.includes("/")) && first.every(f => f === first[0])) strip = 1;
  if (strip && FOLDERS.test(all[0].name)) strip = 0; // one folder of a campaign, not a campaign in a folder
  let entries = all.map(e => ({ name: strip ? e.name.split("/").slice(1).join("/") : e.name, data: e.data }));
  const wrong = entries.filter(e => !ALLOWED.test(e.name)).map(e => e.name);
  if (leave) entries = entries.filter(e => ALLOWED.test(e.name));
  else if (wrong.length) throw new PackageError("The ZIP holds files a campaign does not have: " + wrong.slice(0, 5).map(n => n.replace(/[^\x20-\x7e]/g, "?").slice(0, 60)).join(", ") + (wrong.length > 5 ? " and " + (wrong.length - 5) + " more" : "") + ".", "BAD_FILES", 400, wrong.slice(0, 50));
  const manifestEntry = entries.find(e => e.name === "campaign.json"), called = String(title || "").replace(/\s+/g, " ").trim();
  if (called.length > 120) throw new PackageError("The title may be at most 120 characters.");
  if (!manifestEntry && !entries.some(e => FOLDERS.test(e.name))) throw new PackageError("The ZIP holds no campaign.json: it is not a campaign.");
  if (!manifestEntry && !called) throw new PackageError("The ZIP holds a campaign's folders but no campaign.json. Give it a title to bring it in.", "NEEDS_TITLE");
  if (manifestEntry && manifestEntry.data.length > 65536) throw new PackageError("campaign.json is too large.");
  const idOf = t => t.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 74).replace(/-+$/, "") || "campaign";
  let manifest;
  try {
    manifest = manifestEntry ? JSON.parse(manifestEntry.data.toString("utf8")) : CampaignManifest.unwritten({ id: idOf(called), title: called });
    const record = manifest && typeof manifest === "object" && !Array.isArray(manifest);
    if (record && manifest.version === 1 && !called && (typeof manifest.title !== "string" || !manifest.title.trim())) throw new PackageError("campaign.json has no title. Give the campaign one to bring it in.", "NEEDS_TITLE");
    if (record && called) manifest.title = called;
    CampaignManifest.normalizeManifest(manifest);
  } catch (e) { throw e instanceof PackageError ? e : new PackageError("campaign.json cannot be used: " + e.message); }
  const base = CAMPAIGN_ID.test(manifest.id) ? manifest.id : "campaign";
  let id = base; for (let i = 2; fs.existsSync(path.join(customDir, id)) || taken(id); i++) id = base.slice(0, 74) + "-" + i;
  fs.mkdirSync(customDir, { recursive: true });
  const stage = path.join(customDir, id + ".new-" + crypto.randomBytes(4).toString("hex"));
  fs.mkdirSync(stage, { recursive: true });
  try {
    for (const e of entries) { const f = path.join(stage, ...e.name.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, e.data, { flag: "wx" }); }
    manifest.id = id; manifest.status = "published"; manifest.importedAt = new Date().toISOString();
    if (!Number.isSafeInteger(manifest.templateVersion) || manifest.templateVersion < 0) manifest.templateVersion = 0;
    fs.writeFileSync(path.join(stage, "campaign.json"), JSON.stringify(manifest, null, 2) + "\n");
    const check = Creator.validatePack(stage, { available });
    if (!check.ok) throw new PackageError("The campaign did not pass the checks and was not imported.", "INVALID_CAMPAIGN", 422, check.errors);
    fs.renameSync(stage, path.join(customDir, id));
    return { id, title: manifest.title, description: typeof manifest.description === "string" ? manifest.description.slice(0, 500) : "", warnings: check.warnings, files: entries.length, summary: check.summary, second: id !== base, left: leave ? wrong.slice(0, 50) : [] };
  } catch (e) { fs.rmSync(stage, { recursive: true, force: true }); throw e; }
}

module.exports = { LIMITS, ALLOWED, PackageError, crc32, writeZip, zip, exportZip, readZip, importZip, entryPath };
