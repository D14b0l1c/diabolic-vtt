// Run from repository root: node --test app/tests/integration-end-to-end.test.js
// Roadmap Phase 11: every part working together on one server, once for each shipped campaign. The deployment mounts both
// campaigns (CONTENT_PACKS_DIR); the DM copies one in the library, adds a goal that opens and resolves by itself with the
// Campaign Creator, saves it to the library and starts a game of it. A DM and four players join; each player builds a hero with
// the guided builder. The DM works the contextual cards (a light put out and lit again, a door locked, an area's save asked of
// a hero and answered), takes the party to a room with heights (a hero walks the stairs, the DM's ruler asks the ground, a
// monster falls off a ledge and the DM applies the fall, a hero is flown and landed), runs a fight with its "Won when" (a player
// drops out mid-fight and comes back to the same turn), defeats the monster, which resolves the goal, works the party ledger,
// backs the game up and restores it, reads the game through API v1 and the DM assistant's routes, and exports the campaign and
// imports it back through the library API. Every message any player screen is sent, from its hello to the end, is checked for
// DM-only data. One server of its own for each campaign.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { server, fetchTimed, START_GAME_MS } = require("./server-test-kit.js");
// A failed request names itself.
const fetch = async (u, o = {}) => { try { return await fetchTimed(u, o); } catch (e) { e.message += " (" + (o.method || "GET") + " " + u + ")"; throw e; } };
// A request that moves a whole campaign (about 200 MB) keeps this test or the server busy for seconds, and the server closes
// its idle connections meanwhile. "connection: close" only closes a connection afterwards: fetch may still send the request on
// a kept one that is already closed (write EPIPE). So an upload is sent on a new connection of its own (agent: false).
const BIG = { connection: "close" };
const upload = (u, bytes) => new Promise((resolve, reject) => {
  const failed = e => { e.message += " (POST " + u + ")"; reject(e); };
  const req = http.request(u, { method: "POST", agent: false, signal: AbortSignal.timeout(START_GAME_MS), headers: { "content-type": "application/zip", "content-length": bytes.length } }, res => {
    const parts = [];
    res.on("data", d => parts.push(d)).on("error", failed).on("end", () => resolve(new Response(Buffer.concat(parts), { status: res.statusCode })));
  });
  req.on("error", failed).end(bytes);
});
const { diceEnv } = require("./seeded-dice.js");
const Elevation = require("../engine/elevation.js");
const Package = require("../engine/campaign-package.js");

const CAMPAIGNS = path.join(__dirname, "..", "..", "campaigns");
const LONG = 600000; // a whole scenario on the Winter Wonderland pack copies it four times (about 200 MB each)
const json = async r => { const text = await r.text(); try { return JSON.parse(text); } catch { return text; } };
const words = s => JSON.stringify(String(s)).slice(1, -1);
async function until(what, check, ms = 60000) {
  let last; const start = Date.now();
  for (;;) {
    try { const v = await check(); if (v) return v; } catch (e) { last = e; }
    if (Date.now() - start >= ms) break;
    await new Promise(r => setTimeout(r, 20));
  }
  assert.fail("did not happen: " + what + (last ? " (" + last.message + ")" : ""));
}
const shapedOf = (pack, url) => {
  const dir = path.join(CAMPAIGNS, pack, "content", "map-configs");
  for (const f of fs.readdirSync(dir)) { const c = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); if (c.map === url) return (c.terrain || []).filter(Elevation.shaped); }
  return [];
};
// the nearest point on ground 0 from a point on a ledge, looking along the four directions: where a creature is pushed off it
function offTheEdge(areas, from) {
  for (let d = 0.01; d < 0.3; d += 0.005) for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const q = { x: from.x + dx * d, y: from.y + dy * d };
    if (q.x > 0.02 && q.x < 0.98 && q.y > 0.02 && q.y < 0.98 && Elevation.groundAt(areas, q) === 0) return { x: q.x + dx * 0.01, y: q.y + dy * 0.01 };
  }
  return null;
}
// A hero of the guided builder; the server derives its numbers.
const BUILDS = {
  fighter: { race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Dwarvish", "Giant"] },
    baseAbilities: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 }, advancement: [{ classId: "fighter" }],
    choices: { skills: { fighter: ["Athletics", "Perception"] }, options: { fighter: { "fighting-style": ["defense"] } } }, equipment: ["chain-mail", "shield", "longsword"] },
  rogue: { race: { id: "human", choices: { language: ["Halfling"] } }, backgroundId: "acolyte", background: { languages: ["Dwarvish", "Giant"] },
    baseAbilities: { str: 8, dex: 15, con: 14, int: 12, wis: 13, cha: 10 }, advancement: [{ classId: "rogue" }],
    choices: { skills: { rogue: ["Stealth", "Acrobatics", "Perception", "Investigation"] } }, equipment: ["leather-armor", "shortsword"] },
};
const built = (id, name, kind) => ({ id, name, build: { version: 1, ruleset: "5e-2014", ...BUILDS[kind] } });

// What a player screen must never be sent, in any message (keys of the DM's data, and the words of things kept from players).
// secrets: words of this game the players must not see. own: the hero a screen plays (the ground under it is its own).
function leaksIn(m, secrets, own) {
  const text = JSON.stringify(m), out = [];
  for (const key of ["areaEvents", "victory", "opensWhen", "doneWhen", "goalAuto", "trust", "fall", "elevation", "slope", "fromFt", "heightEdges", "regions", "forms",
    "dmKey", "monsterCombatRolls", "shownContent", "fought", "counterplay"]) if (text.includes('"' + key + '":')) out.push("the key " + key);
  for (const s of secrets) if (text.includes(words(s))) out.push("the words " + s);
  const st = m.state || (m.type === "hello" && m.state);
  for (const k of (st && st.tokens) || []) {
    if (k.hidden) out.push("a hidden token " + k.name);
    if ("ground" in k && k.sheetId !== own) out.push("the ground under " + k.name);
  }
  for (const e of [...((st && st.chat) || []), ...(m.entry ? [m.entry] : [])]) if (e && (e.dmOnly || e.secret || e.fall)) out.push("a DM chat line: " + e.text);
  return out;
}

async function scenario(t, plan) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-integration-")), data = path.join(root, "data");
  fs.mkdirSync(data); // no content folder of its own: only the mounted packs
  const s = server(t, { root, data, content: path.join(root, "no-content"), books: path.join(data, "no-books"), env: { CONTENT_PACKS_DIR: CAMPAIGNS, ...diceEnv(1101) }, lifeMs: LONG });
  await s.start();
  const get = (p, h = {}) => fetch(s.base + p, { headers: h, timeoutMs: START_GAME_MS });
  const post = (p, body, h = {}) => fetch(s.base + p, { method: "POST", timeoutMs: START_GAME_MS, headers: { "content-type": "application/json", ...h }, body: body === undefined ? undefined : JSON.stringify(body) });
  const timing = {}; let mark = Date.now();
  const lap = what => { timing[what] = Date.now() - mark; mark = Date.now(); };

  // ---- the library: both campaigns are mounted; the DM copies one and adds a goal with the Creator ----
  const lib = await json(await get("/api/library/campaigns"));
  assert.deepEqual(lib.map(c => c.ref).sort(), ["mounted/halloween-haunted-mansion", "mounted/winter-wonderland"]);
  const copy = await post("/api/library/campaigns/duplicate", { ref: "mounted/" + plan.pack, title: plan.copyTitle });
  assert.equal(copy.status, 201, await copy.clone().text());
  const ref = (await copy.json()).campaign.ref;
  assert.match(ref, /^custom\//);
  lap("copy");
  const authoring = await json(await post("/api/games", { campaign: ref, mode: "authoring" }));
  assert.ok(authoring.dmKey, JSON.stringify(authoring));
  const builder = await screen("dm", "Builder", "&gamekey=" + encodeURIComponent(authoring.dmKey));
  const goal = await post("/api/creator/goal", { chapter: "Tonight", title: plan.goal.title, tell: plan.goal.tell, required: true,
    opensWhen: "map: " + plan.startName, doneWhen: "defeated: " + plan.monster + " on " + plan.room.name }, { "x-connection": builder.id });
  assert.equal(goal.status, 200, await goal.clone().text());
  const checked = await json(await get("/api/creator/validate", { "x-connection": builder.id }));
  assert.deepEqual(checked.errors, [], JSON.stringify(checked.errors));
  await new Promise(r => setTimeout(r, 300));
  const saved = await post("/api/games/" + authoring.game.id + "/save-to-library", undefined, { "x-game-key": authoring.dmKey });
  assert.equal(saved.status, 200, await saved.clone().text());
  lap("creator");

  // ---- Start a game of it; the DM and four players join ----
  const started = await post("/api/games", { campaign: ref, name: "Integration night" }, { "x-game-key": authoring.dmKey });
  assert.equal(started.status, 201, await started.clone().text());
  const game = await started.json();
  lap("start");
  const dm = await screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(game.dmKey));
  assert.equal(dm.hello.you.dm, true);
  await fetch(s.base + "/api/action", { method: "POST", headers: { "content-type": "application/json", "x-connection": dm.id }, body: JSON.stringify({ type: "autoFight", on: false }) }); // these tests place their own monsters and run their own turns: nothing comes or starts by itself
  const PLAYERS = ["Player One", "Player Two", "Player Three", "Player Four"], HEROES = ["hero-int-a", "hero-int-b", "hero-int-c", "hero-int-d"];
  const players = [];
  for (const name of PLAYERS) players.push(await screen("player", name, "&code=" + game.game.joinCode));
  const act = async (sc, a) => {
    const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "content-type": "application/json", "x-connection": sc.id }, body: JSON.stringify(a) });
    return [r.status, await json(r)];
  };
  const ok = async (sc, a) => { const [status, out] = await act(sc, a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + JSON.stringify(out)); return out; };
  let marks = 0;
  const sync = async () => { const text = "sync " + (++marks); await ok(dm, { type: "chat", text }); for (const sc of [dm, ...players]) await until(sc.name + " is up to date", () => sc.said(text)); };
  const latency = [];
  // heroes: each player builds their own with the guided builder and plays it
  for (let i = 0; i < 4; i++) {
    await ok(players[i], { type: "sheet", sheet: built(HEROES[i], "Test Hero " + "ABCD"[i], i % 2 ? "rogue" : "fighter") });
    await ok(players[i], { type: "playing", id: HEROES[i], connection: players[i].id });
    players[i].own = HEROES[i];
  }
  await sync();
  for (let i = 0; i < 4; i++) {
    const h = dm.state().sheets.find(x => x.id === HEROES[i]);
    assert.ok(h && h.owner === PLAYERS[i] && h.hpMax > 0 && h.ac > 0 && h.cls, "the hero is built and derived: " + JSON.stringify(h));
    assert.ok(dm.state().tokens.some(k => k.sheetId === HEROES[i]), "the hero has a token");
  }
  lap("join and build");
  const tokenOf = (sc, id) => sc.state().tokens.find(k => k.sheetId === id);
  const said = sc => sc.messages.filter(m => m.type === "chat").map(m => m.entry.text).concat((sc.hello.state.chat || []).map(e => e.text));

  // ---- the goal opened by itself on the start map; the players are told its words, never its conditions ----
  if (dm.state().map !== plan.startUrl) await ok(dm, { type: "map", url: plan.startUrl });
  await until("the goal is told to the players", () => players.every(p => said(p).includes("🎯 A goal for the party: " + plan.goal.title + ".")));

  // ---- API v1 and the DM assistant: the DM's, never a player's ----
  const st = await get("/api/v1/game/state?view=dm", { "x-connection": dm.id });
  assert.equal(st.status, 200);
  assert.equal(st.headers.get("api-version"), "1");
  assert.equal((await st.json()).sheets.filter(x => HEROES.includes(x.id)).length, 4);
  assert.equal((await get("/api/v1/game/state?view=dm", { "x-connection": players[0].id })).status, 403);
  const ai = await get("/api/local-ai/status", { "x-connection": dm.id });
  assert.equal(ai.status, 200);
  assert.equal((await ai.json()).enabled, false, "the DM assistant is off unless it is configured");
  assert.equal((await get("/api/local-ai/status", { "x-connection": players[0].id })).status, 403);
  assert.equal((await post("/api/local-ai/test", { prompt: "hello" }, { "x-connection": players[0].id })).status, 403);

  // ---- the DM's contextual cards on the start map: a light, a door, an area's save ----
  const cfg = await json(await get("/api/map-configuration?map=" + encodeURIComponent(plan.startUrl), { "x-connection": dm.id }));
  const config = cfg.configuration;
  assert.ok(config && config.lightIds.length && config.doorIds.length, "the start map has lights and doors");
  const light = config.lightIds[0];
  const lit = await post("/api/room-light-state", { map: plan.startUrl, mode: "set", ids: [light], lit: false }, { "x-connection": dm.id });
  assert.equal(lit.status, 200, await lit.clone().text());
  assert.equal((await post("/api/room-light-state", { map: plan.startUrl, mode: "reset" }, { "x-connection": players[0].id })).status, 403);
  assert.equal((await post("/api/room-light-state", { map: plan.startUrl, mode: "reset" }, { "x-connection": dm.id })).status, 200);
  const doors = config.vision.doors.map((d, i) => i === 0 ? { ...d, locked: !d.locked } : d);
  const door = await post("/api/map-configuration", { type: "save", url: plan.startUrl, revision: cfg.revision, configuration: { ...config, vision: { ...config.vision, doors } } }, { "x-connection": dm.id });
  assert.equal(door.status, 200, await door.clone().text());
  await ok(dm, { type: "encounterRequest", map: plan.startUrl, sheetId: HEROES[0], dc: 12, bonus: 3, adv: "", kind: "save", ability: "dex", label: "Dexterity saving throw" });
  await sync();
  const [request] = players[0].state().encounterRolls;
  assert.ok(request, "the roll request reached the hero's player");
  for (const p of players.slice(1)) assert.deepEqual(p.state().encounterRolls, [], p.name + " is not asked");
  await ok(players[0], { type: "encounterRespond", id: request.id });
  lap("cards");

  // ---- the room with heights ----
  const room = plan.room, areas = shapedOf(plan.pack, room.url);
  assert.ok(areas.length, room.name + " has heights");
  if (dm.state().map !== room.url) {
    const went = await ok(dm, { type: "map", url: room.url });
    assert.ok(!went || !/seal/i.test(went.message || ""), JSON.stringify(went));
    await until("the party is in " + room.name, () => dm.state().sheets.filter(x => !x.role).every(x => x.room === room.url));
  }
  await sync();
  const A = tokenOf(dm, HEROES[0]).id;
  await ok(dm, { type: "move", id: A, ...room.walk[0] });
  let t0 = Date.now(), answer;
  for (const q of room.walk.slice(1)) answer = await ok(players[0], { type: "move", id: A, ...q });
  latency.push(Date.now() - t0);
  assert.match(answer.message, new RegExp("the ground here is " + room.top + " ft"));
  await sync();
  assert.equal(tokenOf(players[0], HEROES[0]).ground, room.top, "the player is told the ground under their own hero");
  // the 3D ruler: the DM asks the ground under two points; a player may not
  const pts = [room.walk[0], room.walk.at(-1)].map(q => q.x + "," + q.y).join(";");
  const ground = await get("/api/elevation-ground?map=" + encodeURIComponent(room.url) + "&points=" + pts, { "x-connection": dm.id });
  assert.equal(ground.status, 200);
  assert.deepEqual((await ground.json()).feet, [Math.round(Elevation.groundAt(areas, room.walk[0])), room.top]);
  assert.equal((await get("/api/elevation-ground?map=" + encodeURIComponent(room.url) + "&points=" + pts, { "x-connection": players[0].id })).status, 403);
  // the monster of the fight on the ledge, and a hidden watcher the players must never be sent
  const monsters = (await json(await get("/api/catalog", { "x-connection": dm.id }))).monsters, monster = monsters.find(m => m.name === plan.monster);
  // the watcher wears another creature's picture: a token is known as its creature by its picture as well as its name
  const other = monsters.find(m => m.token && m.name !== plan.monster && !m.villain);
  assert.ok(monster && monster.token, plan.monster + " is in the DM's catalog");
  await ok(dm, { type: "add", name: plan.monster, kind: "monster", url: monster.token, map: room.url, ...room.ledge, hpMax: 30 });
  await ok(dm, { type: "add", name: "Unseen Watcher", kind: "monster", url: other.token, map: room.url, x: 0.5, y: 0.5, hidden: true, hpMax: 10 });
  await sync();
  const foe = () => dm.state().tokens.find(k => k.name === plan.monster && k.map === room.url);
  assert.equal(foe().ground, room.ledgeFt, "the DM is told the ground under the monster");
  // pushed off the ledge: a fall request for the DM alone, which the DM applies
  const below = offTheEdge(areas, room.ledge);
  assert.ok(below, "a floor below the ledge");
  const fell = await ok(dm, { type: "move", id: foe().id, ...below });
  assert.match(fell.message, /dropped \d+ ft \(the DM decides the fall\)/);
  const request2 = await until("the fall request", () => dm.messages.filter(m => m.type === "chat" && m.entry.fall).at(-1));
  const applied = await ok(dm, { type: "fallResolve", fallId: request2.entry.fall.id, apply: true });
  assert.match(applied.message, /falling damage and lands prone/);
  assert.equal((await act(players[1], { type: "fallResolve", fallId: request2.entry.fall.id, apply: true }))[0], 403);
  // flying: the DM lifts a hero and lands it
  assert.match((await ok(dm, { type: "tokenFly", id: tokenOf(dm, HEROES[1]).id, feet: 20 })).message, /flies at 20 ft/);
  await sync();
  assert.equal(tokenOf(players[2], HEROES[1]).fly, 20, "every screen that sees a flyer sees its height");
  assert.match((await ok(dm, { type: "tokenFly", id: tokenOf(dm, HEROES[1]).id, feet: null })).message, /on the ground/);
  lap("heights");

  // ---- the fight, with its "Won when" for the DM alone ----
  const dmCat = await json(await get("/api/catalog", { "x-connection": dm.id }));
  assert.ok(plan.victoryIn(dmCat), "the DM's catalog says what wins the fight");
  for (const p of players) { const pc = JSON.stringify(await json(await get("/api/catalog", { "x-connection": p.id }))); assert.ok(!pc.includes('"victory"') && !pc.includes('"areaEvents"'), p.name + "'s catalog"); }
  t0 = Date.now();
  await ok(dm, { type: "initRoll", map: room.url });
  await until("every screen has the fight", () => [dm, ...players].every(sc => ((sc.state().init || {})[room.url] || {}).order));
  latency.push(Date.now() - t0);
  await ok(dm, { type: "initNext", map: room.url });
  // Player Three drops out mid-fight; the fight goes on; they come back to the same turn
  const three = players[2];
  three.res.destroy();
  await ok(dm, { type: "initNext", map: room.url });
  await ok(dm, { type: "update", id: foe().id, hp: 12 });
  const back = await screen("player", "Player Three", "&code=" + game.game.joinCode + "&hero=" + HEROES[2]);
  back.own = HEROES[2];
  players[2] = back;
  await sync();
  // the same round and the same creature's turn; the order without what the players may not see (the hidden watcher)
  const fightOf = sc => { const f = sc.state().init[room.url], ids = f.order.map(e => e.id); return { round: f.round, now: ids[f.turn], ids }; };
  const mine = fightOf(back), theirs = fightOf(dm), hidden = new Set(dm.state().tokens.filter(k => k.hidden).map(k => k.id));
  assert.deepEqual([mine.round, mine.now], [theirs.round, theirs.now], "the player who came back is on the same turn");
  const inView = new Set(back.state().tokens.map(k => k.id)); // nor a creature the group cannot see
  assert.deepEqual(mine.ids, dm.state().init[room.url].order.filter(e => !hidden.has(e.tokenId || e.id) && (!e.tokenId || inView.has(e.tokenId))).map(e => e.id), "and has the order, the hidden creature left out");
  assert.ok(mine.ids.length < theirs.ids.length, "the hidden creature is in the DM's order only");
  // the monster falls: the goal resolves by itself, once
  await ok(dm, { type: "update", id: foe().id, hp: 0 });
  await until("the goal is done", () => players.every(p => said(p).includes("✅ Goal done: " + plan.goal.title + ".")));
  await ok(back, { type: "roll", expr: "1d20+3", label: "Test Hero C: Shortsword to hit" }); // the player who came back plays on
  await ok(dm, { type: "initEnd", map: room.url, removeDefeated: true });
  await sync();
  for (const p of players) assert.equal(said(p).filter(x => x === "✅ Goal done: " + plan.goal.title + ".").length, 1, p.name + ": the goal is done once");
  assert.ok(!dm.state().init[room.url] || !dm.state().init[room.url].order, "the fight ended");
  assert.deepEqual(back.state().party.goals.filter(g => g.title === plan.goal.title).map(g => g.done), [true]);
  lap("fight");

  // ---- the party ledger ----
  await ok(dm, { type: "partyLoot", op: "add", name: "Sealed Reliquary", qty: 1 }); // hidden until shown: never shown here
  await ok(dm, { type: "partyLoot", op: "add", name: "Silver Lantern", qty: 2 });
  await sync();
  const lantern = dm.state().party.items.find(x => x.name === "Silver Lantern");
  await ok(dm, { type: "partyLoot", op: "show", id: lantern.id });
  await ok(dm, { type: "partyCoins", op: "add", coins: { gp: 40 } });
  await ok(dm, { type: "partyCoins", op: "show" });
  await sync();
  assert.deepEqual(players[3].state().party.items.map(x => x.name), ["Silver Lantern"]);
  await ok(players[3], { type: "partyTake", id: lantern.id, sheetId: HEROES[3], qty: 1 });
  assert.equal((await act(players[3], { type: "partyTake", id: lantern.id, sheetId: HEROES[0], qty: 1 }))[0], 403, "not another player's hero");
  await ok(dm, { type: "partySplit", heroes: HEROES });
  await ok(dm, { type: "partyXp", heroes: HEROES, xp: 400, split: true });
  await ok(dm, { type: "sessionNote", op: "add", date: "2026-12-18", title: "The first night", text: "The party met." });
  await ok(dm, { type: "chat", text: "A word for the DM alone", dmOnly: true });
  await sync();
  assert.ok(dm.state().sheets.find(x => x.id === HEROES[3]).xp >= 100);
  lap("ledger");

  // ---- back up, play on, restore ----
  await new Promise(r => setTimeout(r, 300));
  const b = await post("/api/v1/game/backups", undefined, { "x-connection": dm.id });
  assert.equal(b.status, 201, await b.clone().text());
  const backup = await b.json();
  await ok(dm, { type: "partyLoot", op: "add", name: "After The Backup", qty: 1 });
  await sync();
  const restored = await post("/api/v1/game/backups/" + encodeURIComponent(backup.id) + "/restore", undefined, { "x-connection": dm.id });
  assert.equal(restored.status, 200, await restored.clone().text());
  await sync();
  assert.ok(!dm.state().party.items.some(x => x.name === "After The Backup"), "the restored game is the backup");
  assert.ok(dm.state().party.items.some(x => x.name === "Sealed Reliquary"));
  for (const p of players) assert.equal(p.state().sheets.filter(x => HEROES.includes(x.id)).length, 4, p.name + " has the restored heroes");
  assert.equal((await post("/api/v1/game/backups", undefined, { "x-connection": players[0].id })).status, 403);
  lap("backup");

  // ---- export the campaign and import it back, through the library API ----
  const z = await get("/api/library/export?ref=" + encodeURIComponent(ref), BIG);
  assert.equal(z.status, 200, await z.clone().text());
  const zip = Buffer.from(await z.arrayBuffer());
  const top = ref.split("/")[1];
  const events = Package.readZip(zip).find(e => e.name === top + "/content/area-events.json");
  assert.ok(events && events.data.toString("utf8").includes(plan.goal.title), "the goal is in the export");
  const check = await upload(s.base + "/api/library/import?step=check", zip);
  assert.equal(check.status, 200, await check.clone().text());
  const imp = await upload(s.base + "/api/library/import", zip);
  assert.equal(imp.status, 201, await imp.clone().text());
  const again = (await imp.json()).campaign.ref;
  const valid = await json(await get("/api/library/validate?ref=" + encodeURIComponent(again)));
  assert.deepEqual(valid.errors, [], JSON.stringify(valid.errors));
  assert.ok((await json(await get("/api/library/campaigns"))).some(c => c.ref === again));
  // the shipped pack itself, as it is mounted (the Halloween pack has no campaign.json of its own): its export is one the import takes
  const shipped = Buffer.from(await (await get("/api/library/export?ref=mounted/" + plan.pack, BIG)).arrayBuffer());
  const shippedCheck = await upload(s.base + "/api/library/import?step=check", shipped);
  assert.equal(shippedCheck.status, 200, await shippedCheck.clone().text());
  lap("export and import");

  // ---- nothing of the DM's reached a player, in any message ----
  await sync();
  assert.ok(dm.raw.includes('"victory":') && dm.raw.includes('"fall":') && dm.raw.includes("Unseen Watcher") && dm.raw.includes("A word for the DM alone"), "the checks below look for what the DM was sent");
  const secrets = ["Unseen Watcher", "Sealed Reliquary", "A word for the DM alone", game.dmKey, authoring.dmKey, ...plan.secrets];
  for (const p of [...players, three]) {
    const found = p.messages.flatMap(m => leaksIn(m, secrets, p.own).map(x => m.type + ": " + x));
    assert.deepEqual([...new Set(found)], [], p.name + " was sent DM-only data");
  }
  assert.doesNotMatch(s.output, /Error|could not|failed/i, s.output);
  return { timing, latency };

  function screen(role, name, query) {
    return s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + query, (res, done) => {
      const sc = { messages: [], name, raw: "", res }; let rest = ""; res.setEncoding("utf8");
      res.on("data", chunk => {
        sc.raw += chunk; rest += chunk;
        for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
          const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue;
          sc.messages.push(m); if (m.type === "hello") { sc.hello = m; sc.id = m.you.connection; done(sc); }
        }
      });
      sc.state = () => sc.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
      sc.said = text => sc.raw.includes(words(text));
    });
  }
}

const url = (folder, name, ext) => "/content/" + encodeURI(folder + "/images/" + name + " map." + ext);
const sq = (cols, col, row) => ({ x: (col - .5) / cols, y: (row - .5) / cols });

test("Halloween Haunted Mansion end to end: library, Creator, game, cards, heights, a fight, the ledger, a backup, export and import; no DM data to a player", { timeout: LONG }, async t => {
  const room = { name: "09 Haunted Doll House", url: url("Lairs", "09 Haunted Doll House", "jpg"), walk: [{ x: .36, y: .32 }, { x: .32, y: .31 }, { x: .24, y: .27 }, { x: .15, y: .25 }], top: 10,
    ledge: { x: .15, y: .25 }, ledgeFt: 10 };
  const ext = fs.readdirSync(path.join(CAMPAIGNS, "halloween-haunted-mansion", "Lairs", "images")).find(f => f.startsWith("09 Haunted Doll House map.")).split(".").pop();
  room.url = url("Lairs", "09 Haunted Doll House", ext);
  const startExt = fs.readdirSync(path.join(CAMPAIGNS, "halloween-haunted-mansion", "Lairs", "images")).find(f => f.startsWith("00 Start map.")).split(".").pop();
  const r = await scenario(t, { pack: "halloween-haunted-mansion", copyTitle: "Mansion for the table", startName: "00 Start", startUrl: url("Lairs", "00 Start", startExt),
    goal: { title: "Silence the doll", tell: "Something small laughs upstairs." }, monster: "Haunted Doll", room,
    victoryIn: cat => cat.monsters.some(m => m.name === "Haunted Doll" && m.victory), secrets: [] });
  t.diagnostic(JSON.stringify(r));
});

test("Winter Wonderland end to end: library, Creator, game, cards, heights, a fight, the ledger, a backup, export and import; no DM data to a player", { timeout: LONG }, async t => {
  const S = "00 Sanctum of the First Star", cols = 28, startUrl = url("Lairs", S, "webp");
  const room = { name: S, url: startUrl, walk: [sq(cols, 11, 6), sq(cols, 11, 3)], top: 10, ledge: sq(cols, 14, 3), ledgeFt: 10 };
  const r = await scenario(t, { pack: "winter-wonderland", copyTitle: "Winter for the table", startName: S, startUrl,
    goal: { title: "Hold the sanctum", tell: "The star must not go dark." }, monster: "Hollow Spirit", room,
    victoryIn: cat => JSON.stringify(cat.areaEvents || {}).includes('"victory"'), secrets: ["The Forsaken Claus"] });
  t.diagnostic(JSON.stringify(r));
});
