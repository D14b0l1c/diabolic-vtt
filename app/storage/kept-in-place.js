"use strict";
// Pictures, campaigns, backups and the sign-in records stay files, and the server reads them where they always stood in the data
// folder. An import kept them under their digests (sqlite/assets.js); the first start puts a copy of each in its place, once. From then
// on the folder has them, and the server adds and removes files there as ever. The stored ones stay what the import took over.
// A server that moves its games by itself does it in the same folder: there the files stay where they are and are not stored at all.
const fs = require("node:fs");
const path = require("node:path");
const SafeWrite = require("../engine/safe-write.js");
const { StorageError } = require("./contract.js");
const Files = require("./repositories/files.js");
const Assets = require("./sqlite/assets.js");
const Layout = require("./compat/layout.js");

const JOB = "place-files";
const state = async storage => (await storage.call("job.list", { limit: 100 })).find(j => j.id === JOB)?.state ?? "none";
const inPlace = async storage => await state(storage) === "done";

// Answers how many files were put in place now. It can be stopped at any moment and goes on at the next start.
async function place(storage, dataDir) {
  const was = await state(storage);
  if (was === "done") return 0;
  if (was === "none") {
    // empty folders do no harm: a new volume in a container has some
    const holds = at => { const e = fs.lstatSync(at); return !e.isDirectory() || fs.readdirSync(at).some(n => holds(path.join(at, n))); };
    const other = fs.readdirSync(dataDir).filter(n => n !== "db" && n !== "lost+found" && holds(path.join(dataDir, n)));
    if (other.length) throw new StorageError("PRIOR_DATA", "Before its first start the folder of the database holds nothing else, and there is: " + other.slice(0, 5).join(", ") + ".");
    await storage.call("job.start", { id: JOB, job: JOB });
  }
  const files = [], assets = Assets.create(dataDir), folders = new Set();
  for await (const f of Files.create(storage).listFiles()) files.push(f);
  let need = 20e6; for (const f of files) need += f.bytes;
  try { const s = fs.statfsSync(dataDir), free = s.bavail * s.bsize; if (free < need) throw new StorageError("STORAGE_FULL", "Putting the files in their places takes about " + Math.ceil(need / 1e6) + " MB and there are " + Math.floor(free / 1e6) + " MB."); }
  catch (e) { if (e instanceof StorageError) throw e; } // not every system says
  const unfit = Layout.placer();
  for (const f of files) { const no = unfit(f.path); if (no) throw new StorageError("CONSTRAINT", "The path " + JSON.stringify(f.path) + " " + no + "."); }
  for (const f of files) {
    const file = path.join(dataDir, ...f.path.split("/")), tmp = file + ".placing.tmp";
    if (path.relative(dataDir, file).split(path.sep).join("/") !== f.path || f.path.split("/")[0] === "db") throw new StorageError("CONSTRAINT", "The path " + JSON.stringify(f.path) + " cannot be written here.");
    if (fs.existsSync(file)) continue; // from a start that was stopped: a file has its name only when it is whole
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, "", { mode: Layout.modeOf(f.kind) });
    if (f.digest) {
      fs.copyFileSync(assets.pathOf(f.digest), tmp);
      if (Assets.measure(tmp).digest !== f.digest) throw new StorageError("DATABASE_DAMAGED", "The stored file of " + JSON.stringify(f.path) + " is changed.");
    }
    const fd = fs.openSync(tmp, "r+"); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.utimesSync(tmp, new Date(), (f.modifiedAt + 0.01) / 1000); // the list of backups goes by it
    SafeWrite.move(tmp, file);
    folders.add(path.dirname(file));
  }
  for (const dir of folders) SafeWrite.flushFolder(dir);
  await storage.call("job.finish", { id: JOB, outcome: "done" });
  return files.length;
}

// For a database that was made in the very folder of its files: they never left their places, and there is nothing to put there.
async function standing(storage) { await storage.call("job.start", { id: JOB, job: JOB }); await storage.call("job.finish", { id: JOB, outcome: "done" }); }

module.exports = { place, inPlace, standing };
