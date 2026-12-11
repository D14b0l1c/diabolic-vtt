// Run from repository root: node --test app/tests/game-instances.test.js
// Game instances and the campaign library (docs/dm-dashboard.md). The game from before game instances (state.json at the root
// of the data folder) is the root game and opens exactly as it was; Start makes a new game of a campaign with its own id, join
// code, DM key, folder and pinned copy of the campaign; Resume brings a saved game back; a template changed later never
// changes a game already started; the running game survives a restart.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { apiFixture, until } = require("./api-test-kit.js");
const { server } = require("./server-test-kit.js");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
// a 2 x 2 PNG, as the map upload tests send
const mapPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsMDrBwMDAxMDAwMDAAAARMgF27jm9cAAAAABJRU5ErkJggg==", "base64");
const json = async r => { const text = await r.text(); try { return JSON.parse(text); } catch { return text; } };
const postJson = (f, p, body, headers = {}) => f.post(p, body, { "content-type": "application/json", ...headers });
// an event stream that is answered with one message and closed (a refusal), or a hello
const firstMessage = (f, query) => f.s.connect(f.base + "/api/events?" + query, (res, done) => {
  let rest = ""; res.setEncoding("utf8");
  res.on("data", chunk => { rest += chunk; const i = rest.indexOf("\n\n"); if (i >= 0) done(JSON.parse(rest.slice(6, i))); });
});

async function liveGame(t, opts) {
  const f = await apiFixture(t, opts);
  f.dmScreen = await f.screen("dm", "Test DM");
  await f.action({ type: "sheet", sheet: { id: "hero-root1", name: "Root Hero", owner: "Player One", cls: "Fighter", level: 2, hp: 12, hpMax: 12, ac: 15 } });
  await f.action({ type: "chat", text: "said in the root game" });
  await until("the root game is saved", () => fs.existsSync(f.stateFile) && fs.readFileSync(f.stateFile, "utf8").includes("said in the root game"));
  await new Promise(r => setTimeout(r, 400));
  return f;
}

test("a data folder from before game instances runs unchanged and is not written to by starting", async t => {
  const f = await liveGame(t);
  assert.ok(!fs.existsSync(path.join(f.data, "games")), "nothing is added to the data folder until the dashboard is used");
  const running = await json(await f.get("/api/games/running"));
  assert.equal(running.id, "main");
  assert.equal(running.needsCode, false, "players join the root game as before, without a code");
  // the root game's record is made when asked for; the game's own files are not moved or changed
  const rec = JSON.parse(fs.readFileSync(path.join(f.data, "games", "main", "game.json"), "utf8"));
  assert.equal(rec.layout, "root");
  assert.match(rec.joinCode, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.ok(fs.existsSync(f.stateFile));
});

test("Start: a new game with its own id, code, key, folder and pinned campaign; the root game is untouched and resumes whole", async t => {
  const f = await liveGame(t);
  const rootBefore = fs.readFileSync(f.stateFile, "utf8");
  const lib = await json(await f.get("/api/library/campaigns"));
  assert.equal(lib.length, 1);
  assert.equal(lib[0].kind, "prebuilt"); assert.equal(lib[0].source, "deployment");
  assert.equal(lib[0].ref, "mounted/diabolic-vtt", "the mounted pack is source-qualified");
  const list = await json(await f.get("/api/games"));
  assert.deepEqual(list.games.map(g => g.id), ["main"]);
  assert.equal(list.running, "main");

  // the DM's screen is connected: leaving the game needs its DM (the root game: the honor system, so the DM may)
  const r = await postJson(f, "/api/games", { campaign: lib[0].ref, name: "Second table" });
  assert.equal(r.status, 201, await r.clone().text());
  const started = await r.json();
  assert.match(started.game.id, /^g-[a-z0-9]{10}$/);
  assert.match(started.game.joinCode, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.notEqual(started.game.joinCode, list.games[0].joinCode);
  assert.equal(typeof started.dmKey, "string"); assert.ok(started.dmKey.length >= 20);
  assert.equal(started.game.name, "Second table");
  await until("the old screens are told the game changed", () => f.dmScreen.last("gameChanged"));

  const dir = path.join(f.data, "games", started.game.id);
  assert.ok(fs.existsSync(path.join(dir, "campaign", "Lairs", "images", "00 Start map.png")), "the campaign is pinned in the game's folder");
  assert.ok(fs.existsSync(path.join(dir, "state.json")), "a new game is saved from its first moment");
  assert.ok(!fs.readFileSync(path.join(dir, "game.json"), "utf8").includes(started.dmKey), "only the DM key's hash is kept");
  assert.equal(fs.readFileSync(f.stateFile, "utf8"), rootBefore, "the root game's save is not touched");

  // a player needs this game's code; the DM needs its key
  assert.equal((await firstMessage(f, "role=player&name=P1")).code, "JOIN_CODE");
  assert.equal((await firstMessage(f, "role=player&name=P1&code=" + list.games[0].joinCode)).code, "JOIN_CODE", "another game's code does not open this one");
  const hello = await firstMessage(f, "role=player&name=P1&code=" + started.game.joinCode.toLowerCase());
  assert.equal(hello.type, "hello");
  assert.deepEqual(hello.state.sheets, [], "fresh state: nothing of the root game");
  assert.equal((await firstMessage(f, "role=dm&name=DM2")).code, "DM_KEY");
  const dmHello = await firstMessage(f, "role=dm&name=DM2&gamekey=" + encodeURIComponent(started.dmKey));
  assert.equal(dmHello.type, "hello"); assert.equal(dmHello.you.dm, true);

  // autosave in the new game's folder
  const dm = await f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(started.dmKey));
  const act = await f.post("/api/action", { type: "chat", text: "said in the second game" }, { "x-connection": dm.id, "content-type": "application/json" });
  assert.equal(act.status, 204);
  await until("the new game autosaves", () => fs.readFileSync(path.join(dir, "state.json"), "utf8").includes("said in the second game"));
  assert.equal(fs.readFileSync(f.stateFile, "utf8"), rootBefore);

  // Resume the root game: with screens connected to this one, only its DM may leave it
  assert.equal((await f.post("/api/games/main/resume")).status, 409);
  const back = await f.post("/api/games/main/resume", undefined, { "x-game-key": started.dmKey });
  assert.equal(back.status, 200, await back.clone().text());
  const rootHello = await firstMessage(f, "role=player&name=P1");
  assert.equal(rootHello.type, "hello");
  assert.deepEqual(rootHello.state.sheets.map(s => s.name), ["Root Hero"], "the root game is back whole");
  assert.ok(rootHello.state.chat.some(e => e.text === "said in the root game"));

  // and the second game back again: its DM key is needed
  assert.equal((await f.post("/api/games/" + started.game.id + "/resume", undefined, { "x-game-key": "wrong" })).status, 403);
  const again = await f.post("/api/games/" + started.game.id + "/resume", undefined, { "x-game-key": started.dmKey });
  assert.equal(again.status, 200, await again.clone().text());
  const second = await firstMessage(f, "role=dm&name=DM3&gamekey=" + encodeURIComponent(started.dmKey));
  assert.ok(second.state.chat.some(e => e.text === "said in the second game"));
  assert.ok(!second.state.chat.some(e => e.text === "said in the root game"));
});

test("a template changed after a game started does not change that game; the root game follows its pack live", async t => {
  const f = await liveGame(t);
  const [c] = await json(await f.get("/api/library/campaigns"));
  const started = await json(await postJson(f, "/api/games", { campaign: c.ref }));
  fs.writeFileSync(path.join(f.content, "Lairs", "images", "01 New Room map.png"), png);
  const cat = await json(await f.get("/api/catalog"));
  assert.deepEqual(cat.maps.map(m => m.name), ["00 Start"], "the started game keeps the campaign as it was");
  assert.equal((await f.post("/api/games/main/resume")).status, 409, "leaving a started game needs its DM, even with nobody connected");
  const back = await f.post("/api/games/main/resume", undefined, { "x-game-key": started.dmKey });
  assert.equal(back.status, 200);
  const rootCat = await json(await f.get("/api/catalog"));
  assert.deepEqual(rootCat.maps.map(m => m.name), ["00 Start", "01 New Room"]);
  const games = await json(await f.get("/api/games"));
  assert.equal(games.games.find(g => g.id === started.game.id).campaign.fingerprint.length, 32);
});

test("each game shows its campaign's colour theme; a campaign without one sends none", async t => {
  const f = await liveGame(t);
  assert.equal((await json(await f.get("/api/catalog"))).theme, undefined);
  const c = await json(await postJson(f, "/api/library/campaigns", { title: "Frost Keep" }));
  const dir = path.join(f.data, "campaigns", "custom", "frost-keep");
  const m = JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8"));
  m.theme = { version: 1, name: "Frost", colors: { accent: "#2E8B57", bg: "#0b1a12" } };
  m.status = "published";
  fs.writeFileSync(path.join(dir, "campaign.json"), JSON.stringify(m));
  const lib = await json(await f.get("/api/library/campaigns"));
  assert.deepEqual(lib.find(x => x.ref === c.ref).theme, { version: 1, name: "Frost", colors: { accent: "#2e8b57", bg: "#0b1a12" } });
  const started = await json(await postJson(f, "/api/games", { campaign: c.ref }));
  assert.deepEqual((await json(await f.get("/api/catalog"))).theme, { colors: { accent: "#2e8b57", bg: "#0b1a12" } });
  // a theme that cannot be used (an unknown colour name, CSS in a value) is the default palette
  m.theme = { version: 1, colors: { accent: "red;}body{x:y" } };
  fs.writeFileSync(path.join(dir, "campaign.json"), JSON.stringify(m));
  assert.equal((await json(await f.get("/api/library/campaigns"))).find(x => x.ref === c.ref).theme, null);
  // content/theme.json is read when campaign.json has none
  fs.mkdirSync(path.join(f.content, "content"), { recursive: true });
  fs.writeFileSync(path.join(f.content, "content", "theme.json"), JSON.stringify({ version: 1, colors: { accent: "#ff7a1a" } }));
  assert.equal((await f.post("/api/games/main/resume", undefined, { "x-game-key": started.dmKey })).status, 200);
  assert.deepEqual((await json(await f.get("/api/catalog"))).theme, { colors: { accent: "#ff7a1a" } });
});

test("the running game is remembered across a restart", async t => {
  const f = await liveGame(t);
  const [c] = await json(await f.get("/api/library/campaigns"));
  const started = await json(await postJson(f, "/api/games", { campaign: c.ref }));
  await f.s.stop();
  await f.s.start();
  const running = await json(await f.get("/api/games/running"));
  assert.equal(running.id, started.game.id);
  assert.equal(running.needsCode, true);
});

test("Create: a draft custom campaign, built in an authoring game and saved to the library, then started", async t => {
  const f = await liveGame(t);
  const r = await postJson(f, "/api/library/campaigns", { title: "Crypt of Tests", description: "A short delve." });
  assert.equal(r.status, 201, await r.clone().text());
  const c = await r.json();
  assert.equal(c.ref, "custom/crypt-of-tests"); assert.equal(c.kind, "custom"); assert.equal(c.templateVersion, 0);
  assert.equal(c.status, "draft"); assert.equal(c.schemaVersion, 1);
  const twice = await json(await postJson(f, "/api/library/campaigns", { title: "Crypt of Tests" }));
  assert.equal(twice.ref, "custom/crypt-of-tests-2", "a second campaign of the same title gets its own id");
  assert.equal((await postJson(f, "/api/library/campaigns", { title: "  " })).status, 400);
  // a draft cannot be played, and a mounted pack cannot be authored
  assert.equal((await postJson(f, "/api/games", { campaign: c.ref })).status, 409);
  assert.equal((await postJson(f, "/api/games", { campaign: "mounted/diabolic-vtt", mode: "authoring" })).status, 409);
  assert.equal((await postJson(f, "/api/games", { campaign: "custom/nope" })).status, 404);

  // the authoring game: the DM's normal screen; players are kept out
  const authoring = await json(await postJson(f, "/api/games", { campaign: c.ref, mode: "authoring" }));
  assert.equal(authoring.game.mode, "authoring");
  const key = { "x-game-key": authoring.dmKey };
  assert.equal((await firstMessage(f, "role=player&name=P&code=" + authoring.game.joinCode)).code, "AUTHORING");
  const dm = await f.screen("dm", "Builder", "&gamekey=" + encodeURIComponent(authoring.dmKey));
  assert.equal(dm.hello.catalog.title, "Crypt of Tests");
  // a map upload, a monster sheet and its token on the map
  const up = await fetch(f.base + "/api/map-upload", { method: "POST", body: mapPng, headers: { "content-type": "image/png", "x-connection": dm.id, "x-map-name": "Bone Hall" } });
  assert.equal(up.status, 200, await up.clone().text());
  const mapUrl = (await json(await f.get("/api/catalog", { "x-connection": dm.id }))).maps.find(m => m.name === "Bone Hall").url;
  const act = a => f.post("/api/action", a, { "content-type": "application/json", "x-connection": dm.id });
  assert.equal((await act({ type: "sheet", sheet: { id: "mon-ghoul1", name: "Crypt Ghoul", role: "monster", ac: 12, hp: 22, hpMax: 22, notes: "Hungry." } })).status < 300, true);
  assert.equal((await act({ type: "add", name: "Crypt Ghoul", kind: "monster", map: mapUrl, x: 0.4, y: 0.6, hpMax: 22, url: "" })).status, 204);
  await new Promise(r => setTimeout(r, 400));

  // a played game never saves to the library; the authoring game does
  const save = await f.post("/api/games/" + authoring.game.id + "/save-to-library", undefined, key);
  assert.equal(save.status, 200, await save.clone().text());
  const saved = await save.json();
  assert.equal(saved.templateVersion, 1); assert.equal(saved.maps, 1); assert.equal(saved.sheets, 1);
  assert.equal(saved.campaign.status, "published");
  const dir = path.join(f.data, "campaigns", "custom", "crypt-of-tests");
  assert.ok(fs.existsSync(path.join(dir, "Lairs", "images", "Bone Hall map.png")));
  assert.ok(fs.existsSync(path.join(dir, "Monsters", "Crypt Ghoul.md")));
  const start = JSON.parse(fs.readFileSync(path.join(dir, "content", "game-start.json"), "utf8"));
  assert.deepEqual(start.sheets.map(x => x.name), ["Crypt Ghoul"]);
  assert.equal(start.tokens[0].map, "/content/" + encodeURI("Lairs/images/Bone Hall map.png"));
  const files = require("node:fs").readdirSync(dir, { recursive: true }).join("\n");
  assert.ok(!files.includes("state.json") && !fs.readFileSync(path.join(dir, "content", "game-start.json"), "utf8").includes(authoring.dmKey));
  // a second save from the same session is the next version
  assert.equal((await json(await f.post("/api/games/" + authoring.game.id + "/save-to-library", undefined, key))).templateVersion, 2);

  // Start: the published campaign, seeded from game-start.json
  const game = await json(await postJson(f, "/api/games", { campaign: c.ref, name: "Crypt night" }, key));
  assert.equal(game.game.campaign.templateVersion, 2);
  const hello = await firstMessage(f, "role=dm&name=DM&gamekey=" + encodeURIComponent(game.dmKey));
  assert.deepEqual(hello.state.sheets.map(x => [x.name, x.role]), [["Crypt Ghoul", "monster"]]);
  const tok = hello.state.tokens.find(x => x.name === "Crypt Ghoul");
  assert.equal(tok.map, "/content/" + encodeURI("Lairs/images/Bone Hall map.png")); assert.equal(tok.hidden, true);
  assert.equal((await f.post("/api/games/" + game.game.id + "/save-to-library", undefined, { "x-game-key": game.dmKey })).status, 409, "a played game cannot change its campaign");

  // another Create session saved first: the older session is refused, not overwritten
  const s2 = await json(await postJson(f, "/api/games", { campaign: c.ref, mode: "authoring" }, { "x-game-key": game.dmKey }));
  assert.equal((await f.post("/api/games/" + s2.game.id + "/save-to-library", undefined, { "x-game-key": s2.dmKey })).status, 200);
  assert.equal((await f.post("/api/games/" + authoring.game.id + "/resume", undefined, { "x-game-key": authoring.dmKey + "," + s2.dmKey })).status, 200, "both keys: the game opened and the game left");
  assert.equal((await f.post("/api/games/" + authoring.game.id + "/save-to-library", undefined, key)).status, 409);
});

test("an interrupted Save to library is undone when the library is next read", async t => {
  const f = await liveGame(t);
  const c = await json(await postJson(f, "/api/library/campaigns", { title: "Half Saved" }));
  const dir = path.join(f.data, "campaigns", "custom", "half-saved");
  fs.renameSync(dir, dir + ".old-0123abcd"); // stopped between the two renames
  fs.mkdirSync(dir + ".save-89abcdef");
  const lib = await json(await f.get("/api/library/campaigns"));
  assert.ok(lib.some(x => x.ref === c.ref));
  assert.ok(fs.existsSync(path.join(dir, "campaign.json")));
  assert.deepEqual(fs.readdirSync(path.dirname(dir)).sort(), ["half-saved"]);
});

test("screens of a game left behind cannot act in the next one; a started game takes actions only from connected screens", async t => {
  const f = await liveGame(t);
  const [c] = await json(await f.get("/api/library/campaigns"));
  const old = f.dmScreen.id;
  const started = await json(await postJson(f, "/api/games", { campaign: c.ref }));
  const r = await f.post("/api/action", { type: "chat", text: "from the old game" }, { "content-type": "application/json", "x-connection": old });
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error.code, "STALE_CONNECTION");
  const r2 = await f.post("/api/action", { type: "chat", text: "no screen", who: "Somebody", role: "player" }, { "content-type": "application/json" });
  assert.equal(r2.status, 403);
  const hello = await firstMessage(f, "role=dm&name=DM&gamekey=" + encodeURIComponent(started.dmKey));
  assert.ok(!hello.state.chat.some(e => /from the old game|no screen/.test(e.text)));
});

test("wrong join codes are limited per device", async t => {
  const f = await liveGame(t);
  for (let i = 0; i < 20; i++) assert.equal((await f.get("/api/join?code=ZZZZZ" + "Z")).status, 404);
  assert.equal((await f.get("/api/join?code=ZZZZZZ")).status, 429);
});

test("a lost DM key is replaced only with the deployment's passphrase", async t => {
  const f = await liveGame(t, { env: { DM_PASSPHRASE: "sesame" } });
  const key = { "x-dm-key": "sesame" };
  const [c] = await json(await f.get("/api/library/campaigns", key));
  const started = await json(await postJson(f, "/api/games", { campaign: c.ref }, key));
  assert.equal((await f.post("/api/games/" + started.game.id + "/dm-key", undefined, { "x-game-key": started.dmKey })).status, 403);
  const r = await json(await f.post("/api/games/" + started.game.id + "/dm-key", undefined, key));
  assert.notEqual(r.dmKey, started.dmKey);
  assert.equal((await firstMessage(f, "role=dm&name=DM&gamekey=" + encodeURIComponent(started.dmKey))).code, "DM_KEY", "the old key no longer works");
  assert.equal((await firstMessage(f, "role=dm&name=DM&gamekey=" + encodeURIComponent(r.dmKey))).you.dm, true);
});

test("with DM_PASSPHRASE the dashboard needs it, and it opens every game as its DM", async t => {
  const f = await liveGame(t, { env: { DM_PASSPHRASE: "sesame" } });
  assert.equal((await f.get("/api/games")).status, 403);
  assert.equal((await f.get("/api/library/campaigns")).status, 403);
  assert.equal((await f.get("/api/games/running")).status, 200, "the join screen still learns the game's name");
  const key = { "x-dm-key": "sesame" };
  const [c] = await json(await f.get("/api/library/campaigns", key));
  const started = await json(await postJson(f, "/api/games", { campaign: c.ref }, key));
  assert.equal((await firstMessage(f, "role=dm&name=DM&key=sesame")).you.dm, true);
  assert.equal((await firstMessage(f, "role=dm&name=DM&gamekey=" + encodeURIComponent(started.dmKey))).you.dm, true, "or with the game's own key");
  assert.equal((await firstMessage(f, "role=dm&name=DM&key=wrong")).code, "DM_KEY");
});

test("a player's code: which game it is and whether it is running", async t => {
  const f = await liveGame(t);
  const [c] = await json(await f.get("/api/library/campaigns"));
  const rootCode = (await json(await f.get("/api/games"))).games[0].joinCode;
  const started = await json(await postJson(f, "/api/games", { campaign: c.ref }));
  assert.deepEqual(await json(await f.get("/api/join?code=" + started.game.joinCode)), { id: started.game.id, name: started.game.name, title: c.title, running: true });
  assert.equal((await json(await f.get("/api/join?code=" + rootCode))).running, false);
  assert.equal((await f.get("/api/join?code=ZZZZZZ")).status, 404);
});

test("a broken game record or active pointer falls back to the root game", async t => {
  const root = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "vtt-games-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  fs.writeFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), png);
  fs.mkdirSync(path.join(data, "games", "g-aaaaaaaaaa"), { recursive: true });
  fs.writeFileSync(path.join(data, "games", "g-aaaaaaaaaa", "game.json"), "{not json");
  fs.writeFileSync(path.join(data, "games", "active.json"), JSON.stringify({ id: "g-aaaaaaaaaa" }));
  const s = server(t, { root, data, content });
  await s.start();
  const r = await fetch(s.base + "/api/games/running");
  assert.equal((await r.json()).id, "main");
});

test("protected mode: the dashboard is the signed-in DM's; a DM session is the DM of every game, with no DM key", async t => {
  const { game: authGame } = require("./auth-kit.js");
  const s = await authGame(t);
  assert.equal((await s.req("/api/library/campaigns"))[0], 401, "nobody signed in");
  const dm = await s.dmLogin();
  const { cookie: player } = await s.player(dm, "Player One");
  assert.equal((await s.req("/api/games", { cookie: player }))[0], 403, "a player's session is no DM's");
  const [status, started] = await s.req("/api/games", { cookie: dm, method: "POST", body: { campaign: "mounted/" + (await s.req("/api/library/campaigns", { cookie: dm }))[1][0].id } });
  assert.equal(status, 201, JSON.stringify(started));
  // back to the root game with the session alone: no x-game-key needed
  const [back] = await s.req("/api/games/main/resume", { cookie: dm, method: "POST" });
  assert.equal(back, 200);
  const [again] = await s.req("/api/games/" + started.game.id + "/resume", { cookie: dm, method: "POST" });
  assert.equal(again, 200);
});
