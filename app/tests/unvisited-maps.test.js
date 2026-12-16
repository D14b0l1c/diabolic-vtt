// Run from repository root: node --test app/tests/unvisited-maps.test.js
// Which maps of a campaign pack a player's screen is told of (server.js hiddenRooms):
// - a pack with a Devil's Die table hides its numbered lairs until they are revealed (player-payload.test.js);
// - a pack with a campaign.json and no such table hides every map of the pack until the table, a hero or a group has been
//   there: its name is not in a player's catalog and its picture is refused by address (404), and a player cannot reveal it by
//   putting a token or a sheet picture of it on the board;
// - a pack with neither keeps every map open, as before.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { server, fetchTimed: fetch } = require("./server-test-kit.js");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const M = name => "/content/" + encodeURI("Lairs/images/" + name + " map.png");
const START = M("00 Start"), CELLAR = M("01 Cellar"), VAULT = M("02 Sealed Vault");

async function until(what, check) {
  for (let i = 0; i < 400; i++) { const v = await check(); if (v) return v; await new Promise(r => setTimeout(r, 15)); }
  assert.fail("did not happen: " + what);
}
async function pack(t, { manifest }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-unvisited-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  for (const name of ["00 Start", "01 Cellar", "02 Sealed Vault"]) fs.writeFileSync(path.join(content, "Lairs", "images", name + " map.png"), png);
  if (manifest) fs.writeFileSync(path.join(content, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id: "small-pack", title: "Small pack", features: {} }));
  const s = server(t, { root, data, content });
  await s.start();
  const f = { s };
  f.screen = (role, name) => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name), (res, done) => {
    const sc = { messages: [], raw: "", name }; let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => {
      rest += chunk; sc.raw += chunk;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
        const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue;
        sc.messages.push(m); if (m.type === "hello") { sc.hello = m; sc.id = m.you.connection; done(sc); }
      }
    });
    sc.state = () => sc.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
    sc.maps = () => sc.messages.filter(m => m.type === "catalog" || m.type === "hello").at(-1).catalog.maps.map(m => m.url);
  });
  f.act = async (sc, a) => (await fetch(s.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": sc.id }, body: JSON.stringify(a) })).status;
  f.status = async url => { const r = await fetch(s.base + url); await r.arrayBuffer(); return r.status; };
  return f;
}
const sheet = (id, name) => ({ id, name, cls: "Fighter", level: 1, hp: 10, hpMax: 10, ac: 12 });

test("a pack with a campaign.json and no door table: a map is a player's only once somebody has been there", async t => {
  const f = await pack(t, { manifest: true }), dm = await f.screen("dm", "Test DM");
  assert.deepEqual(dm.maps(), [START, CELLAR, VAULT], "the DM has every map");
  assert.equal(await f.act(dm, { type: "sheet", owner: "Player One", sheet: sheet("hero-001", "First Hero") }), 204);
  assert.equal(await f.act(dm, { type: "sheet", owner: "Player Two", sheet: sheet("hero-002", "Second Hero") }), 204);
  // the DM prepares the vault: its grid and a token shown there
  assert.equal(await f.act(dm, { type: "grid", url: VAULT, cols: 20 }), 204);
  assert.equal(await f.act(dm, { type: "add", map: VAULT, url: "/minion.svg", name: "Vault Keeper", kind: "monster", x: 0.5, y: 0.5 }), 204);
  const one = await f.screen("player", "Player One");
  assert.deepEqual(one.maps(), [START]);
  assert.ok(!one.raw.includes("Cellar") && !one.raw.includes("Sealed%20Vault") && !one.raw.includes("Vault Keeper"), "nothing of an unvisited map: no name, grid or token");
  assert.deepEqual([await f.status(START), await f.status(CELLAR), await f.status(VAULT)], [200, 404, 404]);
  // a player cannot reveal a map by wearing its picture
  assert.equal(await f.act(one, { type: "add", map: START, url: VAULT, name: "Peek", kind: "player", x: 0.5, y: 0.5 }), 204);
  assert.equal(await f.act(one, { type: "sheetPatch", id: "hero-001", patch: { token: VAULT } }), 204);
  await until("the token is on the board", () => dm.state().tokens.some(k => k.name === "Peek"));
  assert.match(dm.state().tokens.find(k => k.name === "Peek").url, /^\/letter\/P-\d+\.svg$/);
  assert.equal(dm.state().sheets.find(s => s.id === "hero-001").token, "");
  assert.equal(await f.status(VAULT), 404);
  // one hero is sent to the cellar: that map is revealed to every player, and stays revealed after the hero leaves
  assert.equal(await f.act(dm, { type: "room", id: "hero-001", url: CELLAR }), 204);
  await until("the cellar is in the player's catalog", () => one.maps().includes(CELLAR));
  assert.deepEqual(one.maps(), [START, CELLAR]);
  assert.deepEqual([await f.status(CELLAR), await f.status(VAULT)], [200, 404]);
  assert.equal(await f.act(dm, { type: "room", id: "hero-001", url: START }), 204);
  assert.equal(await f.status(CELLAR), 200);
  // the whole party moves to the vault: its grid and its shown token come with it
  assert.equal(await f.act(dm, { type: "map", url: VAULT }), 204);
  const st = await until("the vault reaches the player", () => { const s = one.state(); return s.map === VAULT && s.grid[VAULT] && s; });
  assert.ok(st.tokens.some(k => k.name === "Vault Keeper"));
  assert.deepEqual([one.maps(), await f.status(VAULT)], [[START, CELLAR, VAULT], 200]);
  // revealed maps are remembered across a restart
  await new Promise(r => setTimeout(r, 2200)); // the game is written within two seconds of a change
  await f.s.stop(); await f.s.start();
  assert.deepEqual((await f.screen("player", "Player One")).maps(), [START, CELLAR, VAULT]);
});

test("a pack without a campaign.json and without a door table keeps every map open, as before", async t => {
  const f = await pack(t, { manifest: false }), one = await f.screen("player", "Player One");
  assert.deepEqual(one.maps(), [START, CELLAR, VAULT]);
  assert.deepEqual([await f.status(START), await f.status(CELLAR), await f.status(VAULT)], [200, 200, 200]);
});
