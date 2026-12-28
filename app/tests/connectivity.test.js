// Run from repository root: node --test app/tests/connectivity.test.js
// Phase 12, offline and remote connectivity. The tabletop is played on a home network that may have no internet at all:
//  - the page, its scripts, styles and pictures and the server load nothing from another site (the client and server code is
//    scanned for addresses of other sites, and the security policy allows the app's own address only);
//  - a whole evening's requests are played on a server whose machine has no network (net-guard.js: every outgoing connection
//    and name lookup fails and is written down), and the server never tries to reach anything;
//  - a screen whose connection drops (a laptop lid, a phone out of Wi-Fi) comes back with a fresh hello that holds everything
//    that happened while it was away, as the browser's own event-stream reconnect does;
//  - the server restarting mid-session: the screens retry until it answers, and every screen comes back to the same game.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { assuranceServer, sheet, until } = require("./performance/assurance-kit.js");
const { fixture } = require("./darkness-kit.js");
const LocalAi = require("../engine/local-ai.js");

const APP = path.join(__dirname, "..");
const CLIENT = path.join(APP, "client");
const GUARD = path.join(__dirname, "net-guard.js").replace(/\\/g, "/"); // NODE_OPTIONS reads backslashes as escapes
const W3_NAMESPACE = /^https?:\/\/www\.w3\.org\//; // an SVG or XML namespace name, never fetched
const EXTERNAL = /(?:https?:)?\/\/[a-z0-9][\w.-]*\.[a-z]{2,}[^\s"'`)<>]*/gi;

// the code without its comments, so a link in an explanation is not taken for a request (strings are kept as they are)
function stripComments(src, css = false) {
  let out = "", i = 0, quote = null;
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (quote) { out += c; if (c === "\\") { out += n || ""; i += 2; continue; } if (c === quote) quote = null; i++; continue; }
    if (c === '"' || c === "'" || (!css && c === "`")) { quote = c; out += c; i++; continue; }
    if (c === "/" && n === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 2; continue; }
    if (!css && c === "/" && n === "/" && !/[\w)\]]\s*$/.test(out.slice(-3)) && src[i - 1] !== ":") { const e = src.indexOf("\n", i); i = e < 0 ? src.length : e; continue; }
    out += c; i++;
  }
  return out;
}
const files = (dir, ext) => fs.readdirSync(dir).filter(f => ext.test(f)).map(f => path.join(dir, f));

test("offline: the page loads nothing from another site (HTML, styles and the page's scripts are scanned)", t => {
  const found = [];
  // HTML: a src, a style sheet, a picture, a frame or a form to another site is a request the page makes on its own. A plain
  // link the person clicks (<a href> opening a new tab) is not, and is listed so a reader sees what the page links to.
  const clicked = [];
  for (const f of files(CLIENT, /\.html$/)) {
    const html = fs.readFileSync(f, "utf8").replace(/<!--[\s\S]*?-->/g, "");
    for (const m of html.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)) {
      const [, tag, attrs] = m;
      for (const a of attrs.matchAll(/\b(src|href|srcset|poster|data|action|formaction|background)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi)) {
        const value = a[2].replace(/^["']|["']$/g, "");
        if (!/^(?:https?:)?\/\//i.test(value.trim())) continue;
        if (tag.toLowerCase() === "a" && a[1].toLowerCase() === "href") { clicked.push(path.basename(f) + ": " + value); continue; }
        found.push(path.basename(f) + ": <" + tag + " " + a[1] + "=" + value + ">");
      }
    }
    for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) if (/url\(\s*["']?(?:https?:)?\/\/|@import/i.test(m[1])) found.push(path.basename(f) + ": an inline style loads from elsewhere");
  }
  // style sheets: url(...) and @import to another site
  for (const f of files(CLIENT, /\.css$/)) {
    const css = stripComments(fs.readFileSync(f, "utf8"), true);
    for (const m of css.matchAll(/url\(\s*["']?((?:https?:)?\/\/[^)"']+)/gi)) found.push(path.basename(f) + ": url(" + m[1] + ")");
    for (const m of css.matchAll(/@import\s+[^;]*/gi)) found.push(path.basename(f) + ": " + m[0]);
  }
  // the page's scripts: any address of another site in the code (not in a comment) is reported, except an XML namespace name
  // and the one line of setup text the DM's assistant panel shows (an address for the deployment's own settings, never fetched)
  const shownText = { "local-ai.js": 1 };
  for (const f of files(CLIENT, /\.js$/)) {
    const code = stripComments(fs.readFileSync(f, "utf8")), base = path.basename(f);
    const hits = [...code.matchAll(/["'`]((?:https?:)?\/\/[^"'`\s]+)/gi)].map(m => m[1]).filter(u => !W3_NAMESPACE.test(u));
    const allowed = shownText[base] || 0;
    if (hits.length > allowed) found.push(base + ": " + hits.join(", "));
    for (const m of code.matchAll(/\b(?:fetch|EventSource|WebSocket|importScripts|sendBeacon)\s*\(\s*["'`]((?:https?:)?\/\/[^"'`]+)/gi)) found.push(base + ": requests " + m[1]);
    for (const m of code.matchAll(/\bimport\s*(?:\(|[^;]*?\bfrom)\s*["'`]((?:https?:)?\/\/[^"'`]+)/gi)) found.push(base + ": imports " + m[1]);
  }
  assert.deepEqual(found, [], "the page must load nothing from another site");
  // the assistant panel's line is text for the DM to copy, not a request: the panel asks only the tabletop's own routes
  const panel = fs.readFileSync(path.join(CLIENT, "local-ai.js"), "utf8");
  for (const m of panel.matchAll(/host\.fetch\(\s*([^,)]+)/g)) assert.doesNotMatch(m[1], /\/\//, "the panel asks " + m[1]);
  t.diagnostic("links a person may click (open in a new tab, nothing is loaded by the page): " + (clicked.join("; ") || "none"));
  for (const c of clicked) assert.ok(/target="?_blank/.test(fs.readFileSync(path.join(CLIENT, c.split(":")[0]), "utf8")), c);
});

test("offline: the server and engine reach out to nothing, except the DM's optional assistant, which is off unless its address is set", async () => {
  const sources = [path.join(APP, "server.js"), path.join(APP, "version.js"), ...files(path.join(APP, "engine"), /\.js$/), ...files(path.join(APP, "storage", "legacy"), /\.js$/)];
  const reaching = [];
  // the addresses the license credits of the built-in collections have to name: text that goes with the material, never fetched
  const credits = { "built-in-packs.js": /^https:\/\/(dnd\.wizards\.com\/resources\/systems-reference-document|creativecommons\.org\/licenses\/by(-nc)?\/4\.0\/legalcode)\.?$/ };
  for (const f of sources) {
    const code = stripComments(fs.readFileSync(f, "utf8")), base = path.basename(f);
    for (const m of code.matchAll(/require\(\s*["'](?:node:)?(https|http2|net|tls|dgram|dns)["']\s*\)/g)) reaching.push(base + " loads " + m[1]);
    for (const m of code.matchAll(/\bhttp\.(request|get)\s*\(/g)) reaching.push(base + " calls http." + m[1]);
    if (/\bfetch\s*\(/.test(code) && base !== "local-ai.js") reaching.push(base + " calls fetch");
    for (const m of code.matchAll(EXTERNAL)) if (!W3_NAMESPACE.test(m[0]) && !/^\/\/(x|localhost)\b/.test(m[0].replace(/^https?:/, "")) && !(credits[base] && credits[base].test(m[0]))) reaching.push(base + " names " + m[0]);
  }
  assert.deepEqual(reaching, [], "the server must not reach another machine on its own");
  // the assistant, with no address set: answers "off" and never calls fetch
  let calls = 0;
  const ai = LocalAi.create({ env: {}, fetch: async () => { calls++; throw Error("no network"); } });
  const status = await ai.status();
  assert.equal(calls, 0, "no request with the assistant off");
  assert.equal(status.enabled, false, JSON.stringify(status));
});

test("offline: the network guard really refuses every connection, lookup and fetch to another machine", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-net-")), log = path.join(root, "net.log");
  try {
    const script = `const net=require("net"),dns=require("dns");
      const s=net.connect(80,"192.0.2.1");s.on("error",e=>console.log("connect",e.code));
      dns.lookup("example.invalid",e=>console.log("lookup",e&&e.code));
      fetch("http://192.0.2.1/").catch(e=>console.log("fetch",e.cause&&e.cause.code));
      const l=net.createServer().listen(0,"127.0.0.1",()=>{const c=net.connect(l.address().port,"127.0.0.1",()=>{console.log("local ok");c.end();l.close();});});`;
    const r = spawnSync(process.execPath, ["-e", script], { env: { ...process.env, NODE_OPTIONS: `--require "${GUARD}"`, NET_GUARD_LOG: log }, encoding: "utf8", timeout: 20000 });
    assert.equal(r.status, 0, r.stderr);
    for (const line of ["connect ENETUNREACH", "lookup ENOTFOUND", "fetch ENETUNREACH", "local ok"]) assert.ok(r.stdout.includes(line), line + " in: " + r.stdout);
    const noted = fs.readFileSync(log, "utf8").trim().split("\n").sort();
    assert.deepEqual(noted, ["connect 192.0.2.1:80", "fetch 192.0.2.1", "lookup example.invalid"]);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("offline: a whole session on the Halloween campaign, on a machine with no network, never reaches out", { timeout: 120000 }, async t => {
  const log = path.join(os.tmpdir(), "vtt-net-" + process.pid + "-" + Date.now() + ".log");
  t.after(() => fs.rmSync(log, { force: true }));
  const env = { NODE_OPTIONS: `--require "${GUARD}"`, NET_GUARD_LOG: log, GAME_TITLE: "Halloween Haunted Mansion" };
  for (const k of Object.keys(process.env)) if (/_URL$/.test(k)) env[k] = ""; // no optional outside service is configured
  const s = await assuranceServer(t, { campaign: "halloween-haunted-mansion", env });
  // the page and everything it names
  const page = await fetch(s.base + "/");
  assert.equal(page.status, 200);
  const html = await page.text(), assets = new Set(["/engine/bundle.js", "/api/catalog", "/api/rules-catalog", "/api/openapi.json", "/api/docs", "/api/health", "/api/version", "/api/games/running"]);
  for (const m of html.matchAll(/\b(?:src|href)="(\/[^"/][^"]*)"/g)) assets.add(m[1].replace(/[?#].*$/, ""));
  assert.ok(assets.size > 12, "the page names its scripts and styles: " + [...assets].join(" "));
  const bad = [];
  for (const a of assets) { const r = await fetch(s.base + a); await r.arrayBuffer(); if (r.status !== 200) bad.push(a + " " + r.status); }
  assert.deepEqual(bad, []);
  // a table: the DM, two players with heroes; moves, rolls, chat, vision on, room pictures, the assistant's status
  const dm = await s.screen("dm", "Test DM"), hall = dm.hello.catalog.maps.find(m => m.name === "00 Start");
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await s.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B") });
  const one = await s.screen("player", "Player One", "&hero=hero-00a"), two = await s.screen("player", "Player Two", "&hero=hero-00b");
  await s.sync(dm, one, two);
  const heroA = dm.state().tokens.find(k => k.sheetId === "hero-00a");
  for (let i = 0; i < 20; i++) {
    const [status] = await s.action({ type: "move", id: heroA.id, x: heroA.x + (i % 2 ? 0.01 : 0), y: heroA.y }, "Player One", "player");
    assert.ok(status === 204 || status === 200, "move " + status);
    await s.action({ type: "roll", expr: "1d20+3", label: "check " + i }, "Player Two", "player");
    await s.dm({ type: "chat", text: "line " + i });
  }
  const conf = await fetch(s.base + "/api/map-configuration", { method: "POST", headers: { "x-connection": dm.id, "Content-Type": "application/json" }, body: JSON.stringify({ type: "toggle", url: hall.url, enabled: true }) });
  assert.equal(conf.status, 200, await conf.text());
  await s.sync(dm, one, two);
  for (const m of dm.hello.catalog.maps.slice(0, 5)) { const r = await fetch(s.base + m.url + "?ck=" + dm.hello.you.contentKey); await r.arrayBuffer(); assert.equal(r.status, 200, m.url); }
  const ai = await fetch(s.base + "/api/local-ai/status", { headers: { "x-connection": dm.id } });
  assert.equal(ai.status, 200);
  assert.equal((await ai.json()).enabled, false, "the assistant is off with no address set");
  const health = await s.health();
  assert.equal(health.ok, true);
  assert.ok(s.alive(), s.output);
  const reached = fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim() : "";
  assert.equal(reached, "", "the server tried to reach another machine");
  t.diagnostic("offline session: " + assets.size + " page files and routes, 60 actions, vision on, 5 room pictures, 0 outgoing connections");
});

// ----- remote connectivity: the event stream -----

test("reconnect: a screen whose network drops comes back to everything that happened while it was away", { timeout: 60000 }, async t => {
  const f = await fixture(t);
  const { one, two } = await f.players();
  const before = one.state().tokens.find(k => k.name === "Hero A");
  // Player One's connection drops; the table plays on
  one.res.destroy();
  await f.move("Hero A", 0.125, 0.525); // the DM moves Player One's hero
  await f.dm({ type: "chat", text: "said while Player One was away" });
  await f.dm({ type: "roll", expr: "1d20", label: "rolled while away" });
  await f.sync(two, f.watcher);
  await until("the dropped screen is gone from the server", async () => (await (await fetch(f.base + "/api/health")).json()).clients === 4 || null); // the DM's two, Player Two, the table
  // the browser reconnects (EventSource does it by itself) with the same name and hero: the hello is the game as it is now
  const back = await f.screen("player", "Player One", "hero-00a");
  const now = back.state().tokens.find(k => k.name === "Hero A");
  assert.notDeepEqual([now.x, now.y], [before.x, before.y], "the move made while away is there");
  assert.deepEqual([now.x, now.y], [0.125, 0.525]);
  assert.ok(back.said("said while Player One was away"), "the chat line said while away is in the hello's chat");
  assert.ok(back.hello.state.chat.some(e => /rolled while away/.test(JSON.stringify(e))), "the roll made while away is in the hello's chat");
  assert.ok(back.state().sight, "the hero's sight is sent again");
  assert.ok(back.state().explored, "what the hero explored is sent again");
  assert.notEqual(back.id, one.id, "a new connection id: the page sends the new one with its next action");
  // and it plays on: its own hero moves with the new connection
  assert.deepEqual(await f.action({ type: "move", id: f.token("Hero A").id, x: 0.2, y: 0.5 }, "Player One", "player"), [204, ""]);
  await f.sync(back, two, f.watcher);
  assert.deepEqual([back.state().tokens.find(k => k.name === "Hero A").x, f.token("Hero A").x], [0.2, 0.2]);
});

test("reconnect: the server restarts mid-session; every screen retries until it answers and comes back to the same game", { timeout: 90000 }, async t => {
  const f = await fixture(t);
  const { one, two } = await f.players();
  await f.move("Hero A", 0.175, 0.475);
  await f.dm({ type: "chat", text: "before the restart" });
  await f.sync(one, two, f.watcher);
  const explored = { one: one.state().explored, two: two.state().explored };
  const ended = c => new Promise(resolve => { if (c.res.destroyed || c.res.readableEnded) return resolve(); c.res.once("close", resolve); });
  const closing = [one, two, f.watcher].map(ended);
  await f.saved();
  await f.stop();
  await Promise.all(closing); // every screen sees its stream end, as a browser does when the server goes away
  // while the server is down a screen's retry is refused, as the browser's is
  const down = await fetch(f.base + "/api/health").then(() => "answered", e => (e.cause && e.cause.code) || e.name);
  assert.notEqual(down, "answered", "the server is down");
  await f.start();
  // the retries: each screen asks again until the server answers (a browser retries every few seconds)
  const retry = async (role, name, hero) => { for (let i = 0; ; i++) { try { return await f.screen(role, name, hero); } catch (e) { if (i > 40) throw e; await new Promise(r => setTimeout(r, 250)); } } };
  const dm = await retry("dm", "Test DM"), a = await retry("player", "Player One", "hero-00a"), b = await retry("player", "Player Two", "hero-00b");
  f.watcher = dm;
  await f.sync(dm, a, b);
  assert.deepEqual([f.token("Hero A").x, f.token("Hero A").y], [0.175, 0.475], "the move before the restart is kept");
  assert.ok(a.said("before the restart") && b.said("before the restart"), "the chat is kept");
  assert.equal(a.state().explored, explored.one, "what Player One's hero explored is kept");
  assert.equal(b.state().explored, explored.two, "what Player Two's hero explored is kept");
  const h = await (await fetch(f.base + "/api/health")).json();
  assert.equal(h.ok, true);
  assert.equal(h.clients, 4, "the three screens and the actions' DM connection, nothing left of the old ones");
  // and play goes on
  assert.deepEqual(await f.action({ type: "move", id: f.token("Hero B").id, x: 0.825, y: 0.475 }, "Player Two", "player"), [204, ""]);
  await f.sync(dm);
  assert.deepEqual([f.token("Hero B").x, f.token("Hero B").y], [0.825, 0.475], "a move after the restart");
});
