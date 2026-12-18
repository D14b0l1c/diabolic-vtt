// Run from repository root: node --test app/tests/dashboard-library.test.js
// The DM dashboard's Start, Join and template versions across every source of the library (docs/dm-dashboard.md): a mounted pack
// (CONTENT_PACKS_DIR), a pack installed into the data volume (campaigns/prebuilt) and a campaign of the DM's own (campaigns/custom),
// none of them named in the code. Each Start is a game of its own: id, join code, DM key, folder, a pinned copy, fresh state from
// that campaign's content/game-start.json, saved at once and autosaved. Join finds a game by the list, its id or its join code,
// and resuming it as the DM needs its DM key (or the deployment's passphrase): never the join code. A template saved later, with
// a higher templateVersion, never changes a started game; a pack with a schemaVersion newer than the server reads is not listed.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { server, fetchTimed: fetch } = require("./server-test-kit.js");
const GameLibrary = require("../engine/game-library.js");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const json = async r => { const x = await r.text(); try { return JSON.parse(x); } catch { return x; } };
const mapUrl = name => "/content/" + encodeURI("Lairs/images/" + name + " map.png");
// a campaign folder: its manifest, one map, and what a new game of it starts with
function pack(dir, { id, title, status, templateVersion = 1, schemaVersion, creature }) {
  const put = (rel, v) => { const f = path.join(dir, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, v); };
  put("campaign.json", JSON.stringify({ version: 1, ruleset: "5e-2014", id, title, description: title + " for the tests.", features: {}, templateVersion, ...(schemaVersion ? { schemaVersion } : {}), ...(status ? { status } : {}) }));
  put("Lairs/images/" + title + " Hall map.png", png);
  put("Monsters/images/" + creature + " token.png", png);
  put("content/game-start.json", JSON.stringify({ version: 1,
    sheets: [{ id: "sheet-" + id, role: "monster", name: creature, hp: 9, hpMax: 9, ac: 12 }],
    tokens: [{ map: mapUrl(title + " Hall"), name: creature, kind: "monster", url: "/content/" + encodeURI("Monsters/images/" + creature + " token.png"), x: 0.4, y: 0.4, hp: 9, hpMax: 9 }] }));
}

async function library(t, env = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-dashlib-")), data = path.join(root, "data"), packs = path.join(root, "packs");
  pack(path.join(packs, "moor-tales"), { id: "moor-tales", title: "Moor Tales", creature: "Moor Hound" });
  pack(path.join(data, "campaigns", "prebuilt", "sunken-bell"), { id: "sunken-bell", title: "Sunken Bell", creature: "Bell Wraith" });
  pack(path.join(data, "campaigns", "custom", "my-own-tale"), { id: "my-own-tale", title: "My Own Tale", status: "published", templateVersion: 3, creature: "Hedge Imp" });
  pack(path.join(data, "campaigns", "custom", "half-done"), { id: "half-done", title: "Half Done", status: "draft", creature: "Draft Thing" });
  pack(path.join(data, "campaigns", "prebuilt", "from-the-future"), { id: "from-the-future", title: "From The Future", schemaVersion: GameLibrary.SCHEMA_VERSION + 1, creature: "Time Eel" });
  const s = server(t, { root, data, content: path.join(root, "no-content"), env: { CONTENT_PACKS_DIR: packs, ...env } });
  await s.start();
  const f = { s, root, data, base: s.base };
  f.get = (p, h = {}) => fetch(s.base + p, { headers: h });
  f.post = (p, body, h = {}) => fetch(s.base + p, { method: "POST", headers: { "content-type": "application/json", ...h }, body: body === undefined ? undefined : JSON.stringify(body) });
  f.first = query => s.connect(s.base + "/api/events?" + query, (res, done) => {
    let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => { rest += chunk; const i = rest.indexOf("\n\n"); if (i >= 0) done(JSON.parse(rest.slice(6, i))); });
  });
  return f;
}
const until = async (what, check) => { for (let i = 0; i < 400; i++) { if (await check()) return; await new Promise(r => setTimeout(r, 15)); } assert.fail("did not happen: " + what); };

test("Start: a game of a mounted, a prebuilt and a custom campaign, each with its own id, code, key, folder, pinned copy and starting state", async t => {
  const f = await library(t);
  const lib = await json(await f.get("/api/library/campaigns"));
  assert.deepEqual(lib.map(c => [c.ref, c.kind, c.source, c.templateVersion]), [["mounted/moor-tales", "prebuilt", "deployment", 1], ["prebuilt/sunken-bell", "prebuilt", "library", 1], ["custom/half-done", "custom", "library", 1], ["custom/my-own-tale", "custom", "library", 3]].sort((a, b) => lib.findIndex(c => c.ref === a[0]) - lib.findIndex(c => c.ref === b[0])));
  assert.ok(!lib.some(c => c.ref.endsWith("from-the-future")), "a pack newer than the server is not listed");
  assert.equal((await f.post("/api/games", { campaign: "custom/half-done" })).status, 409, "a draft is not started");
  const games = [], keys = [];
  for (const [ref, creature, title] of [["mounted/moor-tales", "Moor Hound", "Moor Tales"], ["prebuilt/sunken-bell", "Bell Wraith", "Sunken Bell"], ["custom/my-own-tale", "Hedge Imp", "My Own Tale"]]) {
    const r = await f.post("/api/games", { campaign: ref, name: title + " night" }, keys.length ? { "x-game-key": keys.join(",") } : {});
    assert.equal(r.status, 201, ref + ": " + await r.clone().text());
    const g = await r.json(); games.push(g.game); keys.push(g.dmKey);
    assert.match(g.game.id, /^g-[a-z0-9]{10}$/); assert.match(g.game.joinCode, /^[A-HJ-NP-Z2-9]{6}$/); assert.ok(g.dmKey.length >= 20);
    assert.equal(g.game.campaign.ref, ref); assert.equal(g.game.campaign.fingerprint.length, 32);
    const dir = path.join(f.data, "games", g.game.id);
    assert.ok(fs.existsSync(path.join(dir, "campaign", "Lairs", "images", title + " Hall map.png")), "pinned copy of " + ref);
    assert.ok(fs.existsSync(path.join(dir, "state.json")), "saved at once");
    assert.ok(!fs.readFileSync(path.join(dir, "game.json"), "utf8").includes(g.dmKey), "only the key's hash is kept");
    // fresh state from this campaign's game-start.json, and nothing of the others
    const dm = await f.first("role=dm&name=DM&gamekey=" + encodeURIComponent(g.dmKey));
    assert.deepEqual(dm.state.sheets.map(s => [s.name, s.role]), [[creature, "monster"]]);
    assert.deepEqual(dm.state.tokens.map(x => [x.name, x.hidden, x.map]), [[creature, true, mapUrl(title + " Hall")]], "monsters start hidden on their map");
    // autosave
    const sc = await new Promise(res => f.s.connect(f.base + "/api/events?role=dm&name=DM&gamekey=" + encodeURIComponent(g.dmKey), (r2, done) => { let rest = ""; r2.setEncoding("utf8"); r2.on("data", c => { rest += c; const i = rest.indexOf("\n\n"); if (i >= 0) done(JSON.parse(rest.slice(6, i))); }); }).then(res));
    assert.equal((await f.post("/api/action", { type: "chat", text: "played in " + title }, { "x-connection": sc.you.connection })).status, 204);
    await until("autosaved", () => fs.readFileSync(path.join(dir, "state.json"), "utf8").includes("played in " + title));
  }
  assert.equal(new Set(games.map(g => g.id)).size, 3); assert.equal(new Set(games.map(g => g.joinCode)).size, 3); assert.equal(new Set(keys).size, 3);
  // the templates are never written by Start
  const tpl = path.join(f.data, "campaigns", "custom", "my-own-tale");
  assert.ok(!fs.existsSync(path.join(tpl, "state.json"))); assert.equal(JSON.parse(fs.readFileSync(path.join(tpl, "campaign.json"), "utf8")).templateVersion, 3);
});

test("Join: by the list, by id and by join code; resuming as the DM needs the game's DM key, never the join code", async t => {
  const f = await library(t);
  const a = await json(await f.post("/api/games", { campaign: "prebuilt/sunken-bell", name: "Bell" }));
  const b = await json(await f.post("/api/games", { campaign: "custom/my-own-tale", name: "Tale" }, { "x-game-key": a.dmKey }));
  // the list: both, newest played first, codes shown, never a key or its hash
  const list = await json(await f.get("/api/games")), text = JSON.stringify(list);
  assert.deepEqual(list.games.filter(g => g.id !== "main").map(g => g.id), [b.game.id, a.game.id]); assert.equal(list.running, b.game.id);
  for (const secret of [a.dmKey, b.dmKey, "dmKeyHash"]) assert.ok(!text.includes(secret));
  // by join code: which game it is, and whether it runs; it opens nothing
  const byCode = await json(await f.get("/api/join?code=" + a.game.joinCode.toLowerCase()));
  assert.deepEqual([byCode.id, byCode.name, byCode.running], [a.game.id, "Bell", false]); assert.ok(!JSON.stringify(byCode).includes(a.dmKey));
  assert.equal((await f.get("/api/join?code=ZZZZZZ")).status, 404);
  // resuming by id: the id alone, the join code as a key, a wrong key are refused; the DM key works
  const resume = (id, keys) => f.post("/api/games/" + id + "/resume", undefined, keys ? { "x-game-key": keys.join(",") } : {});
  assert.equal((await resume(a.game.id, [b.dmKey])).status, 403, "the id alone");
  assert.equal((await resume(a.game.id, [b.dmKey, a.game.joinCode])).status, 403, "the join code is no DM key");
  assert.equal((await resume(a.game.id, [b.dmKey, "not-the-key"])).status, 403);
  assert.equal((await resume(a.game.id, [a.dmKey])).status, 409, "the running game is not left without its own DM");
  assert.equal((await resume(a.game.id, [b.dmKey, a.dmKey])).status, 200);
  assert.equal((await json(await f.get("/api/games/running"))).id, a.game.id);
  // a player's join code joins as a player, never as the DM
  assert.equal((await f.first("role=dm&name=X&gamekey=" + a.game.joinCode)).code, "DM_KEY");
  const asPlayer = await f.first("role=player&name=Pat&code=" + a.game.joinCode);
  assert.equal(asPlayer.type, "hello"); assert.equal(asPlayer.you.dm, false);
  // resume restores the saved game exactly; it never reseeds
  assert.equal((await resume(b.game.id, [a.dmKey, b.dmKey])).status, 200);
  const dm = await f.first("role=dm&name=DM&gamekey=" + encodeURIComponent(b.dmKey));
  assert.deepEqual(dm.state.tokens.map(x => x.name), ["Hedge Imp"], "one Hedge Imp, not a second seeded on resume");
});

test("Join with a deployment passphrase: the list needs it, and it resumes every game as its DM; a join code never does", async t => {
  const f = await library(t, { DM_PASSPHRASE: "a long table passphrase" });
  const pass = { "x-dm-key": "a long table passphrase" };
  assert.equal((await f.get("/api/games")).status, 403, "the list needs the dashboard's authority");
  const a = await json(await f.post("/api/games", { campaign: "prebuilt/sunken-bell", name: "Bell" }, pass));
  const b = await json(await f.post("/api/games", { campaign: "custom/my-own-tale", name: "Tale" }, pass));
  assert.equal((await f.post("/api/games/" + a.game.id + "/resume", undefined, { "x-game-key": a.game.joinCode })).status, 403);
  assert.equal((await f.post("/api/games/" + a.game.id + "/resume", undefined, pass)).status, 200);
  assert.equal((await f.post("/api/games/" + b.game.id + "/resume", undefined, pass)).status, 200);
  assert.equal((await json(await f.get("/api/games/running"))).id, b.game.id);
});

test("template versions: a template saved later never changes a started game; the record keeps the version it pinned", async t => {
  const f = await library(t);
  const g = await json(await f.post("/api/games", { campaign: "custom/my-own-tale", name: "Tale" }));
  assert.deepEqual([g.game.campaign.templateVersion, g.game.campaign.schemaVersion], [3, 1]);
  // the template is changed and its version raised, as Save to library does
  const tpl = path.join(f.data, "campaigns", "custom", "my-own-tale"), manifest = JSON.parse(fs.readFileSync(path.join(tpl, "campaign.json"), "utf8"));
  fs.writeFileSync(path.join(tpl, "campaign.json"), JSON.stringify({ ...manifest, title: "My Own Tale, Revised", templateVersion: 4 }));
  fs.writeFileSync(path.join(tpl, "Lairs", "images", "A New Room map.png"), png);
  const lib = await json(await f.get("/api/library/campaigns"));
  assert.equal(lib.find(c => c.ref === "custom/my-own-tale").templateVersion, 4);
  const dm = await f.first("role=dm&name=DM&gamekey=" + encodeURIComponent(g.dmKey));
  assert.deepEqual(dm.catalog.maps.map(m => m.name), ["My Own Tale Hall"], "the started game keeps its pinned copy");
  const rec = (await json(await f.get("/api/games"))).games.find(x => x.id === g.game.id);
  assert.equal(rec.campaign.templateVersion, 3);
  // a new game of it is the new version
  const g2 = await json(await f.post("/api/games", { campaign: "custom/my-own-tale", name: "Tale again" }, { "x-game-key": g.dmKey }));
  assert.equal(g2.game.campaign.templateVersion, 4); assert.notEqual(g2.game.campaign.fingerprint, g.game.campaign.fingerprint);
  const dm2 = await f.first("role=dm&name=DM&gamekey=" + encodeURIComponent(g2.dmKey));
  assert.deepEqual(dm2.catalog.maps.map(m => m.name).sort(), ["A New Room", "My Own Tale Hall"]);
});

test("DM sessions: in protected mode the HTTP-only session is the DM of every game and no DM key is handed to the browser; the trusted table keeps its keys", async t => {
  const { game: authGame } = require("./auth-kit.js");
  const s = await authGame(t);
  const login = await s.login("dm", "lantern and key");
  assert.match(login.setCookie, /HttpOnly/i); assert.match(login.setCookie, /SameSite=Strict/i);
  const dm = login.cookie;
  const [, running] = await s.req("/api/games/running", { cookie: dm });
  assert.equal(running.session, true, "the page is told the session is the DM's authority");
  const ref = "mounted/" + (await s.req("/api/library/campaigns", { cookie: dm }))[1][0].id;
  const [st, started] = await s.req("/api/games", { cookie: dm, method: "POST", body: { campaign: ref, name: "Signed in" } });
  assert.equal(st, 201, JSON.stringify(started));
  assert.equal(started.dmKey, undefined, "no DM key for the browser to keep");
  const [dup, copy] = await s.req("/api/games/" + started.game.id + "/duplicate", { cookie: dm, method: "POST", body: { name: "A copy" } });
  assert.equal(dup, 201, JSON.stringify(copy)); assert.equal(copy.dmKey, undefined);
  // the session resumes each game, the root game and the copy, with no key; a player's session and nobody cannot
  const { cookie: player } = await s.player(dm, "Player One");
  for (const id of ["main", copy.game.id, started.game.id]) {
    assert.equal((await s.req("/api/games/" + id + "/resume", { cookie: player, method: "POST" }))[0], 403);
    assert.equal((await s.req("/api/games/" + id + "/resume", { method: "POST" }))[0], 401);
    assert.equal((await s.req("/api/games/" + id + "/resume", { cookie: dm, method: "POST" }))[0], 200, id);
  }
  // a game key, a join code or the passphrase in a header is no session
  const rec = JSON.parse(fs.readFileSync(path.join(s.data, "games", started.game.id, "game.json"), "utf8"));
  assert.match(rec.dmKeyHash, /^[0-9a-f]{64}$/, "the game keeps a key's hash for a later trusted table");
  assert.equal((await s.req("/api/games", { headers: { "x-dm-key": "lantern and key", "x-game-key": started.game.joinCode } }))[0], 401);
  // signed out: the cookie opens nothing any more
  assert.equal((await s.req("/api/auth/logout", { cookie: dm, method: "POST" }))[0], 200);
  assert.equal((await s.req("/api/games", { cookie: dm }))[0], 401);
});

test("the dashboard page in protected mode shows no code or key under More; the trusted table's More is as before", () => {
  const Dashboard = require("../client/dashboard.js");
  assert.match(Dashboard.gameCodes({ joinCode: "ABC234", mode: "play", protected: true }, "", false, true), /signed-in session is this game's DM/);
  assert.ok(!Dashboard.gameCodes({ joinCode: "ABC234", mode: "play", protected: true }, "key1", false, true).includes("key1"));
  assert.match(Dashboard.gameCodes({ joinCode: "ABC234", mode: "play", protected: true }, "key1", false), /Show DM key/);
});
