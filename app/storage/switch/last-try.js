"use strict";
// What came of the last try to move the games into the database (database-switch/last-try.json), so that a start does not do the same
// again for nothing. A failure counts for the same files and the same version of the program; one for want of room until there is more;
// one of the computer itself (the Node.js, the kind of disk) is looked at anew each time, as that copies nothing.
//
//   { version, state: "trying" | "failed" | "stopped", tries, files, code, step, detail, need, free, at }
//
// "trying" that a start finds means that the last server died over it. After the third time it is not tried again by this version: a
// computer that ends the server each time, for want of memory for example, would otherwise never play.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("../../engine/safe-write.js");
const Discover = require("../compat/discover.js");
const Layout = require("../compat/layout.js");
const { at, LAST_TRY } = require("../legacy/games-in-database.js");
const { free } = require("./to-database.js");

const TRIES = 3;
function read(dataDir) { try { const t = JSON.parse(fs.readFileSync(at(dataDir, LAST_TRY), "utf8")); return t && typeof t === "object" ? t : null; } catch { return null; } }
// Not being able to note it is no reason to stop
function write(dataDir, v) {
  try { const file = at(dataDir, LAST_TRY); fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 }); SafeWrite.replaceFile(file, JSON.stringify({ ...v, at: new Date().toISOString() }, null, 2) + "\n"); return true; } catch { return false; }
}
const forget = dataDir => { try { fs.rmSync(at(dataDir, LAST_TRY), { force: true }); } catch {} };
// The same for the same files, by their names, sizes and dates
function files(dataDir) {
  const { files, refused } = Discover.look(dataDir);
  return crypto.createHash("sha256").update(JSON.stringify([files.filter(f => !f.database && Layout.classify(f.path).kind !== "temporary").map(f => [f.path, f.bytes, f.modifiedAt]), refused])).digest("hex");
}

// { again: true, next } or { again: false, was }: whether it is worth a try now. next: to be written before it begins.
function worth(dataDir, version) {
  const was = read(dataDir), now = files(dataDir), same = was?.version === version, next = { version, state: "trying", tries: 1, files: now, free: free(dataDir) };
  if (!same) return { again: true, next };
  if (was.state === "trying") {
    if (was.tries < TRIES) return { again: true, next: { ...next, tries: was.tries + 1 } };
    return { again: false, was: { ...next, state: "failed", code: "SWITCH_INTERRUPTED", step: was.step || "", detail: "", tries: was.tries } };
  }
  if (was.state !== "failed") return { again: true, next };
  if (was.code === "SWITCH_INTERRUPTED") return { again: false, was };
  if (was.step === "runtime" || was.files !== now) return { again: true, next };
  // there was room by the reckoning and it did not do: then more than before
  if (was.code === "STORAGE_FULL" && (next.free === null || next.free >= Math.max(was.need || 0, was.step === "room" ? 0 : (was.free || 0) * 1.1))) return { again: true, next };
  return { again: false, was };
}

module.exports = { TRIES, read, write, forget, worth };
