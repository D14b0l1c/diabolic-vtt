// Run from repository root: node --test app/tests/storage/builders-switch.test.js
// What the builders make while the games move: a monster, a spell, a map, heroes and one that waits for a closed game are made while the
// games are in files, changed after the server moved them into its database by itself, kept in tables, and are there back in files.
"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const { apiFixture } = require("../api-test-kit.js"), { fetchTimed } = require("../server-test-kit.js"), HeroFile = require("../../engine/hero-file.js"), T = require("../../engine/scene-geometry.js").TICKS;
const MONSTERS = "/api/builder/monster", MAPS = "/api/builder/map", HEROES = "/api/saved-heroes", GRID = { columns: 8, rows: 8, feetPerSquare: 5, pixelsPerSquare: 32 };
const goblin = (() => { const { id, name, ...data } = require("../../catalogs/srd-5.1/monsters.json").find(m => m.name === "Goblin"); return data; })();
const hero = (id, name, levels = 2) => JSON.stringify(HeroFile.write({ catalogs: {}, picture: null, sheet: { id, name, build: { version: 1, ruleset: "5e-2014", race: { id: "human" }, backgroundId: null, baseAbilities: { str: 10, dex: 15, con: 14, int: 12, wis: 13, cha: 8 }, abilityMethod: "standard",
  advancement: Array.from({ length: levels }, () => ({ classId: "rogue" })), subclasses: {}, choices: { skills: { rogue: ["Stealth", "Perception", "Acrobatics", "Deception"] }, tools: {}, options: {} }, equipment: [{ id: "shortsword", equipped: true }], spells: [] } } }));

test("what the builders made moves with the games into the database, is changed there, and comes back", { timeout: 300000 }, async t => {
  const env = { BUILDERS: "1", GAME_STORAGE: "", EXPERIMENTAL_DATABASE_TABLES: "" }, f = await apiFixture(t, { env }), keys = [];
  const ok = async (method, p, body) => {
    const r = await fetchTimed(f.base + p, { method, headers: { "content-type": "application/json", "x-builder": "characters", "x-screen": "page-0001", ...(keys.length ? { "x-game-key": keys.join(",") } : {}) }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
    const text = await r.text(); assert.ok(r.status < 300, method + " " + p + ": " + r.status + " " + text); return text && JSON.parse(text);
  };
  const move = async (storage, tables = "") => { await f.s.stop(); env.GAME_STORAGE = storage; env.EXPERIMENTAL_DATABASE_TABLES = tables; await f.s.start(); };
  const library = async () => (await ok("GET", "/api/builder?kinds=monster,spell")).things.map(x => [x.kind, x.name, x.rev]).sort();
  const monster = await ok("POST", MONSTERS, { name: "Snow Goblin", data: goblin, own: { notes: "Hates soup." } }), at = MONSTERS + "/" + monster.id;
  const map = await ok("POST", MAPS, { operationId: "harbor", name: "Harbor" }), board = (await ok("POST", MAPS + "/" + map.id + "/boards", { operationId: "b", name: "Shed", grid: GRID })).id; let walls = 0;
  const wall = async () => { await ok("POST", MAPS + "/" + map.id + "/commands", { operationId: "w" + walls, expectedRevision: walls, boardId: board, commands: [{ type: "addEntity", entity: { layerId: "structure", id: "w" + walls, kind: "wall", a: [0, walls % 8 * T], b: [3 * T, walls % 8 * T] } }] }); walls++; };
  const drawn = async () => (await ok("GET", MAPS + "/" + map.id + "/boards/" + board + "/draft")).scene.entities.length;
  await wall(); await ok("POST", HEROES + "/import?step=apply", hero("hero-odo-01", "Odo")); await ok("POST", HEROES + "/import?step=apply", hero("hero-ada-01", "Ada", 3));
  const camp = (await ok("GET", "/api/library/campaigns")).campaigns ?? await ok("GET", "/api/library/campaigns"), made = await ok("POST", "/api/games", { campaign: camp[0].ref, name: "One" }); keys.push(made.dmKey);
  await ok("POST", "/api/games/main/resume", {});
  assert.equal((await ok("POST", HEROES + "/hero-odo-01/add", { game: made.game.id, player: "Player One" })).state, "later");
  const heroes = async () => (await ok("GET", HEROES)).heroes.map(h => [h.name, h.level, h.waiting.length]).sort();
  let rev = 1; const whole = async (n, where) => {
    assert.deepEqual(await library(), [["monster", "Snow Goblin", rev]], where); const m = await ok("GET", at); assert.deepEqual([m.own.notes, m.data.ac], ["Hates soup.", rev === 1 ? 15 : 15 + rev], where);
    assert.equal(await drawn(), walls, where); assert.deepEqual(await heroes(), [["Ada", 3, 0], ["Odo", 2, n]], where);
  };
  const change = async () => { rev++; await ok("PUT", at, { rev: rev - 1, name: "Snow Goblin", data: { ...goblin, ac: 15 + rev } }); await wall(); };
  await whole(1, "files"); await move("auto"); assert.match(f.s.output, /DONE in/); await whole(1, "database"); await change(); await whole(1, "changed there");
  await ok("POST", "/api/games/" + made.game.id + "/resume", {}); const dm = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(made.dmKey)); assert.ok(dm.hello.state.sheets.some(s => s.id === "hero-odo-01"), "the hero that waited went in");
  await whole(0, "after it went in"); await move("auto", "1"); await whole(0, "tables"); await change(); await whole(0, "changed in tables");
  await move("auto", "1"); await whole(0, "tables, started again"); await move("files"); assert.match(f.s.output, /in files again/); await whole(0, "back in files"); await change();
  await move("auto"); assert.match(f.s.output, /DONE in/); await whole(0, "and in the database once more");
});
