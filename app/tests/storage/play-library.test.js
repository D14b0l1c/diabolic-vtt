// Run from repository root: node --test app/tests/storage/play-library.test.js
// Copying, deleting and publishing a game while the server plays from the database: the same answers, rules and files as without it, and
// a whole state wherever the server is killed (storage/unsettled.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { normalise, listFiles, until, ADA } = require("./../storage-fixture-kit.js");
const { fetchTimed, START_GAME_MS } = require("../server-test-kit.js");
const { folder, raw } = require("./storage-kit.js");
const { TIME, tool, on, taken } = require("./play-server-kit.js");
const Generations = require("../../storage/sqlite/generations.js");
const { OF_A_GAME } = require("../../storage/sqlite/play.js");
const Unsettled = require("../../storage/unsettled.js");

const J = { "Content-Type": "application/json" };
const asker = f => async (p, body, keys = [], more = {}) => {
  const r = await fetchTimed(f.s.base + p, { method: body === undefined ? "GET" : "POST", timeoutMs: START_GAME_MS, headers: { ...J, ...(keys.length ? { "x-game-key": keys.join(",") } : {}), ...more }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) });
  const text = await r.text(); try { return [r.status, JSON.parse(text)]; } catch { return [r.status, text]; }
};
const ONE_PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");

// The same work on either server. Answers what was answered, with ids and times made equal.
async function work(f) {
  const ask = asker(f), told = [], { id, dmKey } = f.second, say = async (...a) => { const r = await ask(...a); told.push([a[0].replace(/g-[0-9a-f]{10}/, "<id>").replace(/code=\w+/, "code"), r[0], r[1]?.dmKey ? { ...r[1], dmKey: "<key>" } : r[1]]); return r; };
  const at = (g, what) => "/api/games/" + g + "/" + what;
  await say(at(id, "duplicate"), {}); await say(at(id, "delete"), {}); // no key
  await say(at("main", "delete"), {}); await say(at("g-0000000000", "delete"), {}); await say(at(id, "duplicate"), { name: 7 }, [dmKey]);
  const [, copy] = await say(at(id, "duplicate"), {}, [dmKey]), [, root] = await say(at("main", "duplicate"), { name: "First again" });
  await say("/api/games/" + copy.game.id, undefined, [copy.dmKey]);
  // the copy is a game of its own
  await say(at(root.game.id, "resume"), {}, [root.dmKey]);
  const dm = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(root.dmKey));
  told.push(["the copy of the first game", normalise(dm.hello.state, { build: true }).tokens.map(k => k.name), (await f.get("/api/map-configuration?map=" + encodeURIComponent(f.maps.LANDING), { "x-connection": dm.id })).configuration.vision.doors[0].state]);
  await f.act(dm, { type: "sheetPatch", id: ADA, patch: { hp: 3 } });
  await say(at(root.game.id, "delete"), {}, [root.dmKey]);
  const player = await f.screen("player", "Player One", "&code=" + root.game.joinCode);
  await say(at(root.game.id, "delete"), { close: true }, [root.dmKey]); // a player is in it
  await say(at(id, "delete"), {}, [dmKey], { "x-connection": player.id }); // a player asks
  await f.close(dm, player);
  await say(at(root.game.id, "delete"), { close: true }, [root.dmKey]); await say("/api/games/running"); await say("/api/games/" + root.game.id, undefined, [root.dmKey]); await say("/api/join?code=" + root.game.joinCode);
  await say(at(id, "delete"), {}, [dmKey]); await say(at(id, "delete"), {}, [dmKey]);
  // a campaign made at the table and saved to the library
  const [, draft] = await say("/api/library/campaigns", { title: "Crypt of Tests" }), [, make] = await say("/api/games", { campaign: draft.ref, mode: "authoring" }), keys = [make.dmKey];
  const builder = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(make.dmKey)), screen = { "x-connection": builder.id };
  const [, up] = await ask("/api/map-upload", ONE_PIXEL, keys, { ...screen, "Content-Type": "image/png", "x-map-name": "Bone Hall" }); told.push(Object.keys(up).length > 0);
  const url = (await f.get("/api/catalog", screen)).maps.find(m => m.name === "Bone Hall").url;
  await f.act(builder, { type: "sheet", sheet: { id: "mon-ghoul1", name: "Crypt Ghoul", role: "monster", ac: 12, hp: 22, hpMax: 22, notes: "Hungry." } });
  await f.act(builder, { type: "add", name: "Crypt Ghoul", kind: "monster", map: url, x: 0.4, y: 0.6, hpMax: 22, url: "" });
  await say("/api/map-configuration", { type: "save", url, configuration: { version: 1, map: url, vision: { ambient: "dark", walls: [{ a: { x: 0, y: 0 }, b: { x: 1, y: 1 } }], windows: [], lights: [] }, doorIds: [], lightIds: [] } }, keys, screen);
  await say(at(make.game.id, "save-to-library"), {}); await say(at(make.game.id, "save-to-library"), {}, keys); await say(at(make.game.id, "save-to-library"), {}, keys);
  const [, later] = await say("/api/games", { campaign: draft.ref, mode: "authoring" }, keys);
  await say(at(later.game.id, "save-to-library"), {}, [later.dmKey]);
  await say(at(make.game.id, "resume"), {}, [make.dmKey, later.dmKey]); await say(at(make.game.id, "save-to-library"), {}, keys); // from an older session
  const [, played] = await say("/api/games", { campaign: draft.ref, name: "Crypt night" }, keys);
  await say(at(played.game.id, "save-to-library"), {}, [played.dmKey]);
  await say("/api/library/campaigns/delete", { ref: draft.ref }, [played.dmKey]); // in use
  return { told: normalise(told, { build: true }), campaign: path.join(f.data, "campaigns", "custom", "crypt-of-tests"), games: Object.fromEntries((await f.get("/api/games", { "x-game-key": played.dmKey })).games.map(g => [g.name + " " + g.mode, g])) };
}
const contentOf = dir => Object.fromEntries(Object.keys(listFiles(dir)).map(rel => [rel, /\.json$/.test(rel) ? normalise(JSON.parse(fs.readFileSync(path.join(dir, rel), "utf8")), { build: true }) : fs.readFileSync(path.join(dir, rel)).toString("base64")]));
const noLeftovers = data => { for (const d of ["games", "campaigns/custom"]) { const l = path.join(data, d); assert.deepEqual(fs.existsSync(l) ? fs.readdirSync(l).filter(n => /^\.|\./.test(n) && n !== "active.json") : [], [], d); } };
const rowsOf = (data, game) => raw(Generations.databaseFile(data, Generations.inspect(data).generation), db => Object.fromEntries(OF_A_GAME.map(n => [n, db.prepare("SELECT count(*) AS n FROM " + n + " WHERE game_id = ?").get(game).n])));

test("a game is copied and deleted and a campaign saved to the library with the same answers and files as without the database", TIME, async t => {
  const f = await taken(t), files = path.join(f.root, "files-copy"), ids = f.second;
  fs.cpSync(f.files, files, { recursive: true });
  const had = rowsOf(f.data, ids.id); assert.ok(had.games === 1 && had.snapshots === 1 && had.kept_files > 1 && had.game_rows === 1 && had.actors > 1);
  const with_ = await work(f), content = contentOf(with_.campaign), games = fs.readdirSync(path.join(f.data, "games")).filter(n => n.startsWith("g-"));
  assert.deepEqual(rowsOf(f.data, ids.id), Object.fromEntries(OF_A_GAME.map(n => [n, 0])), "nothing of a deleted game is left in its tables");
  assert.ok(!games.includes(ids.id)); noLeftovers(f.data);
  await f.restart(); noLeftovers(f.data);
  await f.s.stop();
  const out = path.join(f.root, "as-files"); tool("--target", f.data, "--export", out);
  const states = dir => Object.fromEntries(Object.entries(dir.games).filter(([n]) => n.startsWith("Crypt") || n.startsWith("Copy")).map(([n, g]) => [n, normalise(JSON.parse(fs.readFileSync(path.join(dir.root, "games", g.id, "state.json"), "utf8"), (k, v) => (k === "rev" ? undefined : v)), { build: true })])); // a start gives every sheet a rev
  const exported = states({ root: out, games: with_.games });

  f.data = files; await on(t, f, files);
  const without = await work(f);
  assert.deepEqual(with_.told, without.told);
  assert.deepEqual(content, contentOf(without.campaign), "the published campaign has the same files");
  assert.deepEqual(Object.keys(with_.games).sort(), Object.keys(without.games).sort());
  await f.s.stop();
  assert.deepEqual(exported, states({ root: files, games: without.games }));
});

// what is there after the server was killed at the commit, and again after the same was asked once more
for (const [when, made] of [["kill-before", false], ["kill-after", true], ["lost-before", false], ["lost-after", true]]) test("a copy, a delete, a new game and a publication, with the server or its worker lost at the commit, are whole: " + when, TIME, async t => {
  const f = await taken(t), ask = asker(f), key = [f.second.dmKey], killed = when.startsWith("kill"), names = async () => (await f.get("/api/games", { "x-game-key": f.key || "" })).games.map(g => g.name).sort();
  const at = async (what, p, body, keys) => {
    f.next(when);
    const r = await ask(p, body, keys).catch(() => null);
    assert.equal(r && r[0], killed ? null : made ? r[0] : 503, what); if (r && made) assert.ok(r[0] < 300, what);
    if (killed) { await f.s.stop(); await f.s.start(); }
    noLeftovers(f.data);
  };
  const folders = () => fs.readdirSync(path.join(f.data, "games")).filter(n => n.startsWith("g-")).length, before = await names();
  await at("a copy", "/api/games/" + f.second.id + "/duplicate", { name: "Copied" }, key);
  assert.deepEqual([await names(), folders()], [made ? [...before, "Copied"].sort() : before, made ? 2 : 1]);
  await at("a delete", "/api/games/" + f.second.id + "/delete", {}, key);
  assert.deepEqual([(await names()).includes("Harbour night"), fs.existsSync(path.join(f.data, "games", f.second.id))], [!made, !made]);
  if (!made) assert.equal((await ask("/api/games/" + f.second.id, undefined, key))[1].heroes[0], "Ada", "with its hero");
  const [, draft] = await ask("/api/library/campaigns", { title: "Half" });
  await at("a new game", "/api/games", { campaign: draft.ref, mode: "authoring" });
  assert.equal(folders(), 2 * Number(made) + Number(!made)); // the copy and the new one, or the one that was not deleted
  if (made) await f.s.stop().then(() => f.s.start()); // its key was never answered: the first game runs again below
  // a publication
  const kit = path.join(f.data, "campaigns/custom/half"), version = () => JSON.parse(fs.readFileSync(path.join(kit, "campaign.json"), "utf8")).templateVersion;
  if (made && (await f.get("/api/games/running")).id !== "main") { await f.s.stop(); raw(Generations.databaseFile(f.data, Generations.inspect(f.data).generation), db => db.exec("UPDATE installation SET active_game_id = 'main', active_note = '{\"id\":\"main\"}'")); await f.s.start(); }
  const [status, make] = await ask("/api/games", { campaign: draft.ref, mode: "authoring" }); assert.equal(status, 201, JSON.stringify(make)); f.key = make.dmKey;
  const publish = "/api/games/" + make.game.id + "/save-to-library";
  assert.equal((await ask(publish, {}, [make.dmKey]))[0], 200); assert.equal(version(), 1);
  await at("a publication", publish, {}, [make.dmKey]);
  assert.equal(version(), made ? 2 : 1);
  const again = await ask(publish, {}, [make.dmKey]); // never "changed from another session"
  assert.deepEqual([again[0], again[1].templateVersion, version()], [200, made ? 3 : 2, made ? 3 : 2]); noLeftovers(f.data);
});

test("a full disk undoes the closing with the delete, and what a stopped server left is ended before the files are written", TIME, async t => {
  const f = await taken(t), ask = asker(f), key = [f.second.dmKey];
  await ask("/api/games/" + f.second.id + "/resume", {}, key);
  f.next("full");
  { const r = (await ask("/api/games/" + f.second.id + "/delete", { close: true }, key))[1]; assert.equal(r.error.code, "SAVE_FAILED", f.server.output); }
  assert.equal((await ask("/api/games/running"))[1].id, f.second.id, "it was not closed either");
  noLeftovers(f.data); assert.ok(fs.existsSync(path.join(f.data, "games", f.second.id, "campaign")));
  f.well(); await f.s.stop();
  // a game's folder whose rows were never made, one that is about to be deleted and was not, and a damaged note
  const orphan = path.join(f.data, "games", "g-00000000aa"); fs.mkdirSync(path.join(orphan, "campaign"), { recursive: true }); fs.writeFileSync(path.join(orphan, "campaign", "campaign.json"), "{}");
  Unsettled.note(f.data, { game: "g-00000000aa" }); Unsettled.note(f.data, { game: f.second.id }); fs.writeFileSync(path.join(f.data, "games", ".unsettled-g-00000000bb.json"), "{");
  const out = path.join(folder(t), "files"); tool("--target", f.data, "--export", out);
  assert.deepEqual(fs.readdirSync(path.join(out, "games")).sort(), ["active.json", f.second.id, "main"].sort());
  assert.ok(!fs.existsSync(orphan) && fs.existsSync(path.join(f.data, "games", f.second.id, "campaign")));
});

test("each step of a publication that is not committed is taken back, from wherever it was stopped", t => {
  const dir = folder(t), lib = path.join(dir, "campaigns", "custom"), put = (n, v) => { fs.mkdirSync(path.join(lib, n), { recursive: true }); fs.writeFileSync(path.join(lib, n, "v"), v); }, read = () => fs.readFileSync(path.join(lib, "x", "v"), "utf8");
  const what = { game: "g-0123456789", publish: { campaign: "x", before: ".x.before-01234567", version: 2 } }, record = v => () => ({ campaign: { templateVersion: v } });
  const cases = { "noted only": [["x", "1"]], "the old one is aside": [[what.publish.before, "1"]], "the new one is there": [[what.publish.before, "1"], ["x", "2"]] };
  for (const [name, folders] of Object.entries(cases)) for (const version of name === "the new one is there" ? [1, 2] : [1]) {
    fs.rmSync(lib, { recursive: true, force: true }); for (const [n, v] of folders) put(n, v);
    Unsettled.note(dir, what);
    assert.equal(Unsettled.settleAll(dir, record(version)), 1);
    assert.deepEqual([read(), fs.readdirSync(lib), fs.readdirSync(path.join(dir, "games"))], [String(version), ["x"], []], name + " " + version);
  }
  for (const bad of [{ game: "main" }, { game: "../x" }, { ...what, publish: { ...what.publish, campaign: "../y" } }, { ...what, publish: { ...what.publish, before: "x" } }]) assert.throws(() => Unsettled.note(dir, bad), TypeError);
});
