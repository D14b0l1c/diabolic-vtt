// engine/authorization.js: what every route needs, decided for nobody, a player and the DM, in both modes. The table is also
// checked against the routes server.js really has, so a new route cannot be added without a place in it.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Authz = require("../engine/authorization.js");

const NOBODY = null, PLAYER = { role: "player", name: "Brin" }, DM = { role: "dm", name: "DM" };
const ask = (path, principal, method = "GET") => { const r = Authz.check({ mode: "protected", method, path, principal }); return r.ok ? 200 : r.status; };

// path, then the answer for nobody, a player, the DM
const MATRIX = [
  ["/", 200, 200, 200],
  ["/app.js", 200, 200, 200],
  ["/style.css", 200, 200, 200],
  ["/api/auth/session", 200, 200, 200],
  ["/api/auth/login", 200, 200, 200],
  ["/api/auth/logout", 200, 200, 200],
  ["/api/health", 200, 200, 200],
  ["/api/version", 200, 200, 200],
  ["/api/v1/version", 200, 200, 200],
  ["/api/openapi.json", 200, 200, 200],
  ["/engine/bundle.js", 200, 200, 200],
  ["/srd/rules.json", 200, 200, 200],
  ["/api/events", 401, 200, 200],
  ["/api/v1/events", 401, 200, 200],
  ["/api/action", 401, 200, 200],
  ["/api/catalog", 401, 200, 200],
  ["/api/rules-catalog", 401, 200, 200],
  ["/api/upload", 401, 200, 200],
  ["/content/Lairs/images/00 Start map.png", 401, 200, 200],
  ["/content/Monsters/images/Ghoul.JPG", 401, 200, 200],
  ["/content/Player Guide/Start.md", 401, 200, 200],
  ["/content/DM Secrets/Plot.md", 401, 403, 200],
  ["/content/DM Secrets/villain.png", 401, 403, 200],
  ["/content/Lairs/Crypt.md", 401, 403, 200],
  ["/content/Monsters/Ghoul.md", 401, 403, 200],
  ["/content/Villain/Plan.md", 401, 403, 200],
  ["/content/content/map-configs/hall.json", 401, 403, 200],
  ["/content/room-scenes.json", 401, 403, 200],
  ["/map-uploads/x.png", 401, 200, 200],
  ["/uploads/x.png", 401, 200, 200],
  ["/books/x.pdf", 401, 403, 200],
  ["/monster-profiles/ghoul.json", 401, 403, 200],
  ["/api/auth/players", 401, 403, 200],
  ["/api/auth/players/reset", 401, 403, 200],
  ["/api/auth/sessions", 401, 403, 200],
  ["/api/v1/game/state", 401, 403, 200],
  ["/api/v1/game/backups", 401, 403, 200],
  ["/api/v1/game/backups/import", 401, 403, 200],
  ["/api/local-ai/status", 401, 403, 200],
  ["/api/hero-preview", 401, 403, 200],
  ["/api/map-configuration", 401, 403, 200],
  ["/api/map-setups/export", 401, 403, 200],
  ["/api/map-manage", 401, 403, 200],
  ["/api/map-upload", 401, 403, 200],
  ["/api/darkness-door", 401, 403, 200],
  ["/api/exit-seal", 401, 403, 200],
  ["/api/room-light-state", 401, 403, 200],
  ["/api/v1/room-light-state", 401, 403, 200],
  ["/api/something-new", 401, 403, 200],
];

test("protected mode: every route answers nobody, a player and the DM as the table says", () => {
  for (const [p, nobody, player, dm] of MATRIX)
    assert.deepEqual([ask(p, NOBODY), ask(p, PLAYER), ask(p, DM)], [nobody, player, dm], p);
});

test("rulebooks: the DM's unless opened to players with AUTH_PLAYER_BOOKS=1", () => {
  const open = { playerBooks: true };
  assert.equal(Authz.check({ mode: "protected", method: "GET", path: "/books/x.pdf", principal: PLAYER, options: open }).ok, true);
  assert.equal(Authz.check({ mode: "protected", method: "GET", path: "/books/x.pdf", principal: NOBODY, options: open }).status, 401);
  assert.equal(Authz.check({ mode: "protected", method: "GET", path: "/books/x.pdf", principal: PLAYER }).status, 403);
});

test("trusted mode lets everything through to the routes' own checks, as before", () => {
  for (const [p] of MATRIX) for (const who of [NOBODY, PLAYER, DM])
    assert.equal(Authz.check({ mode: "trusted", method: "GET", path: p, principal: who }).ok, true, p);
});

test("refusals are JSON-ready: 401 AUTH_REQUIRED for nobody, 403 DM_REQUIRED for a player", () => {
  assert.deepEqual(Authz.decide({ mode: "protected", need: "player" }), { ok: false, status: 401, code: "AUTH_REQUIRED", message: "Sign in to this game first." });
  assert.deepEqual(Authz.decide({ mode: "protected", need: "dm", principal: PLAYER }), { ok: false, status: 403, code: "DM_REQUIRED", message: "Only the DM can do that." });
  assert.equal(Authz.decide({ mode: "protected", need: "player", principal: { role: "admin" } }).status, 401, "an unknown role is nobody");
  assert.equal(Authz.decide({ mode: "protected", need: "nonsense", principal: PLAYER }).status, 403, "an unknown need is the DM's");
});

test("AUTH_MODE: unset is trusted; a value that is neither mode stops the server instead of leaving it open", () => {
  assert.equal(Authz.mode(undefined), "trusted");
  assert.equal(Authz.mode(""), "trusted");
  assert.equal(Authz.mode(" Protected "), "protected");
  assert.equal(Authz.mode("trusted"), "trusted");
  assert.throws(() => Authz.mode("protect"), /AUTH_MODE must be/);
  assert.throws(() => Authz.mode("off"), /AUTH_MODE must be/);
});

test("hero ownership: a player controls their own hero and its companions; the DM controls every sheet", () => {
  const hero = { id: "h1", owner: "Brin" }, other = { id: "h2", owner: "Rowan" };
  const wolf = { id: "w1", role: "npc", companionOf: "h1" }, ghoul = { id: "m1", role: "monster" };
  const heroOf = s => [hero, other].find(h => h.id === s.companionOf) || null;
  assert.equal(Authz.controlsSheet(PLAYER, hero, heroOf), true);
  assert.equal(Authz.controlsSheet(PLAYER, other, heroOf), false);
  assert.equal(Authz.controlsSheet(PLAYER, wolf, heroOf), true);
  assert.equal(Authz.controlsSheet(PLAYER, ghoul, heroOf), false);
  assert.equal(Authz.controlsSheet({ role: "player", name: "" }, { owner: "" }), false, "no name owns nothing");
  assert.equal(Authz.controlsSheet(NOBODY, hero), false);
  for (const s of [hero, other, wolf, ghoul]) assert.equal(Authz.controlsSheet(DM, s), true);
});

test("every route server.js answers has a row of its own or is covered by the DM default", () => {
  const src = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
  const seen = new Set();
  for (const m of src.matchAll(/p\s*===\s*"(\/[^"]*)"|p\.startsWith\("(\/[^"]*)"\)/g)) seen.add(m[1] || m[2]);
  const rows = new Set(Authz.ROUTES.map(r => r.path || r.prefix));
  const open = [...seen].filter(p => p.startsWith("/api/") && p !== "/api/v1/" && !rows.has(p) && !Authz.ROUTES.some(r => r.prefix && p.startsWith(r.prefix)));
  // anything left falls to the DM default, which is safe; it must not be a route players use
  for (const p of open) assert.equal(Authz.requirement("GET", p), "dm", p);
  for (const p of ["/api/events", "/api/action", "/api/upload", "/api/catalog"]) assert.ok(seen.has(p), p + " is still a route");
});

test("the matrix lists every row for the docs", () => {
  const rows = Authz.matrix();
  assert.equal(rows.length, Authz.ROUTES.length);
  assert.deepEqual(rows.find(r => r[0] === "/content/*"), ["/content/*", "player for pictures, dm for everything else"]);
  assert.ok(rows.every(r => typeof r[1] === "string"));
});
