"use strict";
// What a saved-game backup holds beside the game itself (docs/game-backups.md): a folder with the backup's id next to its file, one
// file for each part, such as backups/game-<time>/drawings.json. A backup without the folder is a whole game, as before there were parts.
//   { format: "diabolic-vtt-backup-part", schemaVersion: 1, part: "drawings", data }
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("./safe-write.js");

const FORMAT = "diabolic-vtt-backup-part", NAME = /^[a-z][a-z0-9-]{0,39}$/;
const fileOf = (dir, name) => { if (!NAME.test(name)) throw new Error("Not a part's name."); return path.join(dir, name + ".json"); };

// parts: { name: data }; one that is null or undefined is left out. The folder must not be there yet (EEXIST). All of them, or no folder.
function write(dir, parts) {
  const list = Object.entries(parts).filter(([, data]) => data !== null && data !== undefined); if (!list.length) return [];
  fs.mkdirSync(dir);
  try { for (const [name, data] of list) SafeWrite.replaceFile(fileOf(dir, name), JSON.stringify({ format: FORMAT, schemaVersion: 1, part: name, data }), { mode: 0o600 }); }
  catch (e) { try { remove(dir); } catch {} throw e; }
  SafeWrite.flushFolder(path.dirname(dir));
  return list.map(([name]) => name).sort();
}
// the names of the parts there are
function names(dir) {
  try { return fs.readdirSync(dir).filter(f => f.endsWith(".json") && NAME.test(f.slice(0, -5))).map(f => f.slice(0, -5)).sort(); }
  catch (e) { if (e.code === "ENOENT" || e.code === "ENOTDIR") return []; throw e; }
}
// A part's data, or null when the backup has no such part. Throws an Error that says what is wrong with it.
function read(dir, name) {
  let text; try { text = fs.readFileSync(fileOf(dir, name), "utf8"); } catch (e) { if (e.code === "ENOENT" || e.code === "ENOTDIR") return null; throw e; }
  let raw; try { raw = JSON.parse(text); } catch { throw new Error("its " + name + " cannot be read"); }
  if (!raw || raw.format !== FORMAT || raw.part !== name || raw.data === undefined) throw new Error("its " + name + " cannot be read");
  if (raw.schemaVersion !== 1) throw new Error("its " + name + " need a newer Diabolic VTT");
  return raw.data;
}
// Goes with its backup. Only what this file writes is taken away: a folder that holds something else stays, with that in it.
function remove(dir) {
  for (const name of names(dir)) fs.unlinkSync(fileOf(dir, name));
  try { fs.rmdirSync(dir); } catch (e) { if (!["ENOENT", "ENOTEMPTY", "ENOTDIR", "EEXIST"].includes(e.code)) throw e; }
}

// A backup is put back into two files: the region maps the game plays (own) and then the game (game). Between the two a mark lies in
// the game's folder, with the region maps as they were. A server that finds it when it reads the game was stopped on the way: while
// the game is still the old one its region maps are put back too, so the two are always of one time.
const MARK = "restore-unfinished.json";
// (game: the game as it is saved, as text, or null; the server asks its store for it, wherever that keeps games)
const print = game => (game === null ? null : crypto.createHash("sha256").update(game).digest("hex"));
const begin = (dir, game, own) => SafeWrite.replaceFile(path.join(dir, MARK), JSON.stringify({ schemaVersion: 1, game: print(game), own: fs.existsSync(own) ? fs.readFileSync(own, "utf8") : null }), { mode: 0o600, retries: 20 });
const end = dir => fs.rmSync(path.join(dir, MARK), { force: true });
// true: a restore had been cut short before the game was written, and is undone
function settle(dir, game, own) {
  let text; try { text = fs.readFileSync(path.join(dir, MARK), "utf8"); } catch (e) { if (e.code === "ENOENT") return false; throw e; }
  const was = JSON.parse(text), undo = was.game === print(game);
  if (undo) { if (was.own === null) fs.rmSync(own, { force: true }); else SafeWrite.replaceFile(own, was.own, { retries: 20 }); }
  end(dir); return undo;
}

module.exports = { MARK, write, names, read, remove, begin, end, settle };
