"use strict";
// The files that the database only records: each once, named by its contents, in <data>/db/assets/sha256/<ab>/<digest>. A file is
// whole and flushed before it has its name, and its row is made only afterwards; one without a row does no harm.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("../../engine/safe-write.js");
const { StorageError } = require("../contract.js");
const { assetKey } = require("./content.js");
const { ASSETS } = require("./generations.js");

const CHUNK = 1 << 20, NEW = ".new-";
// Reads a file piece by piece: { bytes, digest }. file may be a Buffer, for a name that is no text. each is given every piece.
function measure(file, each = () => {}) {
  const fd = fs.openSync(file, "r"), hash = crypto.createHash("sha256"), piece = Buffer.allocUnsafe(CHUNK);
  let bytes = 0;
  try { for (let n; (n = fs.readSync(fd, piece, 0, CHUNK, null)) > 0; bytes += n) { hash.update(piece.subarray(0, n)); each(piece.subarray(0, n)); } }
  finally { fs.closeSync(fd); }
  return { bytes, digest: "sha256:" + hash.digest("hex") };
}

// dataDir: the data folder that has the database.
function create(dataDir) {
  const root = path.join(dataDir, "db", ASSETS), pathOf = digest => path.join(root, ...assetKey(digest).split("/")), changed = new Set();

  // whether the stored file is there and is what its name says
  function sound(digest, bytes) {
    try { const m = measure(pathOf(digest)); return m.digest === digest && m.bytes === bytes; }
    catch (e) { if (e.code === "ENOENT") return false; throw e; }
  }
  // Copies a file into the store, unless it is there. It throws SOURCE_CHANGED when the file is not the one that was measured.
  function keep(file, { digest, bytes }) {
    if (sound(digest, bytes)) return;
    const to = pathOf(digest), dir = path.dirname(to), tmp = path.join(root, NEW + crypto.randomBytes(6).toString("hex"));
    fs.mkdirSync(dir, { recursive: true });
    const fd = fs.openSync(tmp, "wx", 0o600);
    try {
      let found;
      try { found = measure(file, piece => { for (let at = 0; at < piece.length;) at += fs.writeSync(fd, piece, at); }); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      if (found.digest !== digest || found.bytes !== bytes) throw new StorageError("SOURCE_CHANGED");
      SafeWrite.move(tmp, to);
    } catch (e) { try { fs.unlinkSync(tmp); } catch {} throw e; }
    changed.add(dir);
  }
  // The names of new files reach the disk. To be called before their rows are made.
  function flush() {
    if (!changed.size) return;
    for (const dir of [...changed, path.join(root, "sha256"), root]) SafeWrite.flushFolder(dir);
    changed.clear();
  }
  // Removes what a copy that was stopped halfway left. Only under the lock: no one can be copying.
  function sweep() {
    let names = [];
    try { names = fs.readdirSync(root); } catch (e) { if (e.code !== "ENOENT") throw e; }
    for (const n of names) if (n.startsWith(NEW)) fs.unlinkSync(path.join(root, n));
  }
  return { pathOf, sound, keep, flush, sweep };
}

module.exports = { create, measure };
