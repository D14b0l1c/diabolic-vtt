// Run from repository root: node --test app/tests/connect-with-hero.test.js
// A player's screen names the hero it remembers when it connects (/api/events?...&hero=<sheet id>), so its very first hello is
// already that hero's view. A running server is asked: a hero that exists is taken, anything else is the same as no hero,
// the DM never has one, nothing of it is saved, and with vision off the hello is what it was.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const http = require("node:http");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { actionHeaders } = require("./server-test-kit.js"); // actions carry the sender's connection, as the page sends them

const app = path.join(__dirname, "..");
const DM = { "X-Role": "dm", "X-Name": "Test DM" };
// Only the start of a PNG is read for a campaign map's size: enough of a file to say 1000 x 1000.
function picture(width, height) {
  const b = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20);
  return b;
}
const HALL = "/content/Lairs/images/00%20Start%20map.png";
const WALLED = { version: 1, map: HALL, vision: { ambient: "bright", walls: [{ a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } }], doors: [], windows: [], lights: [] }, doorIds: [], lightIds: [] };
const sheet = (id, name, extra) => ({ id, name, cls: "Fighter", level: 3, hp: 20, hpMax: 20, ac: 14, ...extra });
const sorted = list => [...list].sort();
const strip = hello => { const { connection, ...you } = hello.you; return { ...hello, you }; };
async function until(what, check) {
  for (let i = 0; i < 400; i++) { try { const v = check(); if (v) return v; } catch {} await new Promise(r => setTimeout(r, 15)); }
  assert.fail("did not happen: " + what);
}

// The hall (1000 x 1000, 20 squares across) has a wall down the middle. Hero A (Player One) and Ghoul Left stand left of it,
// Hero B (Player Two) and Ghoul Right stand right. Beast is a monster sheet, Wolf an NPC sheet.
const ONE = ["Ghoul Left", "Hero A"], TWO = ["Ghoul Right", "Hero B"], TABLE = ["Ghoul Left", "Ghoul Right", "Hero A", "Hero B"];
async function fixture(t, { vision = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-connect-hero-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data);
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  fs.writeFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), picture(1000, 1000));
  const child = spawn(process.execPath, [path.join(app, "server.js")], {
    env: { ...process.env, PORT: "0", DATA_DIR: data, CONTENT_DIR: content, BOOKS_DIR: path.join(root, "books") }, stdio: ["ignore", "pipe", "pipe"] });
  let output = "", base = "";
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Server startup timeout: " + output)), 20000);
    child.stderr.on("data", b => { output += b; });
    child.stdout.on("data", b => { output += b; const m = output.match(/ on :(\d+) \(content /); if (m) { clearTimeout(timer); base = "http://127.0.0.1:" + m[1]; resolve(); } });
    child.once("error", e => { clearTimeout(timer); reject(e); });
    child.once("exit", () => { clearTimeout(timer); reject(Error("Server exited: " + output)); });
  });
  const streams = [];
  t.after(async () => {
    for (const s of streams) s.destroy();
    if (child.exitCode === null && child.signalCode === null) { const done = once(child, "exit"); child.kill(); await done; }
    fs.rmSync(root, { recursive: true, force: true });
  });
  const f = { base, data, file: path.join(data, "state.json") };
  f.action = async (a, who = "Test DM", role = "dm") => { const r = await fetch(base + "/api/action", { method: "POST", headers: await actionHeaders(base, role, who), body: JSON.stringify({ who, role, ...a }) }); return [r.status, await r.text()]; };
  f.dm = async a => { const [status, text] = await f.action(a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + text); };
  f.config = async body => {
    const r = await fetch(base + "/api/map-configuration", { method: "POST", headers: { ...DM, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(r.status, 200, body.type + ": " + await r.clone().text());
  };
  // A screen that stays connected. extra: the rest of the query, already encoded (for instance "&hero=hero-00a").
  f.screen = (role, name, extra = "") => new Promise((resolve, reject) => {
    const s = { messages: [], name };
    let rest = "";
    const req = http.get(base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + extra, res => {
      res.setEncoding("utf8");
      res.on("data", chunk => {
        rest += chunk;
        for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
          const m = JSON.parse(line.slice(6)); if (m.type !== "ping") s.messages.push(m);
          if (m.type === "hello") { s.hello = m; s.id = m.you.connection; resolve(s); }
        }
      });
      res.on("error", () => {});
    });
    req.on("error", reject); streams.push(req);
    s.close = () => req.destroy();
    s.last = type => s.messages.filter(m => m.type === type).at(-1);
    s.state = () => s.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
    s.names = (state = s.state()) => sorted(state.tokens.filter(k => k.map === HALL).map(k => k.name));
    s.play = id => f.action({ type: "playing", id, connection: s.id }, name, "player");
  });
  f.watcher = await f.screen("dm", "Test DM");
  await f.dm({ type: "autoFight", on: false }); // these tests place their own monsters and run their own turns: nothing comes or starts by itself
  // what everybody is shown about who plays which hero, once it reads as expected: name -> hero id (null: none)
  f.shown = (expected, screen = f.watcher) => until("presence " + JSON.stringify(expected), () => {
    const p = screen.last("presence");
    assert.deepEqual(Object.fromEntries(p.users.filter(u => !u.dm).map(u => [u.name, u.playing || null])), expected);
    return p.users;
  });
  f.saved = async () => {
    fs.rmSync(f.file, { force: true });
    await f.dm({ type: "move", id: "no-such-token", x: 0.5, y: 0.5 });
    return until("the game is saved", () => { const b = fs.readFileSync(f.file); JSON.parse(b.toString("utf8")); return b; });
  };
  const token = name => until("token " + name, () => f.watcher.state().tokens.find(k => k.name === name));
  await f.dm({ type: "grid", url: HALL, cols: 20 });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B") });
  await f.dm({ type: "sheet", sheet: sheet("wolf-001", "Wolf", { role: "npc" }) });
  await f.dm({ type: "sheet", sheet: sheet("beast-01", "Beast", { role: "monster" }) });
  await f.dm({ type: "move", id: (await token("Hero A")).id, x: 0.225, y: 0.525 });
  await f.dm({ type: "move", id: (await token("Hero B")).id, x: 0.775, y: 0.525 });
  await f.dm({ type: "add", name: "Ghoul Left", kind: "monster", map: HALL, x: 0.125, y: 0.225, hpMax: 10, url: "" });
  await f.dm({ type: "add", name: "Ghoul Right", kind: "monster", map: HALL, x: 0.875, y: 0.225, hpMax: 10, url: "" });
  await f.config({ type: "save", url: HALL, configuration: WALLED });
  if (vision) await f.config({ type: "toggle", url: HALL, enabled: true });
  return f;
}

test("a screen that connects with its hero is sent that hero's view in its very first hello", async t => {
  const f = await fixture(t);
  const table = await f.screen("player", "Table");
  assert.deepEqual(table.names(table.hello.state), TABLE, "no hero named: what the heroes see together");
  const one = await f.screen("player", "Player One", "&hero=hero-00a");
  assert.deepEqual(one.names(one.hello.state), ONE, "Hero A's side of the wall only");
  // a hero is named by its id, whoever owns it, as with the playing action
  const two = await f.screen("player", "Player Two", "&hero=hero-00b"), other = await f.screen("player", "Visitor", "&hero=hero-00b");
  assert.deepEqual(two.names(two.hello.state), TWO);
  assert.deepEqual(other.names(other.hello.state), TWO);
  // the Online list has it without a playing action having been sent
  assert.deepEqual(one.messages.filter(m => m.type === "state"), [], "nothing but the hello was needed");
  await f.shown({ Table: null, "Player One": "hero-00a", "Player Two": "hero-00b", Visitor: "hero-00b" });
  // the hello itself says nothing new about it
  assert.deepEqual(Object.keys(one.hello), ["type", "you", "game", "catalog", "state"]);
  assert.deepEqual(one.hello.you, { name: "Player One", connection: one.id, dm: false });
  // the playing action works as before: the page sends the same hero again after the hello, then another, then none
  assert.deepEqual(await one.play("hero-00a"), [204, ""]);
  await f.shown({ Table: null, "Player One": "hero-00a", "Player Two": "hero-00b", Visitor: "hero-00b" });
  assert.deepEqual(one.names(), ONE);
  assert.deepEqual(await one.play("hero-00b"), [204, ""]);
  await until("Hero B's view", () => one.names().join() === TWO.join());
  await f.shown({ Table: null, "Player One": "hero-00b", "Player Two": "hero-00b", Visitor: "hero-00b" });
  assert.deepEqual(await one.play(""), [204, ""]);
  await until("the table view", () => one.names().join() === TABLE.join());
  await f.shown({ Table: null, "Player One": null, "Player Two": "hero-00b", Visitor: "hero-00b" });
});

test("of two screens under one name, the one that connected with a hero last is the one shown", async t => {
  const f = await fixture(t);
  const first = await f.screen("player", "Player One", "&hero=hero-00a");
  await f.shown({ "Player One": "hero-00a" });
  const second = await f.screen("player", "Player One", "&hero=hero-00b");
  await f.shown({ "Player One": "hero-00b" });
  assert.deepEqual(first.names(), ONE, "each screen keeps its own view");
  assert.deepEqual(second.names(), TWO);
  second.close();
  await f.shown({ "Player One": "hero-00a" });
  first.close();
  await f.shown({});
});

test("an id that names no hero is the same as no hero", async t => {
  const f = await fixture(t);
  const odd = {
    "an unknown id": "&hero=hero-00z",
    "a monster sheet": "&hero=beast-01",
    "an NPC sheet": "&hero=wolf-001",
    "nothing": "&hero=",
    "an over-long value": "&hero=" + "hero-00a".repeat(40),
    "a very long value": "&hero=" + "a".repeat(6000),
    "a hero's id with more after it": "&hero=hero-00a%20",
    "a hero's id with more before it": "&hero=%00hero-00a",
    "a hero's id in other letters": "&hero=HERO-00A",
    "a name of the object's own": "&hero=constructor",
    "another": "&hero=__proto__",
    "a list": "&hero[]=hero-00a",
    "a path": "&hero=..%2F..%2Fstate.json",
    "two heroes": "&hero=hero-00a&hero=hero-00b",
    "the same hero twice": "&hero=hero-00a&hero=hero-00a",
  };
  let n = 0;
  for (const [what, extra] of Object.entries(odd)) {
    const name = "Guest " + (++n), s = await f.screen("player", name, extra);
    assert.deepEqual(s.names(s.hello.state), TABLE, what + ": the table view");
    const users = await until(name + " is online", () => { const p = f.watcher.last("presence"), u = p.users.find(u => u.name === name); return u && p.users; });
    assert.deepEqual(JSON.parse(JSON.stringify(users.find(u => u.name === name))), { name, dm: false }, what + ": no hero in the Online list");
    s.close();
  }
  // the server is still there and still takes a good one
  const good = await f.screen("player", "Player One", "&hero=hero-00a");
  assert.deepEqual(good.names(good.hello.state), ONE);
  // a hero that stops being one is no hero from then on, and is not taken at the next connect
  await f.dm({ type: "sheet", sheet: sheet("hero-00a", "Hero A", { role: "npc" }) });
  const late = await f.screen("player", "Player Three", "&hero=hero-00a");
  assert.deepEqual(late.names(late.hello.state), TWO, "the table view of the one hero left");
  await until("no hero shown", () => f.watcher.last("presence").users.filter(u => u.playing).length === 0);
});

test("the DM never gets a hero", async t => {
  const f = await fixture(t);
  const dm = await f.screen("dm", "Test DM", "&hero=hero-00a");
  const all = sorted([...TABLE]);
  assert.deepEqual(dm.names(dm.hello.state), all, "the DM is sent every token");
  const plain = await f.screen("dm", "Test DM");
  assert.deepEqual(strip(dm.hello), strip(plain.hello), "the DM's hello is the same with and without it");
  const other = await f.screen("dm", "Second DM", "&hero=hero-00a");
  const users = await until("the second DM is online", () => { const p = f.watcher.last("presence"); return p.users.some(u => u.name === "Second DM") && p.users; });
  assert.deepEqual(JSON.parse(JSON.stringify(users)), [{ name: "Test DM", dm: true }, { name: "Second DM", dm: true }]);
  assert.deepEqual(other.names(other.hello.state), all);
});

test("nothing of it is saved: state.json is the same bytes", async t => {
  const f = await fixture(t);
  const before = await f.saved();
  const one = await f.screen("player", "Player One", "&hero=hero-00a"), two = await f.screen("player", "Player Two", "&hero=hero-00b");
  await f.screen("player", "Guest", "&hero=beast-01"); await f.screen("dm", "Test DM", "&hero=hero-00a");
  await f.shown({ "Player One": "hero-00a", "Player Two": "hero-00b", Guest: null });
  const after = await f.saved();
  assert.ok(before.equals(after), "byte for byte");
  for (const id of [one.id, two.id]) assert.equal(after.includes(id), false, "no connection id is written");
  assert.deepEqual(fs.readdirSync(f.data).filter(n => !/^state\.json(\.tmp)?$/.test(n)).filter(n => fs.statSync(path.join(f.data, n)).isFile()), [], "and no other file is written for it");
});

test("with vision off the hello is the same with and without a hero; only the Online list differs", async t => {
  const f = await fixture(t, { vision: false });
  const without = await f.screen("player", "Player One");
  await f.shown({ "Player One": null });
  without.close();
  await f.shown({});
  const withHero = await f.screen("player", "Player One", "&hero=hero-00a");
  await f.shown({ "Player One": "hero-00a" });
  // only the creatures differ: with a screen playing a hero the group looks through that hero (monsters-in-view.test.js)
  const rest = hello => { const c = structuredClone(strip(hello)); delete c.state.tokens; return c; };
  assert.deepEqual(rest(withHero.hello), rest(without.hello));
  assert.ok(withHero.names(withHero.hello.state).every(n => TABLE.includes(n)) && withHero.names(withHero.hello.state).includes("Hero A"), "nothing but public tokens");
  assert.equal(JSON.stringify(strip(withHero.hello)).includes("heroId"), false);
  const bad = await f.screen("player", "Player One", "&hero=beast-01");
  assert.deepEqual(rest(bad.hello), rest(without.hello));
});

test("the page puts the remembered hero in the address it connects to, a player's only", () => {
  const source = fs.readFileSync(path.join(app, "client", "app.js"), "utf8");
  const start = source.indexOf("function connect()"), end = source.indexOf("es.onmessage", start);
  const remembered = source.slice(source.indexOf("function rememberedHero()"), source.indexOf("\n", source.indexOf("function rememberedHero()")));
  assert.ok(start >= 0 && end > start && remembered.length > 30);
  const urls = [];
  const run = (role, stored, guest) => {
    const store = { "dvtt-play": stored };
    const context = { me: { role, name: "Player One", guest }, deviceId: () => "device-1", window: {},
      localStorage: { getItem: k => (k in store && store[k] != null ? store[k] : null) }, sessionStorage: { getItem: () => null }, EventSource: function (url) { urls.push(url); } };
    require("node:vm").runInNewContext(remembered + "\n" + source.slice(start, end) + "}\nconnect();", context);
    return urls.at(-1);
  };
  assert.equal(run("player", "hero-00a"), "/api/events?role=player&name=Player%20One&hero=hero-00a");
  assert.equal(run("player", "a b&c"), "/api/events?role=player&name=Player%20One&hero=a%20b%26c", "encoded");
  assert.equal(run("player", null), "/api/events?role=player&name=Player%20One", "nothing remembered: as before");
  assert.equal(run("player", ""), "/api/events?role=player&name=Player%20One");
  assert.equal(run("player", "hero-00a", true), "/api/events?role=player&name=Player%20One&guest=1&device=device-1&hero=hero-00a");
  assert.equal(run("dm", "hero-00a"), "/api/events?role=dm&name=Player%20One", "the DM names none");
});
