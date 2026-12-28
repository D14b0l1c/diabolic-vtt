// Run from repository root: node --test app/tests/storage/play-server.test.js
// The whole server playing from the database (EXPERIMENTAL_DATABASE=1), on the installation of storage-fixture-kit.js after
// tools/import_saved_games.js took it over: a DM and two players in two rooms, a restart, another game, a reset, an older copy, a server
// killed at a commit, a full disk; and back to files, on which the ordinary server plays on.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync, execFileSync } = require("node:child_process");
const { build, normalise, until, HIDDEN, ADA, BRAM, LANDING } = require("./../storage-fixture-kit.js");
const { server, fetchTimed } = require("../server-test-kit.js");
const { game: protectedGame, PASS } = require("../auth-kit.js");
const { folder } = require("./storage-kit.js");
const { small } = require("./saved-games-kit.js");
const Generations = require("../../storage/sqlite/generations.js");

const TIME = { timeout: 170000 }, APP = path.join(__dirname, "../.."), TOOL = path.join(APP, "../tools/import_saved_games.js");
const tool = (...args) => execFileSync(process.execPath, [TOOL, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, DATA_DIR: "" } });
const PLAIN = { AUTH_MODE: "", DM_PASSPHRASE: "", ONE_CODE: "", CONTENT_PACKS_DIR: "" };

// The fixture's own helpers, on a server of its own on another data folder. f.all has every message that any screen was sent
async function on(t, f, data, env = {}) {
  await f.s.stop();
  const s = server(t, { root: f.root, data, content: f.content, env: { ...PLAIN, ...env } });
  await s.start();
  Object.defineProperty(f.s, "base", { configurable: true, get: () => s.base, set() {} });
  Object.assign(f.s, { connect: s.connect, stop: s.stop, start: s.start }); f.server = s;
}
async function views(f, how) {
  const c = await f.screens(how), out = Object.fromEntries(Object.entries(c).map(([k, x]) => { const v = normalise(x.hello); delete v.game.epoch; return [k, v]; }));
  await f.close(...Object.values(c));
  return out;
}
async function taken(t) {
  const f = await build(t);
  f.before = await f.capture();
  await f.s.stop();
  const data = path.join(f.root, "from-database"), fault = path.join(f.root, "fault");
  tool("--source", f.data, "--target", data, "--activate");
  const faults = { NODE_OPTIONS: "--require " + JSON.stringify(path.join(__dirname, "commit-faults.js")), FAULT_FILE: fault };
  f.files = f.data; f.data = data;
  await on(t, f, data, { EXPERIMENTAL_DATABASE: "1", ...faults });
  f.next = what => fs.writeFileSync(fault, what); f.well = () => fs.rmSync(fault, { force: true });
  f.restart = async () => { await f.s.stop(); await f.s.start(); };
  f.health = async () => (await fetchTimed(f.s.base + "/api/health")).json();
  f.send = async (screen, a, headers = {}) => { const r = await fetchTimed(f.s.base + "/api/action", { method: "POST", headers: { "x-connection": screen.id, "Content-Type": "application/json", ...headers }, body: JSON.stringify(a) }), text = await r.text(); return { status: r.status, code: (() => { try { return JSON.parse(text).error.code; } catch { return ""; } })(), text, headers: r.headers }; };
  f.game = screen => f.get("/api/v1/game/state", { "x-connection": screen.id });
  return f;
}
const said = (screen, text) => screen.messages.filter(m => m.type !== "hello" && m.type !== "state" && JSON.stringify(m).includes(text)).length;
const lines = (game, text) => game.chat.filter(c => c.text === text).length;
function nothingHidden(f, { one, two }) {
  for (const [who, screen, words] of [["Player One", one, HIDDEN.forBoth], ["Player Two", two, [...HIDDEN.forBoth, ...HIDDEN.forTwo]]])
    for (const word of words) assert.ok(!JSON.stringify(screen.messages).includes(word), who + " was told: " + word);
}

test("the imported game is played as before, over a restart, and exported again it is played on from files", TIME, async t => {
  const f = await taken(t);
  assert.match(f.server.output, /EXPERIMENTAL: this server plays from the database/);
  assert.deepEqual(await views(f), f.before, "every screen is sent what the server on files sent it");
  let c = await f.screens();
  await f.act(c.one, { type: "chat", text: "Out of the database." });
  await f.act(c.one, { type: "chat", text: "Ada whispers to the DM, again", dmOnly: true });
  const ada = c.dm.state().tokens.find(k => k.name === "Ada").id;
  await f.act(c.dm, { type: "move", id: ada, x: 0.35, y: 0.525 });
  await f.act(c.two, { type: "sheetPatch", id: BRAM, patch: { hp: 12 } });
  await until("all heard it", () => said(c.dm, "Out of the database.") && said(c.one, "Out of the database.") && said(c.two, "Out of the database."));
  const url = (await f.post("/api/upload", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64"), { "Content-Type": "image/png", "x-name": "boat", "x-connection": c.dm.id })).url;
  for (const p of [url, f.pictures.ada, LANDING]) assert.equal((await fetchTimed(f.s.base + p, { headers: { "x-connection": c.dm.id } })).status, 200, p);
  nothingHidden(f, c);
  const game = await f.game(c.dm), h = await f.health();
  assert.deepEqual([h.ok, h.database.state, h.database.epoch, h.database.rev, fs.existsSync(path.join(f.data, "state.json"))], [true, "open", 1, h.database.commits, false]);
  assert.ok(h.database.commits >= 4);
  await f.close(...Object.values(c));
  const now = await views(f), rev = (await f.health()).database.rev;
  await f.restart();
  assert.deepEqual(await views(f), now);
  c = await f.screens();
  assert.deepEqual(await f.game(c.dm), game);
  assert.equal((await f.health()).database.rev, rev, "starting, coming and looking are no changes");
  await f.close(...Object.values(c));

  await f.s.stop();
  const files = path.join(f.root, "as-files");
  tool("--target", f.data, "--export", files);
  assert.ok(fs.existsSync(path.join(files, decodeURIComponent(url).slice(1))), "with the picture that came later");
  await on(t, f, files);
  assert.deepEqual(await views(f), now);
  c = await f.screens();
  await f.act(c.one, { type: "chat", text: "Back in files." });
  await until("it is heard", () => said(c.two, "Back in files."));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(files, "games", "active.json"), "utf8")).id, "main");
});

test("nobody is told of a change, and no other request sees it, before it is committed", TIME, async t => {
  const f = await taken(t), c = await f.screens();
  f.next("slow");
  const began = Date.now(), sent = f.send(c.one, { type: "chat", text: "Not yet." }).then(r => ({ ...r, at: Date.now() - began }));
  await new Promise(r => setTimeout(r, 100));
  const asked = f.game(c.dm).then(g => ({ g, at: Date.now() - began })), alive = await f.health();
  assert.ok(Date.now() - began < 600, "the server itself does not stand still");
  assert.deepEqual([alive.database.waiting, said(c.one, "Not yet."), said(c.two, "Not yet."), said(c.dm, "Not yet.")], [2, 0, 0, 0]);
  const [r, look] = await Promise.all([sent, asked]);
  assert.ok(r.at >= 600 && look.at >= 600, r.at + " " + look.at);
  assert.equal(lines(look.g, "Not yet."), 1);
  await until("they hear it", () => said(c.one, "Not yet.") && said(c.two, "Not yet.") && said(c.dm, "Not yet."));
  nothingHidden(f, c);
});

for (const [what, done] of [["kill-before", false], ["kill-after", true], ["lost-before", false], ["lost-after", true]])
  test("a server or its worker lost at a commit: the same command sent again is done once in all: " + what, TIME, async t => {
    const f = await taken(t), killed = what.startsWith("kill");
    let c = await f.screens();
    const epoch = String(c.one.hello.game.epoch), named = { "x-command-id": "chat-command-1", "x-game-epoch": epoch }, line = { type: "chat", text: "Once." };
    const before = await f.game(c.dm);
    f.next(what);
    const first = await f.send(c.one, line, named).catch(() => null);
    assert.deepEqual(killed ? first : first.status, killed ? null : done ? 204 : 503);
    if (killed) { assert.equal(said(c.two, "Once."), 0); await f.s.stop(); await f.s.start(); c = await f.screens({ dmAtWork: false }); }
    const between = await f.game(c.dm);
    assert.equal(lines(between, "Once."), done ? 1 : 0);
    if (!done) assert.deepEqual(between, before, "the game is as it was, whole");
    const again = await f.send(c.one, line, named);
    assert.deepEqual([again.status, again.headers.get("x-command-repeated")], [204, done ? "1" : null]);
    assert.equal(lines(await f.game(c.dm), "Once."), 1);
    assert.equal((await f.send(c.one, { ...line, text: "Other." }, named)).code, "REQUEST_REUSED");
    assert.equal((await f.send(c.one, line, { ...named, "x-command-id": "chat-command-2", "x-game-revision": "0" })).code, "STALE_REVISION");
    assert.equal((await f.send(c.one, line, { "x-command-id": "x" })).code, "BAD_COMMAND");
    assert.equal(lines(await f.game(c.dm), "Once."), 1);
    nothingHidden(f, c);
  });

test("while the disk is full a change is refused, undone on every screen and told to its sender only; then the game goes on", TIME, async t => {
  const f = await taken(t), c = await f.screens(), before = await f.game(c.dm);
  f.next("full");
  for (const [screen, a] of [[c.one, { type: "chat", text: "Lost." }], [c.dm, { type: "move", id: before.tokens.find(k => k.name === "Ada").id, x: 0.1, y: 0.9 }], [c.dm, { type: "encounterHP", map: LANDING, tokenId: before.tokens.find(k => k.name === "Bog Hound").id, mode: "damage", amount: 2 }]]) {
    const r = await f.send(screen, a);
    assert.deepEqual([r.status, r.code], [503, "SAVE_FAILED"], a.type);
  }
  const h = await fetchTimed(f.s.base + "/api/health");
  assert.deepEqual([h.status, (await h.json()).lastSaveOk], [503, false]);
  assert.deepEqual(await f.game(c.dm), before);
  assert.ok(![c.one, c.two, c.dm].some(x => JSON.stringify(x.messages).includes("Lost.")));
  assert.deepEqual(c.dm.state().tokens.find(k => k.name === "Ada").x, before.tokens.find(k => k.name === "Ada").x);
  f.well();
  await until("it is saved again", async () => (await f.send(c.one, { type: "chat", text: "Kept." })).status === 204);
  assert.equal(lines(await f.game(c.dm), "Kept."), 1);
  assert.equal((await f.health()).ok, true);
  nothingHidden(f, c);
});

test("another game and back, a new game, a reset and an older copy", TIME, async t => {
  const f = await taken(t), key = { "x-game-key": f.second.dmKey };
  // the second game is opened, plays by its own numbers and is left again
  await f.post("/api/games/" + f.second.id + "/resume", {}, key);
  assert.equal((await f.get("/api/rules-catalog?kind=weapon")).options.find(e => e.id === "campaign:weapon:marsh-spear").damage, "2d8");
  let dm = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(f.second.dmKey));
  assert.deepEqual(dm.hello.state.sheets.map(x => [x.name, x.hpMax]), [["Ada", 36]]);
  await f.act(dm, { type: "sheetPatch", id: ADA, patch: { level: 5, hpMax: 44 } });
  // a new game: its folder, its record and its first save; and one whose record cannot be saved leaves nothing
  f.next("lost-before");
  const games = () => fs.readdirSync(path.join(f.data, "games")).sort(), had = games(), campaigns = await f.get("/api/library/campaigns"), ref = campaigns.find(x => x.title === "Reed Harbour").ref;
  const no = await fetchTimed(f.s.base + "/api/games", { method: "POST", headers: key, body: JSON.stringify({ campaign: ref, name: "Never" }) });
  assert.deepEqual([no.status, games()], [503, had]);
  const { game, dmKey } = await f.post("/api/games", { campaign: ref, name: "Third night" }, key);
  const third = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(dmKey));
  assert.deepEqual([third.hello.game.id, third.hello.game.name, third.hello.state.sheets], [game.id, "Third night", []]);
  await f.act(third, { type: "chat", text: "The third." });
  for (const what of ["duplicate", "delete", "save-to-library"]) assert.equal((await fetchTimed(f.s.base + "/api/games/" + f.second.id + "/" + what, { method: "POST", headers: key, body: "{}" })).status, 409, what);
  await f.restart();
  assert.equal((await f.health()).database.epoch, 1);
  await f.post("/api/games/main/resume", {}, { "x-game-key": dmKey });
  assert.deepEqual((await views(f)).one.state.tokens.map(k => k.name), f.before.one.state.tokens.map(k => k.name));

  // the first game again: an older copy, and a reset
  let c = await f.screens();
  const old = await f.game(c.dm), epoch = c.one.hello.game.epoch;
  const copy = await f.post("/api/v1/game/backups", {}, { "x-connection": c.dm.id });
  await f.act(c.one, { type: "chat", text: "After the copy." });
  await f.post("/api/v1/game/backups/" + copy.id + "/restore", {}, { "x-connection": c.dm.id });
  const back = await f.game(c.dm);
  assert.deepEqual([lines(back, "After the copy."), back.tokens], [0, old.tokens]);
  assert.equal((await f.health()).database.epoch, epoch + 1);
  await until("the screens are told which game it is now", () => c.one.messages.some(m => m.type === "hello" && m.game.epoch === epoch + 1));
  assert.equal((await f.send(c.one, { type: "chat", text: "Late." }, { "x-command-id": "chat-command-9", "x-game-epoch": String(epoch) })).code, "GAME_CHANGED");
  nothingHidden(f, c);
  await f.act(c.dm, { type: "campaignReset" });
  const fresh = await f.game(c.dm);
  assert.ok(!fresh.tokens.some(k => k.name === "Mire Lurker"));
  assert.ok(fs.readdirSync(f.data).some(n => n.startsWith("state-before-reset-")));
  await f.close(...Object.values(c));
  await f.restart();
  c = { dm: await f.screen("dm", "Test DM") };
  assert.deepEqual(await f.game(c.dm), fresh);
  // and every game is there for the ordinary server
  await f.s.stop();
  const files = path.join(f.root, "as-files");
  tool("--target", f.data, "--export", files);
  await on(t, f, files);
  await f.post("/api/games/" + game.id + "/resume", {}, { "x-game-key": dmKey });
  dm = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(dmKey));
  assert.equal(lines(dm.hello.state, "The third."), 1);
  await f.post("/api/games/main/resume", {}, { "x-game-key": dmKey });
  await f.post("/api/games/" + f.second.id + "/resume", {}, key);
  dm = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(f.second.dmKey));
  assert.deepEqual(dm.hello.state.sheets.map(x => [x.name, x.hpMax]), [["Ada", 44]]);
});

test("a player's code opens a saved game that does not run", TIME, async t => {
  const f = await taken(t);
  assert.deepEqual(await f.post("/api/join", { code: f.second.joinCode }).then(r => [r.id, r.running]), [f.second.id, true]);
  const one = await f.screen("player", "Player One", "&code=" + f.second.joinCode);
  assert.deepEqual([one.hello.game.id, one.hello.state.sheets.map(x => x.name)], [f.second.id, ["Ada"]]);
});

test("protected mode: who was signed out while a request waited in line changes nothing", TIME, async t => {
  const g = await protectedGame(t), dmCookie = await g.dmLogin(), one = await g.player(dmCookie, "Player One"), cookie = one.cookie || one;
  assert.equal((await g.req("/api/action", { cookie, method: "POST", body: { type: "chat", text: "Before." } }))[0] < 300, true);
  await until("the game is saved", () => fs.existsSync(g.stateFile));
  await g.stop();
  const data = path.join(g.root, "from-database"), fault = path.join(g.root, "fault");
  tool("--source", g.data, "--target", data, "--activate");
  const s = server(t, { root: g.root, data, content: g.content, env: { ...PLAIN, AUTH_MODE: "protected", DM_PASSPHRASE: PASS, EXPERIMENTAL_DATABASE: "1", FAULT_FILE: fault, NODE_OPTIONS: "--require " + JSON.stringify(path.join(__dirname, "commit-faults.js")) } });
  await s.start();
  const ask = async (p, who, body) => { const r = await fetchTimed(s.base + p, { method: body ? "POST" : "GET", headers: { Cookie: who, "Content-Type": "application/json" }, body: body && JSON.stringify(body) }); return [r.status, await r.text()]; };
  assert.equal((await ask("/api/auth/session", cookie))[1].includes("Player One"), true, "still signed in after the import");
  fs.writeFileSync(fault, "slow");
  const pause = () => new Promise(r => setTimeout(r, 60));
  const slow = ask("/api/action", cookie, { type: "chat", text: "First." }); await pause();
  const out = ask("/api/auth/sessions", dmCookie, { action: "revokePlayer", name: "Player One" }); await pause();
  const late = ask("/api/action", cookie, { type: "chat", text: "Too late." });
  assert.deepEqual((await Promise.all([slow, out, late])).map(r => r[0]), [204, 200, 401]);
  await s.stop();
  const files = path.join(g.root, "as-files"); tool("--target", data, "--export", files);
  const chat = JSON.parse(fs.readFileSync(path.join(files, "state.json"), "utf8")).chat.map(c => c.text);
  assert.deepEqual([chat.includes("Before."), chat.includes("First."), chat.includes("Too late.")], [true, true, false]);
});

test("a server that is asked to play from a database that is not there, not whole or not in use does not start, and changes nothing", TIME, async t => {
  const root = folder(t), content = path.join(root, "content"), empty = path.join(root, "empty"), files = path.join(root, "files"), copied = path.join(root, "copied"), bare = path.join(root, "bare");
  for (const d of [content, empty, files, bare]) fs.mkdirSync(d);
  small(files); tool("--source", files, "--target", copied); await Generations.initialise(bare);
  const start = (data, value) => { const r = spawnSync(process.execPath, [path.join(APP, "server.js")], { encoding: "utf8", timeout: 60000, env: { ...process.env, ...PLAIN, PORT: "0", DATA_DIR: data, CONTENT_DIR: content, EXPERIMENTAL_DATABASE: value } }); return [r.status, r.stderr]; };
  const names = d => fs.readdirSync(d).sort(), before = [empty, files, copied].map(names);
  for (const [data, value, why] of [[empty, "1", /NOT_INITIALISED/], [files, "1", /NOT_INITIALISED/], [copied, "1", /RECOVERY_NEEDED|NOT_INITIALISED|not in use/i], [bare, "1", /NOT_IMPORTED/], [files, "yes", /EXPERIMENTAL_DATABASE is "yes"/]]) {
    const [status, said] = start(data, value);
    assert.equal(status, 1, said); assert.match(said, /THE SERVER DID NOT START/); assert.match(said, why);
  }
  assert.deepEqual([empty, files, copied].map(names), before);
});
