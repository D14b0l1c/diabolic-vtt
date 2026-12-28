"use strict";
// Where the games of this server are kept, by its settings and by what is in the data folder (docs/engineering/switching-to-the-database.md).
//
//   GAME_STORAGE             not set   as before: files; and the database when the server once moved the games there by itself
//                            auto      the database. Games in files are moved into it at the start (../switch/at-start.js)
//                            files     files. Games in the database are written back as files at the start
//   EXPERIMENTAL_DATABASE=1  the database that somebody made with tools/import_saved_games.js, or no start at all
//
// This loads nothing of the database.
const fs = require("node:fs");
const Elsewhere = require("./games-in-database.js");

// What a server without the setting does. To make "auto" the default for everybody, change this one line to "auto".
const WHEN_NOT_SET = "as-before";

let done = null; // what a start that moved the games came to: the module that asks is loaded once more after it

// { start, value, by, objection, notice }. start: "files", "database", "switch" (from files into the database, then play), "back" (from the
// database into files, then play) or "refuse", with the objection to be printed. value: for the database, what EXPERIMENTAL_DATABASE says.
function how(env, dataDir) {
  if (done) return done;
  const old = env.EXPERIMENTAL_DATABASE || "0", said = env.GAME_STORAGE || "", want = said || WHEN_NOT_SET;
  const refuse = text => ({ start: "refuse", objection: "\n*** THE SERVER DID NOT START ***\n" + text + "\nNothing was changed.\n" });
  if (!["auto", "files", "as-before"].includes(want) || said === "as-before") return refuse("GAME_STORAGE is " + JSON.stringify(said.slice(0, 20)) + ". It is auto (the games are kept in the database), files, or left out.");
  if (old !== "0" && said === "files") return refuse("GAME_STORAGE=files and EXPERIMENTAL_DATABASE ask for opposite things. Take one of them out.");
  const there = Elsewhere.noted(dataDir);
  if (there && fs.existsSync(Elsewhere.at(dataDir, Elsewhere.BACK))) return { start: "back", by: "unfinished" }; // begun, and it has to end
  if (old !== "0") return { start: "database", value: old };
  if (want === "files") return { start: there ? "back" : "files" };
  if (want === "auto") return { start: there ? "database" : "switch", by: "setting" };
  if (there && Elsewhere.byServer(dataDir)) return { start: "database", by: "folder" };
  return there ? { start: "refuse", objection: Elsewhere.objection(dataDir) } : { start: "files" };
}
const settle = result => { done = result; };

module.exports = { WHEN_NOT_SET, how, settle };
