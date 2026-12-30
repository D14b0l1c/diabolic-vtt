#!/usr/bin/env node
// Copies the saved games of a data folder into a new SQLite database in another folder, and writes such a database back as today's
// files. The game uses that database only with the experimental switch (docs/engineering/sqlite-foundation.md).
//
//   node tools/import_saved_games.js --source <data folder> --dry-run
//       reads the folder and reports what is in it and what cannot be read. Writes nothing. With --target it also looks whether
//       that folder would do
//   node tools/import_saved_games.js --source <data folder> --target <folder> [--activate]
//       copies it. <folder> is new, empty, or holds a database (db/) and nothing else. --activate puts the new database in use there
//   node tools/import_saved_games.js --target <folder> --export <new folder> [--generation <id>] [--source <data folder>]
//       writes the files again, into a folder that is not there yet; with --source it compares them with those
//   node tools/import_saved_games.js --target <folder> --put-back <game> [--from copy|rows]
//       for a game that the server refused as GAME_DAMAGED: says what there is, and with --from puts its last whole copy, or what its
//       tables still give, in its place. The damaged one is first written to a file beside the game
//
// docs/engineering/switching-to-the-database.md has the whole way there and back. There is no default folder, and the source is only
// read. Use a copy of the data folder that was made with the server stopped: the server's own (DATA_DIR, or /data) and one that a running
// server on this machine has are refused as the source. As the target the server's own does only while it is new. Safe to repeat. Exits 0 when
// everything was read and is the same, 1 when not, 2 on bad usage. Node built-ins only.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { folderObjection, live, realPath, inside } = require("./import_built_in_content.js");
const Generations = require("../app/storage/sqlite/generations.js");
const { discover } = require("../app/storage/compat/discover.js");
const { importFiles, summary } = require("../app/storage/compat/import.js");
const { exportFiles, compareFolders } = require("../app/storage/compat/export.js");
const { putBack } = require("../app/storage/compat/put-back.js");
const { NOTES } = require("../app/storage/game-rows.js");
const { noted } = require("../app/storage/legacy/games-in-database.js");

function parseArgs(argv) {
  const opts = { source: "", target: "", export: "", generation: "", putBack: "", from: "", dryRun: false, activate: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], value = what => { const v = argv[++i]; if (!v || v.startsWith("--")) throw new Error(`${a} needs ${what}`); return v; };
    if (a === "--source" || a === "--target" || a === "--export") opts[a.slice(2)] = path.resolve(value("a folder"));
    else if (a === "--generation") opts.generation = value("the id of a database");
    else if (a === "--put-back") opts.putBack = value("the id of a game");
    else if (a === "--from") { opts.from = value("copy or rows"); if (!["copy", "rows"].includes(opts.from)) throw new Error("--from is copy or rows"); }
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--activate") opts.activate = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  if (opts.from && !opts.putBack) throw new Error("--from goes with --put-back");
  if (opts.putBack) {
    if (!opts.target) throw new Error("say which folder has the database with --target <folder>");
    if (opts.source || opts.export || opts.generation || opts.dryRun || opts.activate) throw new Error("--put-back goes with --target and --from only");
  } else if (opts.export) {
    if (!opts.target) throw new Error("say which folder has the database with --target <folder>");
    if (opts.dryRun || opts.activate) throw new Error("--export goes with neither --dry-run nor --activate");
  } else {
    if (!opts.source) throw new Error("say which data folder with --source <folder>; none is guessed");
    if (!opts.target && !opts.dryRun) throw new Error("say where the database goes with --target <folder>; none is guessed");
    if (opts.generation) throw new Error("--generation goes with --export");
  }
  return opts;
}

// The number of a server process on this machine that has this data folder, or 0. Only Linux says, and only of processes this person
// may look at: a server in another container is not seen. The import also looks whether the files changed meanwhile.
function runningServer(folder, proc = "/proc") {
  const dir = realPath(folder);
  let ids = [];
  try { ids = fs.readdirSync(proc).filter(n => /^\d+$/.test(n)); } catch {}
  for (const id of ids) try {
    const args = fs.readFileSync(path.join(proc, id, "cmdline"), "utf8").split("\0"), script = args.slice(1).find(a => !a.startsWith("-"));
    if (!/^node(js|\.exe)?$/.test(path.basename(args[0])) || path.basename(script || "") !== "server.js") continue;
    const data = fs.readFileSync(path.join(proc, id, "environ"), "utf8").split("\0").find(v => v.startsWith("DATA_DIR="))?.slice(9) || "/data";
    if (realPath(path.resolve(fs.readlinkSync(path.join(proc, id, "cwd")), data)) === dir) return Number(id);
  } catch {}
  return 0;
}

// In a container the new volume stands where the server has its data (DATA_DIR, or /data). It may be filled while it is new: without any
// file besides a database that was never in use, and without the folders that a server makes at its start, as one in another container
// may run on it now and is not seen from here; the image itself makes uploads/. And one whose games are in the database may be written as
// files. The lock keeps a server that plays from the database out of it meanwhile, also one in another container.
// Answers null for another folder, "" when it may be used, and otherwise what stands in the way.
function ownFolder(target, out, env) {
  const dir = realPath(target);
  if (![env.DATA_DIR, "/data"].some(d => d && realPath(path.resolve(d)) === dir) || !fs.existsSync(dir)) return null;
  if (out && noted(target)) return "";
  const file = at => { const e = fs.lstatSync(at); return !e.isDirectory() || fs.readdirSync(at).some(n => file(path.join(at, n))); };
  try {
    if (fs.existsSync(path.join(dir, "db", "active.json"))) return "a database that is in use";
    return fs.readdirSync(dir).filter(n => !["db", "lost+found"].includes(n) && (n !== "uploads" || file(path.join(dir, n)))).slice(0, 5).join(", ");
  } catch (e) { return `something that cannot be read (${e.code})`; }
}

// Why these folders may not be used, or "". Only looks.
function objection({ source, target, export: out }, { env = process.env } = {}) {
  const given = [source, target, out].filter(Boolean).map(realPath);
  for (const [i, a] of given.entries()) for (const [j, b] of given.entries()) if (i !== j && inside(a, b)) return `${a} is, or is in, ${b}. Each needs a folder of its own.`;
  if (source) {
    if (live(source, env)) return live(source, env) + " Stop the server, copy that folder, and give the copy.";
    if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) return `There is no folder ${source}.`;
    if (!out && noted(source)) return `The games in ${source} are in its database, not in files. Write them as files first with --target ${source} --export <new folder>, and give that folder.`;
    const pid = runningServer(source);
    if (pid) return `A server is using ${source} (process ${pid}). Stop it, or give a copy that was made while it was stopped.`;
  }
  if (target) {
    // a folder that a server has played on from its database (EXPERIMENTAL_DATABASE) holds the pictures and campaigns too, but no state.json
    const played = out && !live(target, env) && fs.existsSync(path.join(target, "db", "active.json")) && !fs.existsSync(path.join(target, "state.json"));
    const inWay = ownFolder(target, out, env), own = inWay === "", no = played || own ? "" : folderObjection(target, { create: !out, env });
    if (no) return no + (inWay && !out ? ` It may be filled only while it is new, and there is: ${inWay}. Perhaps a server has used it, or uses it now. Nothing was changed: give a new, empty folder or volume.` : "");
    if ((played || own) && runningServer(target)) return `A server is using ${target} (process ${runningServer(target)}). Stop it first.`;
    if (out && Generations.inspect(realPath(target)).state === "uninitialised") return `There is no database in ${target}.`;
  }
  if (out && live(out, env)) return live(out, env);
  if (out && fs.existsSync(out) && (!fs.statSync(out).isDirectory() || fs.readdirSync(out).length)) return `${out} is there already and is not an empty folder.`;
  return "";
}

const size = n => (n < 1e4 ? n + " bytes" : n < 1e7 ? Math.round(n / 1e3) + " KB" : Math.round(n / 1e6) + " MB");
const few = (list, most = 10) => list.slice(0, most).map(v => JSON.stringify(v)).join(", ") + (list.length > most ? ` and ${list.length - most} more` : "");
function describe(r) {
  const c = r.counts, out = [`files       ${r.files} (${size(r.bytes)}), ${r.source}`];
  for (const kind of Object.keys(r.kinds).sort()) out.push(`  ${kind.padEnd(18)}${r.kinds[kind].files} (${size(r.kinds[kind].bytes)})`);
  out.push(`found       ${c.games} games (${c.states} saved), ${c.setups} room setups, ${c.mapNames} map names, ${c.customEntries} custom entries, ${c.heroes} saved heroes, ${c.backups} backups, ${c.files} files kept as files`);
  if (r.collections) out.push(`installed   ${installedText(r.collections)}`);
  out.push(`running     ${r.active || "nothing says which game"}`);
  out.push(`given back  ${r.sameBytes} the same to the last byte` + (r.otherSpacing.length ? `, ${r.otherSpacing.length} with another spacing or order of keys: ${few(r.otherSpacing)}` : ""));
  if (r.leftOut.length) out.push(`left out    ${r.leftOut.length} unfinished or empty: ${few(r.leftOut)}`);
  const codes = Map.groupBy([...r.issues].sort((a, b) => b.blocking - a.blocking), i => i.code);
  for (const [code, list] of codes) {
    for (const i of list.slice(0, 10)) out.push(`${i.blocking ? "BLOCKS" : "note  "}      ${code}${i.path ? " " + JSON.stringify(i.path) : ""}: ${i.detail}`);
    if (list.length > 10) out.push(`            ${code}: ${list.length - 10} more`);
  }
  // what a person may want to put right in a character; it stops nothing
  if (r.asRows?.failed.length) out.push(`note        the characters and fights of these games could not also be written as rows, and they are played all the same: ${few(r.asRows.failed)}`);
  if (r.asRows?.heroes.length) out.push(`note        the same with the saved heroes ${few(r.asRows.heroes)}`);
  for (const [code, list] of Map.groupBy(r.asRows?.notes || [], n => n.code)) out.push(`note        ${code} ${list.length} times, as in ${few(list.map(n => n.gameId + " " + n.at), 3)}: ${NOTES[code]}`);
  return out;
}
const installedText = c => `${c.versions} versions of ${c.collections} homebrew collections, used by ${c.games} games`;
const say = lines => { for (const l of lines) console.log(l); };

async function main(argv) {
  let opts;
  try { opts = parseArgs(argv); } catch (e) { console.error(`usage error: ${e.message}`); return 2; }
  try {
    if (opts.putBack) {
      const pid = runningServer(opts.target);
      if (pid) { console.error(`REFUSED: A server is using ${opts.target} (process ${pid}). Stop it first.`); return 1; }
      const r = await putBack(opts.target, opts.putBack, opts.from);
      if (!r.damaged) { say([`game        ${opts.putBack} comes back as it was saved. Nothing was changed.`]); return 0; }
      if (r.keptAs) { say([`damaged     what there was is kept in ${r.keptAs}`, `put back    ${r.from === "copy" ? "the whole copy of " + new Date(r.copiedAt).toISOString() : "what its tables give. Look it over before you play on"}`]); return 0; }
      say([`damaged     game ${opts.putBack}. Nothing was changed yet`, `--from copy ${r.copiedAt === null ? "there is none" : "puts back the whole copy of " + new Date(r.copiedAt).toISOString() + ", revision " + r.rev}`, `--from rows ${r.asItIs ? "takes what its tables give now, with whatever is wrong in it" : "is not possible: they do not give a game any more"}`]);
      return 1;
    }
    const no = objection(opts);
    if (no) { console.error("REFUSED: " + no); return 1; }
    if (opts.export) {
      const done = await exportFiles(opts.target, opts.export, { generation: opts.generation || undefined });
      say([`exported    ${done.files} files (${size(done.bytes)}) of the database ${done.generation} to ${opts.export}`, ...(done.collections ? [`installed   ${installedText(done.collections)}, in a database for the Workshop beside them`] : [])]);
      if (!opts.source) return 0;
      const c = compareFolders(opts.source, opts.export), lost = [["different", c.different], ["missing", c.missing], ["not in the source", c.extra]].filter(([, l]) => l.length);
      say([`compared    ${c.same} the same to the last byte` + (c.json.length ? `, ${c.json.length} with another spacing or order of keys: ${few(c.json)}` : "") + (c.left.length ? `, ${c.left.length} unfinished or empty left out: ${few(c.left)}` : ""), ...lost.map(([what, l]) => `FAIL        ${what}: ${few(l)}`)]);
      return lost.length ? 1 : 0;
    }
    if (opts.dryRun) {
      const r = summary(discover(opts.source));
      say([...describe(r), "Dry run: nothing was written."]);
      return r.blocked ? 1 : 0;
    }
    const r = await importFiles(opts.source, opts.target, { activate: opts.activate });
    say([...describe(r), `database    ${r.generation}: ${r.status}, read back whole and the same as the files` + (r.activated ? ", in use" : ", not in use")]);
    if (r.blocked) say(["It cannot be put in use before what is marked BLOCKS is solved in the source and it is copied again."]);
    return r.blocked ? 1 : 0;
  } catch (e) {
    console.error(`FAIL ${e.code || e.name}: ${e.message}`);
    return 1;
  }
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { parseArgs, objection, runningServer, main };
