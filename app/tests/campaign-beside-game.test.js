// Run from repository root: node --test app/tests/campaign-beside-game.test.js
// A campaign made beside a game (docs/campaign-creator.md, Beside a game): a Create session that is made and worked on while it is not
// the open game. The open game stays open, its screens are told nothing and its save is not written; who may is checked; and without
// BUILDERS=1 everything is as it was.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { apiFixture, until } = require("./api-test-kit.js");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const json = { "Content-Type": "application/json" };
const read = async r => [r.status, await r.json().catch(() => null)];
const ask = (f, headers = {}) => ({
  get: p => f.get(p, headers).then(read),
  post: (p, body, more = {}) => f.post(p, body, { ...json, ...headers, ...more }).then(read),
});
// a draft campaign in the library and a Create session of it that is not opened
async function beside(f, title = "Frost Keep") {
  const a = ask(f), [made, c] = await a.post("/api/library/campaigns", { title });
  assert.equal(made, 201, JSON.stringify(c));
  const [status, out] = await a.post("/api/games", { campaign: c.ref, mode: "authoring", name: "Create session", open: false });
  assert.equal(status, 201, JSON.stringify(out));
  return { ref: c.ref, id: out.game.id, key: out.dmKey, out, with: ask(f, { "x-game-key": out.dmKey }) };
}
const goblin = { role: "monster", name: "Snow Goblin", type: "small humanoid", ac: 13, hp: 9, attackBonus: 4, attacks: [{ name: "Icicle", kind: "melee", damage: "1d6+2", damageType: "cold" }], powers: [] };

test("a campaign is made, filled and saved to the library while a game is played: the game stays open, its screens hear nothing, its save is not written", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } });
  const dm = await f.screen("dm", "Test DM"), player = await f.screen("player", "Ali");
  await f.action({ type: "chat", text: "Before." });
  const open = (await ask(f).get("/api/games"))[1].running;
  const quiet = async () => { await new Promise(r => setTimeout(r, 150)); return [dm.messages.length, player.messages.length]; };
  await until("the open game is saved", () => fs.existsSync(f.stateFile) && fs.readFileSync(f.stateFile, "utf8").includes("Before."));
  const heard = await quiet(), saved = fs.readFileSync(f.stateFile, "utf8");

  const s = await beside(f);
  assert.equal(s.out.open, false);
  assert.equal(s.out.game.mode, "authoring");
  assert.equal((await ask(f).get("/api/games"))[1].running, open, "the game that was open is still the open one");

  const q = "?session=" + s.id;
  let [status, out] = await s.with.get("/api/creator" + q);
  assert.equal(status, 200, JSON.stringify(out));
  assert.equal(out.away, true); assert.equal(out.campaign.title, "Frost Keep"); assert.deepEqual(out.maps, []);
  [status, out] = await s.with.post("/api/creator/settings" + q, { title: "Frost Keep", description: "A cold place." });
  assert.equal(status, 200, JSON.stringify(out)); assert.equal(out.campaign.description, "A cold place.");
  [status, out] = await s.with.post("/api/creator/creature" + q, goblin);
  assert.equal(status, 200, JSON.stringify(out));
  [status, out] = await s.with.post("/api/creator/goal" + q, { chapter: "Main story", title: "Find the key", required: true, tell: "A key is missing." });
  assert.equal(status, 200, JSON.stringify(out));
  [status, out] = await s.with.post("/api/creator/handout" + q, { name: "Old letter", text: "Come at once." });
  assert.equal(status, 200, JSON.stringify(out));
  const pic = await fetch(f.base + "/api/creator/picture" + q + "&kind=monster&name=Snow%20Goblin", { method: "POST", headers: { "Content-Type": "image/png", "x-game-key": s.key }, body: png });
  assert.equal(pic.status, 200, await pic.text());
  [status, out] = await s.with.get("/api/creator" + q);
  assert.deepEqual(out.creatures.map(c => c.name), ["Snow Goblin"]); assert.equal(out.goals.length, 1); assert.ok(out.creatures[0].token, "the picture is the goblin's");
  const file = await f.get("/api/creator/file" + q + "&at=" + encodeURIComponent(out.creatures[0].token), { "x-game-key": s.key });
  assert.equal(file.status, 200); assert.deepEqual(Buffer.from(await file.arrayBuffer()), png);
  assert.equal((await f.get("/api/creator/file" + q + "&at=" + encodeURIComponent("/content/../game.json"), { "x-game-key": s.key })).status, 404, "nothing outside the campaign's folder");
  [status, out] = await s.with.get("/api/creator/validate" + q);
  assert.equal(status, 200); assert.equal(out.summary.monsters, 1);

  // what needs the map on the screen says so
  for (const p of ["/api/creator/materials", "/api/creator/library"]) { [status, out] = await s.with.get(p + q); assert.equal(status, 409); assert.equal(out.error.code, "NEEDS_TABLE"); }

  [status, out] = await s.with.post("/api/games/" + s.id + "/save-to-library");
  assert.equal(status, 200, JSON.stringify(out)); assert.equal(out.templateVersion, 1); assert.equal(out.campaign.status, "published");
  const [, camps] = await ask(f).get("/api/library/campaigns");
  assert.equal(camps.find(c => c.ref === s.ref).status, "published");
  const lib = path.join(f.data, "campaigns", "custom", s.ref.split("/").pop());
  assert.ok(fs.existsSync(path.join(lib, "Monsters", "Snow Goblin.md")), "the goblin is in the library's campaign");
  // a second save goes on from the first
  [status, out] = await s.with.post("/api/creator/handout" + q, { name: "Second letter", text: "Too late." });
  assert.equal(status, 200);
  [status, out] = await s.with.post("/api/games/" + s.id + "/save-to-library");
  assert.equal(status, 200, JSON.stringify(out)); assert.equal(out.templateVersion, 2);

  assert.deepEqual(await quiet(), heard, "no screen of the open game was told anything");
  assert.equal(fs.readFileSync(f.stateFile, "utf8"), saved, "the open game's save is the same, byte for byte");
  assert.equal((await ask(f).get("/api/games"))[1].running, open);
  await f.action({ type: "chat", text: "After." });
  await until("the open game goes on", () => dm.messages.length > heard[0] && player.messages.length > heard[1]);
});

test("the campaign made beside a game starts a game like any other, with what its campaign brought", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), a = ask(f);
  const s = await beside(f, "Key Hall"), q = "?session=" + s.id;
  // what a campaign starts a game with stays as it is when the session was never at the table
  const dir = path.join(f.data, "games", s.id, "campaign");
  fs.mkdirSync(path.join(dir, "Lairs", "images"), { recursive: true }); fs.writeFileSync(path.join(dir, "Lairs", "images", "Hall map.png"), png);
  const start = { version: 1, sheets: [], tokens: [{ name: "Guard", kind: "npc", url: "/content/NPCs/images/Guard token.png", map: "/content/Lairs/images/Hall%20map.png", x: 0.5, y: 0.5, size: 1, hidden: false }], pins: [{ map: "/content/Lairs/images/Hall%20map.png", x: 0.2, y: 0.2, shown: true, title: "Door", note: "" }] };
  fs.mkdirSync(path.join(dir, "content"), { recursive: true }); fs.writeFileSync(path.join(dir, "content", "game-start.json"), JSON.stringify(start, null, 2) + "\n");
  let [status, out] = await s.with.get("/api/creator" + q);
  assert.deepEqual(out.maps.map(m => m.name), ["Hall"]);
  [status, out] = await s.with.post("/api/games/" + s.id + "/save-to-library");
  assert.equal(status, 200, JSON.stringify(out)); assert.equal(out.tokens, 1);
  const lib = path.join(f.data, "campaigns", "custom", s.ref.split("/").pop());
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(lib, "content", "game-start.json"), "utf8")), start, "tokens and pins come back unchanged");
  [status, out] = await a.post("/api/games", { campaign: s.ref, name: "First run" }, f.dmHeaders());
  assert.equal(status, 201, JSON.stringify(out));
  assert.equal((await a.get("/api/games"))[1].running, out.game.id);
});

test("who may: not a player's screen, not without the session's key, not a game that is played, not an unknown session", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), a = ask(f);
  const player = await f.screen("player", "Ali");
  const s = await beside(f), q = "?session=" + s.id;
  let [status, out] = await a.get("/api/creator" + q);
  assert.equal(status, 403); assert.equal(out.error.code, "DM_KEY_REQUIRED");
  [status, out] = await ask(f, { "x-game-key": "wrong" }).post("/api/creator/settings" + q, { title: "Mine now" });
  assert.equal(status, 403);
  [status, out] = await ask(f, { "x-game-key": s.key, "x-connection": player.id }).get("/api/creator" + q);
  assert.equal(status, 403); assert.equal(out.error.code, "DM_REQUIRED");
  [status, out] = await ask(f, { "x-connection": player.id }).post("/api/games", { campaign: s.ref, mode: "authoring", open: false });
  assert.equal(status, 403); assert.equal(out.error.code, "DM_REQUIRED");
  [status, out] = await s.with.get("/api/creator?session=g-0000000000");
  assert.equal(status, 404);
  [status, out] = await s.with.get("/api/creator?session=../main");
  assert.equal(status, 404);
  [status, out] = await a.post("/api/games", { campaign: s.ref, mode: "play", open: false });
  assert.equal(status, 400);
  [status, out] = await a.post("/api/games/" + s.id + "/save-to-library");
  assert.equal(status, 403, "saving needs the session's key");
  [status, out] = await s.with.get("/api/creator" + q);
  assert.equal(status, 200); assert.equal(out.campaign.title, "Frost Keep", "nothing was changed by the refused requests");
});

test("with a DM passphrase the dashboard's rule holds beside a game too", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1", DM_PASSPHRASE: "open sesame" } });
  let [status, out] = await ask(f).post("/api/library/campaigns", { title: "Locked" });
  assert.equal(status, 403);
  const dm = ask(f, { "x-dm-key": "open sesame" });
  [status, out] = await dm.post("/api/library/campaigns", { title: "Locked" }); assert.equal(status, 201, JSON.stringify(out));
  const ref = out.ref;
  [status, out] = await ask(f).post("/api/games", { campaign: ref, mode: "authoring", open: false }); assert.equal(status, 403);
  [status, out] = await dm.post("/api/games", { campaign: ref, mode: "authoring", open: false }); assert.equal(status, 201, JSON.stringify(out));
  const q = "?session=" + out.game.id;
  [status] = await ask(f).get("/api/creator" + q); assert.equal(status, 403);
  [status, out] = await dm.get("/api/creator" + q); assert.equal(status, 200, JSON.stringify(out));
});

test("without BUILDERS=1 nothing is new: no session beside a game, the Creator's routes only for the open game, saving only when it is open", async t => {
  const f = await apiFixture(t), a = ask(f);
  const [, c] = await a.post("/api/library/campaigns", { title: "Old Way" });
  let [status, out] = await a.post("/api/games", { campaign: c.ref, mode: "authoring", open: false });
  assert.equal(status, 404); assert.equal(out.error.code, "BUILDERS_OFF");
  assert.equal((await a.get("/api/games/running"))[1].campaignPage, undefined);
  // a session made the old way, and left for another game
  [status, out] = await a.post("/api/games", { campaign: c.ref, mode: "authoring" }, f.dmHeaders()); assert.equal(status, 201, JSON.stringify(out));
  const id = out.game.id, key = { "x-game-key": out.dmKey };
  [status, out] = await a.post("/api/games/main/resume", undefined, key); assert.equal(status, 200, JSON.stringify(out));
  [status, out] = await ask(f, key).get("/api/creator?session=" + id); assert.equal(status, 404); assert.equal(out.error.code, "BUILDERS_OFF");
  [status, out] = await ask(f, key).post("/api/games/" + id + "/save-to-library"); assert.equal(status, 409); assert.equal(out.error.code, "NOT_RUNNING");
});

test("a session that was at the table is saved from its saved game when it is not open; the open game's own session keeps today's path", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), a = ask(f);
  const [, c] = await a.post("/api/library/campaigns", { title: "Table First" });
  let [status, out] = await a.post("/api/games", { campaign: c.ref, mode: "authoring" }, f.dmHeaders()); assert.equal(status, 201, JSON.stringify(out));
  const id = out.game.id, key = { "x-game-key": out.dmKey }, s = ask(f, key);
  // named while it is the open game: as without the name
  [status, out] = await s.get("/api/creator?session=" + id); assert.equal(status, 200, JSON.stringify(out)); assert.equal(out.away, undefined);
  [status, out] = await s.post("/api/creator/creature?session=" + id, goblin); assert.equal(status, 200, JSON.stringify(out));
  [status, out] = await a.post("/api/games/main/resume", undefined, key); assert.equal(status, 200, JSON.stringify(out));
  [status, out] = await s.get("/api/creator?session=" + id); assert.equal(status, 200); assert.equal(out.away, true); assert.deepEqual(out.creatures.map(x => x.name), ["Snow Goblin"]);
  [status, out] = await s.post("/api/games/" + id + "/save-to-library"); assert.equal(status, 200, JSON.stringify(out)); assert.equal(out.templateVersion, 1);
  assert.equal((await a.get("/api/games"))[1].running, "main");
});

test("one code for everybody: the DM's own browser deletes a campaign and its session beside the game it runs; another browser is told who the DM is", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1", ONE_CODE: "1" } });
  const call = async (p, body, device, key) => { const r = await f.post(p, body, { ...json, "x-device": device, ...(key ? { "x-game-key": key } : {}) }); return [r.status, await r.json().catch(() => null)]; };
  // the DM of the open game, in browser-a
  const games = await (await f.get("/api/games", { "x-device": "browser-a" })).json(), open = games.games.find(g => g.id === games.running);
  const seat = await f.screen("dm", "Dad", "&device=browser-a" + (open.joinCode ? "&gamekey=" + open.joinCode : ""));
  assert.ok(seat.messages.some(m => m.type === "hello"), "the DM is in the game");
  const [, c] = await call("/api/library/campaigns", { title: "Frost Keep" }, "browser-a");
  let [status, out] = await call("/api/games", { campaign: c.ref, mode: "authoring", name: "Create session", open: false }, "browser-a"); assert.equal(status, 201, JSON.stringify(out));
  const id = out.game.id, key = out.dmKey || open.joinCode;
  // another browser changes nothing while the DM sits there
  [status, out] = await call("/api/library/campaigns/delete", { ref: c.ref }, "browser-b"); assert.deepEqual([status, out.error.code], [409, "DM_SEATED"]);
  [status, out] = await call("/api/games/" + id + "/delete", {}, "browser-b", key); assert.deepEqual([status, out.error.code], [409, "DM_SEATED"]);
  // the DM's own browser: the session, then the campaign, and the game goes on
  [status, out] = await call("/api/games/" + id + "/delete", {}, "browser-a", key); assert.equal(status, 200, JSON.stringify(out));
  [status, out] = await call("/api/library/campaigns/delete", { ref: c.ref }, "browser-a"); assert.equal(status, 200, JSON.stringify(out));
  assert.equal((await (await f.get("/api/games", { "x-device": "browser-a" })).json()).running, games.running);
  // the campaign page says which browser it is, as the dashboard does
  const host = fs.readFileSync(path.join(__dirname, "..", "client", "campaign-host.js"), "utf8");
  assert.match(host, /h\["x-device"\] = device\(\)/); assert.match(host, /localStorage\.getItem\("dvtt-device"\)/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "..", "client", "campaign.html"), "utf8"), /placing monsters on them are done at the table/);
});
