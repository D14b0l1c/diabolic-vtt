#!/usr/bin/env node
// Browser smoke check (Phase 12, browser and mobile compatibility). Starts a throwaway server with the shipped Halloween
// campaign on a test port and a temporary data folder, then opens it in each installed Chromium-family browser it finds
// (or the ones named with --browser), headless, with a fresh profile, at three screen sizes: desktop 1366 x 768, tablet
// 820 x 1180 (touch) and phone 390 x 844 (touch). At each size the DM joins (/?join=dm&name=...) and a player joins and plays
// a hero the DM made. Recorded for each: joined, the room picture drawn, the hero drawn (player), page errors and console
// errors, sideways scrolling, and the time until the picture was drawn. Exits 1 if any check fails.
//
//   node tools/ci/browser-smoke.js [--browser <path>]... [--port 30681] [--json <file>]
//
// It speaks the browser's own debugging protocol over a WebSocket (Node 22 or later), so it needs no package. Browsers of other
// engines (Firefox, Safari) are not driven by it; see docs/phase-12-test-results.md for the hand matrix.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { spawn } = require("node:child_process");

const ROOT = path.join(__dirname, "..", "..");
const args = process.argv.slice(2), opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const PORT = Number(opt("--port") || 30681);
const SIZES = [
  { name: "desktop", width: 1366, height: 768, mobile: false },
  { name: "tablet", width: 820, height: 1180, mobile: true },
  { name: "phone", width: 390, height: 844, mobile: true },
];
const KNOWN = process.platform === "win32"
  ? ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"]
  : process.platform === "darwin" ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Chromium.app/Contents/MacOS/Chromium"]
  : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge"];
const browsers = args.reduce((list, a, i) => (a === "--browser" ? [...list, args[i + 1]] : list), []);
if (!browsers.length) browsers.push(...KNOWN.filter(p => fs.existsSync(p)));
const sleep = ms => new Promise(r => setTimeout(r, ms));

function get(url) {
  return new Promise((resolve, reject) => http.get(url, res => { let b = ""; res.setEncoding("utf8"); res.on("data", c => (b += c)); res.on("end", () => resolve({ status: res.statusCode, body: b })); }).on("error", reject));
}
async function until(what, check, ms = 30000) {
  const end = Date.now() + ms;
  for (;;) { try { const v = await check(); if (v) return v; } catch {} if (Date.now() > end) throw Error("timed out: " + what); await sleep(200); }
}

// the throwaway server: the shipped campaign, read only; a temporary data folder
async function startServer(tmp) {
  const data = path.join(tmp, "data"); fs.mkdirSync(data);
  const child = spawn(process.execPath, [path.join(ROOT, "app", "server.js")], { env: { ...process.env, PORT: String(PORT), DATA_DIR: data, CONTENT_DIR: path.join(ROOT, "campaigns", "halloween-haunted-mansion"), BOOKS_DIR: path.join(tmp, "no-books"), GAME_TITLE: "Halloween Haunted Mansion", AUTH_MODE: "" }, stdio: ["ignore", "pipe", "pipe"] });
  let out = ""; child.stdout.on("data", b => (out += b)); child.stderr.on("data", b => (out += b));
  await until("the server starts: " + out, () => / on :\d+ \(content /.test(out), 60000);
  return child;
}
// the DM makes a hero for each player over the event stream and an action, as the page does
async function makeHeroes(base, names) {
  const connection = await new Promise((resolve, reject) => {
    const req = http.get(base + "/api/events?role=dm&name=" + encodeURIComponent("Smoke DM"), res => {
      let rest = ""; res.setEncoding("utf8");
      res.on("data", c => { rest += c; const m = rest.match(/"connection":"([^"]+)"/); if (m) { resolve([m[1], req]); } });
    });
    req.on("error", reject);
  });
  const [id, req] = connection;
  for (const [i, name] of names.entries()) {
    const sheet = { id: "hero-smoke" + i, name: "Smoke Hero " + (i + 1), cls: "Fighter", level: 3, hp: 20, hpMax: 20, ac: 14 };
    const r = await fetch(base + "/api/action", { method: "POST", headers: { "x-connection": id }, body: JSON.stringify({ who: "Smoke DM", role: "dm", type: "sheet", owner: name, sheet }) });
    if (r.status !== 204) throw Error("making a hero: " + r.status + " " + await r.text());
  }
  req.destroy();
}

// one browser, headless, with a profile of its own
async function launch(exe, tmp) {
  const profile = fs.mkdtempSync(path.join(tmp, "profile-"));
  const child = spawn(exe, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-sync", "--hide-scrollbars", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  let err = ""; child.stderr.on("data", b => (err += b));
  const ws = await until("the browser opens its debugging port: " + err.slice(-400), () => (err.match(/DevTools listening on (ws:\/\/\S+)/) || [])[1], 30000);
  return { child, ws, profile };
}
// the debugging protocol: one WebSocket to the browser, sessions per page
function protocol(url) {
  const sock = new WebSocket(url), pending = new Map(), listeners = new Set();
  let next = 0;
  sock.addEventListener("message", e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result); }
    else for (const l of listeners) l(m);
  });
  const opened = new Promise((resolve, reject) => { sock.addEventListener("open", resolve); sock.addEventListener("error", () => reject(Error("no connection to the browser"))); });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const id = ++next; pending.set(id, { resolve, reject }); sock.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
  return { opened, send, on: l => listeners.add(l), off: l => listeners.delete(l), close: () => sock.close() };
}

async function screen(cdp, base, size, role, name) {
  const { browserContextId } = await cdp.send("Target.createBrowserContext"); // a fresh profile: its own storage
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const s = (method, params) => cdp.send(method, params, sessionId);
  const errors = [];
  const listen = m => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Runtime.exceptionThrown") errors.push("exception: " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).split("\n")[0]);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console: " + m.params.args.map(a => a.value ?? a.description ?? "").join(" ").slice(0, 200));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !/favicon/.test(m.params.entry.url || "")) errors.push("log: " + m.params.entry.text.slice(0, 200) + (m.params.entry.url ? " " + decodeURI(m.params.entry.url.replace(/^https?:\/\/[^/]+/, "")) : ""));
  };
  cdp.on(listen);
  await s("Runtime.enable"); await s("Log.enable"); await s("Page.enable");
  await s("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: size.mobile ? 2 : 1, mobile: size.mobile });
  if (size.mobile) await s("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  const began = Date.now();
  await s("Page.navigate", { url: base + "/?join=" + role + "&name=" + encodeURIComponent(name) });
  const evaluate = async expr => (await s("Runtime.evaluate", { expression: expr, returnByValue: true })).result.value;
  const result = { role, size: size.name, joined: false, picture: false, hero: role === "dm" ? null : false, overflow: null, ms: null, errors };
  try {
    await until(name + " joins", () => evaluate("typeof connection === 'string' && connection.length > 0"));
    result.joined = true;
    await until(name + "'s room picture is drawn", () => evaluate("(() => { const i = document.querySelector('#map'); return !!i && i.complete && i.naturalWidth > 0; })()"));
    result.picture = true; result.ms = Date.now() - began;
    if (role === "player") { await until(name + " plays a hero", () => evaluate("!!(typeof playing === 'function' && playing())"), 15000); result.hero = true; }
    await sleep(1500); // the page settles: late errors and layout
    result.overflow = await evaluate("document.documentElement.scrollWidth > innerWidth + 1");
  } catch (e) { result.failure = e.message; }
  cdp.off(listen);
  await cdp.send("Target.closeTarget", { targetId }).catch(() => {});
  await cdp.send("Target.disposeBrowserContext", { browserContextId }).catch(() => {});
  return result;
}

(async () => {
  if (typeof WebSocket !== "function") { console.error("Node 22 or later is needed (a built-in WebSocket)."); process.exit(2); }
  if (!browsers.length) { console.error("No Chromium-family browser found; name one with --browser <path>."); process.exit(2); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-browser-smoke-")), base = "http://127.0.0.1:" + PORT;
  const children = [];
  let failed = false;
  const rows = [];
  try {
    children.push(await startServer(tmp));
    await makeHeroes(base, SIZES.map(z => "Player " + z.name));
    for (const exe of browsers) {
      const b = await launch(exe, tmp); children.push(b.child);
      const cdp = protocol(b.ws); await cdp.opened;
      const version = (await cdp.send("Browser.getVersion")).product;
      for (const size of SIZES) for (const [role, name] of [["dm", "Smoke DM"], ["player", "Player " + size.name]]) {
        const r = await screen(cdp, base, size, role, name);
        r.browser = version;
        const ok = r.joined && r.picture && r.hero !== false && r.overflow === false && !r.errors.length && !r.failure;
        if (!ok) failed = true;
        rows.push({ ...r, ok });
        console.log(`${ok ? "PASS" : "FAIL"}  ${version.padEnd(22)} ${size.name.padEnd(7)} ${role.padEnd(6)} joined=${r.joined} picture=${r.picture} hero=${r.hero} overflow=${r.overflow} ms=${r.ms}` +
          (r.errors.length ? " errors=" + JSON.stringify(r.errors) : "") + (r.failure ? " failure=" + r.failure : ""));
      }
      await cdp.send("Browser.close").catch(() => {});
      cdp.close();
    }
  } catch (e) { failed = true; console.error("smoke check stopped: " + e.message); }
  finally {
    // a browser leaves helper processes behind it: end the whole tree
    for (const c of children.reverse()) {
      try { if (process.platform === "win32" && c.pid) spawn("taskkill", ["/PID", String(c.pid), "/T", "/F"], { stdio: "ignore" }); else c.kill(); } catch {}
    }
    await sleep(3000);
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 }); }
    catch (e) { console.error("could not remove " + tmp + ": " + e.message); }
  }
  if (opt("--json")) fs.writeFileSync(opt("--json"), JSON.stringify(rows, null, 2));
  process.exit(failed ? 1 : 0);
})();
