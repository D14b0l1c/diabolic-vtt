// Run from repository root: node --test app/tests/connection-hero.test.js
// Every screen has its own hero. A running server is asked by several screens: each connection is given an id that only it is
// told, a hero choice is kept for the connection that made it (two screens under one name each keep their own), a choice with
// an id the server does not know or that belongs to somebody else is refused, a new connection gets a new id, nothing of it
// is saved, and a player's screen is sent nothing new apart from its own id.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const http = require("node:http");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { actionHeaders, said } = require("./server-test-kit.js"); // actions carry the sender's connection, as the page sends them

const app = path.join(__dirname, "..");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const REFUSED = "This screen is not connected under that name. Reload the page.";
const plain = v => JSON.parse(JSON.stringify(v));
const sheet = (id, name) => ({ id, name, cls: "Fighter", level: 3, hp: 20, hpMax: 20, ac: 14 });
// wait for something that is on its way (a message, a file); it is asked again until it is there
async function until(what, check) {
  for (let i = 0; i < 400; i++) { const v = check(); if (v) return v; await new Promise(r => setTimeout(r, 15)); }
  assert.fail("did not happen: " + what);
}

// One room, the DM connected, Player One with Hero A and Hero B, Player Two with Hero C.
async function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-connection-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data);
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  fs.writeFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), png);
  const child = spawn(process.execPath, [path.join(app, "server.js")], {
    env: { ...process.env, PORT: "0", DATA_DIR: data, CONTENT_DIR: content, BOOKS_DIR: path.join(root, "books") }, stdio: ["ignore", "pipe", "pipe"] });
  let output = "", base = "";
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Server startup timeout: " + output)), 10000);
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
  f.action = async (a, who = "Test DM", role = "dm") => { const r = await fetch(base + "/api/action", { method: "POST", headers: await actionHeaders(base, role, who), body: JSON.stringify({ who, role, ...a }) }); return [r.status, said(await r.text())]; };
  f.dm = async a => { const [status, text] = await f.action(a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + text); };
  // A screen that stays connected: every message it is sent. id is the connection id its hello gave it.
  f.screen = (role, name) => new Promise((resolve, reject) => {
    const s = { raw: "", messages: [], name };
    let rest = "";
    const req = http.get(base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name), res => {
      res.setEncoding("utf8");
      res.on("data", chunk => {
        s.raw += chunk; rest += chunk;
        for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
          const m = JSON.parse(line.slice(6)); if (m.type !== "ping") s.messages.push(m);
          if (m.type === "hello") { s.hello = m; s.id = m.you.connection; resolve(s); }
        }
      });
      res.on("error", () => {});
    });
    req.on("error", reject); streams.push(req);
    s.last = type => s.messages.filter(m => m.type === type).at(-1);
    s.close = () => req.destroy();
    // this screen says which hero it plays, the way the page does: with its own connection id unless another is given
    s.play = (id, connection = s.id, who = name) => f.action({ type: "playing", id, connection }, who, "player");
  });
  f.watcher = await f.screen("dm", "Test DM");
  // what everybody is shown about who plays which hero, once it reads as expected: name -> hero id (null: none)
  f.shown = (expected, screen = f.watcher) => until("presence " + JSON.stringify(expected), () => {
    const p = screen.last("presence"); if (!p) return false;
    const got = Object.fromEntries(p.users.filter(u => !u.dm).map(u => [u.name, u.playing || null]));
    try { assert.deepEqual(got, expected); return p.users; } catch { return false; }
  });
  // The game is written to state.json a moment after an action. The file is taken away and an action that changes nothing is
  // sent, so the bytes that come back are what the server holds now, written the same way every time.
  f.saved = async () => {
    fs.rmSync(f.file, { force: true });
    await f.dm({ type: "move", id: "no-such-token", x: 0.5, y: 0.5 });
    return until("the game is saved", () => { try { const b = fs.readFileSync(f.file); JSON.parse(b.toString("utf8")); return b; } catch { return false; } });
  };
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00b", "Hero B") });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00c", "Hero C") });
  return f;
}

test("every connection is told its own id, and nobody else's", async t => {
  const f = await fixture(t);
  const one = await f.screen("player", "Player One"), same = await f.screen("player", "Player One"), two = await f.screen("player", "Player Two");
  await f.shown({ "Player One": null, "Player Two": null });
  const ids = [f.watcher.id, one.id, same.id, two.id];
  for (const id of ids) assert.match(id, UUID);
  assert.equal(new Set(ids).size, 4, "each connection has its own, two screens under one name too");
  await one.play("hero-00a"); await same.play("hero-00b"); await two.play("hero-00c");
  await f.shown({ "Player One": "hero-00b", "Player Two": "hero-00c" });
  await f.shown({ "Player One": "hero-00b", "Player Two": "hero-00c" }, two);
  for (const s of [f.watcher, one, same, two]) {
    assert.equal(s.raw.split(s.id).length, 2, "a screen is told its own id once, in its hello");
    for (const other of ids.filter(id => id !== s.id)) assert.equal(s.raw.includes(other), false, "and never another screen's");
  }
});

test("two screens under one name each keep their own hero", async t => {
  const f = await fixture(t);
  const first = await f.screen("player", "Player One"), second = await f.screen("player", "Player One");
  assert.deepEqual(await first.play("hero-00a"), [204, ""]);
  await f.shown({ "Player One": "hero-00a" });
  assert.deepEqual(await second.play("hero-00b"), [204, ""]);
  // others are shown one hero for a name: the one chosen last
  assert.deepEqual(plain(await f.shown({ "Player One": "hero-00b" })), [{ name: "Test DM", dm: true }, { name: "Player One", dm: false, playing: "hero-00b" }]);
  // the second screen's choice did not replace the first screen's: when the second screen chooses nobody, or leaves, the first one's hero is still there
  await second.play("");
  await f.shown({ "Player One": "hero-00a" });
  await second.play("hero-00b");
  await f.shown({ "Player One": "hero-00b" });
  second.close();
  await f.shown({ "Player One": "hero-00a" });
  // and the other way round: the first screen leaves, a third one's choice stays
  const third = await f.screen("player", "Player One");
  await third.play("hero-00b");
  await f.shown({ "Player One": "hero-00b" });
  await first.play("hero-00a");
  await f.shown({ "Player One": "hero-00a" });
  first.close();
  await f.shown({ "Player One": "hero-00b" });
  // a choice goes with its connection: the last screen leaves and nothing is remembered for the name
  third.close();
  await f.shown({});
  const again = await f.screen("player", "Player One");
  await f.shown({ "Player One": null });
  assert.deepEqual(again.hello.you, { name: "Player One", connection: again.id, dm: false });
});

test("a screen that connects again gets a new id, and the old one no longer works", async t => {
  const f = await fixture(t);
  const before = await f.screen("player", "Player One");
  await before.play("hero-00a");
  await f.shown({ "Player One": "hero-00a" });
  before.close();
  await f.shown({});
  const after = await f.screen("player", "Player One");
  assert.match(after.id, UUID);
  assert.notEqual(after.id, before.id);
  await f.shown({ "Player One": null }); // the hero is not carried over: the screen has to say it again
  assert.deepEqual(await after.play("hero-00b", before.id), [400, REFUSED]);
  assert.deepEqual(await after.play("hero-00a"), [204, ""]);
  await f.shown({ "Player One": "hero-00a" });
  assert.deepEqual(await after.play("hero-00b", before.id), [400, REFUSED]);
  // something that does arrive, sent after the refusals: what was shown before them is still what is shown
  const two = await f.screen("player", "Player Two");
  await two.play("hero-00c");
  await f.shown({ "Player One": "hero-00a", "Player Two": "hero-00c" });
});

test("an id the server does not know, or one that is somebody else's, is refused and changes nothing", async t => {
  const f = await fixture(t);
  const one = await f.screen("player", "Player One"), two = await f.screen("player", "Player Two");
  await one.play("hero-00a"); await two.play("hero-00c");
  await f.shown({ "Player One": "hero-00a", "Player Two": "hero-00c" });
  const seen = f.watcher.messages.length, bytes = await f.saved();
  const tries = [
    ["Player One", "player", { connection: "00000000-0000-4000-8000-000000000000" }], // nobody's
    ["Player One", "player", {}], ["Player One", "player", { connection: "" }], ["Player One", "player", { connection: null }],
    ["Player One", "player", { connection: [one.id] }], ["Player One", "player", { connection: { id: one.id } }], ["Player One", "player", { connection: one.id.toUpperCase() }],
    ["Player Two", "player", { connection: one.id }], // another name's connection
    ["Player One", "player", { connection: two.id }],
    ["Player One", "player", { connection: f.watcher.id }], // the DM's connection has no hero
    ["Test DM", "player", { connection: f.watcher.id }],
    ["", "player", { connection: one.id }],
  ];
  for (const [who, role, extra] of tries)
    assert.deepEqual(await f.action({ type: "playing", id: "hero-00b", ...extra }, who, role), [400, REFUSED], JSON.stringify([who, extra]));
  // the DM plays no hero, with whatever id: answered like before, nothing kept
  assert.deepEqual(await f.action({ type: "playing", id: "hero-00b", connection: f.watcher.id }), [204, ""]);
  assert.deepEqual(await f.action({ type: "playing", id: "hero-00b", connection: one.id }), [204, ""]);
  // a body that only claims to be the DM, from no DM connection, is a player and gains nothing by it
  const claimed = await fetch(f.base + "/api/action", { method: "POST", body: JSON.stringify({ type: "playing", id: "hero-00b", connection: one.id, who: "Test DM", role: "dm" }) });
  assert.deepEqual([claimed.status, said(await claimed.text())], [400, REFUSED]);
  assert.deepEqual(await f.saved(), bytes, "the saved game is the same");
  // each screen's own choice is still its own: Player Two leaves and Player One's hero is the one from before
  two.close();
  const users = await f.shown({ "Player One": "hero-00a" });
  assert.deepEqual(plain(users), [{ name: "Test DM", dm: true }, { name: "Player One", dm: false, playing: "hero-00a" }]);
  assert.equal(f.watcher.messages.slice(seen).some(m => m.type === "presence" && m.users.some(u => u.playing === "hero-00b")), false, "nobody was ever shown the refused hero");
  // the right id still works afterwards, and a sheet that is no hero is no choice
  assert.deepEqual(await one.play("hero-00b"), [204, ""]);
  await f.shown({ "Player One": "hero-00b" });
  await f.dm({ type: "sheet", sheet: { ...sheet("npc-0001", "Test Keeper"), role: "npc" } });
  assert.deepEqual(await one.play("npc-0001"), [204, ""]);
  await f.shown({ "Player One": null });
});

test("hero choices are not saved: state.json is the same bytes with and without them", async t => {
  const f = await fixture(t);
  const one = await f.screen("player", "Player One"), same = await f.screen("player", "Player One"), two = await f.screen("player", "Player Two");
  await f.shown({ "Player One": null, "Player Two": null });
  const before = await f.saved();
  assert.equal(JSON.parse(before.toString("utf8")).sheets.length, 3);
  await one.play("hero-00a"); await same.play("hero-00b"); await two.play("hero-00c");
  await f.shown({ "Player One": "hero-00b", "Player Two": "hero-00c" });
  const after = await f.saved();
  assert.ok(before.equals(after), "byte for byte");
  for (const id of [one.id, same.id, two.id, f.watcher.id]) assert.equal(after.includes(id), false, "no connection id is written");
  assert.deepEqual(fs.readdirSync(f.data).filter(n => !/^state\.json(\.tmp)?$/.test(n)).filter(n => fs.statSync(path.join(f.data, n)).isFile()), [], "and no other file is written for it");
});

test("a player's screen is sent what it was sent before, and its own connection id", async t => {
  const f = await fixture(t);
  await f.dm({ type: "autoFight", on: false }); // the table asks the heroes nothing here: a question to a hero is that screen's own
  const strip = hello => { const { connection, ...you } = hello.you; return { ...hello, you }; };
  const early = await f.screen("player", "Player One"), two = await f.screen("player", "Player Two");
  assert.deepEqual(Object.keys(early.hello), ["type", "you", "game", "catalog", "state"]);
  assert.deepEqual(early.hello.you, { name: "Player One", connection: early.id, dm: false });
  assert.deepEqual(strip(early.hello).you, { name: "Player One", dm: false });
  await f.shown({ "Player One": null, "Player Two": null });
  await early.play("hero-00a"); await two.play("hero-00c");
  await f.shown({ "Player One": "hero-00a", "Player Two": "hero-00c" });
  // a screen that joins after the choices is greeted with the very same thing as one that joined before them
  const late = await f.screen("player", "Player One");
  assert.deepEqual(strip(late.hello), strip(early.hello));
  assert.deepEqual({ ...strip(two.hello), you: null }, { ...strip(early.hello), you: null }, "no player's payload carries anything of anybody's choice");
  assert.equal(JSON.stringify(strip(late.hello)).includes("heroId"), false);
  // a state update too: its keys are the hello's state without the chat, and no screen's differs by its hero
  await late.play("hero-00b");
  await f.shown({ "Player One": "hero-00b", "Player Two": "hero-00c" });
  await f.dm({ type: "move", id: "no-such-token", x: 0.5, y: 0.5 });
  const states = [];
  for (const s of [early, late, two]) states.push((await until("a state update", () => s.last("state"))).state);
  const { chat, ...helloState } = early.hello.state;
  assert.equal(chat.length, 3, "the three heroes being made, nothing about a choice");
  for (const st of states) assert.deepEqual(st, helloState);
  for (const s of [early, late, two]) {
    assert.deepEqual([...new Set(s.messages.map(m => m.type))].sort(), ["hello", "presence", "state"]);
    for (const m of s.messages.filter(m => m.type === "presence")) for (const u of m.users) assert.deepEqual(Object.keys(u).filter(k => !["name", "dm", "playing"].includes(k)), []);
  }
  // the DM is told its connection id the same way, and (trusted-table mode) the DM's content key, and nothing else new
  const { contentKey, ...you } = f.watcher.hello.you;
  assert.deepEqual(you, { name: "Test DM", connection: f.watcher.id, dm: true });
  assert.match(contentKey, /^[0-9a-f]{64}$/);
  assert.deepEqual(Object.keys(f.watcher.hello), ["type", "you", "game", "catalog", "state"]);
});
