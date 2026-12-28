#!/usr/bin/env node
// Startup smoke test: wait until a Diabolic VTT server answers GET /api/health with 200 and {"ok":true},
// then check GET /api/version. Exits 0 when healthy, 1 when not healthy before the timeout, 2 on bad usage.
//
//   node tools/ci/smoke-health.js --url http://127.0.0.1:38080 [--timeout 60] [--expect-version 0.5.0] [--expect-build <commit>]
//       polls a server that is already starting (for example a throwaway container); --expect-build: /api/version must
//       report this commit (or build id) as its build, so the result names the commit it was built from
//   node tools/ci/smoke-health.js --server [--timeout 60]
//       starts app/server.js itself on a free port with a temporary data folder, checks it, stops it and
//       deletes the folder: the same check without Docker
//
// Node built-ins only, so it runs on any supported Node with nothing installed.
"use strict";
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

function parseArgs(argv) {
  const opts = { url: "", server: false, timeoutS: 60, expectVersion: "", expectBuild: "" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--server") opts.server = true;
    else if (a === "--url") opts.url = String(argv[++i] || "");
    else if (a === "--timeout") opts.timeoutS = Number(argv[++i]);
    else if (a === "--expect-version") opts.expectVersion = String(argv[++i] || "");
    else if (a === "--expect-build") { opts.expectBuild = String(argv[++i] || ""); if (!opts.expectBuild) throw new Error("--expect-build needs a commit"); }
    else throw new Error(`unknown argument: ${a}`);
  }
  if (opts.server === Boolean(opts.url)) throw new Error("give exactly one of --url <base> or --server");
  if (!(opts.timeoutS > 0)) throw new Error("--timeout must be a positive number of seconds");
  return opts;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { "Cache-Control": "no-store" } });
  let body = null;
  try { body = await res.json(); } catch {}
  return { status: res.status, body };
}

// Poll /api/health until it is 200 with ok:true (and not "preparing": the server is moving its games and plays soon), or the deadline passes. Returns the last answer seen.
async function waitHealthy(base, timeoutS, isAlive = () => true) {
  const deadline = Date.now() + timeoutS * 1000;
  let last = "no answer yet";
  while (Date.now() < deadline) {
    if (!isAlive()) return { ok: false, last: "server process exited" };
    try {
      const { status, body } = await getJson(new URL("/api/health", base));
      if (status === 200 && body && body.ok === true && !body.preparing) return { ok: true, last: JSON.stringify(body) };
      last = `HTTP ${status} ${JSON.stringify(body)}`;
    } catch (e) { last = e.cause?.code || e.cause?.message || e.message || String(e); }
    await sleep(1000);
  }
  return { ok: false, last };
}

async function check(base, opts, isAlive) {
  const health = await waitHealthy(base, opts.timeoutS, isAlive);
  if (!health.ok) { console.error(`FAIL health: not healthy within ${opts.timeoutS}s (last: ${health.last})`); return false; }
  console.log(`ok   health: ${health.last}`);
  const { status, body } = await getJson(new URL("/api/version", base));
  if (status !== 200 || !body || body.app !== "diabolic-vtt" || !body.version) {
    console.error(`FAIL version: HTTP ${status} ${JSON.stringify(body)}`);
    return false;
  }
  if (opts.expectVersion && body.version !== opts.expectVersion) {
    console.error(`FAIL version: reports ${body.version}, expected ${opts.expectVersion}`);
    return false;
  }
  if (opts.expectBuild && body.build !== opts.expectBuild) {
    console.error(`FAIL build: reports ${JSON.stringify(body.build ?? null)}, expected ${opts.expectBuild}`);
    return false;
  }
  console.log(`ok   version: ${JSON.stringify(body)}`);
  return true;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

async function withLocalServer(opts) {
  const root = path.resolve(__dirname, "..", "..");
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-smoke-"));
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(root, "app", "server.js")], {
    env: { ...process.env, PORT: String(port), DATA_DIR: data, CONTENT_DIR: path.join(data, "no-content"), OLLAMA_URL: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", d => { log += d; });
  child.stderr.on("data", d => { log += d; });
  let alive = true;
  const exited = new Promise(r => child.once("exit", () => { alive = false; r(); }));
  try {
    const ok = await check(`http://127.0.0.1:${port}`, opts, () => alive);
    if (!ok && log) console.error(log.trim().split("\n").slice(-20).join("\n"));
    return ok;
  } finally {
    if (alive) { child.kill(); await Promise.race([exited, sleep(5000)]); }
    fs.rmSync(data, { recursive: true, force: true });
  }
}

async function main() {
  let opts;
  try { opts = parseArgs(process.argv.slice(2)); }
  catch (e) { console.error(`usage error: ${e.message}`); return 2; }
  const ok = opts.server ? await withLocalServer(opts) : await check(opts.url, opts);
  return ok ? 0 : 1;
}

if (require.main === module) main().then(code => { process.exitCode = code; });
module.exports = { parseArgs, waitHealthy };
