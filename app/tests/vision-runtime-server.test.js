// Run from repository root: node --test app/tests/vision-runtime-server.test.js
// Runtime vision on a running server. Where the DM turned vision on for a map with a vision setup, a player's screen is sent
// only the tokens its hero can see, and everything else it is sent (initiative, limited sheets, chat lines of the server)
// agrees with that. The DM is sent everything. With vision off, a player is sent exactly what the server on main sends.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const http = require("node:http");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn, execFileSync } = require("node:child_process");
const { once } = require("node:events");
const { actionHeaders } = require("./server-test-kit.js"); // actions carry the sender's connection, as the page sends them

const app = path.join(__dirname, ".."), repo = path.join(app, "..");
const DM = { "X-Role": "dm", "X-Name": "Test DM" };
// Only the start of a PNG is read for a campaign map's size: enough of a file to say 1000 x 1000.
function picture(width, height) {
  const b = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20);
  return b;
}
const tiny = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsMDrBwMDAxMDAwMDAAAARMgF27jm9cAAAAABJRU5ErkJggg==", "base64"); // 2 x 2: too small for a grid
const HALL = "/content/Lairs/images/00%20Start%20map.png", OTHER = "/content/Lairs/images/01%20Other%20map.png", TINY = "/content/Lairs/images/02%20Tiny%20map.png";
const seg = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });
const WALL = seg(0.5, 0, 0.5, 1), VAULT = [seg(0.8, 0.8, 0.95, 0.8), seg(0.95, 0.8, 0.95, 0.95), seg(0.95, 0.95, 0.8, 0.95), seg(0.8, 0.95, 0.8, 0.8)];
const envelope = (map, vision) => ({ version: 1, map, vision: { ambient: "bright", walls: [], doors: [], windows: [], lights: [], ...vision }, doorIds: [], lightIds: [] });
const WALLED = envelope(HALL, { walls: [WALL, ...VAULT] });
// the same room with a window where the wall was: still a vision setup, but nothing between the two halves
const OPENED = envelope(HALL, { walls: VAULT, windows: [WALL] });
const sheet = (id, name, extra) => ({ id, name, cls: "Fighter", level: 3, hp: 20, hpMax: 20, ac: 14, ...extra });
const sorted = list => [...list].sort();
async function until(what, check) {
  let last;
  for (let i = 0; i < 400; i++) { try { const v = check(); if (v) return v; } catch (e) { last = e; } await new Promise(r => setTimeout(r, 15)); }
  assert.fail("did not happen: " + what + (last ? " (" + last.message + ")" : ""));
}

// A server on a port of its own. dir: the folder its server.js is in (the tests below also start the one from main).
async function serve(t, { dir = app, data, content }) {
  const s = { streams: [] };
  s.start = async () => {
    const child = s.child = spawn(process.execPath, [path.join(dir, "server.js")], {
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
  s.action = async (a, who = "Test DM", role = "dm") => { const r = await fetch(s.base + "/api/action", { method: "POST", headers: await actionHeaders(s.base, role, who), body: JSON.stringify({ who, role, ...a }) }); return [r.status, await r.text()]; };
  s.dm = async a => { const [status, text] = await s.action(a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + text); };
  // A screen that stays connected, with every message it is sent.
  s.screen = (role, name) => new Promise((resolve, reject) => {
    const c = { raw: "", messages: [], name };
    let rest = "";
    const req = http.get(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name), res => {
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
    c.chat = () => [...c.hello.state.chat, ...c.messages.filter(m => m.type === "chat").map(m => m.entry)];
    c.said = text => c.chat().some(e => e.text === text);
    c.names = map => sorted(c.state().tokens.filter(k => k.map === map).map(k => k.name));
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

// The hall (1000 x 1000, 20 squares of 5 feet across) has a wall down the middle and a walled vault in the right half.
// Hero A (Player One) stands left, Hero B (Player Two) right; A's companion Wolf stands right. Ghoul Left and the hidden
// Lurker are left, Ghoul Right and the DM's Built Beast right, Ghoul Vault inside the vault where no hero sees it.
// The other room has no vision setup; the tiny room's picture is too small for a grid.
async function fixture(t, { enabled = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-vision-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data);
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  for (const name of ["00 Start", "01 Other"]) fs.writeFileSync(path.join(content, "Lairs", "images", name + " map.png"), picture(1000, 1000));
  fs.writeFileSync(path.join(content, "Lairs", "images", "02 Tiny map.png"), tiny);
  const f = await serve(t, { data, content });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  Object.assign(f, { data, file: path.join(data, "state.json"), configFile: url => path.join(data, "map-configs", crypto.createHash("sha256").update(url).digest("hex") + ".json") });
  f.config = async body => {
    const r = await fetch(f.base + "/api/map-configuration", { method: "POST", headers: { ...DM, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(r.status, 200, body.type + ": " + await r.clone().text());
    return r.json();
  };
  f.status = async url => (await fetch(f.base + "/api/map-configuration?map=" + encodeURIComponent(url), { headers: DM })).json();
  // The game is written a moment after an action: the file is taken away and an action that changes nothing is sent, so the
  // bytes that come back are what the server holds now.
  f.saved = async () => {
    fs.rmSync(f.file, { force: true });
    await f.dm({ type: "move", id: "no-such-token", x: 0.5, y: 0.5 });
    return until("the game is saved", () => { const b = fs.readFileSync(f.file); JSON.parse(b.toString("utf8")); return b; });
  };
  f.watcher = await f.screen("dm", "Test DM");
  await f.dm({ type: "autoFight", on: false }); // these tests place their own monsters and run their own turns: nothing comes or starts by itself
  f.token = name => f.watcher.state().tokens.find(k => k.name === name);
  f.put = async (name, x, y, extra) => f.dm({ type: "add", name, kind: "monster", map: HALL, x, y, hpMax: 10, url: "", ...extra });
  await f.dm({ type: "grid", url: HALL, cols: 20 });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B") });
  await f.dm({ type: "sheet", sheet: sheet("wolf-001", "Wolf", { role: "npc", companionOf: "hero-00a" }) });
  await f.dm({ type: "sheet", sheet: sheet("beast-01", "Built Beast", { role: "monster" }) });
  await f.sync(f.watcher);
  await f.dm({ type: "move", id: f.token("Hero A").id, x: 0.225, y: 0.525 });
  await f.dm({ type: "move", id: f.token("Hero B").id, x: 0.775, y: 0.525 });
  await f.put("Wolf", 0.775, 0.725, { kind: "npc", sheetId: "wolf-001" });
  await f.put("Built Beast", 0.675, 0.225, { sheetId: "beast-01" });
  await f.put("Ghoul Left", 0.125, 0.225);
  await f.put("Ghoul Right", 0.875, 0.225);
  await f.put("Ghoul Vault", 0.875, 0.875);
  await f.put("Lurker", 0.125, 0.825, { hidden: true });
  await f.put("Far Ghoul", 0.5, 0.5, { map: OTHER });
  await f.config({ type: "save", url: HALL, configuration: WALLED });
  if (enabled) await f.config({ type: "toggle", url: HALL, enabled: true });
  await f.sync(f.watcher);
  // Player One with Hero A, Player Two with Hero B and a screen with no hero (the table view)
  f.players = async () => {
    const one = await f.screen("player", "Player One"), two = await f.screen("player", "Player Two"), table = await f.screen("player", "Table");
    await one.play("hero-00a"); await two.play("hero-00b");
    await f.sync(one, two, table, f.watcher);
    return { one, two, table };
  };
  return f;
}
const PUBLIC = ["Built Beast", "Ghoul Left", "Ghoul Right", "Ghoul Vault", "Hero A", "Hero B", "Wolf"];
const ONE = ["Ghoul Left", "Hero A", "Wolf"], TWO = ["Built Beast", "Ghoul Right", "Hero B", "Wolf"];
const TABLE = ["Built Beast", "Ghoul Left", "Ghoul Right", "Hero A", "Hero B", "Wolf"];

test("each player is sent the tokens their own hero sees, the table what the heroes see together, the DM everything", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  assert.deepEqual(one.names(HALL), ONE, "Hero A: the left half, and its companion wherever that stands");
  assert.deepEqual(two.names(HALL), TWO, "Hero B: the right half, not the vault");
  assert.deepEqual(table.names(HALL), TABLE, "no hero chosen: what the heroes see together");
  assert.deepEqual(f.watcher.names(HALL), sorted([...PUBLIC, "Lurker"]), "the DM: every token, the hidden one too");
  assert.equal(f.watcher.state().tokens.find(k => k.name === "Ghoul Vault").hp, 10, "and whole");
  // a room no hero of theirs is in: nothing of it for a screen playing a hero, vision or not; the table view, every revealed room as ever
  for (const s of [one, two]) assert.deepEqual(s.names(OTHER), [], s.name + ": nothing of a room its heroes are not in");
  assert.deepEqual(table.names(OTHER), [], "no hero in that room: nobody has its ghoul in view");
  // a move is broadcast to every screen as its own view
  await f.dm({ type: "move", id: f.token("Ghoul Left").id, x: 0.625, y: 0.825 });
  await until("the ghoul is seen from the other side", () => { assert.deepEqual(two.names(HALL), sorted([...TWO, "Ghoul Left"])); return true; });
  await f.sync(one, two, table);
  assert.deepEqual(one.names(HALL), ["Hero A", "Wolf"]);
  assert.deepEqual(table.names(HALL), TABLE);
});

test("choosing a hero gives that screen its new view at once; with vision off it is sent nothing new", async t => {
  const f = await fixture(t);
  const s = await f.screen("player", "Player One");
  assert.deepEqual(s.names(HALL), TABLE, "before a hero is chosen: the table view");
  let before = s.messages.length;
  await s.play("hero-00a");
  await until("a state message of its own", () => s.messages.slice(before).some(m => m.type === "state"));
  assert.deepEqual(s.names(HALL), ONE);
  before = s.messages.length;
  await s.play("hero-00b");
  await until("the other hero's view", () => s.messages.slice(before).some(m => m.type === "state") && s.names(HALL).join() === TWO.join());
  await s.play("");
  await until("the table view again", () => s.names(HALL).join() === TABLE.join());
  // a hero that is no longer one: the same as no hero
  await s.play("hero-00a");
  await until("Hero A's view", () => s.names(HALL).join() === ONE.join());
  await f.dm({ type: "sheet", sheet: sheet("hero-00a", "Hero A", { role: "npc" }) });
  await f.sync(s);
  assert.deepEqual(s.names(HALL), TWO, "the table view of the one hero left (the wolf is nobody's companion now)");
  await f.config({ type: "toggle", url: HALL, enabled: false });
  await f.sync(s);
  before = s.messages.length;
  await s.play("hero-00b");
  await f.sync(s);
  assert.deepEqual(s.messages.slice(before).filter(m => m.type !== "chat").map(m => m.type), ["presence"], "as on main: no state message for a hero choice");
});

test("a hidden token never reaches a player, with vision on or off", async t => {
  const f = await fixture(t);
  const lurker = f.token("Lurker").id;
  const { one, two, table } = await f.players();
  await f.dm({ type: "initRoll", map: HALL });
  await f.config({ type: "toggle", url: HALL, enabled: false });
  await f.sync(one, two, table);
  await f.dm({ type: "move", id: lurker, x: 0.175, y: 0.825 });
  await f.config({ type: "toggle", url: HALL, enabled: true });
  await f.dm({ type: "update", id: lurker, hp: 0 });
  await f.sync(one, two, table, f.watcher);
  const late = await f.screen("player", "Player Three");
  for (const s of [one, two, table, late]) {
    assert.equal(s.raw.includes("Lurker"), false, s.name + " never reads its name");
    assert.equal(s.raw.includes(lurker), false, "nor its id");
  }
  assert.equal(f.watcher.raw.includes("Lurker"), true);
});

test("the preference off sends the whole public list again in the next state message, on filters again", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  let before = one.messages.length;
  assert.equal((await f.config({ type: "toggle", url: HALL, enabled: false })).runtimeActive, false);
  await until("a state message after the toggle", () => one.messages.slice(before).some(m => m.type === "state"));
  await f.sync(one, two, table);
  for (const s of [one, two, table]) assert.deepEqual(s.names(HALL), TABLE, s.name + ": what the group sees; the walls still hide the vault");
  before = one.messages.length;
  assert.equal((await f.config({ type: "toggle", url: HALL, enabled: true })).runtimeActive, true);
  await until("a state message after the toggle", () => one.messages.slice(before).some(m => m.type === "state"));
  await f.sync(one, two, table);
  assert.deepEqual(one.names(HALL), ONE);
  assert.deepEqual(two.names(HALL), TWO);
  assert.deepEqual(table.names(HALL), TABLE);
});

// The DM's status line says whether vision is on for the map being viewed (client/session-status.js). Players are never told.
test("the DM is told which maps vision is on for; a player's screen never is", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  assert.deepEqual(f.watcher.state().visionOn, { [HALL]: "on" });
  for (const s of [one, two, table]) { assert.equal(Object.hasOwn(s.state(), "visionOn"), false, s.name); assert.ok(!s.raw.includes("visionOn"), s.name); }
  await f.config({ type: "toggle", url: HALL, enabled: false });
  await f.sync(f.watcher, one);
  assert.equal(Object.hasOwn(f.watcher.state(), "visionOn"), false, "on nowhere: not even the key");
  await f.config({ type: "toggle", url: HALL, enabled: true });
  await f.sync(f.watcher, one, two, table);
  assert.deepEqual(f.watcher.state().visionOn, { [HALL]: "on" });
  for (const s of [one, two, table]) assert.ok(!s.raw.includes("visionOn"), s.name);
});

test("a saved configuration, a cleared one and a changed grid take effect in the next state message", async t => {
  const f = await fixture(t);
  const { one, two } = await f.players();
  let before = one.messages.length;
  await f.config({ type: "save", url: HALL, configuration: OPENED });
  await until("a state message after the save", () => one.messages.slice(before).some(m => m.type === "state"));
  await f.sync(one, two);
  assert.deepEqual(one.names(HALL), sorted([...TABLE]), "the wall is gone: both halves, still not the vault");
  assert.deepEqual(two.names(HALL), sorted([...TABLE]));
  await f.config({ type: "save", url: HALL, configuration: WALLED });
  await f.sync(one, two);
  assert.deepEqual(one.names(HALL), ONE, "and back");
  // darkness: Hero A (a hand-filled sheet, no darkvision) sees nothing but its own; the grid decides how far a light reaches
  await f.config({ type: "save", url: HALL, configuration: { ...envelope(HALL, { ambient: "dark", lights: [{ position: { x: 0.325, y: 0.225 }, brightFeet: 0, dimFeet: 25 }] }), lightIds: ["lamp"] } });
  await f.sync(one);
  assert.deepEqual(one.names(HALL), ["Ghoul Left", "Hero A", "Wolf"], "20 squares across: the ghoul is 20 feet from the lamp");
  await f.dm({ type: "grid", url: HALL, cols: 40 });
  await f.sync(one);
  assert.deepEqual(one.names(HALL), ["Hero A", "Wolf"], "40 squares across: 40 feet, in the dark");
  await f.dm({ type: "grid", url: HALL, cols: 20 });
  await f.sync(one);
  assert.deepEqual(one.names(HALL), ["Ghoul Left", "Hero A", "Wolf"]);
  // cleared: no configuration is left, so the map is sent as ever
  const cleared = await f.config({ type: "clear", url: HALL });
  assert.deepEqual([cleared.enabled, cleared.runtimeActive], [false, false]);
  await f.sync(one);
  assert.deepEqual(one.names(HALL), PUBLIC);
});

test("darkvision comes from a hero's build; a hand-filled sheet has none", async t => {
  const f = await fixture(t);
  const build = { version: 1, ruleset: "5e-2014", race: { id: "half-orc" }, backgroundId: "acolyte", background: { languages: ["Dwarvish", "Giant"] },
    baseAbilities: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 }, advancement: [{ classId: "fighter" }],
    choices: { skills: { fighter: ["Athletics", "Perception"] }, options: { fighter: { "fighting-style": ["defense"] } } }, equipment: ["chain-mail", "shield", "longsword"] };
  await f.dm({ type: "sheet", owner: "Player Three", sheet: { id: "hero-00d", name: "Hero D", build } });
  await f.sync(f.watcher);
  await f.dm({ type: "move", id: f.token("Hero D").id, x: 0.325, y: 0.525 });
  await f.config({ type: "save", url: HALL, configuration: envelope(HALL, { ambient: "dark" }) });
  const { one } = await f.players(), three = await f.screen("player", "Player Three");
  await three.play("hero-00d");
  await f.sync(one, three);
  assert.deepEqual(one.names(HALL), ["Hero A", "Wolf"], "no darkvision: its own tokens in the dark");
  assert.deepEqual(three.names(HALL), ["Built Beast", "Ghoul Left", "Hero A", "Hero B", "Hero D", "Wolf"], "60 feet of darkvision: not the two ghouls further away");
  await f.dm({ type: "grid", url: HALL, cols: 60 });
  await f.sync(three);
  assert.deepEqual(three.names(HALL), ["Hero A", "Hero D"], "the same picture is 300 feet across now: only Hero A, 30 feet away, is near enough");
});

test("a room no hero is in shows a player no monster", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  await f.dm({ type: "room", id: "hero-00b", url: OTHER });
  await f.sync(one, two, table);
  assert.deepEqual(table.names(HALL), ONE, "the table view of the one hero left in the hall");
  assert.deepEqual(two.names(HALL), [], "Hero B is elsewhere: nothing of the hall");
  await f.dm({ type: "room", id: "hero-00a", url: OTHER });
  await f.sync(one, two, table, f.watcher);
  for (const s of [one, two, table]) {
    assert.deepEqual(s.names(HALL), [], s.name + ": no hero in the hall, no token of it");
    assert.deepEqual(s.names(OTHER), ["Far Ghoul", "Hero A", "Hero B", "Wolf"]);
  }
  assert.deepEqual(f.watcher.names(HALL), ["Built Beast", "Ghoul Left", "Ghoul Right", "Ghoul Vault", "Lurker"]);
});

test("initiative, limited sheets and the server's chat lines agree with what a screen sees", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  const start = Object.fromEntries([one, two, table].map(s => [s.name, s.messages.length]));
  const id = Object.fromEntries(f.watcher.state().tokens.map(k => [k.name, k.id]));
  await f.dm({ type: "initRoll", map: HALL });
  await f.sync(one, two, table, f.watcher);
  const order = f.watcher.state().init[HALL].order;
  assert.equal(order.length, 8);
  // every turn of one round: a screen has the entry when it sees the token, and otherwise only the hidden-turn marker
  const marked = { "Player One": new Set(), "Player Two": new Set(), Table: new Set() };
  for (let i = 0; i < order.length; i++) {
    const tracker = f.watcher.state().init[HALL], cur = tracker.order[tracker.turn];
    for (const s of [one, two, table]) {
      const seen = new Set(s.state().tokens.filter(k => k.map === HALL).map(k => k.id)), it = s.state().init[HALL];
      assert.deepEqual(sorted(it.order.map(o => o.tokenId)), sorted(order.filter(o => seen.has(o.tokenId)).map(o => o.tokenId)), s.name + ": an entry for each token it sees and no other");
      if (seen.has(cur.tokenId)) { assert.equal(it.order[it.turn].tokenId, cur.tokenId); assert.equal("hiddenTurn" in it, false); }
      else { assert.equal(it.turn, -1); assert.equal(it.hiddenTurn, true); marked[s.name].add(cur.name); }
      assert.deepEqual(Object.keys(it).sort(), it.hiddenTurn ? ["hiddenTurn", "order", "round", "turn"] : ["order", "round", "turn"], "the marker says nothing else");
    }
    await f.dm({ type: "initNext", map: HALL });
    await f.sync(one, two, table, f.watcher);
  }
  assert.deepEqual(sorted(marked["Player One"]), ["Built Beast", "Ghoul Right", "Ghoul Vault", "Hero B", "Lurker"]);
  assert.deepEqual(sorted(marked["Player Two"]), ["Ghoul Left", "Ghoul Vault", "Hero A", "Lurker"]);
  assert.deepEqual(sorted(marked.Table), ["Ghoul Vault", "Lurker"]);
  // limited sheets
  const limited = s => s.state().sheets.filter(x => x.limited).map(x => x.name);
  assert.deepEqual(limited(two), ["Built Beast"]);
  assert.deepEqual(limited(table), ["Built Beast"]);
  assert.deepEqual(limited(one), [], "Hero A does not see the beast: no sheet of it");
  // the public initiative line: each screen reads the part about the tokens it sees
  const line = s => s.chat().find(e => /^Initiative: /.test(e.text || "")).text;
  const rolled = text => sorted(text.replace(/^Initiative: /, "").split(/, /).map(p => p.replace(/ -?\d+ \(d20 .*$/, "")));
  assert.deepEqual(rolled(line(f.watcher)), ["Built Beast", "Hero A", "Hero B", "Wolf"]);
  assert.deepEqual(rolled(line(one)), ["Hero A", "Wolf"]);
  assert.deepEqual(rolled(line(two)), ["Built Beast", "Hero B", "Wolf"]);
  assert.deepEqual(rolled(line(table)), ["Built Beast", "Hero A", "Hero B", "Wolf"]);
  // a monster falls: said only to the screens that see it
  await f.dm({ type: "update", id: id["Ghoul Right"], hp: 0 });
  await f.dm({ type: "update", id: id["Ghoul Vault"], hp: 0 });
  await f.dm({ type: "sheetDelete", id: "beast-01" });
  await f.sync(one, two, table, f.watcher);
  for (const [s, right, vault, beast] of [[f.watcher, true, true, true], [one, false, false, false], [two, true, false, true], [table, true, false, true]]) {
    assert.equal(s.said("Ghoul Right falls!"), right, s.name);
    assert.equal(s.said("Ghoul Vault falls!"), vault, s.name);
    assert.equal(s.said("Built Beast was removed from the game."), beast, s.name);
  }
  assert.equal(two.state().tokens.find(k => k.name === "Ghoul Right").down, true);
  // nothing Player One was sent since choosing Hero A names or places what Hero A does not see
  const sent = JSON.stringify(one.messages.slice(start["Player One"]));
  for (const name of ["Ghoul Right", "Ghoul Vault", "Built Beast", "Lurker"]) {
    assert.equal(sent.includes(name), false, name + " is not named");
    assert.equal(sent.includes(id[name]), false, name + " is not pointed at");
  }
  assert.equal(sent.includes(id["Hero B"]), false, "nor Hero B's token");
  assert.equal(sent.includes("beast-01"), false);
  for (const s of [two, table]) assert.equal(JSON.stringify(s.messages.slice(start[s.name])).includes("Ghoul Vault"), false, s.name);
  // a screen that connects later: the line about the monster nobody saw is not in its chat either
  for (const name of ["Player One", "Player Two", "Table", "Player Three"]) {
    const late = await f.screen("player", name);
    assert.equal(late.raw.includes("Ghoul Vault"), false, name);
    assert.equal(late.raw.includes(id["Ghoul Vault"]), false, name);
    assert.equal(late.raw.includes("Lurker"), false, name);
  }
  assert.equal((await f.screen("player", "Player Two")).said("Ghoul Right falls!"), true, "what a name was sent stays in its history");
  assert.equal((await f.screen("dm", "Test DM")).said("Ghoul Vault falls!"), true);
});

test("after a restart the old lines that name tokens stay with the DM while vision is applied", async t => {
  const f = await fixture(t);
  await f.dm({ type: "update", id: f.token("Ghoul Vault").id, hp: 0 });
  await f.dm({ type: "initRoll", map: HALL });
  await f.saved();
  await f.stop(); await f.start();
  const player = await f.screen("player", "Player One"), dm = await f.screen("dm", "Test DM");
  assert.equal(dm.said("Ghoul Vault falls!"), true);
  assert.equal(dm.chat().some(e => /^Initiative: /.test(e.text || "")), true);
  assert.equal(player.raw.includes("Ghoul Vault"), false);
  assert.equal(player.chat().some(e => /^Initiative: /.test(e.text || "")), false);
  assert.equal(player.chat().some(e => /^sync /.test(e.text)), true, "every other line is there");
  assert.deepEqual(player.names(HALL), TABLE, "and the room is filtered from the first message");
  // with vision off the history is what main sends
  f.watcher = dm;
  await f.config({ type: "toggle", url: HALL, enabled: false });
  assert.equal((await f.screen("player", "Player One")).said("Ghoul Vault falls!"), true);
});

test("a configuration that cannot be read fails closed: a screen gets its own tokens only, and the server keeps running", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  await f.dm({ type: "initRoll", map: HALL });
  fs.writeFileSync(f.configFile(HALL), "{ not a configuration");
  await f.dm({ type: "move", id: f.token("Ghoul Left").id, x: 0.125, y: 0.275 });
  await f.sync(one, two, table, f.watcher);
  assert.deepEqual(one.names(HALL), ["Hero A", "Wolf"], "its hero and its companion");
  assert.deepEqual(two.names(HALL), ["Hero B"]);
  assert.deepEqual(table.names(HALL), ["Hero A", "Hero B", "Wolf"], "the table: the heroes and their companions");
  assert.deepEqual(f.watcher.names(HALL), sorted([...PUBLIC, "Lurker"]));
  assert.deepEqual(one.state().init[HALL].order.map(o => o.name).sort(), ["Hero A", "Wolf"]);
  assert.deepEqual(two.state().sheets.filter(x => x.limited), []);
  for (const s of [one, two]) assert.deepEqual(s.names(OTHER), []);
  assert.deepEqual(table.names(OTHER), []);
  const status = await f.status(HALL);
  assert.equal(status.runtimeActive, false);
  assert.equal(status.warnings.length, 1);
  assert.equal((f.output.match(/Vision could not be worked out/g) || []).length, 1, "logged once");
  // more messages do not log it again, and a start with the broken file is the same
  await f.dm({ type: "move", id: f.token("Ghoul Left").id, x: 0.125, y: 0.225 });
  await f.sync(one);
  assert.equal((f.output.match(/Vision could not be worked out/g) || []).length, 1);
  await f.saved();
  await f.stop(); await f.start();
  const again = await f.screen("player", "Player Two");
  assert.deepEqual(again.names(HALL), ["Hero A", "Hero B", "Wolf"], "no hero chosen yet: the heroes and their companions, no monster");
  f.watcher = await f.screen("dm", "Test DM");
  // repaired: filtered as before
  assert.equal((await f.config({ type: "save", url: HALL, configuration: WALLED })).runtimeActive, true);
  await again.play("hero-00b");
  await f.sync(again);
  assert.deepEqual(again.names(HALL), TWO);
});

test("state.json is the same bytes, apart from the preference the toggle stores and what the heroes explored", async t => {
  const f = await fixture(t, { enabled: false });
  const before = await f.saved();
  assert.deepEqual(JSON.parse(before).visionEnabled, {});
  await f.config({ type: "toggle", url: HALL, enabled: true });
  const one = await f.screen("player", "Player One"), two = await f.screen("player", "Player Two");
  await one.play("hero-00a"); await two.play("hero-00b");
  await until("filtered views", () => one.names(HALL).join() === ONE.join() && two.names(HALL).join() === TWO.join());
  await f.config({ type: "save", url: HALL, configuration: OPENED });
  await until("the new configuration", () => one.names(HALL).join() === TABLE.join());
  await f.config({ type: "save", url: HALL, configuration: WALLED });
  await one.play("hero-00b"); await one.play(""); await one.play("hero-00a");
  await until("filtered views", () => one.names(HALL).join() === ONE.join());
  const during = JSON.parse(await f.saved());
  assert.deepEqual(during.visionEnabled, { [HALL]: true });
  // what the heroes explored while vision was applied is saved under one key of its own (exploration-persist.test.js)
  assert.deepEqual(Object.keys(during.exploration.maps), [HALL]);
  const { exploration, ...rest } = during;
  assert.equal(JSON.stringify({ ...rest, visionEnabled: {} }), before.toString("utf8"), "with vision on: only the stored preference and the exploration differ");
  await f.config({ type: "toggle", url: HALL, enabled: false });
  await until("what the group sees", () => one.names(HALL).join() === TABLE.join());
  const after = JSON.parse(await f.saved());
  assert.deepEqual(after.exploration, exploration, "switched off: what was explored is kept");
  delete after.exploration;
  assert.equal(JSON.stringify(after), before.toString("utf8"), "and off again: the same bytes otherwise");
});

test("runtimeActive is true only while players really are sent the filtered room", async t => {
  const f = await fixture(t, { enabled: false });
  const active = async url => { const s = await f.status(url); return [s.enabled, s.runtimeActive]; };
  assert.deepEqual(await active(OTHER), [false, false], "no configuration");
  assert.deepEqual(await active(HALL), [false, false], "a setup, preference off");
  assert.deepEqual([(await f.config({ type: "toggle", url: HALL, enabled: true })).runtimeActive, await active(HALL)], [true, [true, true]]);
  assert.equal((await f.config({ type: "save", url: HALL, configuration: OPENED })).runtimeActive, true);
  // a configuration with nothing in it is no setup: the room is sent as ever
  const bare = await f.config({ type: "save", url: HALL, configuration: envelope(HALL, {}) });
  assert.deepEqual([bare.enabled, bare.runtimeActive], [false, false]);
  const s = await f.screen("player", "Player One");
  assert.deepEqual(s.names(HALL), PUBLIC);
  await f.config({ type: "save", url: HALL, configuration: WALLED });
  assert.deepEqual(await active(HALL), [true, true]);
  assert.deepEqual([(await f.config({ type: "toggle", url: HALL, enabled: false })).runtimeActive, await active(HALL)], [false, [false, false]]);
  // a picture too small for a grid: the preference can be on, but nothing is filtered there and the answer says so
  await f.put("Tiny Ghoul", 0.5, 0.5, { map: TINY });
  await f.config({ type: "save", url: TINY, configuration: envelope(TINY, { walls: [WALL] }) });
  assert.deepEqual(await active(TINY), [false, false]);
  await f.config({ type: "toggle", url: TINY, enabled: true });
  assert.deepEqual(await active(TINY), [true, false]);
  await f.sync(s);
  assert.deepEqual(s.names(TINY), [], "no hero there to see it");
});

// ----- the campaign's own rooms, vision never turned on: a player is sent what the server on main sends -----
// The same game is played on two servers over the real campaign pack (read only), each with a data folder of its own: this
// server.js, and the server.js of the commit this branch left main at, in a copy of the app folder. Comparing with the real
// thing needs no recorded answer that goes stale with every change to the campaign or the catalog. It needs git: without it,
// or once main itself holds this test (then there is nothing left to compare with), the test is skipped.
function baseline() {
  const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64e6 });
  try {
    const ref = process.env.VTT_BASELINE_REF || git("merge-base", "HEAD", "origin/main").trim();
    try { git("cat-file", "-e", ref + ":app/tests/vision-runtime-server.test.js"); return { skip: "runtime vision is already in " + ref.slice(0, 7) }; } catch {}
    return { ref, source: git("show", ref + ":app/server.js") };
  } catch (e) { return { skip: "git or origin/main is not available" }; }
}
// ids, times and the connection id are made up anew by each server: each becomes its order of appearance
function normal(messages) {
  const seen = new Map(), n = v => { if (!seen.has(v)) seen.set(v, seen.size + 1); return "#" + seen.get(v); };
  return JSON.parse(JSON.stringify(messages)
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/g, n)
    .replace(/"(id|key)":"([0-9a-f]{8})"/g, (m, k, v) => `"${k}":"${n(v)}"`)
    .replace(/"(t|created)":\d+/g, '"$1":0'));
}
test("in all 21 campaign rooms, with vision never turned on, a player is sent exactly what main sends", async t => {
  const base = baseline();
  if (base.skip) return t.skip(base.skip);
  const content = path.join(repo, "campaigns", "halloween-haunted-mansion");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-vision-main-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const old = path.join(root, "app");
  fs.cpSync(app, old, { recursive: true, filter: src => path.basename(src) !== "tests" });
  fs.writeFileSync(path.join(old, "server.js"), base.source);
  const pack = fs.readdirSync(content, { recursive: true }).map(String).sort().join("\n");
  async function play(dir, name) {
    const data = path.join(root, name); fs.mkdirSync(data);
    const s = await serve(t, { dir, data, content });
    const dm = await s.screen("dm", "Test DM"), one = await s.screen("player", "Player One");
    const maps = dm.hello.catalog.maps.map(m => m.url);
    await s.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
    await s.dm({ type: "sheet", sheet: sheet("beast-01", "Built Beast", { role: "monster" }) });
    await one.play("hero-00a");
    for (const map of maps) {
      await s.dm({ type: "map", url: map });
      await s.dm({ type: "add", name: "Shade", kind: "monster", map, x: 0.5, y: 0.25, hpMax: 10, url: "" });
      await s.dm({ type: "add", name: "Lurker", kind: "monster", map, x: 0.25, y: 0.75, hpMax: 10, url: "", hidden: true });
      await s.dm({ type: "initAsk", map });
      await s.sync(dm, one);
      // the dice are the server's: every value is set by hand, the hero's last, so both games stand in the same order
      const order = dm.state().init[map].order;
      for (const o of [...order.filter(o => !o.pending), ...order.filter(o => o.pending)]) await s.dm({ type: "initSet", map, id: o.id, value: { Shade: 15, Lurker: 12 }[o.name] || 20 });
      await s.dm({ type: "initNext", map }); await s.dm({ type: "initNext", map });
      await s.sync(dm, one);
      await s.dm({ type: "update", id: dm.state().tokens.find(k => k.map === map && k.name === "Shade").id, hp: 0 });
      await s.dm({ type: "initEnd", map });
      // a sheet of the DM's on the map (after the fight: its initiative would be rolled in the open)
      await s.dm({ type: "add", name: "Built Beast", kind: "monster", map, x: 0.75, y: 0.75, sheetId: "beast-01", url: "" });
      await s.sync(dm, one);
      await s.dm({ type: "remove", id: dm.state().tokens.find(k => k.map === map && k.name === "Built Beast").id });
    }
    await s.sync(dm, one);
    const late = await s.screen("player", "Player Two"), back = await s.screen("player", "Player One");
    await s.stop();
    return { maps, live: normal(one.messages), late: normal([late.hello]), back: normal([back.hello]) };
  }
  const now = await play(app, "data-now"), main = await play(old, "data-main");
  assert.equal(now.maps.length, 21);
  assert.equal(now.live.filter(m => m.type === "state").length > 21 * 8, true, "a state message for every step in every room");
  assert.deepEqual(now.live, main.live, "every message the player's screen was sent, hello first");
  assert.deepEqual(now.late, main.late, "the hello of a screen that connects afterwards");
  assert.deepEqual(now.back, main.back, "and of the player's own screen connecting again");
  assert.equal(fs.readdirSync(content, { recursive: true }).map(String).sort().join("\n"), pack, "the campaign pack was only read");
});
