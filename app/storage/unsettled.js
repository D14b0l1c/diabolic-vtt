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
// At a start, or before the files are written out: every note that a stopped server left. record(game): the game's record in the
// database, or undefined. Answers how many there were.
function settleAll(dataDir, record, warn = m => console.warn(m)) {
  let names = [], n = 0;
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

module.exports = { note, beforeOf, settle, settleAll, flushTree };
