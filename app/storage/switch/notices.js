"use strict";
// What the DM is told on the screen about where the games are kept: short, plain, only to the DM, and once put away it stays away on that
// screen (client/storage-notice.js). { id, text }. The log has the details.
const fs = require("node:fs");
const crypto = require("node:crypto");
const { at, SWITCH, FOUND } = require("../legacy/games-in-database.js");
const { mb } = require("./to-database.js");

const idOf = (...v) => crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
const WHY = {
  STORAGE_FULL: f => "There is not enough room on the server's disk" + (f.need ? ": about " + mb(f.need) + " are needed" : "") + ". It is tried again at a start with more room.",
  RUNTIME_UNSUPPORTED: () => "The Node.js that the server runs on is too old for it.",
  FILESYSTEM_UNSUPPORTED: () => "The games are on a network drive, and the database needs a disk of the computer itself.",
  IMPORT_BLOCKED: () => "Something among the saved games cannot be read. The log of the server names it.",
  SOURCE_CHANGED: () => "Something else wrote to the saved games meanwhile. It is tried again at the next start.",
  SWITCH_INTERRUPTED: () => "The server was stopped each time it tried, perhaps because it has too little memory."
};
// a: { code, step, detail, need }
const failed = f => ({ id: idOf("failed", f.code, f.step, f.detail), text: "The games could not be moved into the new database, so the server plays from its files as before. Nothing is lost. " + (WHY[f.code] ? WHY[f.code](f) : "The log of the server says why.") + " (" + f.code + ")" });
const notBack = f => ({ id: idOf("back", f.code, f.detail), text: "The games could not be written back as files, so the server goes on with its database. Nothing is lost. The log of the server says why. (" + f.code + ")" });
// Files that an older version or another server wrote beside the database, for 30 days
const DAYS = 30;
function found(dataDir, now = Date.now()) {
  let names = []; try { names = fs.readdirSync(at(dataDir, SWITCH)); } catch {}
  const prefix = FOUND.slice(SWITCH.length + 1), when = n => { const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(n.slice(prefix.length)); return m ? Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]) : 0; };
  const name = names.filter(n => n.startsWith(prefix) && now - when(n) < DAYS * 86400000).sort().at(-1);
  return name ? { id: idOf("found", name), text: "Somebody played on these games with an older version of the program, or with a second server. What was saved there is not in this game: it was kept in the folder " + SWITCH + "/" + name + " of the server's data. The games here are as this server had them." } : null;
}

module.exports = { failed, notBack, found };
