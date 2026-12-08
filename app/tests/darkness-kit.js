// Shared by sight-broadcast.test.js and exploration-persist.test.js: a server of its own on a temp data folder and a small
// campaign folder, screens that stay connected, and one room with two heroes in it. Not a test file itself.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const http = require("node:http");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const { once } = require("node:events");

const app = path.join(__dirname, "..");
const DM = { "X-Role": "dm", "X-Name": "Test DM" };
// Only the start of a PNG is read for a campaign map's size.
function picture(width, height) {
  const b = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20);
  return b;
}
const HALL = "/content/Lairs/images/00%20Start%20map.png", OTHER = "/content/Lairs/images/01%20Other%20map.png";
const seg = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });
const envelope = (map, vision, ids = {}) => ({ version: 1, map, vision: { ambient: "bright", walls: [], doors: [], windows: [], lights: [], ...vision }, doorIds: [], lightIds: [], ...ids });
// A wall down the middle of the hall with a door in it, and one light in the left half.
const room = (door, ambient = "bright") => envelope(HALL, { ambient, walls: [seg(0.5, 0, 0.5, 0.4), seg(0.5, 0.6, 0.5, 1)], doors: [{ ...seg(0.5, 0.4, 0.5, 0.6), state: door }],
  lights: [{ position: { x: 0.225, y: 0.525 }, brightFeet: 15, dimFeet: 35 }] }, { doorIds: ["hall-door"], lightIds: ["hall-lamp"] });
const sheet = (id, name, extra) => ({ id, name, cls: "Fighter", level: 3, hp: 20, hpMax: 20, ac: 14, ...extra });
async function until(what, check) {
  let last;
  for (let i = 0; i < 400; i++) { try { const v = check(); if (v) return v; } catch (e) { last = e; } await new Promise(r => setTimeout(r, 15)); }
  assert.fail("did not happen: " + what + (last ? " (" + last.message + ")" : ""));
}

async function serve(t, { data, content }) {
  const s = { streams: [] };
  s.start = async () => {
    const child = s.child = spawn(process.execPath, [path.join(app, "server.js")], {
      env: { ...process.env, PORT: "0", DATA_DIR: data, CONTENT_DIR: content, BOOKS_DIR: path.join(data, "no-books") }, stdio: ["ignore", "pipe", "pipe"] });
    s.output = "";
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("Server startup timeout: " + s.output)), 20000);
      child.stderr.on("data", b => { s.output += b; });
      child.stdout.on("data", b => { s.output += b; const m = s.output.match(/ on :(\d+) \(content /); if (m) { clearTimeout(timer); s.base = "http://127.0.0.1:" + m[1]; resolve(); } });
      child.once("error", e => { clearTimeout(timer); reject(e); });
      child.once("exit", () => { clearTimeout(timer); reject(Error("Server exited: " + s.output)); });
    });
  };
  s.stop = async () => {
    for (const r of s.streams.splice(0)) r.destroy();
    if (s.child && s.child.exitCode === null && s.child.signalCode === null) { const done = once(s.child, "exit"); s.child.kill(); await done; }
  };
  t.after(s.stop);
  s.action = async (a, who = "Test DM", role = "dm") => { const r = await fetch(s.base + "/api/action", { method: "POST", body: JSON.stringify({ who, role, ...a }) }); return [r.status, await r.text()]; };
  s.dm = async a => { const [status, text] = await s.action(a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + text); };
  // A screen that stays connected, with every message it is sent and the text exactly as it arrived (raw).
  s.screen = (role, name, hero) => new Promise((resolve, reject) => {
    const c = { raw: "", messages: [], name };
    let rest = "";
    const req = http.get(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + (hero ? "&hero=" + hero : ""), res => {
      res.setEncoding("utf8");
      res.on("data", chunk => {
        c.raw += chunk; rest += chunk;
        for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
          const m = JSON.parse(line.slice(6)); if (m.type !== "ping") c.messages.push(m);
          if (m.type === "hello") { c.hello = m; c.id = m.you.connection; resolve(c); }
        }
      });
      res.on("error", () => {});
    });
    req.on("error", reject); s.streams.push(req);
    c.state = () => c.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
    c.said = text => [...c.hello.state.chat, ...c.messages.filter(m => m.type === "chat").map(m => m.entry)].some(e => e.text === text);
    c.play = async id => assert.deepEqual(await s.action({ type: "playing", id, connection: c.id }, name, "player"), [204, ""]);
  });
  // Everything sent so far has arrived: a line of the DM's that every screen gets comes after it.
  let marks = 0;
  s.sync = async (...screens) => {
    const text = "sync " + (++marks);
    await s.dm({ type: "chat", text });
    for (const c of screens) await until(c.name + " is up to date", () => c.said(text));
  };
  await s.start();
  return s;
}

// The hall is 1000 x 1000 with 20 squares of 5 feet across. Hero A (Player One) stands in the left half, Hero B (Player
// Two) in the right half. configuration: saved for the hall and switched on, unless enabled is false. names: the heroes' own.
async function fixture(t, { configuration = room("closed"), enabled = true, state, names = ["Hero A", "Hero B"] } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-dark-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data);
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  for (const name of ["00 Start", "01 Other"]) fs.writeFileSync(path.join(content, "Lairs", "images", name + " map.png"), picture(1000, 1000));
  if (state) fs.writeFileSync(path.join(data, "state.json"), typeof state === "string" ? state : JSON.stringify(state));
  const f = await serve(t, { data, content });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  Object.assign(f, { data, file: path.join(data, "state.json"), configFile: url => path.join(data, "map-configs", crypto.createHash("sha256").update(url).digest("hex") + ".json") });
  f.config = async body => {
    const r = await fetch(f.base + "/api/map-configuration", { method: "POST", headers: { ...DM, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(r.status, 200, body.type + ": " + await r.clone().text());
    return r.json();
  };
  // The game is written a moment after an action: the file is taken away and an action that changes nothing is sent, so the
  // text that comes back is what the server holds now.
  f.saved = async () => {
    fs.rmSync(f.file, { force: true });
    await f.dm({ type: "move", id: "no-such-token", x: 0.5, y: 0.5 });
    return until("the game is saved", () => JSON.parse(fs.readFileSync(f.file, "utf8")));
  };
  f.restart = async () => { await f.saved(); await f.stop(); await f.start(); f.watcher = await f.screen("dm", "Test DM"); };
  f.watcher = await f.screen("dm", "Test DM");
  f.token = name => f.watcher.state().tokens.find(k => k.name === name);
  f.move = async (name, x, y) => f.dm({ type: "move", id: f.token(name).id, x, y });
  if (!state) {
    await f.dm({ type: "grid", url: HALL, cols: 20 });
    await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", names[0]) });
    await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", names[1]) });
    await f.sync(f.watcher);
    await f.move(names[0], 0.225, 0.525);
    await f.move(names[1], 0.775, 0.525);
  }
  if (configuration) await f.config({ type: "save", url: HALL, configuration });
  if (configuration && enabled) await f.config({ type: "toggle", url: HALL, enabled: true });
  await f.sync(f.watcher);
  // Player One with Hero A, Player Two with Hero B and a screen with no hero (the table view)
  f.players = async () => {
    const one = await f.screen("player", "Player One", "hero-00a"), two = await f.screen("player", "Player Two", "hero-00b"), table = await f.screen("player", "Table");
    await f.sync(one, two, table, f.watcher);
    return { one, two, table };
  };
  return f;
}
module.exports = { DM, HALL, OTHER, seg, envelope, room, sheet, until, fixture };
