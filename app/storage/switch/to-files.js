"use strict";
// Writes the games of the database back as files, in the same data folder, for a host who sets GAME_STORAGE=files
// (docs/engineering/switching-to-the-database.md). Pictures, campaigns, backups and the sign-in records never left their places.
//
//   write     every file that is made from rows goes into database-switch/back-to-files and is read back; what the Workshop has installed
//             goes into a database of its own, not in use yet
//   decide    one file gets its name (database-switch/back-to-files.json): from then on it is only ended, whoever starts the server
//   put       the files go to their places, the other database is put in use, and the note that the games are in the database goes
//
// Until the second step nothing is changed and the games are in the database. The database that was played from stays, not in use.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("../../engine/safe-write.js");
const { StorageError } = require("../contract.js");
const Assets = require("../sqlite/assets.js");
const Direct = require("../sqlite/direct.js");
const Generations = require("../sqlite/generations.js");
const Games = require("../repositories/games.js");
const Imports = require("../repositories/imports.js");
const Layout = require("../compat/layout.js");
const { rowFiles, collectionsAside } = require("../compat/export.js");
const { place } = require("../kept-in-place.js");
const Unsettled = require("../unsettled.js");
const Elsewhere = require("../legacy/games-in-database.js");
const Aside = require("./aside.js");
const { known } = require("./to-database.js");

const remove = dir => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
const walk = (dir, rel = "") => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(e => { const r = rel ? rel + "/" + e.name : e.name; return e.isDirectory() ? walk(dir, r) : [r]; });

async function write(dataDir, lock, sqlite) {
  Elsewhere.note(dataDir); // a pending one names the database in use, which the next line may change
  await Generations.upgrade(lock, dataDir, sqlite); // made by an earlier version of the program
  const now = Generations.inspect(dataDir), stage = Elsewhere.at(dataDir, Elsewhere.STAGE), unfit = Layout.placer();
  if (now.state !== "ready") throw new StorageError("RECOVERY_NEEDED", now.reason);
  const storage = Direct.open(dataDir, now.generation, sqlite);
  try {
    const run = await Imports.create(storage).readRun(), dates = new Map();
    if (run?.state !== "verified") throw new StorageError("NOT_IMPORTED");
    await place(storage, dataDir); // nothing to do, but for a database that was made by hand and never played from
    const rows = new Map((await Games.create(storage).listGames()).map(g => [g.gameId, g]));
    Unsettled.settleAll(dataDir, id => (rows.has(id) ? JSON.parse(rows.get(id).record) : undefined), id => rows.get(id) ?? null); // what a stopped server had begun with a folder
    for await (const f of Imports.create(storage).listFiles(run.id)) dates.set(f.path, f.modifiedAt);
    remove(stage); fs.mkdirSync(stage, { recursive: true, mode: 0o700 });
    let n = 0;
    for await (const f of rowFiles(storage)) {
      const no = unfit(f.path), file = path.join(stage, ...f.path.split("/")), date = f.modifiedAt ?? dates.get(f.path) ?? null;
      if (no || path.relative(stage, file).split(path.sep).join("/") !== f.path) throw new StorageError("CONSTRAINT", "The path " + JSON.stringify(f.path) + " " + (no || "cannot be written here") + ".");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const fd = fs.openSync(file, "wx", Layout.modeOf(f.kind));
      try { fs.writeFileSync(fd, f.text); if (date !== null) fs.futimesSync(fd, new Date(), (date + 0.01) / 1000); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      if (Assets.measure(file).digest !== "sha256:" + crypto.createHash("sha256").update(f.text).digest("hex")) throw new StorageError("STORAGE_IO", f.path + " was not written as it is.");
      n++;
    }
    Unsettled.flushTree(stage);
    const own = Assets.create(dataDir), aside = await collectionsAside({ lock, sqlite, from: storage.db, games: [...rows.values()], stored: own, own, installation: now.installation });
    const generation = aside?.generation ?? Generations.create(lock, now.installation, sqlite);
    try { SafeWrite.replaceFile(Elsewhere.at(dataDir, Elsewhere.BACK), JSON.stringify({ about: "The games go back to files. Start the server to end it.", generation, from: now.generation, at: new Date().toISOString() }, null, 2) + "\n"); }
    catch (e) { if (!fs.existsSync(Elsewhere.at(dataDir, Elsewhere.BACK))) remove(path.dirname(Generations.databaseFile(dataDir, generation))); throw e; }
    return n;
  } finally { storage.close(); }
}
// Every step of it can be done again after a stop.
function put(dataDir, lock, sqlite) {
  const { generation } = JSON.parse(fs.readFileSync(Elsewhere.at(dataDir, Elsewhere.BACK), "utf8")), stage = Elsewhere.at(dataDir, Elsewhere.STAGE), folders = new Set();
  Aside.open(dataDir);
  for (const rel of fs.existsSync(stage) ? walk(stage) : []) {
    const to = path.join(dataDir, ...rel.split("/"));
    // what an older version left there since the last start is kept beside it
    if (fs.existsSync(to)) { const kept = Aside.free(Elsewhere.at(dataDir, Elsewhere.FOUND + "back/" + rel)); fs.mkdirSync(path.dirname(kept), { recursive: true, mode: 0o700 }); SafeWrite.move(to, kept); }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    SafeWrite.move(path.join(stage, ...rel.split("/")), to);
    folders.add(path.dirname(to));
  }
  for (const dir of [...folders, path.join(dataDir, "games"), dataDir]) if (fs.existsSync(dir)) SafeWrite.flushFolder(dir);
  if (Generations.inspect(dataDir).generation !== generation) Generations.activate(lock, dataDir, generation, sqlite);
  Elsewhere.unnote(dataDir); SafeWrite.flushFolder(lock.dir);
  fs.rmSync(Elsewhere.at(dataDir, Elsewhere.BACK), { force: true });
  remove(stage);
}

// Answers { files }. A failure before it was decided leaves the games in the database; after it, the next start goes on.
async function toFiles(dataDir, { at = () => {}, ...runtime } = {}) {
  let step = "runtime"; at(step);
  try {
    return await Generations.maintain(dataDir, runtime, async (lock, sqlite) => {
      let files = null;
      if (!fs.existsSync(Elsewhere.at(dataDir, Elsewhere.BACK))) { at(step = "write"); Generations.sweep(lock);
        // what was written so far takes the room that the server needs to play on from the database, on a full disk above all
        try { files = await write(dataDir, lock, sqlite); } catch (e) { if (!fs.existsSync(Elsewhere.at(dataDir, Elsewhere.BACK))) try { remove(Elsewhere.at(dataDir, Elsewhere.STAGE)); Generations.sweep(lock); } catch {} throw e; }
      }
      at(step = "put"); put(dataDir, lock, sqlite);
      return { files };
    });
  } catch (e) { throw Object.assign(known(e), { step }); }
}

module.exports = { toFiles };
