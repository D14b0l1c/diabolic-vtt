#!/usr/bin/env node
// Puts the collections that come with the application (the SRD 5.1 and what the two campaigns have of their own) in a SQLite database,
// and compares what is then in it with the files. The Workshop does the same by itself with its own database (docs/engineering/sqlite-foundation.md).
//
//   node tools/import_built_in_content.js --dry-run
//       reads and checks the files and reports; with --data it also looks whether that folder would do. Writes nothing
//   node tools/import_built_in_content.js --data <folder> [--create]
//       <folder> is a data folder that holds a database (db/) and nothing else; --create makes the database when there is none
//   --campaigns <folder>   where the campaign packs are, when not in campaigns/ of this checkout
//
// There is no default folder. A folder with a game in it, one inside such a folder, and the server's own (DATA_DIR, or /data) are
// refused. Safe to repeat. Exits 0 when every collection that is there is in the database as in the files (or, for a dry run,
// in order), 1 when not, 2 on bad usage. Node built-ins only.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const BuiltIn = require("../app/storage/built-in.js");
const Generations = require("../app/storage/sqlite/generations.js");
const Client = require("../app/storage/sqlite/client.js");

function parseArgs(argv) {
  const opts = { data: "", campaigns: undefined, create: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], value = () => { const v = argv[++i]; if (!v || v.startsWith("--")) throw new Error(`${a} needs a folder`); return path.resolve(v); };
    if (a === "--data") opts.data = value();
    else if (a === "--campaigns") { opts.campaigns = value(); if (!fs.existsSync(opts.campaigns)) throw new Error(`there is no folder ${opts.campaigns}`); }
    else if (a === "--create") opts.create = true;
    else if (a === "--dry-run") opts.dryRun = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  if (!opts.data && !opts.dryRun) throw new Error("say which data folder with --data <folder>; none is guessed");
  return opts;
}

// The path with its links followed, also when the last parts of it are not there yet. Asked of the system itself: Windows has a second,
// short name for many folders (RUNNER~1), and does not mind capitals.
function realPath(p) { try { return fs.realpathSync.native(p); } catch { return path.dirname(p) === p ? p : path.join(realPath(path.dirname(p)), path.basename(p)); } }
const inside = (dir, parent) => { const r = path.relative(parent, dir); return r === "" || (r !== ".." && !r.startsWith(".." + path.sep) && !path.isAbsolute(r)); };

// Whether a folder is, or is in, the one the server keeps its own data in.
function live(folder, env = process.env) {
  const at = [env.DATA_DIR, "/data"].find(d => d && inside(realPath(folder), realPath(path.resolve(d))));
  return at ? `${folder} is, or is in, the server's own data folder (${at}).` : "";
}
// Why a folder may not hold a database, or "". Only looks. Whether there is one, and in what state, is not asked here.
function folderObjection(data, { create = false, env = process.env } = {}) {
  const dir = realPath(data);
  if (live(data, env)) return live(data, env);
  for (let d = dir; ; d = path.dirname(d)) {
    if (["state.json", "saved-heroes", path.join("games", "active.json")].some(f => fs.existsSync(path.join(d, f)))) return `There is a game in ${d}. This command keeps away from it.`;
    if (path.dirname(d) === d) break;
  }
  let names = [];
  try { names = fs.readdirSync(dir); } catch (e) { if (e.code !== "ENOENT") return `${data} is not a folder that can be read (${e.code}).`; if (!create) return `There is no folder ${data}. --create makes it, with a new database.`; }
  const other = names.filter(n => n !== "db");
  return other.length ? `${data} holds more than a database: ${other.slice(0, 5).join(", ")}. Give the database a folder of its own.` : "";
}
// Why this folder may not be used, or "". Only looks.
function objection(data, { create = false, env = process.env } = {}) {
  const no = folderObjection(data, { create, env });
  if (no) return no;
  const place = Generations.inspect(realPath(data));
  if (place.state === "recovery") return `The database in ${data} needs recovery first. ${place.reason}`;
  return place.state === "uninitialised" && !create ? `There is no database in ${data}. --create makes one.` : "";
}

const few = list => list.slice(0, 10).join(", ") + (list.length > 10 ? ` and ${list.length - 10} more` : "");
function describe(r) {
  if (r.status === "absent") return [`${r.id}: not installed, left out`];
  const out = [`${r.id} ${r.version}: ${r.status}` + (r.entries ? `, ${r.entries} entries (${Object.keys(r.kinds).sort().map(k => `${k} ${r.kinds[k]}`).join(", ")})` : "")];
  if (r.digest) out.push(`  files     ${r.digest}`);
  if (r.release) out.push(`  release   ${r.release}`);
  for (const p of r.problems.slice(0, 10)) out.push(`  FAIL      ${p}`);
  if (r.check) out.push(`  database  ${r.check.same ? "every entry is the same as in the files" : "NOT the same as the files"}`);
  if (r.check?.release) for (const [name, list] of [["changed", r.check.changed], ["only in the files", r.check.missing], ["only in the database", r.check.extra]]) if (list.length) out.push(`            ${name}: ${few(list)}`);
  if (r.check?.release && r.status === "refused") out.push("            The database keeps what it had. If the files are right, raise the version of this collection in app/engine/built-in-packs.js.");
  return out;
}

async function main(argv) {
  let opts;
  try { opts = parseArgs(argv); } catch (e) { console.error(`usage error: ${e.message}`); return 2; }
  const no = opts.data ? objection(opts.data, opts) : "";
  if (no) { console.error("REFUSED: " + no); return 1; }
  const found = BuiltIn.load({ campaigns: opts.campaigns });
  let report;
  if (opts.dryRun) report = found.map(({ pack, ...c }) => ({ ...c, status: pack ? "in order" : c.problems.length ? "refused" : "absent" }));
  else {
    let storage;
    try {
      if (opts.create) {
        fs.mkdirSync(opts.data, { recursive: true });
        if (Generations.inspect(opts.data).state === "uninitialised") await Generations.initialise(opts.data);
      }
      storage = await Client.open(opts.data, { upgrade: true });
      report = await BuiltIn.publishAll(storage, found);
    } catch (e) {
      console.error(`FAIL ${e.code || e.name}: ${e.message}`);
      if (["COMMIT_UNCERTAIN", "WORKER_CRASHED"].includes(e.code)) console.error("Run the same command again: each collection is there whole or not at all.");
      return 1;
    } finally { await storage?.close(); }
  }
  for (const r of report) for (const line of describe(r)) console.log(line);
  if (opts.dryRun) console.log("Dry run: nothing was written.");
  return report.every(r => r.status === "absent" || (r.status !== "refused" && (opts.dryRun || r.check.same))) ? 0 : 1;
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { parseArgs, objection, folderObjection, live, realPath, inside, main };
