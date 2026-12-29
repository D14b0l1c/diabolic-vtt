"use strict";
// Whether the games of a data folder live in its database (docs/engineering/sqlite-foundation.md, "Playing from the database"). A server
// that plays from files would open an empty first game in such a folder, or play on with files from before. A small note beside the
// database says so: it is there before the first game is opened from the database, and only the way back to files (../switch/to-files.js)
// takes it away. The files that an export writes go into a folder of their own, which has none.
//
// The note of a switch that the server makes by itself is written a moment before the database is put in use, and names it (pending).
// It counts only when that very database is the one in use, so the one step that puts it in use decides for both.
//
// This loads nothing of the database: an ordinary start looks for the note and for nothing else.
const fs = require("node:fs");
const path = require("node:path");
const SafeWrite = require("../../engine/safe-write.js");

const NAME = "games-in-database.json", NOTE = "db/" + NAME;
// What the server keeps when it moves its games by itself (docs/engineering/switching-to-the-database.md): below SWITCH the backup of
// before (SETS), what came of the last try, the files whose games are in the database now, and files that were found beside it later.
const SWITCH = "database-switch", SETS = SWITCH + "/backups", LAST_TRY = SWITCH + "/last-try.json", OLD = SWITCH + "/old-files", FOUND = SWITCH + "/found-", BACK = SWITCH + "/back-to-files.json", STAGE = SWITCH + "/back-to-files";
// A file where every version that plays from files needs a folder: one that does not know the note stops there and writes nothing.
const BARRIER = "map-configs";
const BY = "the server";
const at = (dataDir, rel) => path.join(dataDir, ...rel.split("/")), fileOf = dataDir => at(dataDir, NOTE);

// The note, {} for one that cannot be read, or null.
function read(dataDir) {
  try { fs.lstatSync(fileOf(dataDir)); } catch (e) { return ["ENOENT", "ENOTDIR"].includes(e.code) ? null : {}; }
  try { const n = JSON.parse(fs.readFileSync(fileOf(dataDir), "utf8")); return n && typeof n === "object" ? n : {}; } catch { return {}; }
}
// The database in use, by the marker that sqlite/generations.js writes; "" without one, null when it cannot be read.
function inUse(dataDir) {
  try { return JSON.parse(fs.readFileSync(path.join(dataDir, "db", "active.json"), "utf8")).generation ?? null; }
  catch (e) { return ["ENOENT", "ENOTDIR"].includes(e.code) ? "" : null; }
}
// A note that is there and cannot be looked at is there. What else is in it is for people.
function noted(dataDir) {
  const n = read(dataDir);
  if (!n) return false;
  if (typeof n.pending !== "string") return true;
  const now = inUse(dataDir);
  return now === null || now === n.pending;
}
// Whether the server itself moved the games there. Then a start goes on with the database also when the setting is gone.
const byServer = dataDir => noted(dataDir) && read(dataDir).by === BY;
const wrote = (dataDir, more) => SafeWrite.replaceFile(fileOf(dataDir), JSON.stringify({ about: "The games of this data folder are in the database beside this note. A server that plays from files does not start here. Do not delete it.", since: new Date().toISOString(), ...more }, null, 2) + "\n");
// Answers whether it was written now. On the disk, with its folder, before this returns. A pending note whose database is in use becomes
// a plain one.
function note(dataDir) {
  const n = read(dataDir);
  if (n && typeof n.pending !== "string") return false;
  wrote(dataDir, n && noted(dataDir) && n.by === BY ? { by: BY } : {});
  return true;
}
// Before the server puts this database in use by itself
const notePending = (dataDir, generation) => wrote(dataDir, { by: BY, pending: generation });
// A folder that somebody moved by hand, and that the server is asked to look after from now on (GAME_STORAGE=auto)
const takeOver = dataDir => wrote(dataDir, { by: BY });
// Only for a database that was not put in use after all, and on the way back to files
const unnote = dataDir => fs.rmSync(fileOf(dataDir), { force: true });

// What a server that plays from files says instead of starting, or "" when it may start.
function objection(dataDir) {
  if (!noted(dataDir)) return "";
  return "\n*** THE SERVER DID NOT START ***\nThe games in " + dataDir + " are kept in its database, and this server was started to play from files. It would have shown an empty game.\n" +
    "Nothing was changed. Choose one:\n" +
    "  Go on with the database: start the server with EXPERIMENTAL_DATABASE=1\n" +
    "  Go back to files: write them with  node tools/import_saved_games.js --target " + dataDir + " --export <new folder>\n" +
    "                    and start the server with DATA_DIR=<new folder>\n" +
    "docs/engineering/switching-to-the-database.md has every step, also for Docker.\n";
}

module.exports = { NOTE, SWITCH, SETS, LAST_TRY, OLD, FOUND, BACK, STAGE, BARRIER, at, noted, byServer, note, notePending, takeOver, unnote, objection };
