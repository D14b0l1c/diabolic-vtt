"use strict";
// Diabolic VTT - the ready-made heroes of a campaign (docs/character-builder.md): hero files in the campaign's own folder,
//   heroes/<name>.hero.json
// so they are exported, imported and copied with it. The Character Builder page puts them in a campaign made here; a game of the
// campaign offers them under "Load a saved hero". Taking one makes a hero of its own each time: the file is never changed by play.
const fs = require("node:fs");
const path = require("node:path");
const HeroFile = require("./hero-file.js");
const SafeWrite = require("./safe-write.js");

const FOLDER = "heroes", LIMIT = 24, FILE = /^[^/\\.][^/\\]{0,80}\.hero\.json$/i;
const folder = dir => path.join(dir, FOLDER);
function names(dir) {
  try { return fs.readdirSync(folder(dir), { withFileTypes: true }).filter(e => e.isFile() && FILE.test(e.name)).map(e => e.name).sort().slice(0, LIMIT); } catch { return []; }
}
const looked = new Map(); // file -> { time, size, row }: read again only when it has changed
// [{ file, name, cls, level }]; a file that is no hero is left out
function list(dir) {
  const out = [];
  for (const file of names(dir)) {
    const full = path.join(folder(dir), file);
    try {
      const { mtimeMs, size } = fs.statSync(full); let had = looked.get(full);
      if (!had || had.time !== mtimeMs || had.size !== size) {
        let row = null;
        try { if (size <= HeroFile.MAX_BYTES) { const { sheet } = HeroFile.read(fs.readFileSync(full, "utf8")); row = { file, name: String(sheet.name || "Hero").slice(0, 40), cls: String(sheet.cls || "").slice(0, 120), level: Number.isInteger(sheet.level) ? sheet.level : 1 }; } } catch {}
        if (looked.size > 500) looked.clear();
        looked.set(full, had = { time: mtimeMs, size, row });
      }
      if (had.row) out.push(had.row);
    } catch {}
  }
  return out;
}
// the text of one of the files list() answers, or null
function read(dir, file) { return names(dir).includes(file) ? fs.readFileSync(path.join(folder(dir), file), "utf8") : null; }
// A hero file into the campaign. The same hero is there already: nothing is written. Never replaces another file.
// Answers { file, same }.
function add(dir, name, text) {
  const had = names(dir);
  const what = t => { try { const { sheet, picture } = HeroFile.read(t); return JSON.stringify([sheet, picture]); } catch { return ""; } }, mine = what(text); // not the time it was written
  for (const f of had) if (mine && what(read(dir, f)) === mine) return { file: f, same: true };
  if (had.length >= LIMIT) throw Object.assign(new Error(`This campaign has ${LIMIT} ready-made heroes already.`), { code: "CAMPAIGN_FULL" });
  const stem = name.replace(/\.hero\.json$/i, "").replace(/^\.+/, "").slice(0, 60) || "hero";
  let file = stem + ".hero.json";
  for (let i = 2; had.some(f => f.toLowerCase() === file.toLowerCase()); i++) file = `${stem} ${i}.hero.json`;
  fs.mkdirSync(folder(dir), { recursive: true });
  SafeWrite.replaceFile(path.join(folder(dir), file), text);
  return { file, same: false };
}
// The heroes put in the campaign since a Create session began, into the version that session saves (campaign-export.js).
function carryOver(from, to) {
  const there = new Set(names(to).map(f => f.toLowerCase()));
  for (const f of names(from)) if (!there.has(f.toLowerCase())) { fs.mkdirSync(folder(to), { recursive: true }); fs.copyFileSync(path.join(folder(from), f), path.join(folder(to), f)); }
}
module.exports = { list, read, add, carryOver, FOLDER, LIMIT };
