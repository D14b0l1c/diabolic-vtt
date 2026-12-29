// Run from repository root: node --test app/tests/storage/switch-server.test.js
// The whole server with GAME_STORAGE: it moves its games into the database at its start, in the same folder, and every screen gets what it
// got before; it goes on when that is not possible, and tells only the DM; what it answers meanwhile; and back to files.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { build, until, normalise, ADA } = require("../storage-fixture-kit.js");
const { fetchTimed } = require("../server-test-kit.js");
const { TIME, APP, PLAIN, on, views, taken, said, nothingHidden } = require("./play-server-kit.js");
const { W, ALL, host, filled, same, has, lamps } = require("./play-workshop-kit.js");
const { folder } = require("./storage-kit.js");
const { small, installation, put, save } = require("./saved-games-kit.js");
const Elsewhere = require("../../storage/legacy/games-in-database.js");

const AUTO = { GAME_STORAGE: "auto" }, SLOW = { NODE_OPTIONS: "--require " + JSON.stringify(path.join(__dirname, "switch-slow.js")) };
const json = async (base, p, more) => { const r = await fetchTimed(base + p, more); return { status: r.status, headers: r.headers, body: await r.json().catch(() => null) }; };
// A server whose start is looked at while it is going on: out() is what it said, port(re) the port in it, ended its exit code
function started(t, data, env) {
  const root = folder(), content = path.join(root, "content"); fs.mkdirSync(content);
  const p = spawn(process.execPath, [path.join(APP, "server.js")], { env: { ...process.env, ...PLAIN, PORT: "0", DATA_DIR: data, CONTENT_DIR: content, BOOKS_DIR: path.join(root, "no-books"), ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let out = ""; for (const s of [p.stdout, p.stderr]) s.setEncoding("utf8").on("data", d => { out += d; });
  const ended = new Promise(done => p.on("close", (code, signal) => done({ code, signal })));
  t.after(async () => { p.kill("SIGKILL"); await ended; });
  const port = async re => "http://127.0.0.1:" + (await until("the server says " + re + "\n" + out, () => out.match(re), 60000))[1];
  return { out: () => out, ended, kill: s => { p.kill(s); return ended; }, waiting: () => port(/told to wait \(port (\d+)\)/), playing: () => port(/ on :(\d+) \(content /) };
}

test("a game in a fight, a second game, heroes, backups and room setups: every screen gets the same before and after, and back in files", TIME, async t => {
  const f = await build(t), before = await f.capture(); for (const v of Object.values(before)) { delete v.game.epoch; delete v.game.at; }
  const lists = async () => { const dm = await f.screen("dm", "Test DM"), h = { "x-connection": dm.id }, out = {}; for (const p of ["/api/v1/game/backups", "/api/games", "/api/saved-heroes", "/api/map-configuration?map=" + encodeURIComponent(f.maps.LANDING), "/api/map-configuration?map=" + encodeURIComponent(f.maps.CELLAR)]) out[p] = normalise(await f.get(p, h).catch(e => String(e.message))); await f.close(dm); return JSON.parse(JSON.stringify(out, (k, v) => (["lastPlayedAt", "playedAt"].includes(k) ? undefined : v))); };
  const had = await lists(), picture = fs.statSync(path.join(f.data, decodeURIComponent(f.pictures.ada).slice(1))).ino;
  await on(t, f, f.data, AUTO);
  for (const part of [/DATABASE {2}The games of this server move from files into its database/, /Making a backup/, /DONE in/, /To go back: GAME_STORAGE=files/]) assert.match(f.server.output, part);
  assert.doesNotMatch(f.server.output, /EXPERIMENTAL/);
  assert.deepEqual(await views(f), before); assert.deepEqual(await lists(), had);
  assert.equal(fs.statSync(path.join(f.data, decodeURIComponent(f.pictures.ada).slice(1))).ino, picture, "pictures stay where they are");
  assert.ok(!fs.existsSync(f.stateFile) && fs.statSync(path.join(f.data, "map-configs")).isFile());
  let c = await f.screens(); assert.equal(c.dm.hello.game.storageNotice, undefined);
  await f.act(c.one, { type: "chat", text: "Out of the database." }); await until("heard", () => said(c.two, "Out of the database.")); nothingHidden(f, c); await f.close(...Object.values(c));
  // the DM's key and the code of the other game
  await f.post("/api/games/" + f.second.id + "/resume", {}, { "x-game-key": f.second.dmKey });
  const player = await f.screen("player", "Player One", "&code=" + f.second.joinCode); assert.equal(player.state().sheets.find(s => s.id === ADA).hpMax, 36); await f.close(player);
  await f.post("/api/games/main/resume", {}, { "x-game-key": f.second.dmKey });
  const now = await views(f);
  await f.restart(); assert.doesNotMatch(f.server.output, /DONE in/); assert.deepEqual(await views(f), now);
  // the setting is gone: it does not play the older files, and says so
  await on(t, f, f.data); assert.match(f.server.output, /GAME_STORAGE is not set, and that changes nothing/); assert.deepEqual(await views(f), now);
  // and back
  await on(t, f, f.data, { GAME_STORAGE: "files" }); assert.match(f.server.output, /The games are in files again/); assert.deepEqual(await views(f), now);
  c = await f.screens(); await f.act(c.one, { type: "chat", text: "Back in files." }); await until("heard", () => said(c.two, "Back in files.")); await f.close(...Object.values(c));
  await f.settled(); assert.match(fs.readFileSync(f.stateFile, "utf8"), /Back in files\./); const last = await views(f);
  await on(t, f, f.data); assert.doesNotMatch(f.server.output, /DATABASE/); assert.deepEqual(await views(f), last);
  await on(t, f, f.data, AUTO); assert.match(f.server.output, /DONE in/); assert.deepEqual(await views(f), last, "and once more there");
});

test("with sign-in, the Workshop and the map builder: people stay signed in, codes and the passphrase work, and collections, drawings and pictures are there", { timeout: 400000 }, async t => {
  const h = await filled(t, true), had = await has(h), on = { WORKSHOP_CREATORS: "1" }, cookie = h.cookie;
  const made = await h.good("/api/auth/players", { action: "add", name: "Ann" }), code = made.code ?? made.joinCode ?? made.player?.code; assert.ok(code, JSON.stringify(made));
  const signIn = () => fetchTimed(h.s.base + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ role: "player", name: "Ann", secret: code }) });
  const first = await signIn(); assert.equal(first.status, 200); const ann = first.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  const whole = async () => {
    for (const [c, role] of [[cookie, "dm"], [ann, "player"]]) { const s = (await json(h.s.base, "/api/auth/session", { headers: { cookie: c } })).body; assert.deepEqual([s.signedIn, s.role], [true, role]); }
    assert.equal((await signIn()).status, 200); assert.equal((await h.ask(W + "/inbox", undefined, { as: null, headers: { cookie: "", authorization: "Bearer " + h.ann } })).status, 200);
    assert.equal((await h.good("/api/v1/game/backups")).find(b => b.id === h.backup.id).parts.length, 3);
  };
  await h.start({ env: { ...ALL, ...on, ...AUTO } }); assert.match(h.s.output, /DONE in/); await same(h, had); await whole();
  await h.install(lamps("4.0.0")); await h.wall(h.p, "Pier", 4); assert.equal((await h.publish(h.p, "Pier")).status, 200);
  const back = await h.good("/api/v1/game/backups/" + h.backup.id + "/restore?drawings=yes", {}); assert.deepEqual([back.drawings, back.warnings], [2, []]); const now = await has(h);
  await h.start({ env: { ...ALL, ...on } }); await same(h, now);
  await h.start({ env: { ...ALL, ...on, GAME_STORAGE: "files" } }); assert.match(h.s.output, /in files again/); await same(h, now); await whole(); assert.equal((await h.good(W + "/sources")).sources[0].releases.length, 3);
  await h.good("/api/games/" + h.copy.id + "/resume", {}); await h.join(); assert.equal((await h.using(h.copy.id))[0][1], "1.0.0", "the other game kept its own"); await h.good("/api/games/main/resume", {});
  await h.start({ env: { ...ALL, ...on, ...AUTO } }); assert.match(h.s.output, /DONE in/); await same(h, now); assert.equal((await h.good(W + "/sources")).sources[0].releases.length, 3);
});

test("a folder that was moved by hand gets, with the setting, the same guard against older versions, and can go back to files the same way", TIME, async t => {
  const f = await taken(t), data = f.data, guard = path.join(data, Elsewhere.BARRIER), before = await views(f); // played with EXPERIMENTAL_DATABASE=1
  assert.ok(!Elsewhere.byServer(data));
  await on(t, f, data, AUTO); assert.ok(Elsewhere.byServer(data) && fs.statSync(guard).isFile()); assert.deepEqual(await views(f), before);
  assert.doesNotMatch(f.server.output, /FILES FROM ELSEWHERE|DONE in/);
  await on(t, f, data); assert.deepEqual(await views(f), before, "and the setting is not needed any more");
  await on(t, f, data, { GAME_STORAGE: "files" }); assert.match(f.server.output, /The games are in files again/); assert.deepEqual(await views(f), before);
});

test("a new empty installation with the setting starts in the database at once", TIME, async t => {
  const data = path.join(folder(), "data"), s = started(t, data, AUTO), base = await s.playing(); assert.match(s.out(), /There are no games yet/);
  const h = (await json(base, "/api/health")).body; assert.equal(h.database.state, "open"); await s.kill("SIGTERM");
  const again = started(t, data, {}); await again.playing(); assert.match(again.out(), /GAME_STORAGE is not set/);
});

test("when it is not possible the files are played, the log and the DM's screen say why, no player hears of it, and the same is not tried again", TIME, async t => {
  const f = await build(t), damaged = f.second.stateFile, whole = fs.readFileSync(damaged); await f.s.stop(); fs.writeFileSync(damaged, whole.subarray(0, 60));
  await on(t, f, f.data, AUTO);
  for (const part of [/THE GAMES STAY IN FILES/, /step: Looking at the saved games/, /why: {2}IMPORT_BLOCKED/, new RegExp(f.second.id)]) assert.match(f.server.output, part);
  let c = await f.screens(); const notice = c.dm.hello.game.storageNotice;
  assert.match(notice.text, /plays from its files as before\. Nothing is lost.*\(IMPORT_BLOCKED\)/); assert.doesNotMatch(notice.text, /[\\/]/, "no path"); assert.doesNotMatch(JSON.stringify([...c.one.messages, ...c.two.messages]), /storageNotice|IMPORT_BLOCKED/);
  await f.act(c.one, { type: "chat", text: "Still in files." }); await until("heard", () => said(c.two, "Still in files.")); await f.close(...Object.values(c)); await f.settled();
  assert.match(fs.readFileSync(f.stateFile, "utf8"), /Still in files\./);
  await f.s.stop(); await f.s.start(); assert.match(f.server.output, /THE GAMES STAY IN FILES/); // the files are others: played since
  await f.restart(); assert.match(f.server.output, /nothing has changed since, so it is not tried again/); assert.doesNotMatch(f.server.output, /DATABASE {2}/);
  c = await f.screens(); assert.equal(c.dm.hello.game.storageNotice.id, notice.id, "one that was put away stays away"); await f.close(...Object.values(c));
  await f.s.stop(); fs.writeFileSync(damaged, whole); await f.s.start(); assert.match(f.server.output, /DONE in/); c = await f.screens(); assert.equal(c.dm.hello.game.storageNotice, undefined); assert.match(JSON.stringify(c.one.state().chat), /Still in files\./);
});

test("while it is at work health is well, a browser is told to wait and comes back by itself, and it can be stopped", TIME, async t => {
  const data = path.join(folder(), "data"); installation(data); const before = fs.readFileSync(path.join(data, "state.json"));
  let s = started(t, data, { ...AUTO, ...SLOW, SWITCH_SLOW: "700" }), base = await s.waiting();
  const h = await json(base, "/api/health"); assert.deepEqual([h.status, h.body.ok, h.body.ready, typeof h.body.preparing.text], [200, true, false, "string"]);
  const page = await fetchTimed(base + "/"), html = await page.text(); assert.deepEqual([page.status, page.headers.get("retry-after")], [503, "5"]); assert.match(html, /One moment, please/); assert.match(html, /location\.reload\(\)/); assert.doesNotMatch(html, new RegExp(data));
  const no = await json(base, "/api/action", { method: "POST", body: "{}" }); assert.deepEqual([no.status, no.body.error.code], [503, "PREPARING"]); await assert.rejects(fetchTimed(base + "/api/events?role=dm&name=DM"));
  const end = await s.kill("SIGTERM"), told = process.platform !== "win32"; // Windows only knows ending a program at once
  if (told) { assert.deepEqual(end, { code: 0, signal: null }); assert.match(s.out(), /Stopped\. The next start goes on/); } assert.ok(fs.readFileSync(path.join(data, "state.json")).equals(before));
  assert.equal(JSON.parse(fs.readFileSync(path.join(data, Elsewhere.LAST_TRY))).state, told ? "stopped" : "trying");
  s = started(t, data, AUTO); await s.playing(); assert.match(s.out(), /DONE in/); assert.ok(!fs.existsSync(path.join(data, Elsewhere.LAST_TRY)));
});

test("a server that dies over it three times plays from the files the fourth time, and a port that is taken moves nothing", TIME, async t => {
  const data = path.join(folder(), "data"); small(data);
  const taken = net.createServer().listen(0); await new Promise(r => taken.on("listening", r));
  const no = started(t, data, { ...AUTO, PORT: String(taken.address().port) }); assert.equal((await no.ended).code, 1); assert.match(no.out(), /The port \d+ is in use/); assert.ok(!fs.existsSync(path.join(data, "database-switch"))); taken.close();
  for (let i = 0; i < 3; i++) { const s = started(t, data, { ...AUTO, ...SLOW, SWITCH_SLOW: "60000" }); await s.waiting(); await until("it is noted", () => fs.existsSync(path.join(data, Elsewhere.LAST_TRY)) && JSON.parse(fs.readFileSync(path.join(data, Elsewhere.LAST_TRY))).tries === i + 1); await s.kill("SIGKILL"); }
  const s = started(t, data, AUTO); await s.playing(); assert.match(s.out(), /SWITCH_INTERRUPTED/); assert.ok(!fs.existsSync(path.join(data, "db", "active.json")));
});

test("stopped at any moment, real servers end it, and nothing is lost", { timeout: 600000 }, async t => {
  const from = path.join(folder(), "data"); installation(from); put(from, "state.json", { ...JSON.parse(save("v0.7.0")), customContent: [], chat: Array.from({ length: 4000 }, (_, i) => ({ who: "Mira", text: "line " + i + " " + "x".repeat(400) })) });
  for (let i = 0; i < 8; i++) {
    const data = path.join(folder(), "data"); fs.cpSync(from, data, { recursive: true, preserveTimestamps: true }); let kills = 0;
    for (let last = null; ; kills++) {
      const s = started(t, data, AUTO), over = await Promise.race([s.playing().then(() => "plays"), new Promise(r => setTimeout(r, 120 + 137 * ((i * 5 + kills * 3) % 11) + 40 * kills /* longer each time: a slow computer needs more than this to start at all */))]);
      if (over === "plays") { last = s.out(); await s.kill("SIGTERM"); if (/SWITCH_INTERRUPTED/.test(last)) { fs.rmSync(path.join(data, Elsewhere.LAST_TRY)); continue; } break; }
      await s.kill("SIGKILL"); const whole = Elsewhere.noted(data) || fs.readFileSync(path.join(data, "state.json")).equals(fs.readFileSync(path.join(from, "state.json"))); assert.ok(whole, "after a kill it is in the database, or the files are as they were");
    }
    const s = started(t, data, { GAME_STORAGE: "files" }); await s.playing(); await s.kill("SIGTERM"); const state = JSON.parse(fs.readFileSync(path.join(data, "state.json"))); assert.match(state.chat.at(-1).text, /^line 3999/);
    assert.equal(fs.readdirSync(path.join(data, "database-switch")).filter(n => n.startsWith("found-")).length, 0);
  }
});

test("settings that contradict each other start nothing", t => {
  const data = path.join(folder(), "data"); small(data); const go = env => spawnSync(process.execPath, [path.join(APP, "server.js")], { encoding: "utf8", timeout: 60000, env: { ...process.env, ...PLAIN, PORT: "0", DATA_DIR: data, ...env } });
  for (const [env, why] of [[{ GAME_STORAGE: "database" }, /GAME_STORAGE is "database"/], [{ GAME_STORAGE: "files", EXPERIMENTAL_DATABASE: "1" }, /opposite things/]]) { const r = go(env); assert.equal(r.status, 1); assert.match(r.stderr, why); }
  assert.ok(!fs.existsSync(path.join(data, "db")));
});
