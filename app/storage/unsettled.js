"use strict";
// What changes both the database and a folder (a game that is made, copied or deleted, and a campaign that is saved to the library)
// cannot be one commit. So before such a change touches a folder, a small note beside the games says what it is about. When the
// commit was made, or given up, the folder is brought in line with the database and the note goes; if the server was stopped in
// between, the next start does it. The database alone says which of the two it was: never a date, and never what a folder looks like.
// Only what a note names is ever removed.
//
// what: { game }                             the game's folder stands if the database has the game, and goes if not
//       { game, publish: { campaign, before, version } }  the version of a campaign that a Create session (game) saved: it stands if the
//                                            game's record says so; if not, the earlier one, which waits in the folder named before, comes back
// A few files that are changed together with the game (a drawn room that becomes a map, a region map, a restored game) have one note of
// their own: what each of them was before, and which revision the running game had. A commit always moves that on, so a later one in
// the database says that the change was made; else what they were is put back.
// (docs/engineering/sqlite-foundation.md, "Folders and the database together")
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("../engine/safe-write.js");

const NOTE = /^\.unsettled-(g-[a-z0-9]{10})\.json$/, GAME = /^g-[a-z0-9]{10}$/, CAMPAIGN = /^[a-z0-9][a-z0-9-]{0,79}$/, BEFORE = /^\.[a-z0-9][a-z0-9-]{0,79}\.before-[0-9a-f]{8}$/;
const NO_FLUSH = ["EINVAL", "ENOSYS", "ENOTSUP", "EOPNOTSUPP"];
const fileOf = (dataDir, game) => path.join(dataDir, "games", ".unsettled-" + game + ".json"), library = dataDir => path.join(dataDir, "campaigns", "custom");
const good = w => !!w && typeof w === "object" && GAME.test(w.game) && (w.publish === undefined || (!!w.publish && CAMPAIGN.test(w.publish.campaign) && BEFORE.test(w.publish.before) && Number.isSafeInteger(w.publish.version)));
const discard = dir => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });

// Before the first folder is touched. On the disk when this returns.
function note(dataDir, what) {
  if (!good(what)) throw new TypeError("This cannot be noted as unsettled.");
  fs.mkdirSync(path.join(dataDir, "games"), { recursive: true });
  SafeWrite.replaceFile(fileOf(dataDir, what.game), JSON.stringify(what) + "\n", { retries: 20 });
}
const beforeOf = campaign => "." + campaign + ".before-" + crypto.randomBytes(4).toString("hex");

// Brings the folder in line and takes the note away. stands: what the note is about is so in the database. Safe to repeat from any point.
function settle(dataDir, what, stands) {
  if (what.publish) {
    const dir = library(dataDir), now = path.join(dir, what.publish.campaign), before = path.join(dir, what.publish.before);
    if (stands) discard(before);
    else if (fs.existsSync(before)) { discard(now); SafeWrite.move(before, now); }
    if (fs.existsSync(dir)) SafeWrite.flushFolder(dir);
  } else if (!stands) {
    const dir = path.join(dataDir, "games", what.game), gone = path.join(dataDir, "games", ".deleted-" + what.game + "-" + crypto.randomBytes(4).toString("hex")); // out of the list in one step, as the game library does it
    if (fs.existsSync(dir)) { SafeWrite.move(dir, gone); discard(gone); }
  }
  fs.rmSync(fileOf(dataDir, what.game), { force: true });
}
// ---------- files that are changed with the game ----------
// what: { game, epoch, rev, files: [{ path, before, mode }] }. path is told from the data folder; before is what the file held, in base64,
// or null when there was nothing (then the file or folder of that name goes).
const filesNote = dataDir => path.join(dataDir, "games", ".unsettled-files.json");
const count = n => Number.isSafeInteger(n) && n >= 0;
const inside = p => typeof p === "string" && p.length > 0 && p.length < 4000 && !path.isAbsolute(p) && !p.includes("\\") && p.split("/").every(x => x && x !== "." && x !== "..") && !/^db(\/|$)/.test(p);
const goodFiles = w => !!w && typeof w === "object" && (w.game === "main" || GAME.test(w.game)) && count(w.epoch) && count(w.rev) && Array.isArray(w.files) && w.files.every(f => !!f && inside(f.path) && (f.before === null || typeof f.before === "string") && (f.mode === undefined || count(f.mode)));
// What a file is now, for the note. made: a new folder, which goes with all that is in it.
function fileNow(dataDir, full, made = false) {
  const at = path.relative(dataDir, full).split(path.sep).join("/");
  if (made) return { path: at, before: null };
  try { const s = fs.statSync(full); return { path: at, before: fs.readFileSync(full).toString("base64"), mode: s.mode & 0o777 }; }
  catch (e) { if (e.code === "ENOENT") return { path: at, before: null }; throw e; }
}
function noteFiles(dataDir, what) {
  if (!goodFiles(what)) throw new TypeError("These files cannot be noted as unsettled.");
  fs.mkdirSync(path.join(dataDir, "games"), { recursive: true });
  SafeWrite.replaceFile(filesNote(dataDir), JSON.stringify(what) + "\n", { mode: 0o600, retries: 20 });
}
// What is new goes first: that makes room on a full disk for what comes back.
function settleFiles(dataDir, what, stands) {
  if (!stands) for (const f of [...what.files].sort((a, b) => Number(a.before !== null) - Number(b.before !== null))) {
    const full = path.join(dataDir, ...f.path.split("/"));
    if (f.before === null) { discard(full); if (fs.existsSync(path.dirname(full))) SafeWrite.flushFolder(path.dirname(full)); }
    else { fs.mkdirSync(path.dirname(full), { recursive: true }); SafeWrite.replaceFile(full, Buffer.from(f.before, "base64"), { mode: f.mode, retries: 20 }); }
  }
  fs.rmSync(filesNote(dataDir), { force: true });
}
// at(game): { epoch, rev } in the database, or null
function settleNotedFiles(dataDir, at, warn) {
  let text; try { text = fs.readFileSync(filesNote(dataDir), "utf8"); } catch (e) { if (e.code === "ENOENT") return 0; throw e; }
  let what = null; try { what = JSON.parse(text); } catch {}
  if (!goodFiles(what)) { warn("The note games/.unsettled-files.json cannot be read, so nothing was done about it."); return 0; }
  const now = at(what.game);
  settleFiles(dataDir, what, !!now && (now.epoch > what.epoch || (now.epoch === what.epoch && now.rev > what.rev)));
  return 1;
}

// At a start, or before the files are written out: every note that a stopped server left. record(game): the game's record in the
// database, or undefined; at(game): its { epoch, rev }, or null. Answers how many there were.
function settleAll(dataDir, record, at, warn = m => console.warn(m)) {
  let names = [], n = settleNotedFiles(dataDir, at, warn);
  try { names = fs.readdirSync(path.join(dataDir, "games")); } catch (e) { if (e.code !== "ENOENT") throw e; }
  for (const name of names) {
    const game = (NOTE.exec(name) || [])[1]; if (!game) continue;
    let what = null; try { what = JSON.parse(fs.readFileSync(fileOf(dataDir, game), "utf8")); } catch {}
    if (!good(what) || what.game !== game) { warn("The note games/" + name + " cannot be read, so nothing was done about it."); continue; }
    const has = record(game);
    settle(dataDir, what, what.publish ? has?.campaign?.templateVersion === what.publish.version : has !== undefined);
    n++;
  }
  return n;
}
// The files of a new folder reach the disk before a commit speaks of them.
function flushTree(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const at = path.join(dir, e.name);
    if (e.isDirectory()) flushTree(at);
    else if (e.isFile()) {
      // Windows flushes only a file that may be written, and a copy of a read-only file (a campaign from a CD or a ZIP) is read-only too
      const windows = process.platform === "win32"; if (windows) fs.chmodSync(at, 0o666);
      const fd = fs.openSync(at, windows ? "r+" : "r"); try { fs.fsyncSync(fd); } catch (x) { if (!NO_FLUSH.includes(x.code)) throw x; } finally { fs.closeSync(fd); }
    }
  }
  SafeWrite.flushFolder(dir);
}

module.exports = { note, beforeOf, settle, settleAll, flushTree, fileNow, noteFiles, settleFiles };
