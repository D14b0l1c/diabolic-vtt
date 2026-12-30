// Backs up a whole installation (every game, the saved heroes, the campaign library, the sign-in records and the database) and
// puts it back. docs/backup-and-restore.md has the commands for Docker, in plain words.
//
//   node tools/installation_backup.js backup --data <data folder> --to <folder for the sets> [--keep <number>]
//       makes a new set in that folder and checks it. --keep removes this command's own older complete sets of the same data
//       folder, so that only the newest <number> stay
//   node tools/installation_backup.js verify --set <set>
//       compares every file with the set's list, checks the database, reads every saved game, also those that live in the database. Changes nothing
//   node tools/installation_backup.js drill --set <set>
//       restores into a temporary folder, starts the server on it (playing from the database if the games live there), opens every
//       game, and removes it all again
//   node tools/installation_backup.js restore --set <set> --to <new or empty folder>
//
// The command is tools/installation_backup.js, or in the container's image, which has no tools folder, this file: node storage/installation-backup.js.
// The server uses backup() too, before it moves its games into the database by itself (switch/to-database.js).
//
// No folder is guessed. Exits 0 when it is done, 1 when not, 2 on bad usage. Node built-ins only.
//
// A set is a folder: data/, which is the data folder again, and manifest.json, which lists every file with its size and SHA-256.
// The list is written last, so a set without one was never finished.
//
// The server may run meanwhile. All files of a set are as they were at one same moment (snapshot() below says how that is known),
// which is what a power cut at that moment would have left: what the server had not saved yet, about a second, is not in it.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const http = require("node:http");
const { spawn } = require("node:child_process");
const SafeWrite = require("../engine/safe-write.js");
const GameState = require("./legacy/game-state.js");
const Generations = require("./sqlite/generations.js");
const Connection = require("./sqlite/connection.js");
const { probe } = require("./sqlite/probe.js");
const Direct = require("./sqlite/direct.js");
const Assets = require("./sqlite/assets.js");
const Repositories = { games: require("./repositories/games.js"), files: require("./repositories/files.js") };
const Layout = require("./compat/layout.js");
const { inPlace } = require("./kept-in-place.js");
const { NOTE, noted, SWITCH, SETS, LAST_TRY, BARRIER } = require("./legacy/games-in-database.js"); // in a set that has it, the games are in its database
const { SEMVER } = require("../version.js");

const FORMAT = 1, MADE_BY = "Diabolic VTT installation backup", MANIFEST = "manifest.json", DATA = "data", STAGE = ".restoring";
const SET = /^diabolic-vtt-backup-\d{8}T\d{6}Z(-\d+)?$/;
const SETTLE_MS = 50, ROUNDS = 20, START_MS = 60000, ANSWER_MS = 120000;
const SERVER = path.join(__dirname, "..", "server.js");

class Refusal extends Error {}
const refuse = message => { throw new Refusal(message); };
const wait = ms => new Promise(done => setTimeout(done, ms));
// A name from a disk, for a person to read: it may hold line breaks or codes that a terminal obeys.
const shown = name => JSON.stringify(name).slice(1, -1).replace(/[\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, "?").replace(/\\(["\\])/g, "$1");
const few = (list, n = 10) => list.slice(0, n).map(shown).join(", ") + (list.length > n ? ` and ${list.length - n} more` : "");
const count = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const size = n => (n >= 1e9 ? (n / 1e9).toFixed(1) + " GB" : n >= 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1e3)) + " kB");
const seconds = since => ((Date.now() - since) / 1000).toFixed(1) + " s";
const at = (root, rel) => path.join(root, ...rel.split("/"));

// ---------- what a data folder holds ----------
// Left out: what a stopped write, upload, import or delete leaves, which the program never reads again, by the names the program
// itself gives, and what belongs to a running database. "<campaign>.old-..." is not among them: the library puts it back.
const TEMPORARY = [/\.tmp$/, /^\.new-g-[a-z0-9]{10}$/, /^\.deleted-g-[a-z0-9]{10}-[0-9a-f]{8}$/, /.\.(new|save|copy|deleted)-[0-9a-f]{8}$/,
  /^\.(import-check|campaign-copy)-[0-9a-f]{12}$/, /^\.export-[0-9a-f]{12}\.zip$/, /^\.map-(upload|delete)-[A-Za-z0-9]{6}$/];
const OF_RUNNING_DATABASE = /^db\/(lock\.sqlite|owner\.json|\.sqlite-probe-[^/]+|generations\/\.staging-[^/]+)$/;
// Beside a database that the server made by itself: the backup of before, which is a set of its own, and its note about the last try.
const OF_THE_SWITCH = [SETS, LAST_TRY];
const leftOut = rel => OF_THE_SWITCH.includes(rel) || TEMPORARY.some(re => re.test(path.posix.basename(rel))) || OF_RUNNING_DATABASE.test(rel);
// The file of a database, or one that belongs to it while it is open: copied by SQLite and never read here.
const databaseOf = rel => { const m = /^db\/generations\/([^/]+)\/diabolic\.sqlite(-wal|-shm|-journal)?$/.exec(rel); return m && Generations.ID.test(m[1]) ? { id: m[1], main: !m[2] } : null; };

// The kinds of docs/engineering/storage-inventory.md, by place. What is in no such place is copied too, and reported.
const KINDS = [
  ["sign-in", /^auth\.json$/], ["active-game", /^games\/active\.json$/], ["game-record", /^games\/[^/]+\/game\.json$/],
  ["library-campaign", /^campaigns\/(custom|prebuilt)\//], ["saved-hero", /^saved-heroes\//], ["database", /^db\//], ["workshop-import", /^workshop-imports\//], ["map-drawing", /^atlas\//], ["workshop-creators", /^workshop-creators\//],
  ["before-database", new RegExp("^(" + SWITCH + "/|" + BARRIER + "$)")], ["temporary", /^games\/\.unsettled-/], ["pinned-campaign", /^games\/[^/]+\/campaign\//],
  ...[["live-state", "state\\.json$"], ["map-names", "map-names\\.json$"], ["map-release", "map-releases\\.json$"], ["region-map", "map-atlas\\.json$"], ["room-setup", "map-configs/"], ["token-picture", "uploads/"], ["map-picture", "map-uploads/"], ["backup-part", "backups/[^/]+/[^/]+\\.json$"], ["backup", "backups/"], ["unfinished-restore", "restore-unfinished\\.json$"], ["unfinished-map-update", "map-update-unfinished\\.json$"],
    ["reset-copy", "state-before-reset-[^/]*\\.json$"], ["unread-state", "state\\.corrupt-[^/]*\\.json$"]].map(([kind, place]) => [kind, new RegExp("^(games/[^/]+/)?" + place)]),
];
const kindOf = rel => (KINDS.find(([, place]) => place.test(rel)) || ["unknown"])[0];
const gameOf = rel => { const m = /^(?:games\/([^/]+)\/)?state\.json$/.exec(rel); return m && (m[1] || "main"); };

// Pictures and sounds are only ever added and removed by the program, under a new name each, and never written again. So a backup on the
// same disk may give such a file a second name instead of a second copy (link below): a name that goes takes nothing from the other one.
const NEVER_WRITTEN_AGAIN = [/^(games\/[^/]+\/)?(uploads|map-uploads)\/[^/]+$/, /^saved-heroes\/pictures\/[^/]+$/, /^db\/assets\/sha256\//, /^(games\/[^/]+\/campaign|campaigns\/(custom|prebuilt))\/.+\.(png|jpe?g|webp|gif|avif|mp3|ogg|wav|m4a|mp4|webm|pdf|woff2?)$/i];
const linkable = rel => NEVER_WRITTEN_AGAIN.some(re => re.test(rel));
const LINK_TRY = ".link-try-";
// Whether files of this folder can have a second name in that one: tried with one file, as only the disk can say.
function linksWork(from, to) {
  const name = path.join(from, LINK_TRY + crypto.randomBytes(4).toString("hex") + ".tmp"), second = path.join(to, path.basename(name));
  try { fs.writeFileSync(name, "1", { flag: "wx" }); fs.linkSync(name, second); return fs.statSync(second).nlink > 1; } catch { return false; }
  finally { for (const f of [second, name]) try { fs.unlinkSync(f); } catch {} }
}

// Everything in a folder, without following or opening anything: { files: rel -> { key, bytes }, folders: the empty ones,
// databases: ids, leftOut }. key is another one after any change of the file. whole: nothing is left out or set apart.
// link: the key of a file that may get a second name leaves out the date of its last change of any kind, as the new name is one.
function look(root, { whole = false, link = false } = {}) {
  const out = { files: new Map(), folders: [], databases: [], leftOut: [] };
  const walk = rel => {
    let names;
    try { names = fs.readdirSync(rel ? at(root, rel) : root, { encoding: "buffer" }); }
    catch (e) { if (e.code === "ENOENT" && rel) return; throw e; } // gone since it was seen: the next look tells
    if (!names.length && rel) out.folders.push(rel);
    for (const raw of names.sort(Buffer.compare)) {
      const name = raw.toString("utf8"), r = rel ? rel + "/" + name : name;
      if (!Buffer.from(name, "utf8").equals(raw)) refuse(`The name of ${shown(r)} is not readable text (UTF-8), so it cannot be kept in the list. Rename it, then try again.`);
      const s = fs.lstatSync(at(root, r), { bigint: true, throwIfNoEntry: false });
      if (!s) continue;
      if (!whole && leftOut(r)) { out.leftOut.push(r); continue; }
      if (s.isDirectory()) { walk(r); continue; }
      if (s.isSymbolicLink()) refuse(`${shown(r)} is a link to another place. A link is never followed, and leaving it out would leave a hole: put the real file or folder there, then try again.`);
      if (!s.isFile()) refuse(`${shown(r)} is not an ordinary file or folder.`);
      const db = whole ? null : databaseOf(r);
      if (db) { if (db.main) out.databases.push({ id: db.id, bytes: Number(s.size) }); continue; }
      out.files.set(r, { key: link && linkable(r) ? linkKey(s) : s.size + ":" + s.mtimeNs + ":" + s.ctimeNs, bytes: Number(s.size) });
    }
  };
  walk("");
  return out;
}
const linkKey = s => s.size + ":" + s.mtimeNs + ":" + s.ino;
const sameLook = (a, b) => a.files.size === b.files.size && [...a.files].every(([rel, f]) => b.files.get(rel)?.key === f.key) &&
  a.databases.map(d => d.id).join() === b.databases.map(d => d.id).join() && a.folders.join("\n") === b.folders.join("\n");

// ---------- files ----------
const NO_FLUSH = ["EINVAL", "ENOSYS", "ENOTSUP", "EOPNOTSUPP"];
function writing(fn, what) {
  try { return fn(); } catch (e) {
    if (["ENOSPC", "EDQUOT"].includes(e.code)) refuse(`There is no room left for ${shown(what)}.`);
    if (["EACCES", "EPERM", "EROFS"].includes(e.code)) refuse(`${shown(what)} cannot be written there (${e.code}). Is the folder writable for the account that runs this command?`);
    if (["EEXIST", "EINVAL", "ENAMETOOLONG", "ENOENT"].includes(e.code)) refuse(`That disk cannot hold the file name ${shown(what)} (${e.code}): too long, not allowed there, or the same as another but for capitals. Use a disk of another kind or a shorter path.`);
    throw e;
  }
}
// Reads a file to its end: { bytes, sha256, key, date }, key being null when it changed meanwhile. sink is given each piece.
function read(file, sink) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const keyOf = s => s.size + ":" + s.mtimeNs + ":" + s.ctimeNs, stat = fs.fstatSync(fd, { bigint: true }), before = keyOf(stat);
    const hash = crypto.createHash("sha256"), piece = Buffer.allocUnsafe(1 << 20);
    let bytes = 0;
    for (let n; (n = fs.readSync(fd, piece, 0, piece.length, null)); bytes += n) { const part = piece.subarray(0, n); hash.update(part); sink?.(part); }
    return { bytes, sha256: hash.digest("hex"), key: keyOf(fs.fstatSync(fd, { bigint: true })) === before ? before : null, date: Math.round(Number(stat.mtimeNs) / 1e6) };
  } finally { fs.closeSync(fd); }
}
// Copies one file with its date to a new one that only the owner may read, flushed to the disk. A failure to read is thrown as it is.
function copy(from, to, what) {
  let fd;
  try {
    const r = read(from, part => {
      fd ??= open(to, what);
      writing(() => { for (let done = 0; done < part.length;) done += fs.writeSync(fd, part, done); }, what);
    });
    fd ??= open(to, what); // an empty file
    // the DM's list of earlier moments of a game goes by the date; a little more, or a disk rounds it down. Some disks keep none
    try { fs.futimesSync(fd, new Date(), (r.date + 0.01) / 1000); } catch {}
    writing(() => flush(fd), what);
    return r;
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}
// The same with a second name for the file, where the disk can; else a copy.
function secondName(from, to, what) {
  const r = read(from), now = () => linkKey(fs.lstatSync(from, { bigint: true })), before = now();
  writing(() => fs.mkdirSync(path.dirname(to), { recursive: true, mode: 0o700 }), what);
  try { fs.linkSync(from, to); } catch (e) { if (["ENOENT", "ENOSPC", "EDQUOT"].includes(e.code)) throw e; Object.assign(r, copy(from, to, what)); }
  return { ...r, key: r.key === null || now() !== before ? null : before };
}
function open(to, what) { return writing(() => { fs.mkdirSync(path.dirname(to), { recursive: true, mode: 0o700 }); return fs.openSync(to, "wx", 0o600); }, what); }
function flush(fd) { try { fs.fsyncSync(fd); } catch (e) { if (!NO_FLUSH.includes(e.code)) throw e; } }
function flushFolders(root) {
  for (const e of fs.readdirSync(root, { withFileTypes: true })) if (e.isDirectory()) flushFolders(path.join(root, e.name));
  SafeWrite.flushFolder(root);
}
// Removes a copy, and the folders that are empty without it.
function drop(root, rel) {
  fs.rmSync(at(root, rel), { force: true });
  for (let d = path.posix.dirname(rel); d !== "."; d = path.posix.dirname(d)) try { fs.rmdirSync(at(root, d)); } catch { return; }
}
const discard = dir => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });

// The path with its links followed, also when the last parts of it are not there yet.
function realPath(p) { try { return fs.realpathSync.native(p); } catch { return path.dirname(p) === p ? p : path.join(realPath(path.dirname(p)), path.basename(p)); } }
const inside = (dir, parent) => { const r = path.relative(parent, dir); return r === "" || (r !== ".." && !r.startsWith(".." + path.sep) && !path.isAbsolute(r)); };
function folder(p, what) {
  let s;
  try { s = fs.statSync(p); } catch (e) { refuse(e.code === "ENOENT" ? `There is no folder ${p} (${what}).` : `${p} cannot be read (${e.code}).`); }
  if (!s.isDirectory()) refuse(`${p} is not a folder (${what}).`);
  return fs.realpathSync.native(p);
}
function room(dir, bytes) {
  let s;
  try { s = fs.statfsSync(dir); } catch { return; }
  const free = Number(s.bavail) * Number(s.bsize);
  if (Number(s.blocks) > 0 && free < bytes) refuse(`There is not enough room in ${dir}: about ${size(bytes)} are needed and ${size(free)} are free.`);
}
async function sqliteFor(databases) {
  if (!databases) return null; // an installation with no database needs no SQLite, and works on an older Node.js
  const runtime = await probe();
  if (!runtime.ok) refuse(runtime.code === "RUNTIME_UNSUPPORTED" ? "There is a database, and this Node.js cannot open it. " + runtime.reason : runtime.reason);
  return Connection.loadSqlite();
}

// ---------- backup ----------
// Copies a data folder that may be in use, as it was at one moment. A file whose size and times are the same before and after is
// the same file. So the folder is looked at, copied and looked at again, and only what changed meanwhile is copied again, until
// nothing changes from one look to the next: then all copies are right for one same moment. The short wait after a look is for
// disks whose clock ticks slowly: without it a change right after a look could carry the same time. The databases are copied when
// the files have come to rest, each as it was at one moment, and the files must not change during that either.
async function snapshot(data, to, link) {
  const copied = new Map(), changed = new Set();
  let seen = look(data, { link });
  const sqlite = await sqliteFor(seen.databases.length);
  for (let round = 0; round < ROUNDS; round++) {
    await wait(SETTLE_MS);
    changed.clear();
    for (const [rel, c] of copied) if (seen.files.get(rel)?.key !== c.key) { drop(to, rel); copied.delete(rel); }
    for (const [rel, f] of seen.files) {
      if (copied.has(rel)) continue;
      let c = null;
      try { c = (link && linkable(rel) ? secondName : copy)(at(data, rel), at(to, rel), rel); }
      catch (e) {
        if (e instanceof Refusal) throw e;
        // Windows gives out no file that is being written or deleted at this moment: it is tried again with what changed
        const busy = process.platform === "win32" && ["EBUSY", "EPERM", "EACCES"].includes(e.code) && round < ROUNDS / 2;
        if (!busy && !["ENOENT", "ENOTDIR", "ELOOP", "EISDIR"].includes(e.code)) refuse(`${shown(rel)} cannot be read (${e.code}). Run this command as the account that runs the server.`);
      }
      if (c && c.key === f.key) copied.set(rel, c); else { drop(to, rel); changed.add(rel); }
    }
    let now = look(data, { link });
    if (!changed.size && sameLook(seen, now)) {
      if (now.databases.length && !sqlite) refuse("A database was made during the backup. Run it again.");
      for (const { id } of now.databases) {
        const file = Generations.databaseFile(to, id);
        fs.closeSync(open(file, "db/generations/" + id)); // made here, so that only the owner can read it
        await Generations.copyTo(data, id, file, sqlite);
        const { bytes, sha256 } = read(file), fd = fs.openSync(file, "r+");
        try { flush(fd); } finally { fs.closeSync(fd); }
        copied.set("db/generations/" + id + "/diabolic.sqlite", { bytes, sha256, key: "database" });
      }
      const after = now.databases.length ? look(data, { link }) : now;
      if (sameLook(now, after)) return { copied, folders: now.folders, leftOut: now.leftOut };
      for (const { id } of now.databases) { const rel = "db/generations/" + id + "/diabolic.sqlite"; drop(to, rel); copied.delete(rel); }
      now = after;
    }
    for (const [rel, f] of now.files) if (seen.files.get(rel)?.key !== f.key) changed.add(rel);
    for (const rel of seen.files.keys()) if (!now.files.has(rel)) changed.add(rel);
    seen = now;
  }
  refuse(`The data folder did not stay the same long enough for a copy, in ${ROUNDS} tries. Still changing: ${few([...changed], 5) || "its folders"}. Stop the server, or wait until nobody plays, then try again.`);
}

const sumOf = body => crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex");
// The image of a server says which version it is; without it, it is this checkout's.
const version = () => (SEMVER.test(process.env.APP_VERSION || "") ? process.env.APP_VERSION : require("../package.json").version);

// link: files that are never written again get a second name in the set instead of a copy, where the disk can. within: the folder for the
// sets may be the one in the data folder that no set takes along (SETS).
async function backup({ data, to, keep, link = false, within = false }, say = console.log) {
  const began = Date.now(), from = folder(data, "the data folder"), target = folder(to, "where the set goes; make it first");
  if (inside(target, from) && !(within && path.relative(from, target).split(path.sep).join("/") === SETS)) refuse(`${to} is in the data folder. A backup belongs somewhere else, best on another disk.`);
  const first = look(from), bytes = [...first.files].reduce((n, [rel, f]) => n + (link && linkable(rel) ? 0 : f.bytes), 0) + first.databases.reduce((n, d) => n + d.bytes, 0);
  if (!first.files.size) refuse(`${data} holds nothing to back up. Is it the right folder?`);
  const place = Generations.inspect(from);
  if (place.state === "recovery") refuse(`The database needs recovery first. ${place.reason} Stop the server and copy the whole data folder by hand before anything else is tried.`);
  room(target, bytes);
  const stamp = new Date().toISOString(), base = "diabolic-vtt-backup-" + stamp.replace(/[-:]/g, "").replace(/\.\d+/, "");
  const old = sets(target);
  let name = base;
  for (let i = 2; ; i++) {
    try { fs.mkdirSync(path.join(target, name), { mode: 0o700 }); break; }
    catch (e) { if (e.code !== "EEXIST") refuse(`Nothing can be written in ${to} (${e.code}).`); name = base + "-" + i; }
  }
  const set = path.join(target, name);
  try {
    fs.mkdirSync(path.join(set, DATA), { mode: 0o700 });
    const { copied, folders, leftOut: left } = await snapshot(from, path.join(set, DATA), link);
    for (const rel of folders) writing(() => fs.mkdirSync(at(path.join(set, DATA), rel), { recursive: true, mode: 0o700 }), rel);
    const files = [...copied].map(([rel, c]) => ({ path: rel, bytes: c.bytes, sha256: c.sha256, kind: kindOf(rel) })).sort((a, b) => (a.path < b.path ? -1 : 1));
    const body = { format: FORMAT, madeBy: MADE_BY, name, createdAt: stamp, application: version(), source: from,
      private: "Holds the players' data and the sign-in records. Do not pass it on.", files, emptyFolders: folders, leftOut: left, unreadableGames: [] };
    const checked = await check(set, body);
    if (checked.problems.length) refuse("The set is not as it should be: " + checked.problems.slice(0, 5).join(" "));
    body.unreadableGames = checked.unreadable;
    flushFolders(path.join(set, DATA));
    writing(() => SafeWrite.replaceFile(path.join(set, MANIFEST), JSON.stringify({ ...body, sha256: sumOf(body) }, null, 1) + "\n", { flag: "wx", mode: 0o600, retries: 20 }), MANIFEST);
    SafeWrite.flushFolder(target);

    const total = files.reduce((n, f) => n + f.bytes, 0), unknown = files.filter(f => f.kind === "unknown").map(f => f.path);
    say(`DONE  ${path.join(to, name)}`);
    say(`      ${count(files.length, "file")}, ${size(total)}, ${count(checked.games.size, "saved game")}, ${databaseWords(checked)}; made and checked in ${seconds(began)}`);
    const own = left.filter(rel => OF_THE_SWITCH.includes(rel)), passing = left.filter(rel => !own.includes(rel));
    if (passing.length) say(`      left out, only temporary: ${few(passing)}`);
    if (own.length) say(`      left out, the server's own backup of before the database and its note: ${few(own)}`);
    if (unknown.length) say(`NOTE  ${count(unknown.length, "file")} of a kind this version does not know, copied all the same: ${few(unknown)}`);
    for (const id of checked.unreadable) say(`WARNING  The saved game "${shown(id)}" was already damaged in the data folder. It is in the set as it is.`);
    say("PRIVATE  The set holds the players' data and the sign-in records. Keep it where only you can read it, and do not pass it on.");
    if (process.platform === "win32" || fs.statSync(path.join(set, MANIFEST)).mode & 0o077) say("NOTE  This disk does not let the command close the files to other accounts: do that yourself for the folder.");
    if (fs.statSync(set).dev === fs.statSync(from).dev) say("NOTE  The set is on the same disk as the games. If that disk fails both are lost: copy the set to another one.");
    const unfinished = old.filter(s => !s.manifest).map(s => s.name);
    if (unfinished.length) say(`NOTE  Never finished, and of no use unless another backup is running now: ${few(unfinished)}. You can delete ${unfinished.length === 1 ? "it" : "them"}.`);
  } catch (e) {
    try { discard(set); } catch (x) { say(`NOTE  The unfinished set ${set} could not be removed (${x.code}). Delete it.`); }
    throw e;
  }
  if (keep) {
    const mine = sets(target).filter(s => s.manifest?.source === from && s.name !== name).sort((a, b) => (a.manifest.createdAt < b.manifest.createdAt ? 1 : -1));
    for (const s of mine.slice(keep - 1)) {
      try { fs.unlinkSync(path.join(target, s.name, MANIFEST)); discard(path.join(target, s.name)); } // the list first: half a set must not look like one
      catch (e) { say(`WARNING  The older set ${s.name} could not be removed (${e.code}). Delete it yourself.`); continue; }
      say(`      removed the older set ${s.name}`);
    }
  }
  return set;
}
// This command's own sets in a folder: [{ name, manifest }], manifest null for one that is not complete or not to be read.
function sets(target) {
  return fs.readdirSync(target, { withFileTypes: true }).filter(e => e.isDirectory() && SET.test(e.name)).map(e => {
    try { const m = manifestOf(path.join(target, e.name)); return { name: e.name, manifest: m.name === e.name ? m : null }; } catch { return { name: e.name, manifest: fs.existsSync(path.join(target, e.name, MANIFEST)) ? {} : null }; }
  });
}

// ---------- verify ----------
// Why a path in a list may not be used on this system, or "".
function pathProblem(rel, platform = process.platform) {
  if (typeof rel !== "string" || !rel || rel.includes("\0") || rel.split("/").some(p => !p || p === "." || p === "..")) return "leads out of the folder";
  return Layout.placer(platform)(rel);
}
function manifestOf(set) {
  let raw;
  try { raw = fs.readFileSync(path.join(set, MANIFEST), "utf8"); }
  catch (e) { refuse(e.code === "ENOENT" ? `${set} has no ${MANIFEST}: it is not a backup set, or one that was never finished. Use another one.` : `${MANIFEST} cannot be read (${e.code}).`); }
  let m;
  try { m = JSON.parse(raw); } catch { refuse(`${MANIFEST} is damaged. Use another set.`); }
  if (m?.madeBy !== MADE_BY || !Number.isSafeInteger(m.format)) refuse(`${MANIFEST} is not the list of a backup set.`);
  if (m.format > FORMAT) refuse(`The set was made by a newer version of this command (format ${m.format}, this one knows ${FORMAT}). Use Diabolic VTT ${shown(String(m.application))} or newer.`);
  const { sha256, ...body } = m;
  if (sha256 !== sumOf(body)) refuse(`${MANIFEST} is damaged: it was changed after it was written. Use another set.`);
  return body;
}
const databaseWords = ({ databases, played }) => (played ? "in the database" : databases ? "with the database" : "no database");
const playsFromDatabase = (manifest, root) => manifest.files.some(f => f.path === NOTE) && noted(root);
const heroesOf = game => (Array.isArray(game.sheets) ? game.sheets : []).map(s => s.id);
// The games of a folder that keeps them in its database: { games: id -> the ids of its heroes and creatures, problems }. Only reads.
async function gamesInDatabase(root, generation, sqlite) {
  const db = Connection.openDatabase(sqlite, Generations.databaseFile(root, generation), { readOnly: true }), games = new Map(), problems = [];
  try {
    const storage = Direct.over(db), rows = Repositories.games.create(storage);
    for (const { gameId } of await rows.listGames()) {
      const state = await rows.readState(gameId);
      if (state) try { games.set(gameId, heroesOf(JSON.parse(state.text))); } catch { problems.push(`The saved game "${shown(gameId)}" in the database cannot be read.`); }
    }
    // before the first start the pictures and campaigns are only among the database's stored files
    if (!await inPlace(storage)) {
      const stored = Assets.create(root);
      for await (const f of Repositories.files.create(storage).listFiles()) if (f.digest && !stored.sound(f.digest, f.bytes)) problems.push(`The stored file of ${shown(f.path)} is missing or damaged.`);
    }
  } catch (e) { problems.push(`The games in the database cannot be read. ${e.message}`); }
  finally { db.close(); }
  return { games, problems };
}
// Compares a set with its list and looks into it: { problems, unreadable: ids of games, games: id -> the ids of its heroes and
// creatures, wherever the set keeps it, databases, played: the games are in the database }.
async function check(set, manifest) {
  const problems = [], unreadable = [], root = path.join(set, DATA);
  const extra = fs.readdirSync(set).filter(n => ![DATA, MANIFEST].includes(n));
  let there;
  try { there = look(root, { whole: true }); } catch (e) { return { problems: [e instanceof Refusal ? e.message : `The set cannot be read (${e.code}).`], unreadable, games: new Map(), databases: 0, played: false }; }
  const listed = new Set(manifest.files.map(f => f.path));
  for (const rel of [...extra, ...[...there.files.keys()].filter(rel => !listed.has(rel))]) problems.push(`${shown(rel)} is in the set and not in its list.`);
  for (const f of manifest.files) {
    const bad = pathProblem(f.path);
    if (bad) { problems.push(`${shown(String(f.path))} ${bad}.`); continue; }
    if (!there.files.has(f.path)) { problems.push(`${shown(f.path)} is missing.`); continue; }
    try { const r = read(at(root, f.path)); if (r.bytes !== f.bytes || r.sha256 !== f.sha256) problems.push(`${shown(f.path)} is damaged: it is not the file that was backed up.`); }
    catch (e) { problems.push(`${shown(f.path)} cannot be read (${e.code}).`); }
  }
  for (const rel of manifest.emptyFolders) if (pathProblem(rel)) problems.push(`${shown(String(rel))} ${pathProblem(rel)}.`);

  const played = playsFromDatabase(manifest, root), games = new Map();
  const databases = manifest.files.map(f => databaseOf(f.path)).filter(d => d?.main).map(d => d.id);
  if (databases.length && !problems.length) {
    const sqlite = await sqliteFor(databases.length), place = Generations.inspect(root);
    if (place.state !== "ready") problems.push("The database is not whole. " + place.reason);
    for (const id of databases) try { Generations.verify(root, id, sqlite, { readOnly: true }); } catch (e) { problems.push(`The database ${id} did not pass its check. ${e.message}`); }
    if (played && !problems.length) { const found = await gamesInDatabase(root, place.generation, sqlite); for (const [id, heroes] of found.games) games.set(id, heroes); problems.push(...found.problems); }
  }
  if (played && !databases.length) problems.push("The games are in a database, and the set has none.");
  const ids = played ? [] : manifest.files.map(f => gameOf(f.path)).filter(Boolean), states = GameState.create({ folder: id => (id === "main" ? root : path.join(root, "games", id)) });
  for (const id of ids) { const g = states.peek(id), good = g && typeof g === "object" && !Array.isArray(g); if (!good) unreadable.push(id); games.set(id, good ? heroesOf(g) : []); }
  return { problems, unreadable, games, databases: databases.length, played };
}
// Refuses a set that is not whole. A game that was damaged before the backup is no fault of the set: it is only said.
async function verified(set, say) {
  const dir = folder(set, "the backup set"), manifest = manifestOf(dir), r = await check(dir, manifest);
  if (r.problems.length) { for (const p of r.problems.slice(0, 20)) say("FAIL  " + p); refuse(`The set is not whole: ${count(r.problems.length, "problem")}. Do not rely on it; use another one.`); }
  say(`GOOD  ${set}`);
  say(`      made ${manifest.createdAt} with Diabolic VTT ${manifest.application}: ${count(manifest.files.length, "file")}, ${count(r.games.size, "saved game")}, ${databaseWords(r)}`);
  for (const id of r.unreadable) say(`WARNING  The saved game "${shown(id)}" was already damaged when the backup was made. An older set may have it whole.`);
  return { dir, manifest, ...r };
}

// ---------- restore ----------
const holdsFile = dir => fs.readdirSync(dir, { withFileTypes: true }).some(e => !e.isDirectory() || e.name === STAGE || holdsFile(path.join(dir, e.name)));
async function restore({ set, to }, say = console.log) {
  const target = realPath(path.resolve(to)), source = folder(set, "the backup set");
  if (inside(target, source) || inside(source, target)) refuse("The set and the folder to restore into must be apart from each other.");
  for (let d = target; ; d = path.dirname(d)) {
    if (["state.json", "saved-heroes", "auth.json", path.join("games", "active.json"), path.join("db", "active.json")].some(f => fs.existsSync(path.join(d, f)))) refuse(`There is an installation in ${d}. Nothing is ever restored over one or into one: name a new folder.`);
    if (path.dirname(d) === d) break;
  }
  const existed = fs.existsSync(target);
  if (existed) { folder(target, "where to restore"); if (holdsFile(target)) refuse(`${to} is not empty${fs.existsSync(path.join(target, STAGE)) ? ": a restore into it was never finished" : ""}. Name a new folder, or empty this one yourself if nothing in it is needed.`); }
  const { manifest, games, played } = await verified(set, say);
  try { fs.mkdirSync(target, { recursive: true, mode: 0o700 }); } catch (e) { refuse(`${to} cannot be made (${e.code}).`); }
  room(target, manifest.files.reduce((n, f) => n + f.bytes, 0));
  // Everything is copied into a folder beside its places first, so that half a copy never looks like an installation.
  const stage = path.join(target, STAGE);
  try { fs.mkdirSync(stage, { mode: 0o700 }); } catch (e) { refuse(`Nothing can be written in ${to} (${e.code}).`); }
  try {
    for (const f of manifest.files) {
      const c = copy(at(path.join(source, DATA), f.path), at(stage, f.path), f.path);
      if (c.sha256 !== f.sha256) refuse(`${shown(f.path)} changed while it was restored.`);
    }
    for (const rel of manifest.emptyFolders) fs.mkdirSync(at(stage, rel), { recursive: true, mode: 0o700 });
    flushFolders(stage);
  } catch (e) { discard(existed ? stage : target); throw e; }
  for (const name of fs.readdirSync(stage)) {
    if (fs.existsSync(path.join(target, name))) discard(path.join(target, name)); // a folder with no file in it
    SafeWrite.move(path.join(stage, name), path.join(target, name));
  }
  fs.rmdirSync(stage);
  SafeWrite.flushFolder(target);
  return { target, manifest, games, played };
}

// ---------- drill ----------
// The server for a drill answers only this computer, whatever the settings around it say: the copy has the players' data in it.
const LOCAL_ONLY = `const net = require("node:net"), listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (port, ...rest) { return listen.call(this, port, "127.0.0.1", ...rest.filter(x => typeof x === "function")); };
require(process.argv[1]);`;
async function drill({ set }, say = console.log) {
  const began = Date.now(), scratch = fs.mkdtempSync(path.join(os.tmpdir(), "diabolic-vtt-drill-")), key = crypto.randomBytes(18).toString("base64url");
  let child = null;
  const stopped = signal => { child?.kill("SIGKILL"); try { discard(scratch); } catch {} process.exit(signal === "SIGINT" ? 130 : 143); };
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, stopped);
  try {
    const { target, manifest, games, played } = await restore({ set, to: path.join(scratch, "data") }, say);
    const env = { ...process.env, PORT: "0", DATA_DIR: target, DM_PASSPHRASE: key, AUTH_MODE: "", ONE_CODE: "", OLLAMA_URL: "", EXPERIMENTAL_DATABASE: played ? "1" : "", GAME_STORAGE: played ? "" : "files" };
    const server = await start(env, c => { child = c; }), headers = { "x-dm-key": key, "Content-Type": "application/json" };
    const get = async (p, options = {}) => { const r = await fetch(server.base + p, { headers, signal: AbortSignal.timeout(ANSWER_MS), ...options }), text = await r.text(); if (!r.ok) refuse(`${p} was answered ${r.status}: ${text.slice(0, 200)}`); return JSON.parse(text); };
    if ((await get("/api/health")).ok !== true) refuse("The server says that it is not healthy.");
    say("      the server runs on the copy and is healthy" + (played ? ", and plays from its database" : ""));
    for (const [id, heroes] of games) {
      if (manifest.unreadableGames.includes(id)) { say(`WARNING  "${shown(id)}" was not tried: it was already damaged when the backup was made`); continue; }
      await get("/api/games/" + encodeURIComponent(id) + "/resume", { method: "POST", body: "{}" });
      const hello = await screen(server.base + "/api/events?role=dm&name=Drill", headers);
      if (hello.game?.id !== id) refuse(`The game "${shown(id)}" did not open.`);
      const have = new Set((hello.state.sheets || []).map(s => s.id));
      if (heroes.some(h => !have.has(h))) refuse(`The game "${shown(id)}" opened without all its heroes and creatures.`);
      say(`      opened "${shown(hello.game.name)}": ${count(heroes.length, "character sheet")}, ${count((hello.state.tokens || []).length, "token")}`);
    }
    if ((await get("/api/health")).lastSaveOk !== true) refuse("The server could not save.");
  } finally {
    await stop(child);
    for (const s of ["SIGINT", "SIGTERM"]) process.removeListener(s, stopped);
    discard(scratch);
  }
  say(`DONE  The set can be restored and played. The drill took ${seconds(began)}; the server was stopped and the copy removed.`);
}
function start(env, started) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["-e", LOCAL_ONLY, SERVER], { env, stdio: ["ignore", "pipe", "pipe"] });
    started(child);
    let output = "";
    const over = why => { clearTimeout(timer); reject(new Refusal(`The server did not start on the copy (${why}): ${output.trim().slice(-600)}`)); };
    const timer = setTimeout(() => over("too slow"), START_MS);
    child.stderr.on("data", d => { output = (output + d).slice(-8000); });
    child.stdout.on("data", d => { output = (output + d).slice(-8000); const m = / on :(\d+) \(content /.exec(output); if (m) { clearTimeout(timer); resolve({ base: "http://127.0.0.1:" + m[1] }); } });
    child.on("error", e => over(e.code)); child.on("exit", code => over("it ended with " + code));
  });
}
function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  return new Promise(done => { const t = setTimeout(() => child.kill("SIGKILL"), 5000); child.once("exit", () => { clearTimeout(t); done(); }); child.kill("SIGTERM"); });
}
// Connects as a screen of the DM and gives the first message, which has the whole game.
function screen(url, headers) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { headers }, res => {
      let rest = "";
      res.setEncoding("utf8"); res.on("error", () => {}); res.on("close", () => reject(new Refusal("The server closed the screen.")));
      res.on("data", d => {
        rest += d;
        for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          if (!rest.startsWith("data: ")) continue;
          const m = JSON.parse(rest.slice(6, i));
          if (m.type === "hello") { resolve(m); req.destroy(); return; }
        }
      });
    });
    req.setTimeout(ANSWER_MS, () => req.destroy(new Refusal("The server did not show the game.")));
    req.on("error", reject);
  });
}

// ---------- the command ----------
const COMMANDS = { backup: ["--data", "--to", "--keep"], verify: ["--set"], drill: ["--set"], restore: ["--set", "--to"] };
function parseArgs(argv) {
  const [command, ...rest] = argv, opts = { command };
  if (!Object.hasOwn(COMMANDS, command || "")) throw new Error(`say one of ${Object.keys(COMMANDS).join(", ")}`);
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i], v = rest[++i];
    if (!COMMANDS[command].includes(a)) throw new Error(`unknown argument for ${command}: ${a}`);
    if (!v || v.startsWith("--")) throw new Error(`${a} needs a ${a === "--keep" ? "number" : "folder"}`);
    if (a === "--keep") { if (!/^[1-9]\d{0,3}$/.test(v)) throw new Error("--keep needs a number, 1 or more"); opts.keep = Number(v); }
    else opts[a.slice(2)] = path.resolve(v);
  }
  for (const a of COMMANDS[command]) if (a !== "--keep" && !opts[a.slice(2)]) throw new Error(`${command} needs ${a} <folder>; none is guessed`);
  return opts;
}
async function main(argv) {
  let opts;
  try { opts = parseArgs(argv); } catch (e) { console.error(`usage error: ${e.message}`); return 2; }
  try {
    if (opts.command === "backup") await backup(opts);
    else if (opts.command === "verify") await verified(opts.set, console.log);
    else if (opts.command === "drill") await drill(opts);
    else {
      const { manifest, played } = await restore(opts);
      console.log(`DONE  Restored into ${opts.to}`);
      console.log("      Start the server with this folder as its data folder, and with Diabolic VTT " + manifest.application + " or newer:");
      console.log("        without Docker: set DATA_DIR to this folder, then start it as always (node app/server.js)");
      console.log("        with Docker: the volume this folder is in must be the one mounted at /data (docs/backup-and-restore.md)");
      if (played) console.log("      Its games are in its database: start the server as the one that was backed up, with GAME_STORAGE=auto or EXPERIMENTAL_DATABASE=1.");
      console.log("      Not in the set: your settings (.env), rulebooks, and campaigns that are mounted from outside the data folder.");
    }
    return 0;
  } catch (e) {
    console.error("FAILED  " + (e instanceof Refusal ? e.message : `${e.code || e.name}: ${e.message}`));
    if (opts.command === "backup") console.error("No new set was made.");
    return 1;
  }
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { LINK_TRY, sets, leftOut, manifestOf, linkable, linksWork, room, parseArgs, backup, verified, restore, drill, main, pathProblem, kindOf, KINDS, MANIFEST, DATA, STAGE, Refusal };
