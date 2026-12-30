"use strict";
// Loaded before a test file by run.js (and by two files of storage/ for themselves). Every server that the test starts on a data folder of its own plays from the
// database (start.js), and the test goes on reading and writing files as it always did:
//   - state.json, game.json, a room setup, map names, a saved hero: read from the database, as committed at that moment
//   - one of them written while no server runs: the folder becomes files again first, and the next start imports them
//   - one of them written under a running server: an error that says so, because it would mean nothing
//   - one of them taken away under a running server: tests do it to see it written again. It is there again after the time that the
//     ordinary save waits, because what such a test does next relies on that time having passed
//   - everything else (pictures, backups, campaigns, sign-in records) stays a file, and is one here too
const fs = require("node:fs");
const path = require("node:path");
const childProcess = require("node:child_process");
const Folder = require("./folder.js");

const real = Folder.real, folders = new Map(); // the data folders a server was started on, with that server's process
const goneUntil = new Map(), SAVE_MS = 350; // full path: until when; the quiet that save() in server.js waits for, and a little
const START = path.join(__dirname, "start.js");

// ---------- starting servers ----------
const spawn = childProcess.spawn;
childProcess.spawn = function (command, args, options, ...rest) {
  const at = command === process.execPath && Array.isArray(args) ? args.findIndex(a => path.basename(String(a)) === "server.js") : -1, env = options?.env;
  if (at < 0 || !env?.DATA_DIR || env.EXPERIMENTAL_DATABASE !== undefined) return spawn.call(this, command, args, options, ...rest);
  const child = spawn.call(this, command, [...args.slice(0, at), START, ...args.slice(at)], options, ...rest);
  const data = path.resolve(env.DATA_DIR);
  folders.set(data, child);
  if (process.env.ON_DATABASE_STARTS) real.appendFileSync(process.env.ON_DATABASE_STARTS, "x");
  let said = ""; // (some tests end by removing the folder and then the server: what it says about that is no fault)
  for (const out of [child.stdout, child.stderr]) out?.on("data", b => { said += b; for (const line of said.split("\n").slice(0, -1)) if (TROUBLE.test(line) && folders.get(data) === child) wrong(line); said = said.slice(said.lastIndexOf("\n") + 1).slice(-5000); });
  child.once("exit", () => { try { for (const why of Folder.faults(data, process.env.ON_DATABASE_TABLES === "1")) wrong(why); } catch (e) { wrong("The database of a stopped server could not be looked at: " + e.message); } });
  return child;
};
// What no server of an ordinary test may say, and no stopped one may leave. run.js counts each as a failure of the file.
const TROUBLE = /^(A turn failed|The end of a turn failed|The game could not be written down|THE CHANGE WAS NOT SAVED|IT IS NOT KNOWN WHETHER|THE LAST SAVED GAME COULD NOT|After a change was saved or given up|An answer could not be|A refusal could not be sent|The tables of game|Game \S+ (is kept as one whole text(?!.*another spacing)|could not be read back))/;
const wrong = why => { if (process.env.ON_DATABASE_FAULTS) real.appendFileSync(process.env.ON_DATABASE_FAULTS, JSON.stringify(why.slice(0, 1000)) + "\n"); };

// ---------- the test's own look at the files ----------
const running = child => !!child.pid && child.exitCode === null && child.signalCode === null;
// The data folder that p lies in, when its games are in a database: { data, rel, child }, or null.
function placeOf(p) {
  if (!folders.size || typeof p !== "string") return null;
  const full = path.resolve(p);
  for (const [data, child] of folders) {
    const rel = path.relative(data, full);
    if (rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel)) continue;
    return Folder.databaseOf(data) && !/^db([\\/]|$)/.test(rel) ? { data, rel, child } : null;
  }
  return null;
}
// Data folders with their games in a database that lie somewhere below p
const under = p => (typeof p === "string" ? [...folders.keys()].filter(d => d.startsWith(path.resolve(p) + path.sep) && Folder.databaseOf(d)) : []);
const row = at => (Date.now() < goneUntil.get(path.join(at.data, at.rel)) ? null : Folder.read(at.data, at.rel));
const missing = (call, p) => Object.assign(new Error("ENOENT: no such file or directory, " + call + " '" + p + "'"), { code: "ENOENT", errno: -2, syscall: call, path: p });
const looked = (name, fn) => { fs[name] = (p, ...rest) => { const at = placeOf(p); return at ? fn(at, p, ...rest) : real[name](p, ...rest); }; };
const below = at => { const from = at.rel ? at.rel.split(path.sep).join("/") + "/" : ""; return Folder.names(at.data).filter(n => n.startsWith(from)).map(n => n.slice(from.length)); };

// A folder that would be there for such files alone; the one for room setups is made at each start.
const isFolder = at => /(^|[\\/])map-configs$/.test(at.rel) || below(at).length > 0;

looked("readFileSync", (at, p, options) => {
  if (!Folder.isRow(at.rel)) return real.readFileSync(p, options);
  const f = row(at), encoding = typeof options === "string" ? options : options?.encoding;
  if (!f) throw missing("open", p);
  return encoding ? Buffer.from(f.text).toString(encoding) : Buffer.from(f.text);
});
looked("existsSync", (at, p) => (Folder.isRow(at.rel) ? !!row(at) : real.existsSync(p) || isFolder(at)));
for (const name of ["statSync", "lstatSync"]) looked(name, (at, p, options) => {
  if (!Folder.isRow(at.rel)) return !real.existsSync(p) && isFolder(at) ? real.statSync(at.data) : real[name](p, options);
  const f = row(at);
  if (!f) { if (options?.throwIfNoEntry === false) return undefined; throw missing("stat", p); }
  const s = real.statSync(Folder.databaseOf(at.data)), date = new Date(f.at ?? s.mtimeMs);
  return Object.assign(s, { size: Buffer.byteLength(f.text), mtimeMs: +date, mtime: date });
});
looked("readdirSync", (at, p, options) => {
  const list = below(at), all = options?.recursive === true, typed = options?.withFileTypes === true;
  let own = []; try { own = real.readdirSync(p, options); } catch (e) { if (e.code !== "ENOENT" || !isFolder(at)) throw e; }
  const nameOf = e => (typed ? path.relative(path.resolve(p), path.join(e.parentPath, e.name)) : String(e)), out = own.filter(e => at.rel || !/^db([\\/]|$)/.test(nameOf(e))), had = new Set(out.map(nameOf));
  for (const file of list) {
    const parts = file.split("/");
    for (let n = 1; n <= (all ? parts.length : 1); n++) {
      const name = parts.slice(0, n).join(path.sep), folder = n < parts.length;
      if (had.has(name)) continue;
      had.add(name);
      out.push(typed ? { name: parts[n - 1], parentPath: path.dirname(path.join(path.resolve(p), name)), isFile: () => !folder, isDirectory: () => folder, isSymbolicLink: () => false } : name);
    }
  }
  return typed ? out : out.sort();
});

const listed = fs.readdirSync;
fs.readdirSync = (p, options, ...rest) => { // all that is below a folder with data folders in it
  if (options?.recursive !== true || !under(p).length) return listed(p, options, ...rest);
  const from = path.resolve(p), typed = options.withFileTypes === true, nameOf = e => (typed ? path.join(e.parentPath, e.name) : path.join(from, String(e)));
  return [...real.readdirSync(p, options).filter(e => !under(p).some(d => nameOf(e).startsWith(d + path.sep))), ...under(p).flatMap(d => listed(d, options).map(e => (typed ? e : path.join(path.relative(from, d), e))))];
};

// ---------- the test's own changes ----------
// Before p is changed (or, with its folder, copied away). Answers false when there is nothing to do.
function before(p, name, content) {
  const at = placeOf(p);
  if (!at) { // a folder with whole data folders in it
    for (const data of under(p)) if (/^rm/.test(name)) folders.delete(data); else toFiles(data);
    return true;
  }
  const kept = Folder.isRow(at.rel);
  if (!kept && !(/^(rm|rmdir|rename|cp)Sync$/.test(name) && below(at).length)) return true;
  if (!running(at.child)) { if (!at.rel && /^rm/.test(name)) folders.delete(at.data); else toFiles(at.data); return true; }
  if (kept && /^(rm|unlink)Sync$/.test(name)) { goneUntil.set(path.join(at.data, at.rel), Date.now() + SAVE_MS); return false; }
  if (/map-names\.json$/.test(at.rel) && content === "{}" && !Folder.read(at.data, at.rel)) return false; // no names, and it has none
  throw new Error("ON THE DATABASE: " + JSON.stringify(at.rel) + " is not a file, so " + name + " under a running server does nothing.");
}
function toFiles(data) { if (running(folders.get(data))) throw new Error("ON THE DATABASE: the whole folder of a running server cannot be copied as files."); Folder.intoFilesNow(data); }
for (const [name, count] of Object.entries({ writeFileSync: 1, appendFileSync: 1, truncateSync: 1, utimesSync: 1, chmodSync: 1, unlinkSync: 1, rmSync: 1, rmdirSync: 1, renameSync: 2, cpSync: 2 }))
  fs[name] = (...args) => { if (args.slice(0, count).every(p => before(p, name, args[1]))) return real[name](...args); };
fs.copyFileSync = (from, to, ...rest) => {
  const at = placeOf(from);
  if (at && Folder.isRow(at.rel)) return fs.writeFileSync(to, fs.readFileSync(from));
  if (before(to, "copyFileSync")) return real.copyFileSync(from, to, ...rest);
};
