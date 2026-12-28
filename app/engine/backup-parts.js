"use strict";
// What a saved-game backup holds beside the game itself (docs/game-backups.md): a folder with the backup's id next to its file, one
// file for each part, such as backups/game-<time>/drawings.json. A backup without the folder is a whole game, as before there were parts.
//   { format: "diabolic-vtt-backup-part", schemaVersion: 1, part: "drawings", data }
const fs = require("node:fs");
const path = require("node:path");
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

module.exports = { write, names, read, remove };
