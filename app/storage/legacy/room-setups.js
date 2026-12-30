"use strict";
// Where a game keeps the DM's own room setups (grid, walls, doors, lights, ...) and the names given to uploaded maps: today's
// files. The server reads and writes them only through what create() gives, so that another way of keeping them can take this
// one's place. What each must do is written here and checked by app/tests/storage/room-setups-cases.js, which every such way has
// to pass. map is the address of a map's picture; a setup is kept as text, and what may be in it is the server's.
//
//   prepare(gameId)               makes ready what the game's setups are kept in; to be called before the first save
//   load(gameId, map)             the setup as it was last saved; null when there is none. It throws when what is there cannot
//                                 be read or is larger than a setup may be
//   save(gameId, map, text)       the setup takes the place of the one saved before. When it throws, the one before is still
//                                 there, whole, and the error is the disk's own, with its code
//   remove(gameId, map)           the map has no setup any more. It throws, with the code ENOENT when there was none
//   exists(gameId, map)           whether the map has a setup, readable or not
//   stamp(gameId, map)            a short text that is another one after the setup was changed: asked often, so it reads no setup
//   list(gameId)                  every setup there is: [{ name, load(), isOf(map) }]. name is only for telling a person; load()
//                                 reads it as load does, when asked; isOf: whether it is where the setup of that map belongs
//   move(gameId, from, to, text)  the setup of from becomes the setup of to, with this text. It answers false, and does nothing,
//                                 when to has one of its own
//   together(gameId, maps, fn)    calls fn(save) with a save for some of these maps. When fn throws, each setup saved so is put
//                                 back as it was, byte for byte, or taken away where there was none, and the error is thrown on
//                                 with notPutBack: [{ map, error }], those for which that failed. An error without notPutBack
//                                 came before fn was called
//   loadNames(gameId)             the names, { <file name of the uploaded map>: name }, never checked; {} when there are none.
//                                 It throws when they cannot be read, and leaves them as they are
//   saveNames(gameId, names)      the names take the place of those saved before. When it throws, those are still there, whole
//
// They answer at once and not by a promise, as the live game's do (game-state.js). A setup is whole after a crash of the
// server, but nothing here is flushed: a power cut can still lose the last one. The setups a campaign ships are not kept here.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("../../engine/safe-write.js");
const { MAX_BYTES } = require("../../engine/map-configuration.js");

// folder: gives the folder of a game by its id. In it a setup is map-configs/<hash of the map's address>.json and the names are
// map-names.json.
function create({ folder }) {
  const setups = gameId => path.join(folder(gameId), "map-configs"), namesOf = gameId => path.join(folder(gameId), "map-names.json");
  const nameOf = map => crypto.createHash("sha256").update(map).digest("hex") + ".json";
  const fileOf = (gameId, map) => path.join(setups(gameId), nameOf(map));

  function read(file) {
    try {
      if (fs.statSync(file).size > MAX_BYTES) throw new Error("Configuration exceeds size limit");
      return fs.readFileSync(file, "utf8");
    } catch (e) { if (e.code === "ENOENT") return null; throw e; }
  }
  // Written to a second file, which then takes the file's place in one step; what a failure leaves of the second file is removed
  function replace(file, text, notRemoved) {
    const tmp = file + ".tmp";
    try { fs.writeFileSync(tmp, text); SafeWrite.move(tmp, file); }
    finally { try { fs.unlinkSync(tmp); } catch (e) { if (e.code !== "ENOENT") notRemoved(e); } }
  }

  function prepare(gameId) { fs.mkdirSync(setups(gameId), { recursive: true }); }
  const load = (gameId, map) => read(fileOf(gameId, map));
  function save(gameId, map, text) { replace(fileOf(gameId, map), text, e => console.error("Configuration temporary file cleanup failed", e)); }
  function remove(gameId, map) { fs.unlinkSync(fileOf(gameId, map)); }
  const exists = (gameId, map) => fs.existsSync(fileOf(gameId, map));
  function stamp(gameId, map) {
    try { const st = fs.statSync(fileOf(gameId, map)); return st.mtimeMs + ":" + st.size; } catch (e) { return e.code || "?"; }
  }

  function list(gameId) {
    let files;
    try { files = fs.readdirSync(setups(gameId)); } catch (e) { if (e.code === "ENOENT") return []; throw e; }
    return files.filter(f => /^[0-9a-f]{64}\.json$/.test(f)).map(name => ({ name, load: () => read(path.join(setups(gameId), name)), isOf: map => nameOf(map) === name }));
  }
  function move(gameId, from, to, text) {
    if (exists(gameId, to)) return false;
    replace(fileOf(gameId, to), text, () => {});
    remove(gameId, from); // when this fails there are two, and the next move of from finds that to has one
    return true;
  }

  function together(gameId, maps, fn) {
    const before = new Map(maps.map(map => { try { return [map, fs.readFileSync(fileOf(gameId, map))]; } catch (e) { if (e.code === "ENOENT") return [map, null]; throw e; } }));
    const saved = [];
    try { return fn((map, text) => { save(gameId, map, text); saved.push(map); }); }
    catch (e) {
      const notPutBack = [];
      for (const map of saved.reverse()) {
        try { putBack(fileOf(gameId, map), before.get(map)); }
        catch (error) { notPutBack.push({ map, error }); }
      }
      throw Object.defineProperty(e, "notPutBack", { value: notPutBack, configurable: true }); // (not in a log of the error)
    }
  }
  function putBack(file, bytes) {
    if (bytes === null) return fs.unlinkSync(file);
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, bytes); SafeWrite.move(tmp, file);
  }

  function loadNames(gameId) {
    let text;
    try { text = fs.readFileSync(namesOf(gameId), "utf8"); } catch (e) { if (e.code === "ENOENT") return {}; throw e; }
    return JSON.parse(text);
  }
  function saveNames(gameId, names) { replace(namesOf(gameId), JSON.stringify(names), e => console.error("Map name staging cleanup failed", e)); }

  return { prepare, load, save, remove, exists, stamp, list, move, together, loadNames, saveNames };
}

module.exports = { create };
