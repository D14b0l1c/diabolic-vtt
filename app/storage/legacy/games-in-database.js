"use strict";
// Whether the games of a data folder live in its database (docs/engineering/sqlite-foundation.md, "Playing from the database"). Such a
// folder has no state.json, so a server that plays from files would open an empty first game in it. A small note beside the database
// says so: it is there before the first game is opened from the database, and nothing takes it away. The files that an export writes
// go into a folder of their own, which has none.
//
// This loads nothing of the database: an ordinary start looks for the note and for nothing else.
const fs = require("node:fs");
const path = require("node:path");
const SafeWrite = require("../../engine/safe-write.js");

const NAME = "games-in-database.json", NOTE = "db/" + NAME;
const fileOf = dataDir => path.join(dataDir, "db", NAME);

// A note that is there and cannot be looked at is there. Its contents are for people.
function noted(dataDir) {
  try { fs.lstatSync(fileOf(dataDir)); return true; }
  catch (e) { if (["ENOENT", "ENOTDIR"].includes(e.code)) return false; return true; }
}
// Answers whether it was written now. On the disk, with its folder, before this returns.
function note(dataDir) {
  if (noted(dataDir)) return false;
  SafeWrite.replaceFile(fileOf(dataDir), JSON.stringify({ about: "The games of this data folder are in the database beside this note. A server that plays from files does not start here. Do not delete it.", since: new Date().toISOString() }, null, 2) + "\n");
  return true;
}
// Only for a database that was not put in use after all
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

module.exports = { NOTE, noted, note, unnote, objection };
