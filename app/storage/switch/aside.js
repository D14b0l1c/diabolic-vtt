"use strict";
// The files whose games are in the database now. They would be the way to two truths: an older version of the program finds them, plays on
// from them, and nobody notices. So once the database is in use they go into database-switch/old-files, unchanged, and a file takes the
// place of the folder map-configs, which every version that plays from files needs at its start: one that knows nothing of the database
// stops there before it writes anything.
//
// Files of this kind that are not the ones the import took over were written since, by an older version or another server. They are kept
// as they are, in a folder of their own, and the DM is told. The games are those of the database.
const fs = require("node:fs");
const path = require("node:path");
const SafeWrite = require("../../engine/safe-write.js");
const Imports = require("../repositories/imports.js");
const Assets = require("../sqlite/assets.js");
const Layout = require("../compat/layout.js");
const { at, OLD, FOUND, SWITCH, BARRIER } = require("../legacy/games-in-database.js");

const IN_ROWS = ["live-state", "game-record", "active-game", "room-setup", "map-names", "saved-hero"], GAME = /^(main|g-[a-z0-9]{10})$/;
const names = dir => { try { return fs.readdirSync(dir); } catch (e) { if (["ENOENT", "ENOTDIR"].includes(e.code)) return []; throw e; } };
const isFile = file => fs.lstatSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
const WORDS = "The games of this folder are in its database (the folder db). This file stands where older versions of Diabolic VTT keep a folder, so that\n" +
  "one of them stops here and does not begin an empty game beside the real ones. Use the newest version, and do not delete this file.\n" +
  "docs/engineering/switching-to-the-database.md says how to go back to files.\n";

// The files of these kinds that stand where a server playing from files has them, by their paths
function there(dataDir) {
  const out = ["games/active.json", ...names(path.join(dataDir, "saved-heroes")).map(n => "saved-heroes/" + n)];
  for (const base of ["", ...names(path.join(dataDir, "games")).filter(n => GAME.test(n)).map(n => "games/" + n + "/")])
    out.push(base + "game.json", base + "state.json", base + "map-names.json", ...names(at(dataDir, base + "map-configs")).map(n => base + "map-configs/" + n));
  return out.filter(rel => IN_ROWS.includes(Layout.classify(rel).kind) && isFile(at(dataDir, rel)));
}
// A name that is taken gets a number: nothing is ever written over.
function free(file) { for (let i = 1; ; i++) { const f = i > 1 ? file + "." + i : file; if (!fs.existsSync(f)) return f; } }

// Puts them away. storage: the database in use. It can be stopped at any moment, and the next start goes on: what tells one kind of file
// from the other is what is in it, never when it was written. Answers { old, found, folder }.
async function putAside(storage, dataDir, now = new Date()) {
  const list = there(dataDir), out = { old: 0, found: 0, folder: "" }, folders = new Set();
  if (list.length) {
    const imports = Imports.create(storage), run = await imports.readRun(), taken = new Map();
    for await (const f of imports.listFiles(run.id)) if (f.place !== "file") taken.set(f.path, f.digest);
    const place = OLD + "/" + run.id, fresh = FOUND + now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    for (const rel of list) {
      const from = at(dataDir, rel), own = taken.get(rel) === Assets.measure(from).digest, to = free(at(dataDir, (own ? place : fresh) + "/" + rel));
      fs.mkdirSync(path.dirname(to), { recursive: true, mode: 0o700 });
      SafeWrite.move(from, to);
      folders.add(path.dirname(from)).add(path.dirname(to));
      if (own) out.old++; else { out.found++; out.folder = fresh; }
    }
    for (const dir of [...folders, at(dataDir, SWITCH)]) SafeWrite.flushFolder(dir);
  }
  barrier(dataDir);
  return out;
}
function barrier(dataDir) {
  for (const base of ["", ...names(path.join(dataDir, "games")).filter(n => GAME.test(n)).map(n => "games/" + n + "/")]) try { fs.rmdirSync(at(dataDir, base + "map-configs")); } catch {} // only an empty one goes
  if (!fs.existsSync(path.join(dataDir, BARRIER))) SafeWrite.replaceFile(path.join(dataDir, BARRIER), WORDS);
}
// On the way back to files
function open(dataDir) { const file = path.join(dataDir, BARRIER); if (isFile(file)) fs.rmSync(file, { force: true }); }

module.exports = { putAside, there, free, open };
