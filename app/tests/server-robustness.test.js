// Run from repository root: node --test app/tests/server-robustness.test.js
// The running server must not stop on a bad request and must not lose the game: a request it cannot read is refused, the game
// is saved through a second file, a damaged save is set aside and never overwritten, every campaign reset keeps its own backup,
// and there are limits on how much one game may hold. Everything here talks to a real server with its own data folder.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const net = require("node:net");
const http = require("node:http");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const vm = require("node:vm");
const { actionHeaders, said } = require("./server-test-kit.js"); // actions carry the sender's connection, as the page sends them

const app = path.join(__dirname, "..");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");

// one server with its own content and data folders; stop() ends it, start() starts it again on the same folders
async function fixture(t, env = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-robust-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  fs.writeFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), png);
  const f = { root, data, content, child: null, base: "", output: "", stateFile: path.join(data, "state.json") };
  f.start = async () => {
    f.output = "";
    const child = f.child = spawn(process.execPath, [path.join(app, "server.js")], {
      env: { ...process.env, PORT: "0", DATA_DIR: data, CONTENT_DIR: content, BOOKS_DIR: path.join(root, "books"), ...env }, stdio: ["ignore", "pipe", "pipe"] });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("Server startup timeout: " + f.output)), 10000);
      child.stderr.on("data", b => { f.output += b; });
      child.stdout.on("data", b => { f.output += b; const m = f.output.match(/ on :(\d+) \(content /); if (m) { clearTimeout(timer); f.base = "http://127.0.0.1:" + m[1]; resolve(); } });
      child.once("error", e => { clearTimeout(timer); reject(e); });
      child.once("exit", () => { clearTimeout(timer); reject(Error("Server exited: " + f.output)); });
    });
  };
  f.stop = async signal => {
    const child = f.child; f.child = null;
    if (child && child.exitCode === null && child.signalCode === null) { const done = once(child, "exit"); child.kill(signal); await done; }
  };
  f.alive = () => !!f.child && f.child.exitCode === null && f.child.signalCode === null;
  f.action = async (a, who = "Test DM", role = "dm") => { const r = await fetch(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, role, who), body: JSON.stringify({ who, role, ...a }) }); return [r.status, said(await r.text())]; };
  f.ok = async (a, who, role) => { const [status, text] = await f.action(a, who, role); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + text); };
  // the first message of the event stream: the catalog and the whole state as that person is sent it
  f.hello = async (role = "dm", name = "Test DM") => {
    const ac = new AbortController(), r = await fetch(f.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name), { signal: ac.signal });
    const reader = r.body.getReader(); let text = "";
    while (!text.includes("\n\n")) { const { value, done } = await reader.read(); if (done) break; text += Buffer.from(value).toString("utf8"); }
    ac.abort();
    return JSON.parse(text.slice(text.indexOf("data: ") + 6, text.indexOf("\n\n")));
  };
  // the state file once it holds what is expected
  f.saved = async predicate => {
    for (let i = 0; i < 150; i++) {
      try { const state = JSON.parse(fs.readFileSync(f.stateFile, "utf8")); if (predicate(state)) return state; } catch {}
      await new Promise(r => setTimeout(r, 30));
    }
    assert.fail("Expected state was not saved");
  };
  // a request sent exactly as written: fetch would tidy the address first
  f.raw = (pathText, method = "GET") => new Promise((resolve, reject) => {
    const u = new URL(f.base), req = http.request({ host: u.hostname, port: u.port, path: pathText, method }, res => {
      let body = ""; res.on("data", b => { body += b; }); res.on("end", () => resolve({ status: res.statusCode, body }));
    });
    req.on("error", reject); req.end();
  });
  t.after(async () => { await f.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  if (env.START !== "no") await f.start();
  return f;
}
const hero = (id, name, extra) => ({ id, name, cls: "Fighter", level: 1, hp: 10, hpMax: 10, ac: 12, ...extra });

// ---------- requests the server cannot read ----------
test("an address that cannot be decoded is answered 400 and the server keeps running", async t => {
  const f = await fixture(t);
  for (const bad of ["/%E0%A4%A", "/%", "/content/%ff%fe", "/api/action%E0", "/uploads/%00", "/content/a%00b.png", "/%00"]) {
    const r = await f.raw(bad);
    assert.equal(r.status, 400, bad + " -> " + r.status);
    assert.match(r.body, /cannot be read/);
  }
  assert.equal((await f.raw("/%E0%A4%A", "POST")).status, 400);
  assert.ok(f.alive(), "the server is still running: " + f.output);
  assert.equal((await fetch(f.base + "/api/guest-name")).status, 200, "and still answers");
  assert.equal((await fetch(f.base + "/")).status, 200);
});

test("bytes that are not a request at all, a broken action and a missing file do not stop the server", async t => {
  const f = await fixture(t), u = new URL(f.base);
  await new Promise((resolve, reject) => {
    const s = net.connect(Number(u.port), u.hostname, () => s.write("\u0000\u0001 this is not http\r\n\r\n"));
    s.on("close", resolve); s.on("error", resolve); setTimeout(() => { s.destroy(); resolve(); }, 1500);
  });
  const broken = await fetch(f.base + "/api/action", { method: "POST", body: "{\"type\":" });
  assert.equal(broken.status, 400);
  assert.equal((await fetch(f.base + "/api/action", { method: "POST", body: "null" })).status, 400);
  assert.equal((await fetch(f.base + "/content/nothing-here.png")).status, 404);
  assert.equal((await fetch(f.base + "/content/..%2f..%2fserver.js")).status, 403);
  assert.ok(f.alive(), f.output);
  assert.equal((await fetch(f.base + "/api/guest-name")).status, 200);
});

// ---------- token pictures ----------
test("a token picture that cannot be taken is refused in words: wrong type, too large, storage full, folder gone", async t => {
  const f = await fixture(t, { UPLOAD_COUNT_LIMIT: "2", UPLOAD_BYTES_LIMIT: "250" });
  const upload = (body, type = "image/png") => fetch(f.base + "/api/upload", { method: "POST", headers: { ...(type ? { "Content-Type": type } : {}), "X-Name": "Tester" }, body });
  const wrong = await upload(png, "text/html");
  assert.equal(wrong.status, 400); assert.match(await wrong.text(), /PNG, JPG, WEBP or GIF/);
  const big = await upload(Buffer.alloc(5e6 + 1), "image/png");
  assert.equal(big.status, 413); assert.match(await big.text(), /larger than 5 MB/);
  const first = await upload(png);
  assert.equal(first.status, 200);
  const made = await first.json();
  assert.match(made.url, /^\/uploads\/[0-9a-f]{6}-Tester\.png$/);
  assert.equal((await fetch(f.base + made.url)).status, 200, "the stored picture is served");
  // 2 pictures at most, 250 bytes in all: a second small one fits, a third is one too many
  // a whole picture 200 bytes larger: a 200-byte text chunk before its end (the server checks structure, not checksums)
  const text = Buffer.alloc(212); text.writeUInt32BE(200); text.write("tEXt", 4, "ascii");
  const bytes = await upload(Buffer.concat([png.subarray(0, png.length - 12), text, png.subarray(png.length - 12)]));
  assert.equal(bytes.status, 507); assert.match(await bytes.text(), /Picture storage is full: uploaded token pictures may take 0 MB in all/);
  assert.equal((await upload(png)).status, 200);
  const full = await upload(png);
  assert.equal(full.status, 507); assert.match(await full.text(), /Picture storage is full: 2 uploaded token pictures at most/);
  assert.equal(fs.readdirSync(path.join(f.data, "uploads")).length, 2, "nothing was stored by a refused upload");
  // the folder disappears under the server: that one request fails, the server does not
  fs.rmSync(path.join(f.data, "uploads"), { recursive: true, force: true });
  const gone = await upload(png);
  assert.equal(gone.status, 500);
  assert.ok(f.alive(), f.output);
  assert.equal((await fetch(f.base + "/api/guest-name")).status, 200);
});

// ---------- saving and loading the game ----------
test("the game is saved through a second file and is there again after a restart", async t => {
  const f = await fixture(t);
  await f.ok({ type: "sheet", owner: "Player one", sheet: hero("hero-001", "Saved Hero", { notes: "remember me" }) });
  await f.ok({ type: "chat", text: "hello there" });
  const saved = await f.saved(s => s.sheets.some(x => x.id === "hero-001") && s.chat.some(e => e.text === "hello there"));
  assert.equal(saved.sheets[0].notes, "remember me");
  assert.equal(fs.existsSync(f.stateFile + ".tmp"), false, "the second file was moved into place, not left behind");
  await f.stop(); await f.start();
  const again = (await f.hello()).state;
  assert.equal(again.sheets.find(x => x.id === "hero-001").name, "Saved Hero");
  assert.ok(again.chat.some(e => e.text === "hello there"));
  assert.deepEqual(fs.readdirSync(f.data).filter(n => /corrupt/.test(n)), [], "a good save is never set aside");
});

test("a save that was cut short is set aside, reported, and never overwritten; the game starts empty", async t => {
  const f = await fixture(t);
  await f.ok({ type: "sheet", owner: "Player one", sheet: hero("hero-001", "Lost Hero") });
  await f.saved(s => s.sheets.length === 1);
  await f.stop();
  const good = fs.readFileSync(f.stateFile, "utf8"), cut = good.slice(0, Math.floor(good.length / 2));
  assert.throws(() => JSON.parse(cut));
  fs.writeFileSync(f.stateFile, cut);
  await f.start();
  const aside = fs.readdirSync(f.data).filter(n => /^state\.corrupt-.+\.json$/.test(n));
  assert.equal(aside.length, 1, "the damaged file is kept under its own name: " + fs.readdirSync(f.data));
  assert.equal(fs.readFileSync(path.join(f.data, aside[0]), "utf8"), cut, "byte for byte");
  assert.match(f.output, /THE SAVED GAME COULD NOT BE READ/);
  assert.ok(f.output.includes(aside[0]), "the log names the file it was kept as");
  assert.match(f.output, /starts EMPTY/);
  assert.deepEqual((await f.hello()).state.sheets, [], "the game starts empty");
  // playing on writes a new state.json and leaves the set-aside file alone
  await f.ok({ type: "sheet", owner: "Player two", sheet: hero("hero-002", "New Hero") });
  await f.saved(s => s.sheets.length === 1 && s.sheets[0].id === "hero-002");
  assert.equal(fs.readFileSync(path.join(f.data, aside[0]), "utf8"), cut);
  // the repaired file put back by hand is the game again
  await f.stop();
  fs.writeFileSync(f.stateFile, good);
  await f.start();
  assert.equal((await f.hello()).state.sheets[0].name, "Lost Hero");
  assert.equal(fs.readdirSync(f.data).filter(n => /^state\.corrupt-/.test(n)).length, 1, "nothing new was set aside");
});

test("a state file that is not a game (empty, a list, a word) is set aside too; odd parts of a game do not stop the start", async t => {
  const f = await fixture(t, { START: "no" });
  let n = 0;
  for (const text of ["", "[]", "null", "\"game\"", "{\"sheets\":[{\"id\":"]) {
    fs.writeFileSync(f.stateFile, text);
    await f.start();
    const aside = fs.readdirSync(f.data).filter(x => /^state\.corrupt-/.test(x));
    assert.equal(aside.length, ++n, JSON.stringify(text) + " was set aside");
    assert.ok(aside.some(x => fs.readFileSync(path.join(f.data, x), "utf8") === text));
    assert.deepEqual((await f.hello()).state.tokens, []);
    await f.stop();
    await new Promise(r => setTimeout(r, 5)); // the next set-aside file gets a later time in its name
  }
  // a readable game with parts of the wrong kind: it starts, keeps what is usable and is not set aside
  fs.writeFileSync(f.stateFile, JSON.stringify({ sheets: [null, hero("hero-001", "Kept Hero"), 7], tokens: null, chat: {}, grid: [], teams: null, init: "x", campaign: null, groups: 3 }));
  await f.start();
  const state = (await f.hello()).state;
  assert.deepEqual(state.sheets.map(s => s.name), ["Kept Hero"]);
  assert.deepEqual(state.tokens, []); assert.deepEqual(state.grid, {}); assert.deepEqual(state.init, {});
  assert.equal(state.campaign.round, 0);
  assert.equal(fs.readdirSync(f.data).filter(x => /^state\.corrupt-/.test(x)).length, n);
  await f.ok({ type: "chat", text: "still works" });
});

test("a save that is still waiting is written when the server is told to stop", { skip: process.platform === "win32" && "Windows ends a process without telling it: there is no stop signal to answer" }, async t => {
  for (const signal of ["SIGTERM", "SIGINT"]) {
    const f = await fixture(t);
    await f.ok({ type: "sheet", owner: "Player one", sheet: hero("hero-001", "Last Second") });
    await f.stop(signal); // at once: the save is written 300 ms after an action
    const state = JSON.parse(fs.readFileSync(f.stateFile, "utf8"));
    assert.equal(state.sheets[0].name, "Last Second", signal);
  }
});

// ---------- campaign reset backups ----------
test("every campaign reset keeps its own backup; the newest ten stay", async t => {
  const f = await fixture(t);
  await f.ok({ type: "sheet", owner: "Player one", sheet: hero("hero-001", "First Night") });
  await f.ok({ type: "campaignReset", heroes: "delete" });
  const backups = () => fs.readdirSync(f.data).filter(n => /^state-before-reset-.+\.json$/.test(n)).sort();
  const holds = name => JSON.parse(fs.readFileSync(path.join(f.data, name), "utf8")).sheets.map(s => s.name);
  assert.equal(backups().length, 1);
  const first = backups()[0];
  assert.deepEqual(holds(first), ["First Night"]);
  await f.ok({ type: "sheet", owner: "Player one", sheet: hero("hero-002", "Second Night") });
  await f.ok({ type: "campaignReset", heroes: "delete" });
  assert.equal(backups().length, 2, "the second reset wrote a second file");
  assert.deepEqual(holds(first), ["First Night"], "and the first backup still holds the first game");
  assert.deepEqual(holds(backups().find(n => n !== first)), ["Second Night"]);
  for (let i = 0; i < 11; i++) await f.ok({ type: "campaignReset" });
  const kept = backups();
  assert.equal(kept.length, 10, "only the newest ten are kept");
  assert.ok(!kept.includes(first), "the oldest went first");
  assert.equal(new Set(kept).size, 10);
  // a player cannot reset, and nothing is written for the attempt
  assert.equal((await f.action({ type: "campaignReset" }, "Player one", "player"))[0], 403); // a player is refused
  assert.deepEqual(backups(), kept);
});

// The disk is full when the backup is to be written: the server's own reset code, run with a file system that refuses.
test("without a backup there is no reset", () => {
  const source = fs.readFileSync(path.join(app, "server.js"), "utf8").replace(/\r/g, "");
  const state = { map: "/hall", sheets: [{ id: "hero-001", name: "Careful", hp: 3, hpMax: 10, room: "/hall" }], tokens: [], init: {}, visits: {}, grid: {}, groups: [], chat: [{ text: "kept" }],
    campaign: { round: 4, trust: 2, essences: ["Essence of Fear"], clues: [], lockL: null }, expedition: null, teams: {}, sent: [], fought: {}, progress: {} };
  const wrote = [];
  const act = vm.runInNewContext(source.slice(source.indexOf("const num ="), source.indexOf("const CONDS =")) + source.slice(source.indexOf("function act(a)"), source.indexOf("// ---------- http ----------")) + "\nact", {
    state, crypto: require("node:crypto"), require: p => require(path.resolve(app, p)), save() {}, broadcastState() {}, broadcast() {}, chat() {}, console: { error() {} }, path, DATA: "/data", GAME_DIR: "/data",
    fs: { writeFileSync(file) { wrote.push(file); throw Object.assign(new Error("no space left on device"), { code: "ENOSPC" }); }, readdirSync: () => [], unlinkSync() {} },
    catalog: () => ({ maps: [{ url: "/hall", name: "Hall" }], monsters: [], doors: [] }), validMap: url => url === "/hall",
  });
  assert.throws(() => act({ type: "campaignReset", role: "dm", who: "DM" }), e => /could not be backed up first \(no space left on device\), so it was not reset/.test(e.message));
  assert.equal(wrote.length, 1);
  assert.match(String(wrote[0]), /state-before-reset-\d{4}-\d\d-\d\dT[\d-]+Z\.json$/);
  assert.equal(state.campaign.round, 4); assert.deepEqual(state.campaign.essences, ["Essence of Fear"]);
  assert.equal(state.sheets[0].hp, 3); assert.equal(state.chat.length, 1);
});

// ---------- limits ----------
test("the game holds a limited number of sheets, tokens and group chats, and says so", async t => {
  const f = await fixture(t, { SHEET_COUNT_LIMIT: "2", TOKEN_COUNT_LIMIT: "4", GROUP_COUNT_LIMIT: "1" });
  await f.ok({ type: "sheet", sheet: hero("npc-0001", "Butler", { role: "npc" }) }); // a DM sheet: no token is placed
  await f.ok({ type: "sheet", sheet: hero("npc-0002", "Maid", { role: "npc" }) });
  const [status, text] = await f.action({ type: "sheet", sheet: hero("npc-0003", "Cook", { role: "npc" }) });
  assert.equal(status, 400);
  assert.equal(text, "The game holds 2 character sheets at most. Delete one that is no longer needed first.");
  await f.ok({ type: "sheet", sheet: hero("npc-0002", "Maid", { role: "npc", notes: "an existing sheet can still be saved" }) });
  await f.ok({ type: "sheetDelete", id: "npc-0001" });
  await f.ok({ type: "sheet", sheet: hero("npc-0003", "Cook", { role: "npc" }) });
  assert.deepEqual((await f.hello()).state.sheets.map(s => s.name).sort(), ["Cook", "Maid"]);

  for (let i = 0; i < 4; i++) await f.ok({ type: "add", url: "/minion.svg", name: "Marker " + i, kind: "player", x: 0.1 * i, y: 0.5 });
  const [ts, tt] = await f.action({ type: "add", url: "/minion.svg", name: "One too many", kind: "player" }, "Player one", "player");
  assert.equal(ts, 400);
  assert.equal(tt, "The game holds 4 tokens at most. Remove tokens that are no longer needed first.");
  let state = (await f.hello()).state;
  assert.equal(state.tokens.length, 4);
  await f.ok({ type: "remove", id: state.tokens[0].id });
  await f.ok({ type: "add", url: "/minion.svg", name: "Fits again", kind: "player" });

  await f.ok({ type: "group", name: "Schemers", members: ["Player two"] }, "Player one", "player");
  const [gs, gt] = await f.action({ type: "group", name: "More schemers", members: ["Player three"] }, "Player one", "player");
  assert.equal(gs, 400);
  assert.equal(gt, "The game holds 1 group chat at most. No new group chat was started.");
  assert.deepEqual((await f.hello("player", "Player one")).state.groups.map(g => g.name), ["Schemers"]);
});

test("a token's place and size are always numbers inside the map: add, move and update", async t => {
  const f = await fixture(t);
  const tokens = async () => (await f.hello()).state.tokens;
  const add = async extra => { await f.ok({ type: "add", url: "/minion.svg", name: "T", kind: "player", ...extra }); return (await tokens()).at(-1); };
  const sane = tok => { for (const k of ["x", "y", "size"]) assert.ok(Number.isFinite(tok[k]), k + " = " + tok[k]); assert.ok(tok.x >= 0 && tok.x <= 1 && tok.y >= 0 && tok.y <= 1 && tok.size >= 0.5 && tok.size <= 6, JSON.stringify(tok)); };
  let tok = await add({ x: 0.25, y: 0.75, size: 2 });
  assert.deepEqual([tok.x, tok.y, tok.size], [0.25, 0.75, 2]);
  tok = await add({ x: 0, y: 1 });
  assert.deepEqual([tok.x, tok.y, tok.size], [0, 1, 1], "the edges of the map are places too");
  tok = await add({ x: "abc", y: null, size: "huge" });
  assert.deepEqual([tok.x, tok.y, tok.size], [0.5, 0.5, 1]);
  tok = await add({ x: -40, y: 1e300, size: 1e9 });
  assert.deepEqual([tok.x, tok.y, tok.size], [0, 1, 6]);
  tok = await add({ x: {}, y: [1, 2], size: -3 });
  assert.deepEqual([tok.x, tok.y, tok.size], [0.5, 0.5, 0.5]);
  // move: a place that is no number leaves the token where it is (JSON turns NaN into null)
  await f.ok({ type: "move", id: tok.id, x: 0.2, y: 0.3 });
  for (const bad of [{ x: null, y: null }, { x: "x", y: "y" }, {}, { x: true, y: false }]) await f.ok({ type: "move", id: tok.id, ...bad });
  tok = (await tokens()).find(x => x.id === tok.id);
  assert.deepEqual([tok.x, tok.y], [0.2, 0.3]);
  await f.ok({ type: "move", id: tok.id, x: 7, y: -7 });
  tok = (await tokens()).find(x => x.id === tok.id);
  assert.deepEqual([tok.x, tok.y], [1, 0]);
  // update: size
  await f.ok({ type: "update", id: tok.id, size: 3 });
  for (const bad of [null, "big", {}, undefined]) await f.ok({ type: "update", id: tok.id, size: bad });
  tok = (await tokens()).find(x => x.id === tok.id);
  assert.equal(tok.size, 3);
  await f.ok({ type: "update", id: tok.id, size: 99 });
  assert.equal((await tokens()).find(x => x.id === tok.id).size, 6);
  await f.ok({ type: "update", id: tok.id, size: 0 });
  assert.equal((await tokens()).find(x => x.id === tok.id).size, 0.5);
  for (const one of await tokens()) sane(one);
  // and what is written to disk is the same: no null where a number belongs
  const saved = await f.saved(s => s.tokens.length === (5));
  for (const one of saved.tokens) sane(one);
});

test("a connection stays open between two actions some seconds apart", { timeout: 30000 }, async t => {
  const f = await fixture(t), { port } = new URL(f.base), agent = new http.Agent({ keepAlive: true, maxSockets: 1 }); t.after(() => agent.destroy());
  const get = () => new Promise((done, fail) => http.get({ port, host: "127.0.0.1", path: "/api/health", agent }, r => { const { localPort } = r.socket; r.resume().on("end", () => done(localPort)); }).on("error", fail));
  const first = await get(); await new Promise(r => setTimeout(r, 7000)); assert.equal(await get(), first, "the same connection");
});
