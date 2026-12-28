"use strict";
// Where the games' records (name, campaign, join code, DM key hash, dates) and the note of which game runs are kept: today's
// files. The library (engine/game-library.js) reads and writes them only through what create() gives, so that another way of
// keeping them can take this one's place. What each must do is written here and checked by
// app/tests/storage/game-records-cases.js, which every such way has to pass.
//
//   list()                what there is, as ids in no order of meaning. In a data folder other things can stand beside the
//                         games, so the caller takes only what is a game's id. Nothing there at all is an empty list
//   load(gameId)          the record as it was last saved, never checked or repaired, whatever JSON it is; undefined when there
//                         is none. It throws when what is there cannot be read or is larger than 64 KB, and leaves it as it is
//   save(gameId, record)  the record takes the place of the one saved before. When it returns, it is safe from a power cut.
//                         When it throws, the one saved before is still there, whole. The error is the disk's own, with its code
//   loadActive()          which game runs, as it was last saved, { id, at }; undefined when it was never said. It throws as load does.
//                         Whether there is such a game is the caller's to ask
//   saveActive(active)    as save. A disk that reports a failure can have done the work all the same: who must know looks again
//
// They answer at once and not by a promise, as the live game's do (game-state.js). What a record may hold, and what a game
// without one is, are the library's.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson } = require("./json-file.js");

// dir: the folder with a folder for each game in it. folder: gives the folder of a game's record by its id. In it the record is
// game.json; which game runs is active.json in dir.
function create({ dir, folder = id => path.join(dir, id) }) {
  const fileOf = gameId => path.join(folder(gameId), "game.json"), ACTIVE = path.join(dir, "active.json");
  const read = file => { try { return readJson(file); } catch (e) { if (e.code === "ENOENT") return undefined; throw e; } };

  function list() {
    try { return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); }
    catch (e) { if (e.code === "ENOENT") return []; throw e; }
  }
  const load = gameId => read(fileOf(gameId));
  function save(gameId, record) { writeJson(fileOf(gameId), record); }
  const loadActive = () => read(ACTIVE);
  function saveActive(active) { writeJson(ACTIVE, active); }

  return { list, load, save, loadActive, saveActive };
}

module.exports = { create };
