// Who may ask for what. One table names what every route needs, and one function decides a request from the route and the
// person behind it (the principal). Pure: no state, no I/O. See docs/security-model.md.
//
// Needs, weakest first:
//   public  - anybody, signed in or not (the page itself, the sign-in routes, health and version)
//   player  - any signed-in person, a player or the DM
//   dm      - the DM only
//
// Modes (AUTH_MODE):
//   trusted   - the default for a home table. Every request is let through here exactly as before this module existed; the
//               routes keep their own checks (the DM connection, the optional DM_PASSPHRASE). Nothing changes for old games.
//   protected - every route is checked against the table below, on the server, before it runs.
"use strict";

const MODES = Object.freeze(["trusted", "protected"]);
const NEEDS = Object.freeze(["public", "player", "dm"]);
const RANK = { public: 0, player: 1, dm: 2 };
const PICTURE = /\.(png|jpe?g|webp|gif)$/i; // the pictures a player's page shows

// The table. Each row: a path (exact) or prefix (ends with "/"), the methods it covers (none: all), and the need.
// The first row that matches wins, so narrower rows come before wider ones. Paths are as the server sees them after the
// /api/v1/ alias is taken off (/api/v1/x is /api/x), except /api/v1/game/..., which keep their names.
const ROUTES = Object.freeze([
  // signing in
  { path: "/api/auth/session", need: "public" },
  { path: "/api/auth/login", need: "public" },
  { path: "/api/auth/logout", need: "public" },
  { prefix: "/api/auth/players", need: "dm" },
  { prefix: "/api/auth/sessions", need: "dm" },
  // about the server, no game data
  { path: "/api/health", need: "public" },
  { path: "/api/version", need: "public" },
  { path: "/api/openapi.json", need: "public" },
  { path: "/api/docs", need: "public" },
  { path: "/favicon.ico", need: "public" },
  // playing
  { path: "/api/events", need: "player" },
  { path: "/api/action", need: "player" },
  { path: "/api/catalog", need: "player" },
  { path: "/api/guest-name", need: "player" },
  { path: "/api/rules-catalog", need: "player" },
  { path: "/api/rules-catalog/entry", need: "player" },
  { path: "/api/upload", need: "player" },
  // the DM's own routes
  { prefix: "/api/local-ai/", need: "dm" },
  { path: "/api/hero-preview", need: "dm" },
  { path: "/api/darkness-door", need: "dm" },
  { path: "/api/exit-seal", need: "dm" },
  { path: "/api/room-light-state", need: "dm" },
  { path: "/api/map-configuration", need: "dm" },
  { prefix: "/api/map-setups/", need: "dm" },
  { path: "/api/map-manage", need: "dm" },
  { path: "/api/map-upload", need: "dm" },
  { path: "/api/v1/game/state", need: "dm" },
  { path: "/api/v1/game/backups", need: "dm" },
  { prefix: "/api/v1/game/backups/", need: "dm" },
  // files. A player's page fetches only pictures from the campaign pack (maps, tokens, monsters, the cover) and the player's
  // guide; every other campaign file (lair, monster, villain and NPC notes, DM Secrets, room setups) is the DM's, wherever it
  // is. Uploaded maps and token pictures are pictures. Rulebooks are the DM's unless the DM opens them to players
  // (AUTH_PLAYER_BOOKS=1). Monster profiles are only read by the DM's monster panel.
  { prefix: "/content/Player Guide/", need: "player" },
  { prefix: "/content/", need: p => (PICTURE.test(p) && !p.startsWith("/content/DM Secrets/") ? "player" : "dm") },
  { prefix: "/map-uploads/", need: "player" },
  { prefix: "/uploads/", need: "player" },
  { prefix: "/books/", need: (p, o) => (o.playerBooks ? "player" : "dm") },
  { prefix: "/monster-profiles/", need: "dm" },
  { prefix: "/srd/", need: "public" },      // the free rules (CC BY 4.0)
  { prefix: "/engine/", need: "public" },   // program code the page loads
  { prefix: "/letter/", need: "public" },   // a drawn letter, no game data
]);

// What a path needs. An /api/ path not in the table is the DM's (a route added later is closed until it is placed in the table);
// any other path is the page's own file (index.html, app.js, style.css...) and is public, so the sign-in screen can load.
// options.playerBooks: the DM opened the rulebooks to players (AUTH_PLAYER_BOOKS=1).
function requirement(method, p, options = {}) {
  const m = String(method || "GET").toUpperCase(), path = String(p || "/");
  for (const r of ROUTES) {
    if (r.methods && !r.methods.includes(m)) continue;
    if (r.path ? path === r.path : path.startsWith(r.prefix)) return typeof r.need === "function" ? r.need(path, options) : r.need;
  }
  return path.startsWith("/api/") ? "dm" : "public";
}

// The /api/v1/ alias, as the server applies it, so a caller may pass the path as it came in.
function routePath(p) {
  const path = String(p || "/");
  return path.startsWith("/api/v1/") && !/^\/api\/v1\/(game|v1)(\/|$)/.test(path) ? "/api/" + path.slice(8) : path;
}

// principal: null (nobody signed in) or { role: "dm" | "player", name }.
// Answers { ok: true } or { ok: false, status, code, message }: 401 when nobody is signed in, 403 when the person may not.
function decide({ mode = "trusted", need, principal = null } = {}) {
  if (mode !== "protected") return { ok: true };
  if (!NEEDS.includes(need)) need = "dm";
  if (need === "public") return { ok: true };
  if (!principal || (principal.role !== "dm" && principal.role !== "player"))
    return { ok: false, status: 401, code: "AUTH_REQUIRED", message: "Sign in to this game first." };
  if (RANK[principal.role === "dm" ? "dm" : "player"] < RANK[need])
    return { ok: false, status: 403, code: "DM_REQUIRED", message: "Only the DM can do that." };
  return { ok: true };
}

// A request in one call: the path as it came in, its method, the mode and the principal.
function check({ mode, method, path, principal, options }) {
  return decide({ mode, principal, need: requirement(method, routePath(path), options) });
}

// Hero ownership. A hero sheet (no role) is its owner's; a companion (an npc with companionOf) is its hero's owner's; the DM
// controls every sheet. heroOf(sheet) finds a companion's hero (the server passes its own lookup).
function controlsSheet(principal, sheet, heroOf = () => null) {
  if (!principal || !sheet) return false;
  if (principal.role === "dm") return true;
  const name = principal.name;
  if (!name) return false;
  if (!sheet.role) return sheet.owner === name;
  const hero = heroOf(sheet);
  return !!hero && !hero.role && hero.owner === name;
}

// The table as rows for the docs and the tests: [path or prefix*, need].
function matrix() {
  const say = { "/content/": "player for pictures, dm for everything else", "/books/": "dm (player with AUTH_PLAYER_BOOKS=1)" };
  return ROUTES.map(r => [r.path || r.prefix + "*", typeof r.need === "function" ? say[r.prefix] : r.need]);
}

// AUTH_MODE as written: unset or empty is trusted. A value that is neither mode is an error, never a quiet fall back to the
// open mode (a mistyped "protected" must not leave the game open).
function mode(value) {
  const m = String(value == null ? "" : value).trim().toLowerCase();
  if (!m) return "trusted";
  if (!MODES.includes(m)) throw new Error(`AUTH_MODE must be "trusted" or "protected", not "${String(value).slice(0, 40)}".`);
  return m;
}

module.exports = { MODES, NEEDS, ROUTES, requirement, routePath, decide, check, controlsSheet, matrix, mode };
