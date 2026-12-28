"use strict";
// Where the live game is kept between one run and the next: today's files. The server saves and loads a game only through the
// functions create() gives, so that another way of keeping it can take this one's place. What each must do is written
// here and checked by app/tests/storage/game-state-cases.js, which every such way has to pass.
//
//   load(gameId)        the game as it was last saved, never changed or repaired:
//                         { found: "none" }                                  it has never been saved
//                         { found: "game", state }                           an object
//                         { found: "unreadable", place, reason, keptAs }     what was there cannot be read as a game. It is
//                                                                            kept unchanged as keptAs, so saving is safe now
//                       It throws code STATE_NOT_SET_ASIDE (with place, reason and cause) when that could not be done: the
//                       caller must then not save, or it would write over the only copy.
//   save(gameId, text)  the whole game, as JSON, takes the place of the one saved before. When it returns, the game is safe
//                       from a power cut. When it throws, the one saved before is still there, whole. The error is the disk's
//                       own, with its code (ENOSPC, EIO). It makes no backup.
//   exists(gameId)      whether something is saved for this game.
//   peek(gameId)        the game as it was last saved, only to look at: null when it was never saved or cannot be read. Unlike
//                       load it changes nothing, whatever it finds.
//   copy(gameId, newId) what is saved for the game, readable or not, is saved for another one that has nothing yet, the very
//                       same. It answers false when nothing is saved.
//   date(gameId)        when what is saved was made, as an ISO time; null when nothing is saved or nobody can tell.
//
// They answer at once and not by a promise, and the server relies on it: a save that failed is an exception where it was asked
// for. When to save, what a failure means for the players and what is in the game are the server's.
const fs = require("node:fs");
const path = require("node:path");
const SafeWrite = require("../../engine/safe-write.js");

// folder: gives the folder of a game by its id. In it the game is state.json, and one that could not be read
// state.corrupt-<time>.json.
function create({ folder }) {
  const fileOf = gameId => path.join(folder(gameId), "state.json");

  function load(gameId) {
    const file = fileOf(gameId);
    let text;
    try { text = fs.readFileSync(file, "utf8"); } catch (e) { if (e.code === "ENOENT") return { found: "none" }; return setAside(file, e); }
    try {
      const state = JSON.parse(text);
      if (!state || typeof state !== "object" || Array.isArray(state)) throw new Error("the file does not hold a game");
      return { found: "game", state };
    } catch (e) { return setAside(file, e); }
  }
  function setAside(file, reason) {
    const keptAs = path.join(path.dirname(file), "state.corrupt-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json");
    try {
      try { fs.renameSync(file, keptAs); } catch { fs.copyFileSync(file, keptAs); }
    } catch (e) { throw Object.assign(new Error(e.message, { cause: e }), { code: "STATE_NOT_SET_ASIDE", place: file, reason }); }
    return { found: "unreadable", place: file, reason, keptAs };
  }

  // Written to a second file, flushed and then put in the place of state.json in one step (engine/safe-write.js).
  // On Windows the swap is refused for as long as another program (a backup, a virus scanner) has state.json open: tried again at once
  function save(gameId, text) { SafeWrite.replaceFile(fileOf(gameId), text, { retries: 20 }); }

  const exists = gameId => fs.existsSync(fileOf(gameId));
  function peek(gameId) { try { return JSON.parse(fs.readFileSync(fileOf(gameId), "utf8")); } catch { return null; } }
  function copy(gameId, newId) {
    try { fs.copyFileSync(fileOf(gameId), fileOf(newId)); return true; } catch (e) { if (e.code === "ENOENT") return false; throw e; }
  }
  // the age of the file: each save puts a new one in its place, so that is the last save where the disk keeps such a date
  function date(gameId) { try { return fs.statSync(fileOf(gameId)).birthtime.toISOString(); } catch { return null; } }

  return { load, save, exists, peek, copy, date };
}

module.exports = { create };
