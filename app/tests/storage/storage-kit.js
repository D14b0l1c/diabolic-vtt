"use strict";
// Helpers of the database tests: data folders on a real disk, and child processes that can be killed at a chosen moment.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { DatabaseSync } = require("node:sqlite");
const Generations = require("../../storage/sqlite/generations.js");
const Client = require("../../storage/sqlite/client.js");
const Migrations = require("../../storage/sqlite/migrations/index.js");

const FAULTY = path.join(__dirname, "faulty-worker.js"), CHILD = path.join(__dirname, "storage-child.js");

// Removed when all tests of the file are over, because Windows removes nothing that is open: a test closes its databases after itself,
// and what it asks for with t.after runs in the order it was asked.
const made = [];
process.on("exit", () => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); });
function folder() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-storage-"));
  made.push(dir);
  return dir;
}
// steps: how many upgrade steps the database has had, for one made by an earlier version of the program
async function installed(t, { steps } = {}) {
  const dir = folder(t), load = Migrations.loadMigrations;
  let made;
  Migrations.loadMigrations = (...a) => load(...a).slice(0, steps);
  try { made = await Generations.initialise(dir); } finally { Migrations.loadMigrations = load; }
  return { dir, ...made, file: Generations.databaseFile(dir, made.generation) };
}
// fault: what faulty-worker.js does wrong; later workers of the same database are sound
async function opened(t, dir, { fault, ...options } = {}) {
  if (fault) process.env.STORAGE_FAULT = fault;
  try {
    const s = await Client.open(dir, { ...options, ...(fault && { workerFile: FAULTY }) });
    t.after(() => s.close());
    return s;
  } finally { delete process.env.STORAGE_FAULT; }
}
// A look at, or a change to, a closed database from outside
function raw(file, fn) { const db = new DatabaseSync(file); try { return fn(db); } finally { db.close(); } }
// Waits until a server that plays from this folder has put the application's own collections in its database and given them to its games: from then on
// it writes nothing by itself, and a fault that a test asks for at the next commit is that of the game.
async function stocked(data) {
  const at = Generations.inspect(data); if (at.state !== "ready") return;
  for (const until = Date.now() + 60000; ;) {
    if (raw(Generations.databaseFile(data, at.generation), db => db.prepare("SELECT count(*) AS n FROM games g WHERE NOT EXISTS (SELECT 1 FROM game_releases r JOIN content_sources s ON s.source_key = r.source_key WHERE r.game_id = g.game_id AND s.source_id = 'srd-5-1')").get().n) === 0) return;
    if (Date.now() > until) throw new Error("The collections did not come into the database.");
    await new Promise(done => setTimeout(done, 25));
  }
}
// every file under a folder with its bytes, to show that nothing was touched
function tree(dir) {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile())
    .map(e => { const f = path.join(e.parentPath, e.name); return path.relative(dir, f) + " " + fs.readFileSync(f).toString("base64"); }).sort();
}
// Runs storage-child.js. next() is its next line as JSON, ended its { code, signal }; it is stopped with the test.
function child(t, args, { env = {}, shell } = {}) {
  const command = [process.execPath, CHILD, ...args], p = shell
    ? spawn("sh", ["-c", shell + '; exec "$@"', "sh", ...command], { env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"] })
    : spawn(command[0], command.slice(1), { env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"] });
  const lines = [], waiting = [];
  let rest = "", errors = "", over = false;
  const deliver = () => { while (waiting.length && (lines.length || over)) { const w = waiting.shift(); lines.length ? w.resolve(JSON.parse(lines.shift())) : w.reject(new Error("the child ended: " + errors)); } };
  p.stdout.setEncoding("utf8").on("data", d => { rest += d; const parts = rest.split("\n"); rest = parts.pop(); lines.push(...parts); deliver(); });
  p.stderr.setEncoding("utf8").on("data", d => { errors += d; });
  p.stdin.on("error", () => {});
  const ended = new Promise(done => p.on("close", (code, signal) => { over = true; deliver(); done({ code, signal, errors }); }));
  t.after(async () => { p.kill("SIGKILL"); await ended; });
  return { pid: p.pid, ended, next: () => new Promise((resolve, reject) => { waiting.push({ resolve, reject }); deliver(); }), say: line => p.stdin.write(line + "\n"), kill: () => { p.kill("SIGKILL"); return ended; } };
}
// Whether a child of child() was killed. Windows has no signals: there the process that is killed ends with 1, and says nothing.
const wasKilled = ({ code, signal, errors }) => process.platform === "win32" ? code === 1 && !/Error/.test(errors) : signal === "SIGKILL";
const refusal = (code, outcome = "not-applied") => e => { if (e.code !== code || e.outcome !== outcome) throw e; return true; };

module.exports = { folder, installed, opened, raw, stocked, tree, child, wasKilled, refusal };
