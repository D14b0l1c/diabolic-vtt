// Run from repository root: node --test app/tests/server-tools.test.js
// The tools a server offers (engine/server-tools.js, docs/dm-dashboard.md, Choosing the tools): what the host may write, one
// table that every route and action of a tool must be in, a switched-off tool refused on every way to it for exactly those who
// could have used it, nothing of what was made with it lost, and a table with play alone that a new player can use from start
// to finish, with a DM and with none.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const Tools = require("../engine/server-tools.js");
const Capabilities = require("../client/capabilities.js");
const { until } = require("./api-test-kit.js");
const { server, dmConnection, closeDM, fetchTimed: fetch } = require("./server-test-kit.js");
const { game } = require("./auth-kit.js");

const app = path.join(__dirname, ".."), spec = require("../openapi.json");
const read = (...p) => fs.readFileSync(path.join(app, ...p), "utf8").replace(/\r/g, "");
const PLAY_ONLY = { SERVER_TOOLS: "play" }, STARTER = path.join(app, "..", "VTT Engine", "Starter Campaign");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");

// A server of its own on temporary folders. state: a saved game to open; content: another campaign folder than the small one.
// f.on(tools) stops it and starts it again on the same data with other tools.
async function table(t, { env = PLAY_ONLY, content } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-tools-")), data = path.join(root, "data"), small = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(small, "Lairs", "images"), { recursive: true });
  fs.writeFileSync(path.join(small, "Lairs", "images", "00 Start map.png"), png);
  const all = { ...env }, s = server(t, { root, data, content: content || small, env: all }); // (the kit reads env at every start)
  await s.start();
  const f = { s, data, get base() { return s.base; }, on: async tools => { await s.stop(); all.SERVER_TOOLS = tools; await s.start(); } };
  // a screen that stays open: its hello, its connection's id, and what it was sent last
  f.screen = (role, name, query = "") => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + query, (res, done, req) => {
    const c = { all: [], req, state: () => c.all.filter(m => m.state).at(-1).state }; let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => { rest += chunk; for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) { const l = rest.slice(0, i); if (!l.startsWith("data: ")) continue; const m = JSON.parse(l.slice(6)); c.all.push(m); if (m.type === "hello") { c.hello = m; c.id = m.you.connection; done(c); } } });
  });
  f.ask = (method, p, sent, headers) => ask(s.base, [method, p, sent], headers);
  f.act = async (a, id) => ask(s.base, ["POST", "/api/action", a], { "x-connection": id || await dmConnection(s.base) });
  return f;
}

// ----- what the host writes -----
test("the variable: unset or empty is every tool; a list is those tools; anything else stops the start and says why", () => {
  for (const all of [undefined, "", "  "]) assert.deepEqual([...Tools.parse(all)], ["play", "maps", "characters", "creator"]);
  assert.deepEqual([...Tools.parse(" Characters, play ,")], ["play", "characters"]);
  assert.deepEqual([...Tools.parse("play")], ["play"]);
  assert.throws(() => Tools.parse("play,workshop"), /SERVER_TOOLS names a tool this server does not have: "workshop"\. The tools are play, maps, characters, creator\./);
  assert.throws(() => Tools.parse("constructor"), /does not have/);
  assert.throws(() => Tools.parse(", ,"), /names no tool/);
  assert.throws(() => Tools.parse("maps"), /maps does not work without play\. Add play, or leave maps out\./);
  assert.throws(() => Tools.parse("play,creator"), /creator does not work without maps/);
});

test("a server started with a value that cannot be meant stops with that message, and docker-compose.yml passes the variable on, empty", t => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-tools-")); t.after(() => fs.rmSync(data, { recursive: true, force: true }));
  for (const [value, says] of [["play,mpas", /"mpas"/], ["characters", /characters does not work without play/]]) {
    const r = spawnSync(process.execPath, [path.join(app, "server.js")], { env: { ...process.env, PORT: "0", DATA_DIR: data, CONTENT_DIR: path.join(data, "none"), SERVER_TOOLS: value }, encoding: "utf8", timeout: 60000 });
    assert.equal(r.status, 1, value); assert.match(r.stderr, says); assert.doesNotMatch(r.stdout, / on :\d+/);
  }
  assert.match(fs.readFileSync(path.join(app, "..", "docker-compose.yml"), "utf8"), /^\s+SERVER_TOOLS: \$\{DVTT_TOOLS:-\}\s*$/m);
});

// ----- the table is complete -----
// What play has, looked at one by one. A new route or action is in neither the table nor this list, and the tests below fail
// until somebody has decided which tool it belongs to.
const PLAY_ROUTES = [
  "GET /api/play/atlas", "GET /api/improvised",
  "GET /api/events", "GET /api/health", "GET /api/version", "GET /api/capabilities", "GET /api/openapi.json", "GET /api/docs",
  "GET /api/v1/game/state", "GET+POST /api/v1/game/backups", "POST /api/v1/game/backups/import", "GET /api/v1/game/backups/{id}",
  "POST /api/v1/game/backups/{id}/restore", "GET /api/guest-name", "GET /api/catalog", "GET /api/rules-catalog",
  "GET /api/rules-catalog/entry", "GET /api/homebrew-pictures", "GET /api/homebrew/by-creator", "POST /api/action", "POST /api/upload", "GET /api/cover", "GET /api/area",
  "GET /api/hero-preview", "POST /api/darkness-door", "POST /api/exit-seal", "POST /api/room-light-state",
  "GET /api/map-configuration", "GET /api/elevation-ground", "GET /api/local-ai/status", "POST /api/local-ai/test",
  "POST /api/local-ai/pull", "GET /api/auth/session", "POST /api/auth/login", "POST /api/auth/logout",
  "GET+POST /api/auth/players", "GET+POST /api/auth/dms", "GET+POST /api/auth/sessions", "GET /api/games/running", "GET+POST /api/join",
  "GET /api/library/campaigns", "GET /api/games", "GET /api/games/{id}", "POST /api/games/{id}/rename",
  "POST /api/games/{id}/duplicate", "POST /api/games/{id}/delete", "POST /api/games/{id}/dm-key", "GET /api/library/validate",
  "GET /api/library/export", "POST /api/library/import", "GET /api/saved-heroes",
  "POST /api/saved-heroes/import", "GET /api/saved-heroes/{id}/file", "PUT+DELETE /api/saved-heroes/{id}", "POST /api/saved-heroes/{id}/add",
  // the builders have a switch of their own too (BUILDERS); the maps among them are the tool "maps"
  "GET /api/builder", "POST /api/builder/sharing", "GET+POST /api/builder/{kind}", "GET+PUT+DELETE /api/builder/{kind}/{id}", "POST /api/builder/{kind}/{id}/copy",
  "POST /api/builder/{kind}/{id}/add", "GET /api/homebrew-builder/originals/{kind}", "GET /api/homebrew-builder/originals/{kind}/{id}",
  "POST /api/homebrew-builder/check", "POST /api/homebrew-builder/open", "POST /api/homebrew-builder/table",
  "POST /api/homebrew-builder/bring", "POST /api/homebrew-builder/file", "GET /api/homebrew-builder/creators", "GET /api/homebrew-builder/creators/entry", "GET /api/homebrew-builder/own", "GET /api/homebrew-builder/own/entry", "POST /api/homebrew-builder/shelves", "DELETE /api/homebrew-builder/shelves",
  // the Workshop has a switch of its own (WORKSHOP), and is off without it
  "GET /api/v1/workshop/capabilities", "POST /api/v1/workshop/imports", "GET+DELETE /api/v1/workshop/imports/{id}",
  "PUT /api/v1/workshop/imports/{id}/file", "PUT /api/v1/workshop/imports/{id}/mapping", "GET /api/v1/workshop/imports/{id}/entries",
  "POST /api/v1/workshop/imports/{id}/install", "GET /api/v1/workshop/sources", "GET /api/v1/workshop/browse", "GET /api/v1/workshop/browse/entry", "PUT /api/v1/workshop/sources/{sourceKey}/sharing", "GET+PUT /api/v1/workshop/games/{game}/sources",
  "POST /api/v1/workshop/imports/{id}/parts", "GET /api/v1/workshop/creatures/{id}", "GET /api/scaling", "POST /api/scaling/preview", "GET /api/scaling/kept/{key}", "GET+POST /api/v1/workshop/export", "GET /api/v1/workshop/rooms",
  "POST /api/v1/workshop/rooms/export", "GET+POST /api/v1/workshop/creators", "DELETE /api/v1/workshop/creators/{id}",
  "POST /api/v1/workshop/submissions/{id}/import", "POST /api/v1/workshop/submissions/{id}/answer", "GET+POST /api/v1/workshop/inbox",
  "DELETE /api/v1/workshop/inbox/{id}", "PUT /api/v1/workshop/inbox/{id}/file",
].flatMap(r => { const [m, p] = r.split(" "); return m.split("+").map(x => x + " " + p); });
const PLAY_ACTIONS = ("map room place add move tokenFly tokenLevel fallResolve playerDoorMarkers thingLook thingTake npcCard fightCard fightAim fightDo " +
  "monsterGo monsterAct fightReact fightLost fightDefend exitAnswer storyGo joinAnswer exploreDo farewell fightSeen doorTry pause " +
  "monsterHp autoFight npcDo pinRead itemShow storyAnswer penaltyApply penaltyUndo finale storyRead autoStory storyPlay " +
  "npcReply thingAdd thingUpdate playerLight playerDoor update creatureForm monsterLevel scalingSet scalingToken encounterBuild monsterPower monsterTrack remove " +
  "playing team teamRoom travel autoTravel guide carryLight pinAdd pinUpdate pinMove pinRemove drawingAdd drawingUpdate " +
  "drawingMove drawingRemove drawingsClear teamsImport chat group roll monsterCombatRoll monsterCombatResolve " +
  "encounterRequest encounterRespond encounterCancel encounterHP sheetPatch sheetHp sheetRest sheetHeal castSpell heroLoad " +
  "heroRemove sheetDelete kick levelMine sheetAdd levelUp expedition embark lairGroupOpen encounter initRoll initAsk " +
  "initMine initFill initAdd initSet initRemove initNext initPrev initDash initMovementRemaining initDone turnMark initEnd " +
  "removeDefeated campaignReset areaEvent areaEventReadAloud areaEventCheck partyLoot partyCoins partySplit partyXp " +
  "sessionNote goalShow partyTake partyPut partyPurse libraryBook grant grantTake showContent forgetExploration " +
  "revealAreaAdd revealAreaRemove revealAreasClear campaign essenceAdd essenceChange candy essenceUse essenceLearn " +
  "loreStudy loreChoose loreReady loreSet candyUse candyGive candyFeed heroFell heroRevive fifthToll dawnStep counterplay " +
  "counterplayReset campaignEnd progress effectApply effectRemove effectEvent effectSecret effectUse concentrationStart " +
  "concentrationEnd concentrationSave concentrationShow atlasTravel atlasSet improvLook improvAsk improvDo improvDrop improvRule improvSet").split(" ");

const rowOf = (method, p) => Tools.ROUTES.find(r => (!r.methods || r.methods.includes(method)) && (r.path ? r.path === p : p.startsWith(r.prefix)));
// openapi.test.js keeps openapi.json and the routes of server.js in step, so its operations are the server's
const operations = Object.entries(spec.paths).filter(([p]) => p.startsWith("/api/")).flatMap(([p, item]) => ["get", "post", "put", "patch", "delete"].filter(m => item[m]).map(m => m.toUpperCase() + " " + p));
const body = start => { const s = read("server.js"), i = s.indexOf(start); assert.ok(i >= 0, start); return s.slice(i, s.indexOf("\n}\n", i)); };
const actions = body("\nfunction act(a").split("\n").filter(l => /^ {4}case "/.test(l)).flatMap(l => [...l.matchAll(/\bcase "(\w+)"/g)].map(m => m[1]));
const unplaced = (routes, types) => [...routes.filter(r => !rowOf(...r.split(" ")) && !PLAY_ROUTES.includes(r)), ...types.filter(a => !Object.hasOwn(Tools.ACTIONS, a) && !PLAY_ACTIONS.includes(a))];

test("every route and action of the server is in the tools' table or in the list of what play has, and in one of them only", () => {
  assert.ok(operations.length > 70 && actions.length > 100, operations.length + " " + actions.length);
  assert.deepEqual(unplaced(operations, actions), [], "decide which tool these belong to: engine/server-tools.js, or PLAY_ROUTES and PLAY_ACTIONS here");
  assert.deepEqual(unplaced(["POST /api/creator/new-thing", "POST /api/new-thing", "PUT /api/map-upload"], ["newAction"]), ["POST /api/new-thing", "PUT /api/map-upload", "newAction"], "the check sees a new one");
  assert.deepEqual(PLAY_ROUTES.filter(r => rowOf(...r.split(" ")) || !operations.includes(r)), [], "listed as play, but in the table or gone");
  assert.deepEqual(PLAY_ACTIONS.filter(a => Object.hasOwn(Tools.ACTIONS, a) || !actions.includes(a)), [], "listed as play, but in the table or gone");
  assert.deepEqual(Object.keys(Tools.ACTIONS).filter(a => !actions.includes(a)), [], "in the table, but no action");
  for (const r of Tools.ROUTES) assert.ok(operations.some(o => rowOf(...o.split(" ")) === r), "no route: " + (r.path || r.prefix));
});

test("a part of a route that belongs to a tool is asked for by that route, and every refusal is in the API's description", () => {
  const server = read("server.js"), asks = [...server.matchAll(/toolOff\("([^"]+)"\)/g)].map(m => m[1]).concat(/toolOff\(p\)/.test(server) ? "/api/games" : []);
  assert.deepEqual(asks.sort(), Tools.ROUTES.filter(r => r.inside).map(r => r.path).sort());
  for (const o of [...operations.filter(o => rowOf(...o.split(" "))), "POST /api/action"]) {
    const [m, p] = o.split(" "); assert.match(JSON.stringify(spec.paths[p][m.toLowerCase()].responses["409"] || ""), /TOOL_DISABLED/, o);
  }
});

// ----- the server refuses, for those who could have used it -----
// one request for every row of the table
const REQUESTS = [
  ["POST", "/api/map-upload"], ["POST", "/api/map-manage", { type: "rename", url: "x", name: "y" }],
  ["GET", "/api/map-projects"], ["POST", "/api/map-projects", { requestId: "tools-1", name: "x" }],
  ["GET", "/api/builder/map"], ["POST", "/api/builder/map/import?check=1", {}],
  ["GET", "/api/map-setups/export"], ["GET", "/api/map-setups/status"], ["POST", "/api/map-setups/import?step=apply", {}],
  ["POST", "/api/map-configuration", { type: "clear", url: MAP() }], ["POST", "/api/map-configuration", { type: "resetGrid", url: MAP() }], ["POST", "/api/map-configuration", { type: "regions", url: MAP(), regions: [] }],
  ["GET", "/api/creator"], ["POST", "/api/creator/settings", { title: "x" }], ["POST", "/api/creator/picture?kind=monster&name=x"],
  ["POST", "/api/library/campaigns", { title: "Mine" }],
  ["POST", "/api/library/campaigns/rename", { ref: "custom/x", title: "y" }], ["POST", "/api/library/campaigns/duplicate", { ref: "custom/x" }], ["POST", "/api/library/campaigns/delete", { ref: "custom/x" }],
  ["POST", "/api/games/main/save-to-library"],
];
function MAP() { return "/content/Lairs/images/00%20Start%20map.png"; }
const code = ([status, out]) => [status, out && out.error ? out.error.code : ""];
const OFF = [409, "TOOL_DISABLED"];
async function ask(base, [method, p, sent], headers) {
  const r = await fetch(base + p, { method, headers: { ...(sent ? { "content-type": "application/json" } : {}), ...headers }, body: sent && JSON.stringify(sent) }), text = await r.text();
  let out = text; try { out = JSON.parse(text); } catch {}
  return [r.status, out];
}

test("play alone: the DM is told the tool is off on every route of it, under both names; a player gets the refusal a complete server gives", async t => {
  assert.deepEqual(Tools.ROUTES.filter(r => !REQUESTS.some(([m, p]) => rowOf(m, p.split("?")[0]) === r) && !["/api/games", "/api/games/{id}/resume"].includes(r.path) && !(r.path || "").includes("save-to-library")).map(r => r.path || r.prefix), [], "a row with no request here");
  const [only, whole] = await Promise.all([table(t), table(t, { env: { SERVER_TOOLS: "" } })]);
  const head = async f => { const p = await f.screen("player", "Wren"); return { dm: { "x-connection": await dmConnection(f.base) }, player: { "x-connection": p.id }, nobody: {} }; };
  const a = await head(only), b = await head(whole);
  for (const [m, p, sent] of REQUESTS) for (const at of [p, p.replace("/api/", "/api/v1/")]) {
    assert.deepEqual(code(await ask(only.base, [m, at, sent], a.dm)), OFF, m + " " + at);
    if (at !== p || p.startsWith("/api/games/")) continue;
    // a trusted table with no passphrase lets anybody make a campaign: what needs no DM's screen is told it is off like the DM
    const open = p === "/api/library/campaigns" || p.startsWith("/api/builder/");
    for (const who of ["player", "nobody"]) {
      const got = await ask(only.base, [m, p, sent], a[who]);
      if (open || (who === "nobody" && p.startsWith("/api/library/"))) assert.deepEqual(code(got), OFF, who + " " + p);
      else assert.deepEqual(got, await ask(whole.base, [m, p, sent], b[who]), who + " " + p);
    }
  }
  assert.deepEqual(code(await ask(only.base, ["GET", "/api/library/campaigns"], {})), [200, ""], "the list to start from is play");
  // the complete server says it of nothing
  for (const q of REQUESTS) assert.notDeepEqual(code(await ask(whole.base, q, b.dm)), OFF, q[1]);
});

test("protected mode: nobody and a player are refused as ever, a signed-in DM is told the tool is off", async t => {
  const s = await game(t, { env: PLAY_ONLY }), dm = await s.dmLogin(), player = await s.player(dm, "Wren");
  const cookie = player.cookie;
  for (const [method, p, sent] of REQUESTS.filter(q => /library/.test(q[1]))) {
    assert.deepEqual(code(await s.req(p, { method, body: sent })), [401, "AUTH_REQUIRED"], p);
    assert.deepEqual(code(await s.req(p, { method, body: sent, cookie })), [403, "DM_REQUIRED"], p);
    assert.deepEqual(code(await s.req(p, { method, body: sent, cookie: dm })), OFF, p);
  }
  for (const [method, p, sent] of REQUESTS) assert.deepEqual(code(await s.req(p, { method, body: sent, cookie })), [403, "DM_REQUIRED"], p);
  // the DM's own screen, for the tools that ask for one
  const screen = await s.screen(dm, "role=dm");
  for (const [method, p, sent] of REQUESTS) assert.deepEqual(code(await s.req(p, { method, body: sent, cookie: dm, headers: { "x-connection": screen.id } })), OFF, p);
  // what the server offers, and to whom
  const tools = async c => (await s.req("/api/capabilities", { cookie: c }))[1].tools;
  assert.deepEqual(await tools(), { play: true, maps: false, characters: false, creator: false });
  assert.deepEqual(await tools(dm), { play: true, maps: false, characters: false, creator: false });
});

test("a wrong passphrase stays a wrong passphrase, and counts as one try", async t => {
  const f = await table(t, { env: { ...PLAY_ONLY, DM_PASSPHRASE: "lantern and key" } });
  const make = key => ask(f.base, ["POST", "/api/library/campaigns", { title: "x" }], key ? { "x-dm-key": key } : {});
  assert.deepEqual(code(await make()), [403, "DM_REQUIRED"]);
  for (let i = 0; i < 19; i++) assert.deepEqual(code(await make("wrong " + i)), [403, "DM_REQUIRED"]);
  assert.deepEqual(code(await make("lantern and key")), OFF);
});

// ----- actions -----
const built = () => ({ version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Dwarvish", "Giant"] },
  baseAbilities: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 }, advancement: [{ classId: "fighter" }],
  choices: { skills: { fighter: ["Athletics", "Perception"] }, options: { fighter: { "fighting-style": ["defense"] } } }, equipment: ["chain-mail", "longsword"] });

test("actions of a tool that is off: the grid and the builder are refused; a built hero plays on, keeps typed numbers and gains levels", async t => {
  const bare = { id: "hero-built-1", name: "Bram", owner: "Wren", level: 1, hp: 12, hpMax: 12, ac: 10 };
  const f = await table(t, { env: { SERVER_TOOLS: "" } });
  assert.equal((await f.act({ type: "sheet", sheet: { ...bare, build: built() } }, (await f.screen("player", "Wren")).id))[0], 204);
  await f.on("play");
  const me = await f.screen("player", "Wren", "&hero=" + bare.id), act = a => f.act(a, me.id);
  const stored = () => me.state().sheets.find(s => s.id === bare.id), before = stored();
  assert.ok(before && before.build && before.attacks.some(a => a.name === "Longsword"), JSON.stringify(before));
  // the DM's grid; a player who asks for it gets the refusal a player always got
  for (const a of [{ type: "grid", url: MAP(), cols: 42 }, { type: "gridStyle", url: MAP() }]) {
    assert.deepEqual(code(await f.act(a)), OFF, a.type);
    assert.notDeepEqual(code(await act(a)), OFF, a.type);
  }
  assert.deepEqual(code(await act({ type: "customAdd", entry: { kind: "spell", name: "Moon Lantern" } })), OFF);
  assert.notDeepEqual(code(await act({ type: "customRemove", id: "custom:spell:none" })), OFF, "no such entry, as ever");
  assert.deepEqual(code(await act({ type: "sheet", sheet: { ...bare, id: "hero-built-2", build: built() } })), OFF, "a new built hero");
  assert.deepEqual(code(await act({ type: "sheet", sheet: { ...before, build: { ...before.build, equipment: ["chain-mail", "greatsword"] } } })), OFF, "another choice");
  assert.deepEqual(code(await act({ type: "sheet", sheet: { ...before, build: "nonsense" } })), OFF);
  assert.deepEqual(code(await act({ type: "sheetClasses", id: bare.id, classes: [{ classId: "fighter", level: 3 }] })), OFF);
  // the same build sent back by a screen with a number typed over it, a patch, a roll and a level are play
  assert.equal((await act({ type: "sheet", sheet: { ...before, notes: "still here", build: { ...before.build, overrides: { ac: 21 } } } }))[0], 204);
  assert.equal((await act({ type: "sheetPatch", id: bare.id, patch: { hp: 7 } }))[0], 204);
  assert.ok((await act({ type: "roll", expr: "1d20+3", label: "Athletics" }))[0] < 300);
  assert.ok((await f.act({ type: "levelUp" }))[0] < 300);
  await until("the level is owed", () => stored().levelsOwed === 1);
  assert.ok((await act({ type: "levelMine", sheetId: bare.id }))[0] < 300);
  const now = await until("the level", () => stored().level === 2 && stored());
  assert.deepEqual([now.notes, now.ac, now.build.equipment, now.build.advancement.length], ["still here", 21, before.build.equipment, 2]);
  // a screen that plays no hero is not sent what this one carries, and may send the sheet back as it has it, as ever
  const other = await f.screen("player", "Moss"), seen = other.hello.state.sheets.find(s => s.id === bare.id);
  assert.deepEqual(seen.build.equipment, []);
  assert.equal((await f.act({ type: "sheet", sheet: seen }, other.id))[0] < 300, true);
  assert.deepEqual(stored().build.equipment, before.build.equipment);
  // a complete server takes all of it
  await f.on(""); const you = await f.screen("player", "Wren");
  assert.equal((await f.act({ type: "sheet", sheet: { ...bare, id: "hero-built-2", build: built() } }, you.id))[0], 204);
  assert.equal((await f.act({ type: "grid", url: MAP(), cols: 42 }))[0], 204);
});

test("a build is compared by what it says: its order, the typed numbers and the carried notes do not make it another one", () => {
  const b = built(), turned = Object.fromEntries(Object.entries(b).reverse());
  assert.equal(Tools.builderSave({ build: { ...turned, overrides: { ac: 3 }, inventoryNotes: "rope" } }, { build: b }), false);
  assert.equal(Tools.builderSave({ build: { ...b, backgroundId: "sage" } }, { build: b }), true);
  assert.equal(Tools.builderSave({ build: b }, null), true);
  assert.equal(Tools.builderSave({ build: b }, { name: "by hand" }), true, "a hand-filled hero rebuilt");
  for (const s of [undefined, {}, { build: null }]) assert.equal(Tools.builderSave(s, { build: b }), false);
});

// ----- room setups stay and play -----
const seg = (x1, y1, x2, y2) => ({ a: { x: x1, y: y1 }, b: { x: x2, y: y2 } });
const setup = () => ({ version: 1, map: MAP(), vision: { ambient: "bright", walls: [seg(0, .5, 1, .5)], windows: [], lights: [],
  doors: [{ ...seg(.2, .2, .3, .2), state: "closed" }, { ...seg(.5, .2, .6, .2), state: "closed", secret: true, locked: true }] }, doorIds: ["d0", "d1"], lightIds: [] });

test("without the map tools a saved room setup still applies: vision goes on, doors open, lock and are revealed; the setup itself is refused", async t => {
  const f = await table(t, { env: { SERVER_TOOLS: "" } }), at = "/api/map-configuration";
  const post = async a => f.ask("POST", at, { url: MAP(), ...a }, { "x-connection": await dmConnection(f.base) });
  const get = async () => (await f.ask("GET", at + "?map=" + encodeURIComponent(MAP()), undefined, { "x-connection": await dmConnection(f.base) }))[1];
  const first = await post({ type: "save", configuration: setup() }); assert.equal(first[0], 200, JSON.stringify(first[1]));
  await f.on("play");
  const was = await get();
  assert.equal(was.configuration.vision.doors.length, 2, "the setup is there");
  assert.equal((await post({ type: "toggle", enabled: true }))[1].enabled, true);
  const doors = change => { const c = structuredClone(was.configuration); change(c.vision.doors, c); return c; };
  // a stale screen hears that first, as ever
  assert.deepEqual(code(await post({ type: "save", configuration: doors(d => { d[0].state = "open"; }), revision: "0".repeat(64) })), [409, "ROOM_REVISION_CONFLICT"]);
  const played = doors(d => { d[0].state = "open"; d[1].locked = false; delete d[1].secret; });
  assert.equal((await post({ type: "save", configuration: played, revision: was.revision }))[0], 200);
  const now = await get();
  assert.deepEqual([now.configuration.vision.doors[0].state, !!now.configuration.vision.doors[1].secret, !!now.configuration.vision.doors[1].locked, now.enabled], ["open", false, false, true]);
  for (const c of [doors(d => { d[0].a.x = .1; }), doors(d => { d.pop(); }), doors(d => { d[0].secret = true; }), doors((d, c) => { c.vision.ambient = "dark"; }), doors((d, c) => { c.vision.walls.push(seg(0, 0, 1, 1)); })]) {
    c.doorIds.length = c.vision.doors.length;
    assert.deepEqual(code(await post({ type: "save", configuration: c })), OFF);
  }
  assert.deepEqual((await get()).configuration, now.configuration, "nothing was changed by them");
  assert.notDeepEqual(code(await f.ask("POST", "/api/room-light-state", { map: MAP(), mode: "reset" }, { "x-connection": await dmConnection(f.base) })), OFF);
});

// ----- the Campaign Creator -----
test("without the Creator a Create session is neither started nor resumed, and one left open waits while the first game is played", async t => {
  const f = await table(t, { env: { SERVER_TOOLS: "" }, content: STARTER });
  const [made, mine] = await f.ask("POST", "/api/library/campaigns", { title: "Mine" }); assert.equal(made, 201);
  const [ok, session] = await f.ask("POST", "/api/games", { campaign: mine.ref, name: "Draft", mode: "authoring" }); assert.equal(ok, 201, JSON.stringify(session));
  const key = { "x-game-key": session.dmKey }, running = async () => (await f.ask("GET", "/api/games/running"))[1].id;
  await f.on("play");
  assert.match(f.s.output, /The Create session g-\w+ is not opened/);
  assert.equal(await running(), "main");
  assert.deepEqual(code(await f.ask("POST", "/api/games/" + session.game.id + "/resume", undefined, key)), OFF);
  assert.deepEqual(code(await f.ask("POST", "/api/games/" + session.game.id + "/save-to-library", undefined, key)), OFF);
  assert.deepEqual(code(await f.ask("POST", "/api/games/" + session.game.id + "/resume")), [403, "DM_KEY_REQUIRED"], "without its key, as ever");
  assert.deepEqual(code(await f.ask("POST", "/api/games", { campaign: mine.ref, mode: "authoring" })), OFF);
  assert.deepEqual(code(await f.ask("POST", "/api/games", { campaign: "custom/none", mode: "authoring" })), [404, "NO_CAMPAIGN"]);
  assert.ok((await f.ask("GET", "/api/library/campaigns"))[1].some(c => c.ref === mine.ref), "the campaign is still in the library");
  await f.on("");
  assert.equal(await running(), session.game.id, "the Creator is back, and so is the session");
});

// ----- GET /api/capabilities -----
test("what is offered: the DM's tools for the DM only, and no game, campaign, person or path for anybody", async t => {
  const f = await table(t, { env: { SERVER_TOOLS: "", DM_PASSPHRASE: "lantern and key" }, content: STARTER });
  const player = await f.screen("player", "Wren"), dm = await f.screen("dm", "Keeper", "&key=lantern%20and%20key");
  const of = async headers => { const [status, out] = await f.ask("GET", "/api/v1/capabilities", undefined, headers); assert.equal(status, 200); assert.doesNotMatch(JSON.stringify(out), /starter|cottage|Wren|Keeper|main|\/|\\/i); return out; };
  const theirs = { tools: { play: true, maps: false, characters: true, creator: false }, workspace: "play", formats: [] };
  assert.deepEqual(await of(), theirs);
  assert.deepEqual(await of({ "x-connection": player.id }), theirs);
  assert.deepEqual(await of({ "x-connection": player.id, "x-dm-key": "lantern and key" }), theirs, "a player's screen is a player's");
  const full = { tools: { play: true, maps: true, characters: true, creator: true }, workspace: "play", formats: [
    { id: "campaign", file: "zip", version: 1, import: true, export: true }, { id: "saved-game", file: "json", import: true, export: true }, { id: "diabolic-vtt-map-setup", file: "json", version: 1, import: true, export: true }] };
  assert.deepEqual(await of({ "x-connection": dm.id }), full);
  assert.deepEqual(await of({ "x-dm-key": "lantern and key" }), full);
  // whether a DM is there does not show
  dm.req.destroy(); await until("the DM is gone", async () => !(await f.ask("GET", "/api/health"))[1].dmConnected);
  assert.deepEqual(await of(), theirs);
  await f.on("play");
  assert.deepEqual(await of({ "x-dm-key": "lantern and key" }), { tools: { play: true, maps: false, characters: false, creator: false }, workspace: "play", formats: full.formats.slice(0, 2) });
});

// ----- a new player at a table with play alone -----
for (const withDM of [false, true]) test("play alone, " + (withDM ? "with a DM" : "with no DM") + ": a new player joins, makes a quick hero, rolls, moves, and finds it all again", async t => {
  const f = await table(t, { content: STARTER }), dm = withDM && await f.screen("dm", "Keeper");
  let me = await f.screen("player", "Wren");
  assert.equal(me.hello.state.sheets.length, 0);
  // what the quick way of the page sends: a sheet without a build
  const [status, said] = await f.act({ type: "sheet", sheet: { id: "hero-quick-1", name: "Wren", cls: "Fighter", level: 1, hp: 12, hpMax: 12, ac: 16, abil: { str: 16, dex: 14, con: 14, int: 8, wis: 12, cha: 10 },
    attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }] } }, me.id);
  assert.ok(status < 300, JSON.stringify(said));
  const token = () => me.state().tokens.find(k => k.sheetId === "hero-quick-1");
  await until("the hero stands on the map", token);
  assert.ok((await f.act({ type: "roll", expr: "1d20+5", label: "Longsword" }, me.id))[0] < 300);
  const from = token();
  const moved = await f.act({ type: "move", id: from.id, x: from.x + 0.05, y: from.y }, me.id);
  assert.ok(moved[0] < 300, JSON.stringify(moved[1]));
  const there = await until("the move", () => token().x !== from.x && token().x);
  me.req.destroy(); if (dm) { dm.req.destroy(); closeDM(f.base); }
  await f.on("play");
  me = await f.screen("player", "Wren");
  assert.deepEqual([me.hello.state.sheets[0].name, token().x], ["Wren", there], "the server was started again; the hero is where it was");
  // and the hero is kept for another game
  assert.deepEqual((await f.ask("GET", "/api/saved-heroes", undefined, { "x-connection": me.id }))[1].heroes.map(h => h.name), ["Wren"]);
});

// ----- the page -----
test("the page: every tool is on until a server says otherwise, and with a server that does not know the address", async t => {
  const answers = [], real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (p, o) => { assert.equal(p, "/api/capabilities"); const a = answers.shift(); if (a instanceof Error) throw a; return a; };
  const says = tools => ({ ok: true, json: async () => ({ tools }) });
  assert.equal(Capabilities.on("creator"), true); assert.equal(Capabilities.mapsInPlay(), false);
  answers.push({ ok: false }, Error("no server"), says(null)); for (let i = 0; i < 3; i++) await Capabilities.load();
  assert.equal(Capabilities.on("creator"), true, "an older server, no answer, or an answer that says nothing");
  let drawn = 0; answers.push(says({ play: true, maps: true, characters: false, creator: false })); await Capabilities.load({}, () => drawn++);
  assert.deepEqual([Capabilities.on("creator"), Capabilities.on("characters"), Capabilities.on("maps"), Capabilities.on("later"), Capabilities.mapsInPlay(), drawn], [false, false, true, true, true, 1]);
  // two questions at once: the last one asked counts
  let first; answers.push(new Promise(r => { first = r; }), says({ play: true, maps: true, characters: true, creator: true }));
  const slow = Capabilities.load(); await Capabilities.load(); first(says({ creator: false })); await slow;
  assert.equal(Capabilities.on("creator"), true);
});

test("the page hides what the server refuses, and the quick way to a hero is not behind the guided builder", () => {
  const html = read("client", "index.html"), dash = read("client", "dashboard.js"), builder = read("client", "builder.js"), page = read("client", "app.js");
  assert.ok(html.indexOf('src="capabilities.js"') < html.indexOf('src="builder.js"') && html.indexOf('src="capabilities.js"') < html.indexOf('src="app.js"'));
  const wizard = html.slice(html.indexOf('data-dash-panel="create"'), html.indexOf('id="dashDrafts"')); assert.match(wizard, /<div data-tool="creator">[\s\S]*id="dashCreate"/);
  assert.match(dash, /data-tool="creator"/);
  assert.match(builder, /function choose\(quick, guided\) \{\s*if \(!offered\(\)\) return quick\(\);/);
  assert.match(page, /askCapabilities\(\);/);
});
