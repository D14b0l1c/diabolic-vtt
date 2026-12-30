#!/usr/bin/env node
"use strict";
// Runs the existing tests with every server playing from the database (EXPERIMENTAL_DATABASE=1). No test is changed: hook.js, loaded
// before each file, does it. Run from the repository root:
//   node app/tests/on-database/run.js                      every test file that starts a server
//   node app/tests/on-database/run.js --part 2/4           a quarter of them
//   node app/tests/on-database/run.js chat.test.js ...     these
//   node app/tests/on-database/run.js --tables ...         with the games kept in tables (EXPERIMENTAL_DATABASE_TABLES=1)
// Options: --at-once <n> (files side by side, 3 without it), --out <folder> (what each file printed, and results.jsonl).
// listed.json has the tests that cannot pass this way, each with its reason. They run too: one that passes has to be taken off that
// list. Exits 0 when everything else passes, 1 when not, 2 on bad usage. Node built-ins only.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const TESTS = path.join(__dirname, ".."), ROOT = path.join(TESTS, "../.."), LISTED = path.join(__dirname, "listed.json");
const ALONE = /^(performance|security)\//; // they measure, so nothing runs beside them, as in the ordinary run
const FILE_MS = 12 * 60000; // a file that takes longer is stopped, and has failed

// Does this file, or a kit it loads, start a server?
function starts(file, seen = new Set()) {
  if (seen.has(file)) return false;
  seen.add(file);
  const text = fs.readFileSync(file, "utf8");
  if (/\bspawn\(/.test(text) && /server\.js"\)/.test(text)) return true;
  return [...text.matchAll(/require\("(\.\.?\/[^"]+)"\)/g)].map(m => path.join(path.dirname(file), m[1].replace(/(\.js)?$/, ".js"))).some(f => f.startsWith(TESTS + path.sep) && fs.existsSync(f) && starts(f, seen));
}
const inFolder = dir => fs.readdirSync(path.join(TESTS, dir)).filter(n => n.endsWith(".test.js")).sort().map(n => (dir ? dir + "/" : "") + n);
// Every test file that starts a server, and is not left out as a whole: [name below app/tests]
function choose(listed) {
  const all = ["", "performance", "security", "storage"].flatMap(inFolder);
  return all.filter(f => !listed.leftOut.some(l => (l.files.endsWith("/") ? f.startsWith(l.files) : f === l.files)) && starts(path.join(TESTS, f)));
}

// What a file's tests came to, against the list: { passed, listed, wrong: [text] }
function judge(file, { results, ended, servers, faults }, listed) {
  const out = { passed: 0, listed: 0, wrong: [] }, mine = new Map(listed.failing.filter(l => l.file === file).map(l => [l.test, l]));
  for (const r of results) {
    const on = mine.get(r.name);
    mine.delete(r.name);
    if (r.skip || r.todo) continue;
    if (r.ok && on) out.wrong.push(r.name + ": is in listed.json and passes now. Take it off.");
    else if (r.ok) out.passed++;
    else if (on) out.listed++;
    else out.wrong.push(r.name + ": " + r.error);
  }
  for (const name of mine.keys()) out.wrong.push(name + ": is in listed.json and there is no such test.");
  if (ended.late) out.wrong.push("The file was stopped after " + FILE_MS / 60000 + " minutes.");
  else if (ended.code !== 0 && !out.wrong.length && !out.listed) out.wrong.push("The file ended with " + (ended.signal || "code " + ended.code) + ".");
  if (!results.length) out.wrong.push("No test was run.");
  if (!servers && results.length) out.wrong.push("No server was started on the database, so this showed nothing.");
  for (const why of faults) out.wrong.push("A server: " + why);
  return out;
}

function runFile(file, out, tables) {
  return new Promise(done => {
    const name = file.replaceAll("/", "-").replace(/\.test\.js$/, ""), at = path.join(out, name), log = fs.openSync(at + ".log", "w"), began = Date.now();
    for (const end of [".jsonl", ".starts", ".faults"]) fs.rmSync(at + end, { force: true });
    const child = spawn(process.execPath, ["--no-warnings", "--require", path.join(__dirname, "hook.js"), "--test-reporter=spec", "--test-reporter-destination=stdout",
      "--test-reporter=" + path.join(__dirname, "reporter.js"), "--test-reporter-destination=" + at + ".jsonl", path.join(TESTS, file)],
    { cwd: ROOT, stdio: ["ignore", log, log], env: { ...process.env, ON_DATABASE_STARTS: at + ".starts", ON_DATABASE_FAULTS: at + ".faults", ON_DATABASE_TABLES: tables ? "1" : "" } });
    let late = false; const timer = setTimeout(() => { late = true; child.kill("SIGTERM"); setTimeout(() => child.kill("SIGKILL"), 5000).unref(); }, FILE_MS);
    child.on("close", (code, signal) => {
      clearTimeout(timer); fs.closeSync(log);
      const lines = f => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };
      done({ results: lines(at + ".jsonl").split("\n").filter(Boolean).map(l => JSON.parse(l)), ended: { code, signal, late }, servers: lines(at + ".starts").length, faults: [...new Set(lines(at + ".faults").split("\n").filter(Boolean).map(l => JSON.parse(l)))], seconds: Math.round((Date.now() - began) / 1000), log: at + ".log" });
    });
  });
}

function parseArgs(argv) {
  const o = { part: 1, of: 1, atOnce: 3, out: "", tables: false, files: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--part") { const m = /^([1-9]\d?)\/([1-9]\d?)$/.exec(argv[++i] || ""); if (!m || +m[1] > +m[2]) throw new Error("--part needs one of the parts, such as 2/4"); [o.part, o.of] = [+m[1], +m[2]]; }
    else if (a === "--at-once") { if (!/^[1-9]\d?$/.test(argv[++i] || "")) throw new Error("--at-once needs a number"); o.atOnce = +argv[i]; }
    else if (a === "--out") { if (!argv[++i]) throw new Error("--out needs a folder"); o.out = path.resolve(argv[i]); }
    else if (a === "--tables") o.tables = true;
    else if (a.startsWith("--")) throw new Error("unknown argument: " + a);
    else o.files.push(path.relative(TESTS, fs.existsSync(path.join(TESTS, a)) ? path.join(TESTS, a) : path.resolve(a)).split(path.sep).join("/"));
  }
  return o;
}

async function main(argv) {
  let o;
  try { o = parseArgs(argv); } catch (e) { console.error("usage error: " + e.message); return 2; }
  const listed = JSON.parse(fs.readFileSync(LISTED, "utf8")), files = (o.files.length ? o.files : choose(listed)).filter((_, i) => i % o.of === o.part - 1);
  const out = o.out || fs.mkdtempSync(path.join(os.tmpdir(), "on-database-"));
  fs.mkdirSync(out, { recursive: true });
  for (const l of listed.leftOut) console.log("left out  " + l.files + ": " + l.why);
  console.log(files.length + " files, part " + o.part + " of " + o.of + (o.tables ? ", games in tables" : "") + ". What they print is in " + out + ".");
  const total = { passed: 0, listed: 0, wrong: 0, files: 0 }, results = path.join(out, "results.jsonl");
  async function take(queue) {
    for (let file; (file = queue.shift());) {
      const r = await runFile(file, out, o.tables), j = judge(file, r, listed);
      total.passed += j.passed; total.listed += j.listed; total.wrong += j.wrong.length; total.files += j.wrong.length ? 1 : 0;
      fs.appendFileSync(results, JSON.stringify({ file, seconds: r.seconds, servers: r.servers, ...j }) + "\n");
      console.log((j.wrong.length ? "FAIL      " : "ok        ") + file + " (" + j.passed + " passed" + (j.listed ? ", " + j.listed + " listed" : "") + ", " + r.seconds + " s)");
      for (const w of j.wrong) console.log("            " + w.split("\n").slice(0, 12).join("\n              "));
    }
  }
  const beside = files.filter(f => !ALONE.test(f)), alone = files.filter(f => ALONE.test(f));
  await Promise.all(Array.from({ length: o.atOnce }, () => take(beside)));
  await take(alone);
  console.log(total.passed + " tests passed on the database, " + total.listed + " failed as listed.json says, " + total.wrong + " problems in " + total.files + " files.");
  return total.wrong ? 1 : 0;
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { choose, judge, parseArgs, starts, LISTED, TESTS };
