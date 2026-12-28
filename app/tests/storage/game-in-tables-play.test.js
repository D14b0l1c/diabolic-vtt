// Run from repository root: node --test app/tests/storage/game-in-tables-play.test.js
// The whole server with games that their tables own (EXPERIMENTAL_DATABASE_TABLES=1): killed as it takes a game into tables and as it saves one,
// the switch turned at each start, an older copy, a duplicate, and the backup of the installation. An evening in each campaign: game-rows-play.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { raw } = require("./storage-kit.js");
const { TIME, APP, PLAIN, tool, on, taken, lines, nothingHidden } = require("./play-server-kit.js");
const { fetchTimed } = require("../server-test-kit.js");
const Folder = require("../on-database/folder.js");
const { readLive } = require("../../storage/sqlite/game-rows.js");

const BACKUP = path.join(APP, "../tools/installation_backup.js");
const live = (f, id = "main") => raw(Folder.databaseOf(f.data), db => readLive(db, id));
// The server of play-server-kit.js, whose faults go on, now with the second switch as it is said
const tables = async (t, f, value, more = {}) => on(t, f, f.data, { EXPERIMENTAL_DATABASE: "1", EXPERIMENTAL_DATABASE_TABLES: value, NODE_OPTIONS: "--require " + JSON.stringify(path.join(__dirname, "commit-faults.js")), FAULT_FILE: path.join(f.root, "fault"), ...more });

// the import's file has another spacing than the server's, so the first change takes the game into tables
for (const when of ["kill-before", "kill-after", "lost-before", "lost-after"]) test("a server or its worker lost as a game goes into tables, and as one in tables is saved: whole, once or not at all: " + when, TIME, async t => {
  const f = await taken(t), killed = when.startsWith("kill"), made = when.endsWith("after"); await f.s.stop();
  raw(Folder.databaseOf(f.data), db => db.prepare("UPDATE snapshots SET payload = ? WHERE game_id = 'main'").run(JSON.stringify(JSON.parse(db.prepare("SELECT payload FROM snapshots WHERE game_id = 'main'").get().payload)))); const before = live(f);
  assert.equal(before.format, 1); f.next(when + " if SELECT 1 FROM snapshots WHERE format = 2");
  if (killed) { await assert.rejects(tables(t, f, "1")); assert.deepEqual([live(f).text, live(f).format], [before.text, made ? 2 : 1]); } else { await tables(t, f, "1").catch(() => {}); assert.equal(live(f).text, before.text); }
  await tables(t, f, "1"); let c = await f.screens(); await f.send(c.dm, { type: "chat", text: "First." }); assert.equal(live(f).format, 2);
  for (const [i, act] of [{ type: "chat", text: "Second." }, { type: "add", kind: "monster", map: c.dm.hello.state.map, name: "Late Guest", url: "", x: 0.2, y: 0.2, hpMax: 5 }].entries()) {
    const had = live(f), named = { "x-command-id": "tables-command-" + i, "x-game-at": c.dm.hello.game.at }; f.next(when);
    const answer = await f.send(c.dm, act, named).catch(() => null); if (killed) { assert.equal(answer, null); await f.s.stop(); } else assert.equal(answer.status, made ? 204 : 503);
    assert.equal(live(f).text === had.text, !made); assert.equal(live(f).format, 2);
    if (killed) { await f.s.start(); c = await f.screens({ dmAtWork: false }); }
    const again = await f.send(c.dm, act, named); assert.deepEqual([again.status, again.headers.get("x-command-repeated")], [204, made ? "1" : null]);
  }
  const state = JSON.parse(live(f).text); assert.deepEqual([lines(state, "First."), lines(state, "Second."), state.tokens.filter(k => k.name === "Late Guest").length], [1, 1, 1]); nothingHidden(f, c);
  await f.s.stop(); assert.deepEqual(Folder.faults(f.data, true), []);
});

test("the switch on, off and on at each start with play, an older copy and a duplicate in between; the same files at the end; and the installation's backup", TIME, async t => {
  const f = await taken(t), starts = ["1", "", "1", "0"]; let ids = [];
  for (const [i, value] of starts.entries()) {
    await tables(t, f, value); const c = await f.screens(), head = { "Content-Type": "application/json", "x-connection": c.dm.id }, post = async (p, body, more = {}) => { const r = await fetchTimed(f.s.base + p, { method: "POST", headers: { ...head, ...more }, body: JSON.stringify(body) }), text = await r.text(); assert.ok(r.ok, p + ": " + text); return text ? JSON.parse(text) : null; };
    const seen = await f.game(c.dm); for (const n of Array(i).keys()) assert.equal(lines(seen, "Start " + n), 1, "start " + i);
    await f.send(c.dm, { type: "chat", text: "Start " + i }); await post("/api/v1/game/backups", {}); await f.send(c.dm, { type: "chat", text: "To be forgotten" });
    const [{ id }] = await (await fetchTimed(f.s.base + "/api/v1/game/backups", { headers: head })).json(); await post("/api/v1/game/backups/" + id + "/restore", {});
    assert.equal(live(f).format, value === "1" ? 2 : 1); assert.deepEqual([lines(JSON.parse(live(f).text), "Start " + i), lines(JSON.parse(live(f).text), "To be forgotten")], [1, 0]);
    const copy = await post("/api/games/main/duplicate", { name: "Copy " + i }); ids.push(copy.game.id); assert.equal(live(f, copy.game.id).format, value === "1" ? 2 : 1); assert.equal(live(f, copy.game.id).text, live(f).text);
    await f.close(...Object.values(c)); await f.s.stop(); assert.deepEqual(Folder.faults(f.data, value === "1"), []); assert.doesNotMatch(f.server.output, /written anew|could not be read back/);
  }
  assert.deepEqual(ids.map(id => live(f, id).format), [2, 1, 2, 1], "each game says itself how it is kept");
  const out = path.join(f.root, "written"); tool("--target", f.data, "--export", out); for (const id of ["main", ...ids]) assert.equal(fs.readFileSync(path.join(out, id === "main" ? "" : "games/" + id, "state.json"), "utf8"), live(f, id).text);
  const sets = path.join(f.root, "sets"); fs.mkdirSync(sets); const run = (...args) => spawnSync(process.execPath, [BACKUP, ...args], { encoding: "utf8", env: { ...process.env, ...PLAIN, CONTENT_DIR: f.content } });
  { const r = run("backup", "--data", f.data, "--to", sets); assert.equal(r.status, 0, r.stderr + r.stdout); } const set = path.join(sets, fs.readdirSync(sets)[0]);
  for (const what of ["verify", "drill"]) { const r = run(what, "--set", set); assert.equal(r.status, 0, what + r.stderr + r.stdout); }
  // a damaged one is told, not played
  raw(Folder.databaseOf(f.data), db => db.exec(`UPDATE placements SET x = 0.99 WHERE game_id = '${ids[0]}' AND token_id = (SELECT min(token_id) FROM placements WHERE game_id = '${ids[0]}')`));
  const bad = path.join(f.root, "bad"); fs.mkdirSync(bad); const r = run("backup", "--data", f.data, "--to", bad); assert.match(r.stdout + r.stderr, /does not come back from its tables/); assert.notEqual(r.status, 0);
  await tables(t, f, "1"); const c = await f.screens(); assert.equal((await f.send(c.dm, { type: "chat", text: "The others play on" })).status, 204);
});
