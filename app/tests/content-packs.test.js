// Run from repository root: node --test app/tests/content-packs.test.js
// A deployment may mount several campaign packs (CONTENT_PACKS_DIR: one subfolder each). All are listed in the library, read only;
// a game of one is pinned to a copy of that pack alone, so it never reads or serves another pack's files.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { server, fetchTimed: fetch } = require("./server-test-kit.js");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const json = async r => { const x = await r.text(); try { return JSON.parse(x); } catch { return x; } };

async function packs(t, env = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-packs-")), data = path.join(root, "data"), dir = path.join(root, "packs");
  fs.mkdirSync(data);
  const put = (rel, text) => { const f = path.join(dir, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  put("alpha-pack/campaign.json", JSON.stringify({ version: 1, ruleset: "5e-2014", id: "alpha-pack", title: "Alpha: The First", features: {} }));
  put("alpha-pack/Lairs/images/Alpha Hall map.png", png); put("alpha-pack/DM Secrets/Alpha Plot.md", "# Alpha plot\nThe alpha secret.\n"); put("alpha-pack/Player Guide/Alpha Guide.md", "# Alpha guide\n");
  put("beta-pack/Lairs/images/Beta Cellar map.png", png); put("beta-pack/DM Secrets/Beta Plot.md", "# Beta plot\nThe beta secret.\n"); // no campaign.json: titled by its folder
  const s = server(t, { root, data, content: path.join(root, "no-content"), env: { CONTENT_PACKS_DIR: dir, ...env } });
  await s.start();
  const f = { s, root, data, dir, base: s.base };
  f.get = (p, h = {}) => fetch(s.base + p, { headers: h });
  f.post = (p, body, h = {}) => fetch(s.base + p, { method: "POST", headers: { "content-type": "application/json", ...h }, body: body === undefined ? undefined : JSON.stringify(body) });
  f.screen = (role, name, query = "") => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + query, (res, done) => {
    const sc = { messages: [] }; let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => { rest += chunk; for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) { const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue; const m = JSON.parse(line.slice(6)); if (m.type === "hello") { sc.hello = m; sc.id = m.you.connection; done(sc); } } });
  });
  return f;
}

test("every pack of the folder is a mounted campaign of the library; with no campaign of its own the deployment lists no empty game", async t => {
  const f = await packs(t);
  const lib = await json(await f.get("/api/library/campaigns"));
  assert.deepEqual(lib.map(c => [c.ref, c.title, c.kind, c.source]), [["mounted/alpha-pack", "Alpha: The First", "prebuilt", "deployment"], ["mounted/beta-pack", "Beta Pack", "prebuilt", "deployment"]]);
  assert.deepEqual((await json(await f.get("/api/games"))).games, [], "the unused root game is not listed");
  assert.equal((await f.post("/api/games", { campaign: "mounted/alpha-pack", mode: "authoring" })).status, 409, "a mounted pack is read only");
});

test("a game of one pack is pinned to that pack alone: another pack's files are not in its folder, its catalog or its file requests, for a player either", async t => {
  const f = await packs(t);
  const a = await json(await f.post("/api/games", { campaign: "mounted/alpha-pack", name: "Alpha night" }));
  const pinned = path.join(f.data, "games", a.game.id, "campaign");
  assert.ok(fs.existsSync(path.join(pinned, "Lairs", "images", "Alpha Hall map.png")));
  assert.ok(!fs.readdirSync(pinned, { recursive: true }).some(n => /beta/i.test(n)), "nothing of Beta is in the Alpha game");
  const dm = await f.screen("dm", "DM", "&gamekey=" + encodeURIComponent(a.dmKey)), player = await f.screen("player", "Pat", "&code=" + a.game.joinCode);
  assert.deepEqual(dm.hello.catalog.maps.map(m => m.name), ["Alpha Hall"]);
  assert.deepEqual(player.hello.catalog.maps.map(m => m.name).filter(n => n !== "Alpha Hall"), []);
  for (const p of ["/content/Lairs/images/Beta%20Cellar%20map.png", "/content/DM%20Secrets/Beta%20Plot.md", "/content/DM%20Secrets/Alpha%20Plot.md"])
    assert.equal((await f.get(p, { "x-connection": player.id })).status, 404, "a player cannot fetch " + p);
  assert.equal((await f.get("/content/Lairs/images/Beta%20Cellar%20map.png", { "x-connection": dm.id })).status, 404, "nor does the Alpha DM's screen find Beta files by name");

  // leaving needs the running game's DM; then the Beta game sees nothing of Alpha, and the Alpha game is intact on disk
  assert.equal((await f.post("/api/games", { campaign: "mounted/beta-pack" })).status, 409, "a game in progress is not left by someone without its DM key");
  const b = await json(await f.post("/api/games", { campaign: "mounted/beta-pack", name: "Beta night" }, { "x-game-key": a.dmKey }));
  const pinnedB = path.join(f.data, "games", b.game.id, "campaign");
  assert.ok(!fs.readdirSync(pinnedB, { recursive: true }).some(n => /alpha/i.test(n)));
  const player2 = await f.screen("player", "Pat", "&code=" + b.game.joinCode);
  assert.deepEqual(player2.hello.catalog.maps.map(m => m.name).filter(n => n !== "Beta Cellar"), []);
  for (const p of ["/content/Lairs/images/Alpha%20Hall%20map.png", "/content/Player%20Guide/Alpha%20Guide.md", "/content/DM%20Secrets/Alpha%20Plot.md"])
    assert.equal((await f.get(p, { "x-connection": player2.id })).status, 404, "a player of Beta cannot fetch " + p);
  assert.ok(fs.existsSync(path.join(pinned, "Lairs", "images", "Alpha Hall map.png")) && fs.existsSync(path.join(f.data, "games", a.game.id, "state.json")), "the Alpha game was saved when it was left");
  const list = await json(await f.get("/api/games"));
  assert.deepEqual(list.games.map(g => g.id).sort(), [a.game.id, b.game.id].sort()); assert.equal(list.running, b.game.id);
});

test("the single CONTENT_DIR keeps working unchanged beside no packs folder", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-single-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true }); fs.writeFileSync(path.join(content, "Lairs", "images", "Only map.png"), png);
  const s = server(t, { root, data, content }); await s.start();
  const lib = await json(await fetch(s.base + "/api/library/campaigns"));
  assert.deepEqual(lib.map(c => c.ref), ["mounted/diabolic-vtt"]);
  assert.equal((await json(await fetch(s.base + "/api/games"))).games[0].id, "main", "the root game is listed as it always was");
});
