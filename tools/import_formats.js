"use strict";
// Writes the blank sheets (docs/import-sheets/) and the tables of docs/import-formats.md from app/engine/import-formats.js.
//   node tools/import_formats.js            writes them
//   node tools/import_formats.js --check    only says what is not up to date, and fails if anything is
const fs = require("node:fs");
const path = require("node:path");
const Formats = require("../app/engine/import-formats.js");

const DOCS = path.join(__dirname, "..", "docs"), PAGE = path.join(DOCS, "import-formats.md"), BEGIN = "<!-- made by tools/import_formats.js: begin -->", END = "<!-- made by tools/import_formats.js: end -->";
function made() {
  const page = fs.readFileSync(PAGE, "utf8"), a = page.indexOf(BEGIN), b = page.indexOf(END); if (a < 0 || b < a) throw Error("docs/import-formats.md has lost its marks.");
  return [[PAGE, page.slice(0, a + BEGIN.length) + "\n\n" + Formats.reference() + "\n\n" + page.slice(b)], ...Formats.KINDS.map(k => [path.join(DOCS, "import-sheets", k + ".txt"), Formats.sheet(k).replace(/\r\n/g, "\n")])];
}
const old = () => made().filter(([file, text]) => !fs.existsSync(file) || fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") !== text).map(([file, text]) => ({ file, text }));
if (require.main === module) {
  const late = old(); if (process.argv.includes("--check")) { for (const f of late) console.error("Not up to date: " + path.relative(process.cwd(), f.file)); process.exitCode = late.length ? 1 : 0; }
  else { for (const f of late) { fs.mkdirSync(path.dirname(f.file), { recursive: true }); fs.writeFileSync(f.file, f.text); } console.log(late.length + " files written."); }
}
module.exports = { old };
