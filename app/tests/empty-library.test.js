// Run from repository root: node --test app/tests/empty-library.test.js
// The host chooses which campaigns to mount (docs/dm-dashboard.md, Choosing the campaigns): any of the shipped ones, or none.
// An empty library starts, is healthy and says how to add a campaign; every choice lists exactly what is mounted and leaves the
// DM's own campaigns alone; a game started from a campaign no longer mounted plays on from its pinned copy; a changed pack is
// for new games only; and a player changes nothing in the library.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { server, fetchTimed: fetch } = require("./server-test-kit.js");
const { until } = require("./api-test-kit.js");
const Package = require("../engine/campaign-package.js");
const Dashboard = require("../client/dashboard.js");

const ROOT = path.join(__dirname, "..", ".."), STARTER = path.join(ROOT, "VTT Engine", "Starter Campaign");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const J = { "content-type": "application/json" };
// the campaigns docker-compose.yml mounts: [folder in the repository, folder under /packs]
const MOUNTS = [...fs.readFileSync(path.join(ROOT, "docker-compose.yml"), "utf8").matchAll(/^\s*- \.\/(.+):\/packs\/([a-z0-9-]+):ro\s*$/gm)].map(m => [m[1], m[2]]);

function put(file, bytes) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes); }
// a published campaign of the DM's own, as it lies in the data volume
function own(data, id = "my-own-tale", title = "My Own Tale") {
  const dir = path.join(data, "campaigns", "custom", id);
  put(path.join(dir, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id, title, schemaVersion: 1, templateVersion: 3, status: "published", features: { splitParty: true } }));
  put(path.join(dir, "00 Campaign Home.md"), "# " + title + "\n");
  put(path.join(dir, "Lairs", "images", "00 Start map.png"), png);
  return dir;
}
const tree = dir => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => { const f = path.join(e.parentPath, e.name); return [path.relative(dir, f), fs.readFileSync(f).toString("base64")]; }));
// a server whose packs folder is there but empty, on a new data folder and with no CONTENT_DIR folder; setup lays files first
async function table(t, { env = {}, setup } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-empty-")), data = path.join(root, "data"), packs = path.join(root, "packs"), content = path.join(root, "no-content");
  fs.mkdirSync(data); fs.mkdirSync(packs);
  const f = { root, data, packs, content };
  if (setup) setup(f);
  const s = f.s = server(t, { root, data, content, env: { CONTENT_PACKS_DIR: packs, ...env } });
  await s.start();
  f.raw = (p, body, h = {}) => fetch(s.base + p, body === undefined ? { headers: h } : { method: "POST", headers: Buffer.isBuffer(body) ? h : { ...J, ...h }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) });
  f.ask = async (p, body, h) => { const r = await f.raw(p, body, h), text = await r.text(); let out = text; try { out = JSON.parse(text); } catch {} return [r.status, out]; };
  f.ok = async (p, body, h) => { const [status, out] = await f.ask(p, body, h); assert.ok(status < 300, p + ": " + status + " " + JSON.stringify(out)); return out; };
  f.refs = async () => (await f.ok("/api/library/campaigns")).map(c => c.ref);
  f.restart = async () => { await s.stop(); await s.start(); };
  f.screen = query => s.connect(s.base + "/api/events?" + query, (res, done) => {
    let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => { rest += chunk; for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) { const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue; const m = JSON.parse(line.slice(6)); if (m.type === "hello") done({ ...m, id: m.you.connection, key: m.you.contentKey }); } });
  });
  f.dm = game => f.screen("role=dm&name=Table%20DM&gamekey=" + encodeURIComponent(game.dmKey));
  f.act = async (dm, a) => assert.equal((await f.raw("/api/action", a, { "x-connection": dm.id })).status, 204, a.type);
  return f;
}
const mount = (f, name = "starter-campaign") => { fs.cpSync(STARTER, path.join(f.packs, name), { recursive: true }); return path.join(f.packs, name); };
const code = ([status, out]) => [status, out.error && out.error.code];

test("no campaign at all: the server starts healthy, lists no campaign and no game, and a campaign can be made or imported and played", async t => {
  const f = await table(t);
  const health = await f.ok("/api/health");
  assert.equal(health.ok, true);
  assert.deepEqual(await f.refs(), []);
  assert.deepEqual((await f.ok("/api/games")).games, []);
  assert.equal((await f.raw("/")).status, 200);
  assert.deepEqual(code(await f.ask("/api/games", { campaign: "mounted/diabolic-vtt" })), [404, "NO_CAMPAIGN"]);
  // imported from a ZIP, then started
  const zip = path.join(f.root, "starter.zip"); Package.exportZip(STARTER, zip, { top: "starter-campaign" });
  assert.equal((await f.ok("/api/library/import", fs.readFileSync(zip), { "content-type": "application/zip" })).campaign.ref, "custom/starter-campaign");
  const game = await f.ok("/api/games", { campaign: "custom/starter-campaign", name: "First night" });
  assert.deepEqual((await f.dm(game)).catalog.maps.map(m => m.name), ["Cottage"]);
  // made with Create
  assert.equal((await f.ok("/api/library/campaigns", { title: "Crypt of Tests" })).ref, "custom/crypt-of-tests");
  assert.equal((await f.ok("/api/games", { campaign: "custom/crypt-of-tests", mode: "authoring" }, { "x-game-key": game.dmKey })).game.mode, "authoring");
});

test("the dashboard with nothing to start shows how to import or make a campaign, and the way back to a saved game when there is one", () => {
  const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8"), html = read("index.html"), page = read("dashboard.js");
  assert.deepEqual(Dashboard.startGroups([]), []);
  assert.deepEqual(Dashboard.startGroups([{ ref: "custom/draft", title: "Draft", status: "draft" }]), [], "a draft cannot be started yet");
  const none = html.slice(html.indexOf('id="dashNone"'), html.indexOf('id="dashNew"'));
  for (const id of ["dashNoneImport", "dashNoneCreate", "dashNoneResume"]) { assert.ok(none.includes(`id="${id}"`), id); assert.ok(page.includes(`$("#${id}").onclick`), id); }
  assert.match(page, /\$\("#dashNone"\)\.hidden = !none; \$\("#dashNew"\)\.hidden = none;/);
  assert.match(page, /\$\("#dashNoneResume"\)\.hidden = !saved\.length;/);
});

test("a folder that is empty (a container makes one for a campaign that is not there) or no packs folder at all is no campaign", async t => {
  const f = await table(t, { setup: f => { fs.mkdirSync(path.join(f.packs, "winter-wonderland")); mount(f); } });
  assert.deepEqual(await f.refs(), ["mounted/starter-campaign"]);
  await f.s.stop();
  fs.rmSync(f.packs, { recursive: true });
  await f.s.start();
  assert.equal((await f.ok("/api/health")).ok, true);
  assert.deepEqual(await f.refs(), []);
});

test("every choice of the campaigns the Compose file mounts lists exactly those, and the DM's own campaign stays as it is", { timeout: 170000 }, async t => {
  assert.deepEqual(MOUNTS.map(m => m[1]), ["halloween-haunted-mansion", "winter-wonderland", "starter-campaign"]);
  let mine, before;
  const f = await table(t, { setup: f => { mine = own(f.data); before = tree(mine); } });
  for (let choice = 0; choice < 2 ** MOUNTS.length; choice++) {
    await f.s.stop();
    fs.rmSync(f.packs, { recursive: true }); fs.mkdirSync(f.packs);
    const chosen = MOUNTS.filter((_, i) => choice & (1 << i));
    for (const [from, name] of chosen) { // the pack's own campaign.json when it has one, and a picture in place of its many
      const manifest = path.join(ROOT, from, "campaign.json");
      assert.ok(fs.existsSync(path.join(ROOT, from)), from);
      if (fs.existsSync(manifest)) put(path.join(f.packs, name, "campaign.json"), fs.readFileSync(manifest));
      put(path.join(f.packs, name, "Lairs", "images", "00 Start map.png"), png);
    }
    await f.s.start();
    assert.equal((await f.ok("/api/health")).ok, true);
    assert.deepEqual((await f.refs()).sort(), [...chosen.map(m => "mounted/" + m[1]), "custom/my-own-tale"].sort(), "choice " + choice);
    assert.deepEqual((await f.ok("/api/games")).games, []);
  }
  assert.deepEqual(tree(mine), before);
});

test("a game whose campaign is no longer mounted is listed and resumes whole: rooms, art, notes, monster profiles and its hero", async t => {
  let pack;
  const f = await table(t, { setup: f => { pack = mount(f); own(f.data); } });
  const game = await f.ok("/api/games", { campaign: "mounted/starter-campaign", name: "Cottage night" });
  const dm = await f.dm(game), id = game.game.id, dir = path.join(f.data, "games", id);
  await f.act(dm, { type: "sheet", sheet: { id: "hero-aa1", name: "Test Hero", owner: "Player One", cls: "Fighter", level: 2, hp: 9, hpMax: 12, ac: 15 } });
  await until("the hero is saved", () => fs.readFileSync(path.join(dir, "state.json"), "utf8").includes("Test Hero"));
  await f.s.stop();
  fs.rmSync(pack, { recursive: true });
  await f.s.start();

  const whole = async when => {
    assert.deepEqual(await f.refs(), ["custom/my-own-tale"], when);
    const listed = (await f.ok("/api/games")).games.find(g => g.id === id);
    assert.deepEqual([listed.name, listed.campaign.title], ["Cottage night", "Starter Campaign"], when);
    const now = await f.dm(game);
    assert.deepEqual(now.catalog, dm.catalog, "the same rooms, creatures, notes and pictures " + when);
    assert.deepEqual(now.state.sheets.map(s => [s.name, s.hp]), [["Test Hero", 9]], when);
    assert.deepEqual(now.state.tokens.map(k => [k.name, k.map, k.x]), dm.state.tokens.map(k => [k.name, k.map, k.x]), when);
    const goblin = now.catalog.monsters.find(m => m.name === "Goblin Scout");
    assert.ok(goblin.pack && goblin.profile.startsWith("/content/content/monster-profiles/"), "the campaign's own monster profile");
    const urls = [...now.catalog.maps.flatMap(m => [m.url, m.note]), goblin.token, goblin.profile, ...now.catalog.notes.map(n => n.url)].filter(Boolean);
    assert.ok(urls.length >= 6);
    for (const url of urls) {
      const r = await f.raw(url + "?ck=" + encodeURIComponent(now.key));
      assert.equal(r.status, 200, url + " " + when);
      assert.ok(Buffer.from(await r.arrayBuffer()).equals(fs.readFileSync(path.join(STARTER, ...decodeURI(url.slice(9)).split("/")))), url);
    }
  };
  await whole("after the restart");
  // left for another game and resumed
  const other = await f.ok("/api/games", { campaign: "custom/my-own-tale" }, { "x-game-key": game.dmKey });
  await f.ok("/api/games/" + id + "/resume", {}, { "x-game-key": game.dmKey + "," + other.dmKey });
  await whole("after Resume");
  // a copy of it stands on its own too
  const copy = await f.ok("/api/games/" + id + "/duplicate", {}, { "x-game-key": game.dmKey });
  await f.ok("/api/games/" + copy.game.id + "/resume", {}, { "x-game-key": game.dmKey + "," + copy.dmKey });
  assert.deepEqual((await f.dm(copy)).catalog.maps, dm.catalog.maps);
});

test("the server's first game keeps its place in the list when its campaign is taken away", async t => {
  const f = await table(t, { setup: f => { fs.cpSync(STARTER, f.content, { recursive: true }); own(f.data);
    for (const n of ["Lairs/images/00 Start map.jpg", "content/map-configs/00-start.json"]) put(path.join(f.content, n), fs.readFileSync(path.join(ROOT, "campaigns", "halloween-haunted-mansion", n))); } }); // a room with lights
  const dm = await f.screen("role=dm&name=Table%20DM"), saved = () => JSON.parse(fs.readFileSync(path.join(f.data, "state.json"), "utf8"));
  await f.act(dm, { type: "sheet", sheet: { id: "hero-aa1", name: "First Hero", owner: "Player One", cls: "Fighter", level: 2, hp: 9, hpMax: 12, ac: 15 } });
  await f.act(dm, { type: "add", name: "First Hero", kind: "hero", map: dm.catalog.maps[0].url, x: 0.4, y: 0.6, sheetId: "hero-aa1", url: "" });
  const hall = dm.catalog.maps.find(m => m.name === "00 Start").url;
  assert.equal((await f.raw("/api/room-light-state", { map: hall, mode: "allOut" }, { "x-connection": dm.id })).status, 200);
  await until("the game is saved", () => { try { return saved().tokens.some(k => k.name === "First Hero") && saved().roomLightState[hall]; } catch { return false; } });
  await f.s.stop();
  const before = saved(), away = path.join(f.root, "put-away");
  fs.renameSync(f.content, away);
  await f.s.start();
  assert.deepEqual((await f.ok("/api/games")).games.map(g => g.id), ["main"]);
  const other = await f.ok("/api/games", { campaign: "custom/my-own-tale" });
  assert.ok((await f.ok("/api/games")).games.some(g => g.id === "main"), "still listed beside another game");
  await f.ok("/api/games/main/resume", {}, { "x-game-key": other.dmKey });
  // mounted again, it is as it was
  await f.s.stop();
  fs.renameSync(away, f.content);
  await f.s.start();
  const back = await f.screen("role=dm&name=Table%20DM");
  assert.deepEqual(back.state.sheets.map(s => [s.name, s.hp, s.room]), before.sheets.map(s => [s.name, s.hp, s.room]));
  assert.deepEqual(back.state.tokens.map(k => [k.name, k.map, k.x, k.y]), before.tokens.map(k => [k.name, k.map, k.x, k.y]));
  assert.deepEqual(back.catalog.maps, dm.catalog.maps);
  const after = saved();
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) assert.deepEqual(after[k], before[k], k);
});

test("a changed mounted campaign is for new games: the game already started keeps every file, a new one has the change", async t => {
  let pack;
  const f = await table(t, { setup: f => { pack = mount(f); } });
  const old = await f.ok("/api/games", { campaign: "mounted/starter-campaign", name: "Old" });
  const first = await f.dm(old), pinned = path.join(f.data, "games", old.game.id, "campaign"), before = tree(pinned);
  put(path.join(pack, "Lairs", "images", "Cellar map.png"), png);
  fs.appendFileSync(path.join(pack, "Lairs", "Cottage.md"), "\nThe roof has fallen in.\n");
  const profile = path.join(pack, "content", "monster-profiles", "Goblin Scout.json"), changed = JSON.parse(fs.readFileSync(profile, "utf8"));
  changed.type = "Large humanoid"; fs.writeFileSync(profile, JSON.stringify(changed));
  await f.restart();
  const kept = await f.dm(old);
  assert.deepEqual(kept.catalog, first.catalog);
  assert.deepEqual(tree(pinned), before);
  const now = await f.ok("/api/games", { campaign: "mounted/starter-campaign", name: "New" }, { "x-game-key": old.dmKey }), next = await f.dm(now);
  assert.deepEqual(next.catalog.maps.map(m => m.name).sort(), ["Cellar", "Cottage"]);
  assert.equal(next.catalog.monsters.find(m => m.name === "Goblin Scout").size, 2);
  const note = await f.raw(next.catalog.maps.find(m => m.name === "Cottage").note + "?ck=" + encodeURIComponent(next.key));
  assert.match(await note.text(), /The roof has fallen in/);
  assert.notEqual(now.game.campaign.fingerprint, old.game.campaign.fingerprint);
});

test("a game with no DM: a player's screen cannot import, rename, duplicate, delete or edit a campaign", async t => {
  let mine;
  const f = await table(t, { setup: f => { mine = own(f.data); } });
  const game = await f.ok("/api/games", { campaign: "custom/my-own-tale", by: "player" }), before = tree(path.join(f.data, "campaigns"));
  const player = await f.screen("role=player&name=Player%20One&code=" + game.game.joinCode), from = { "x-connection": player.id };
  const zip = path.join(f.root, "starter.zip"); Package.exportZip(STARTER, zip, { top: "starter-campaign" });
  for (const step of ["", "?step=check"]) assert.deepEqual(code(await f.ask("/api/library/import" + step, fs.readFileSync(zip), { ...from, "content-type": "application/zip" })), [403, "DM_REQUIRED"], "import" + step);
  for (const what of ["rename", "duplicate", "delete"]) {
    const at = "/api/library/campaigns/" + what, body = { ref: "custom/my-own-tale", title: "Mine now" };
    assert.deepEqual(code(await f.ask(at, body, from)), [403, "DM_REQUIRED"], what);
    assert.deepEqual(code(await f.ask(at, body)), [403, "DM_KEY_REQUIRED"], what + " with no screen and no key");
  }
  assert.deepEqual(code(await f.ask("/api/games", { campaign: "custom/my-own-tale", mode: "authoring" }, from)), [409, "GAME_IN_PROGRESS"], "edit");
  assert.deepEqual(code(await f.ask("/api/creator/settings", { title: "Mine now" }, from)), [403, "DM_REQUIRED"]);
  assert.deepEqual(code(await f.ask("/api/games/" + game.game.id + "/save-to-library", {}, from)), [403, "DM_KEY_REQUIRED"]);
  assert.deepEqual(tree(path.join(f.data, "campaigns")), before);
  assert.ok(fs.existsSync(mine));
});
