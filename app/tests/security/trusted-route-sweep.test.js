// Run from repository root: node --test --test-concurrency=1 app/tests/security/*.test.js
// The trusted table's half of route-sweep.test.js. There the table of engine/authorization.js is not asked; every DM route
// has a check of its own, so this asks every one of them on a real server with every optional part on, in the two set-ups that
// have a key: a DM_PASSPHRASE, and a game started from the DM dashboard with its own DM key. Three people ask: a stranger who
// only says they are the DM, a player at the table who says so too, and the DM. The first two are never answered, the DM is
// never refused. The routes are read from server.js, so one added later is asked as well; what is open to all without a
// key is named here with its reason, so nothing is opened by accident.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Authz = require("../../engine/authorization.js");
const { game } = require("../auth-kit.js");

const PASS = "lantern and key", ON = { WORKSHOP: "1", BUILDERS: "1", MAP_BUILDER: "1" };
function routes() {
  const src = fs.readFileSync(path.join(__dirname, "../../server.js"), "utf8"), out = new Set();
  for (const m of src.matchAll(/"(\/api\/[^"\s]*)"/g)) out.add(m[1]);
  for (const m of src.matchAll(/\/\^((?:\\\/[\w-]+)+(?:\\\/)?)/g)) { const p = m[1].replace(/\\\//g, "/"); if (p.startsWith("/api/")) out.add(p); }
  for (const p of ["/api/", "/api/v1/", "/api/auth/", "/api/events"]) out.delete(p);
  return [...out].map(p => (p.endsWith("/") ? p + "sweep-probe" : p)).filter(p => Authz.requirement("GET", Authz.routePath(p)) === "dm").sort();
}
// answers that say nothing of the game and change nothing: the wrong method, sign-ins that are off here, an address that is not there
const EMPTY = new Set(["METHOD_NOT_ALLOWED", "AUTH_OFF", "NOT_FOUND"]);
// open to everybody, whatever the keys: the join screen asks which game is running, and joins it with its code
const JOINING = new Set(["GET /api/games/running", "GET /api/join", "POST /api/join"]);
// without a DM_PASSPHRASE whoever reaches the dashboard may use it, and the builders' own library with it: neither belongs to a
// game (docs/security-model.md, docs/map-library.md, the honor system of a trusted table)
const DASHBOARD = p => /^\/api\/(games|library|builder|homebrew-builder)(\/|$)/.test(p);

async function sweep(s, { stranger, player, dm }, open) {
  const list = routes(), wrong = [], opened = new Set(); let refused = 0;
  assert.ok(list.length >= 60, "routes found: " + list.length);
  // the DM goes last, since a DM's POST may change the game
  for (const [who, headers] of [["stranger", stranger], ["player", player], ["dm", dm]]) for (const p of list) for (const method of ["GET", "POST"]) {
    const [status, body] = await s.req(p, { method, headers, ...(method === "POST" ? { body: {} } : {}) }), code = (body && body.error && body.error.code) || "", at = method + " " + p;
    if (status >= 500) wrong.push(`${at} as ${who}: ${status}`);
    if (who === "dm") { if (status === 401 || status === 403) wrong.push(`${at} refuses the DM: ${status} ${code}`); continue; }
    if (status === 401 || status === 403) refused++;
    else if (JOINING.has(at) || EMPTY.has(code)) continue;
    else if (open(p)) opened.add(at);
    else wrong.push(`${at} answers a ${who}: ${status} ${code}`);
  }
  assert.deepEqual(wrong, []);
  return { routes: list.length, refused, opened: [...opened].sort() };
}
const claim = { "x-role": "dm", "x-name": "DM" }; // a name or a role is not a key

test("trusted table with a DM_PASSPHRASE: every DM route refuses a stranger and a player who say they are the DM, and answers the DM", { timeout: 120000 }, async t => {
  const s = await game(t, { mode: "trusted", env: { ...ON, DM_PASSPHRASE: PASS } });
  const dm = await s.screen(null, "role=dm&name=DM&key=" + encodeURIComponent(PASS)), player = await s.screen(null, "role=player&name=Brin");
  assert.equal(dm.hello.you.dm, true); assert.equal(player.hello.you.dm, false);
  const r = await sweep(s, { stranger: claim, player: { ...claim, "x-connection": player.hello.you.connection }, dm: { "x-connection": dm.hello.you.connection, "x-dm-key": PASS } }, () => false);
  t.diagnostic(JSON.stringify(r));
});

test("a dashboard game with its own DM key: every DM route of the game refuses a stranger and a player with the join code, and answers the DM", { timeout: 120000 }, async t => {
  const s = await game(t, { mode: "trusted", env: ON });
  const put = (rel, v) => { const f = path.join(s.data, "campaigns", "custom", "moor-tales", ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, v); };
  put("campaign.json", JSON.stringify({ version: 1, ruleset: "5e-2014", id: "moor-tales", title: "Moor Tales", description: "For the tests.", features: {}, templateVersion: 1, status: "published" }));
  fs.cpSync(path.join(s.content, "Lairs"), path.join(s.data, "campaigns", "custom", "moor-tales", "Lairs"), { recursive: true });
  const [status, made] = await s.req("/api/games", { method: "POST", body: { campaign: "custom/moor-tales", name: "Moor night" } });
  assert.equal(status, 201, JSON.stringify(made));
  const dm = await s.screen(null, "role=dm&name=DM&gamekey=" + encodeURIComponent(made.dmKey)), player = await s.screen(null, "role=player&name=Brin&code=" + made.game.joinCode);
  assert.equal(dm.hello.you.dm, true); assert.equal(player.hello.you.dm, false);
  const r = await sweep(s, { stranger: claim, player: { ...claim, "x-connection": player.hello.you.connection, "x-game-key": made.game.joinCode }, dm: { "x-connection": dm.hello.you.connection, "x-game-key": made.dmKey } }, DASHBOARD);
  t.diagnostic(JSON.stringify(r));
  // the key of the game stays needed for the game itself on the dashboard
  for (const p of ["/api/games/" + made.game.id + "/resume", "/api/games/" + made.game.id + "/save-to-library", "/api/games/" + made.game.id + "/rename", "/api/games/" + made.game.id + "/delete"])
    assert.equal((await s.req(p, { method: "POST", body: { name: "Mine" }, headers: { ...claim, "x-connection": player.hello.you.connection } }))[0], 403, p);
});
