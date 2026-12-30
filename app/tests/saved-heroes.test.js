// Run from repository root: node --test app/tests/saved-heroes.test.js
// Saved heroes (engine/saved-heroes.js, docs/saved-heroes.md): every hero and its token picture is kept by the server, any game
// can load it, nothing already in a game is replaced, a player is offered all of them, and it never goes into a campaign,
// an export or the repository.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const SavedHeroes = require("../engine/saved-heroes.js");
const PartyLedger = require("../engine/party-ledger.js");
const Package = require("../engine/campaign-package.js");
const { row } = require("../client/saved-heroes.js");
const { exportCampaign } = require("../engine/campaign-export.js");
const { apiFixture, until } = require("./api-test-kit.js");
const { actionHeaders, fetchTimed, START_GAME_MS } = require("./server-test-kit.js");

const repo = path.join(__dirname, "..", "..");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-saved-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const sheet = (over = {}) => ({ id: "hero-000001", name: "Test Hero", cls: "Fighter", level: 2, hp: 3, hpMax: 20, temp: 4, conditions: "prone", insp: true,
  death: { s: 1, f: 2 }, play: { used: { "slot:1": 1 } }, rev: 7, room: "/content/x.png", owner: "Player One", inventory: "secret thing", xp: 300, coins: { gp: 40 }, carried: [{ name: "Loot", qty: 1 }], ...over });
const files = dir => { try { return fs.readdirSync(dir).filter(f => f.endsWith(".json")); } catch { return []; } };

test("what travels: no damage, used slots, owner, coins or party things", () => {
  const out = SavedHeroes.travel(sheet());
  for (const k of ["hp", "temp", "conditions", "insp", "death", "play", "rev", "room", "owner", "coins", "carried"]) assert.ok(!(k in out), k);
  assert.deepEqual([out.name, out.hpMax, out.xp, out.inventory], ["Test Hero", 20, 300, "secret thing"]);
});

test("a built hero's things from the party are marked, stay behind, and are forgotten when given back", () => {
  const built = { id: "hero-000002", name: "Built", build: { equipment: [{ id: "longsword", equipped: true }] } };
  const ctx = { dm: true, party: { items: [{ id: "i1", name: "Longsword", qty: 2, shown: true }] }, sheets: [built], events: null, id: () => "x1",
    match: () => "longsword", plain: () => false, derive: () => {} };
  const got = PartyLedger.act({ type: "partyTake", sheetId: built.id, id: "i1", qty: 2 }, ctx).sheets[0];
  assert.deepEqual(got.loot, [{ key: "longsword", qty: 2 }]);
  assert.equal(got.build.equipment.length, 2);
  assert.deepEqual(SavedHeroes.travel(got).build.equipment, [{ id: "longsword", equipped: true }], "the hero's own sword stays with it");
  assert.equal(got.build.equipment.length, 2, "and the game's sheet is not touched");
  assert.deepEqual(PartyLedger.keep({ build: {} }, got).loot, got.loot, "another save of the sheet keeps the mark");
  const back = PartyLedger.act({ type: "partyPut", sheetId: built.id, index: 1, key: "longsword" }, { ...ctx, party: {}, sheets: [got] }).sheets[0];
  assert.deepEqual(back.loot || [], []);
});

test("sync: only a change writes, a copy of a game never puts an old sheet back, a removed hero returns only when changed", t => {
  const dir = path.join(tmp(t), "saved-heroes"), pic = path.join(tmp(t), "p.png");
  fs.writeFileSync(pic, png);
  const lib = SavedHeroes.create({ dir }), at = n => new Date(Date.UTC(2026, 0, n));
  const push = (s, game, day) => lib.sync([{ sheet: s, player: "Player One", picture: { file: pic, ext: "png" } }], { id: game, name: "Game " + game }, at(day));
  push(sheet(), "a", 1);
  const first = lib.get("hero-000001");
  assert.equal(first.sheet.level, 2);
  assert.deepEqual(fs.readFileSync(lib.pictureFile(first.picture)), png);
  push(sheet({ hp: 1, play: { used: {} }, rev: 9 }), "a", 2);
  assert.equal(lib.get("hero-000001").updatedAt, first.updatedAt, "damage and used slots are not a change of the hero");
  push(sheet({ level: 3 }), "a", 3);
  assert.equal(lib.get("hero-000001").sheet.level, 3);
  push(sheet(), "b", 4); // a game that still has the old sheet, looked at for the first time
  assert.equal(lib.get("hero-000001").sheet.level, 3);
  push(sheet(), "b", 5);
  assert.equal(lib.get("hero-000001").sheet.level, 3);
  push(sheet({ level: 4 }), "b", 6); // a change made there
  assert.equal(lib.get("hero-000001").sheet.level, 4);
  assert.equal(SavedHeroes.create({ dir }).get("hero-000001").sheet.level, 4, "read again from the disk");
  assert.equal(lib.remove("hero-000001"), true);
  assert.equal(lib.get("hero-000001"), null);
  assert.deepEqual(fs.readdirSync(path.join(dir, "pictures")), [], "its picture goes with it");
  push(sheet({ level: 4 }), "b", 7);
  push(sheet({ level: 3 }), "c", 8);
  assert.equal(lib.get("hero-000001"), null);
  push(sheet({ level: 5 }), "b", 9);
  assert.equal(lib.get("hero-000001").sheet.level, 5);
  assert.equal(lib.pictureFile("../state.json"), null);
});

test("the list's row shows the name, level and picture, and Remove only to the DM", () => {
  const esc = v => String(v).replace(/</g, "&lt;"), h = { id: "h1", name: "<b>Ardent", cls: "Fighter", level: 3, player: "Player One", mine: true, picture: "/saved-heroes/a.png", inGame: false };
  const mine = row(h, false, esc);
  assert.match(mine, /src="\/saved-heroes\/a\.png"/);
  assert.match(mine, /Fighter · Level 3/);
  assert.ok(!mine.includes("<b>Ardent") && !mine.includes("data-remove") && !mine.includes("disabled"));
  assert.match(row({ ...h, picture: "", inGame: true }, true, esc), /mh-letter.*[\s\S]*In this game[\s\S]*data-remove="h1"/);
});

test("saved heroes: saved by itself, loaded into a new game with the picture, private, and never over one that is there", { timeout: 240000 }, async t => {
  const f = await apiFixture(t);
  const dm = await f.screen("dm", "Test DM"), one = await f.screen("player", "Player One"), two = await f.screen("player", "Player Two");
  const act = async (screen, a) => {
    const r = await f.post("/api/action", a, { "x-connection": screen.id });
    const text = await r.text();
    return { status: r.status, out: text ? JSON.parse(text) : {} };
  };
  const list = async (screen, q = "") => { const r = await f.get("/api/saved-heroes" + q, { "x-connection": screen.id }); assert.equal(r.status, 200); return (await r.json()).heroes; };
  const up = await (await fetch(f.base + "/api/upload", { method: "POST", headers: { "Content-Type": "image/png", "X-Name": "mine" }, body: png })).json();
  assert.equal((await act(one, { type: "sheet", sheet: { id: "hero-one-01", name: "Ardent", cls: "Fighter", level: 3, hp: 30, hpMax: 30, inventory: "a private locket", token: up.url } })).status, 204);
  assert.equal((await act(two, { type: "sheet", sheet: { id: "hero-two-01", name: "Bramble", cls: "Rogue", level: 1, hp: 9, hpMax: 9 } })).status, 204);
  await until("both heroes are saved", () => files(path.join(f.data, "saved-heroes")).length === 2);
  await act(one, { type: "sheetHp", id: "hero-one-01", mode: "damage", amount: 12 });

  const mine = await list(one);
  assert.deepEqual(mine.map(h => h.name), ["Ardent", "Bramble"], "a player is offered every saved hero, whatever its name");
  assert.equal(mine[0].inGame, true);
  assert.match(mine[0].picture, /^\/saved-heroes\/[a-f0-9]{64}\.png$/);
  assert.deepEqual(Buffer.from(await (await f.get(mine[0].picture)).arrayBuffer()), png);
  const everybody = await list(two);
  assert.deepEqual(everybody.map(h => h.name), ["Ardent", "Bramble"]);
  assert.ok(!JSON.stringify(everybody).includes("locket"), "no sheet or inventory in the list");
  assert.deepEqual((await list(dm)).map(h => h.name).sort(), ["Ardent", "Bramble"]);
  assert.equal((await f.get("/api/saved-heroes")).status, 403, "a connected screen only");

  const again = await act(one, { type: "heroLoad", id: "hero-one-01" });
  assert.match(again.out.message, /already in this game/);

  // a new game starts with none; each player's screen joins it
  const headers = await actionHeaders(f.base, "dm");
  const campaigns = await (await f.get("/api/library/campaigns")).json();
  const started = await fetchTimed(f.base + "/api/games", { method: "POST", headers, timeoutMs: START_GAME_MS, body: JSON.stringify({ campaign: campaigns[0].ref, name: "Second night", mode: "play" }) });
  assert.equal(started.status, 201, await started.clone().text());
  const { game, dmKey } = await started.json();
  const dm2 = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(dmKey)), one2 = await f.screen("player", "Player One", "&code=" + game.joinCode);
  assert.deepEqual(one2.hello.state.sheets, []);
  const offered = await list(one2);
  assert.deepEqual([offered[0].name, offered[0].inGame], ["Ardent", false]);
  const loaded = await act(one2, { type: "heroLoad", id: "hero-one-01" });
  assert.equal(loaded.status, 200);
  assert.equal(loaded.out.id, "hero-one-01");
  const state = async () => (await (await f.get("/api/v1/game/state", { "x-connection": dm2.id })).json());
  let now = await state();
  const hero = now.sheets.find(s => s.id === "hero-one-01");
  assert.deepEqual([hero.owner, hero.hp, hero.hpMax, hero.inventory], ["Player One", 30, 30, "a private locket"], "rested, and the player's");
  assert.match(hero.token, /^\/uploads\/hero-[a-f0-9]{16}\.png$/);
  assert.deepEqual(Buffer.from(await (await f.get(hero.token)).arrayBuffer()), png);
  assert.equal(now.tokens.find(k => k.sheetId === hero.id).url, hero.token, "its token is on the map with its picture");

  // the DM loads one for any player; another player's hero loaded by a player is a copy
  const forTwo = await act(dm2, { type: "heroLoad", id: "hero-two-01", owner: "Player Two" });
  assert.equal(forTwo.out.id, "hero-two-01");
  const copy = await act(one2, { type: "heroLoad", id: "hero-two-01" });
  assert.match(copy.out.message, /already in this game/);
  assert.equal((await act(one2, { type: "heroRemove", id: "hero-two-01" })).status, 403);
  assert.equal((await act(dm2, { type: "heroRemove", id: "hero-two-01" })).status, 204);
  assert.deepEqual((await list(dm2)).map(h => h.name), ["Ardent"]);
  now = await state();
  assert.ok(now.sheets.some(s => s.id === "hero-two-01"), "the hero in the game stays");
});

test("a saved hero changed right after it is loaded into a game is saved with that change", { timeout: 240000 }, async t => {
  const f = await apiFixture(t);
  const one = await f.screen("player", "Player One");
  const act = (screen, a) => f.post("/api/action", a, { "x-connection": screen.id });
  const ardent = { id: "hero-one-01", name: "Ardent", cls: "Fighter", level: 3, hp: 30, hpMax: 30, inventory: "a locket" };
  const saved = () => { const dir = path.join(f.data, "saved-heroes"); return files(dir).map(n => JSON.parse(fs.readFileSync(path.join(dir, n), "utf8")))[0]; };
  assert.equal((await act(one, { type: "sheet", sheet: ardent })).status, 204);
  await until("the hero is saved", () => saved());
  const campaigns = await (await f.get("/api/library/campaigns")).json();
  const started = await fetchTimed(f.base + "/api/games", { method: "POST", headers: await actionHeaders(f.base, "dm"), timeoutMs: START_GAME_MS, body: JSON.stringify({ campaign: campaigns[0].ref, name: "Second night", mode: "play" }) });
  assert.equal(started.status, 201, await started.clone().text());
  const one2 = await f.screen("player", "Player One", "&code=" + (await started.json()).game.joinCode);
  // loaded and changed at once, before the game is next saved
  assert.equal((await act(one2, { type: "heroLoad", id: ardent.id })).status, 200);
  assert.equal((await act(one2, { type: "sheetPatch", id: ardent.id, patch: { notes: "Afraid of owls" } })).status, 204);
  await new Promise(r => setTimeout(r, 2500)); // the game has been saved by now (after 1 s at most)
  assert.equal(saved().sheet.notes, "Afraid of owls", "the change made in play is in the saved hero");
});

test("a saved hero never goes into a campaign, Save to library or a ZIP, and git leaves it out", t => {
  const dir = tmp(t), data = path.join(dir, "data"), base = path.join(dir, "base"), target = path.join(dir, "target");
  fs.cpSync(path.join(repo, "VTT Engine", "Starter Campaign"), base, { recursive: true });
  fs.cpSync(base, target, { recursive: true });
  fs.mkdirSync(path.join(data, "uploads"), { recursive: true });
  fs.writeFileSync(path.join(data, "uploads", "private.png"), png);
  SavedHeroes.create({ dir: path.join(data, "saved-heroes") }).sync([{ sheet: sheet({ name: "Zyxxy Private" }), player: "Player One", picture: { file: path.join(data, "uploads", "private.png"), ext: "png" } }], { id: "g", name: "G" });
  // the game's own folder is the data folder itself (the server's first game): the widest case
  const version = JSON.parse(fs.readFileSync(path.join(target, "campaign.json"), "utf8")).templateVersion || 0;
  exportCampaign({ base, gameDir: data, target, state: { sheets: [sheet({ name: "Zyxxy Private", token: "/uploads/private.png" })], tokens: [{ kind: "player", sheetId: "hero-000001", name: "Zyxxy Private", url: "/uploads/private.png" }] }, expectVersion: version });
  const zip = path.join(dir, "out.zip");
  Package.exportZip(target, zip, { top: "starter-campaign" });
  for (const e of Package.readZip(fs.readFileSync(zip))) {
    assert.ok(!/saved-heroes/.test(e.name), e.name);
    assert.ok(!e.data.includes("Zyxxy"), e.name);
    assert.ok(!e.data.equals(png), e.name);
  }
  let git = true; try { execFileSync("git", ["-C", repo, "rev-parse"], { stdio: "ignore" }); } catch { git = false; }
  if (git) for (const p of ["vtt-data/saved-heroes/x.json", "app/saved-heroes/pictures/x.png", "saved-heroes/x.json", "data/saved-heroes/x.json"])
    execFileSync("git", ["-C", repo, "check-ignore", "-q", "--no-index", p]); // throws when not ignored
});
