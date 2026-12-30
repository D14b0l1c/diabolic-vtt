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
  ["/api/capabilities", 200, 200, 200],
  ["/api/v1/capabilities", 200, 200, 200],
  ["/api/openapi.json", 200, 200, 200],
  ["/engine/bundle.js", 200, 200, 200],
  ["/srd/rules.json", 200, 200, 200],
  ["/api/events", 401, 200, 200],
  ["/api/v1/events", 401, 200, 200],
  ["/api/action", 401, 200, 200],
  ["/api/catalog", 401, 200, 200],
  ["/api/rules-catalog", 401, 200, 200],
  ["/api/upload", 401, 200, 200],
  // the route gate lets any signed-in person ask for a campaign file; which files a player gets is the content matrix below
  ["/content/Lairs/images/00 Start map.png", 401, 200, 200],
  ["/content/DM Secrets/Plot.md", 401, 200, 200],
  ["/content/content/map-configs/hall.json", 401, 200, 200],
  ["/map-uploads/x.png", 401, 200, 200],
  ["/uploads/x.png", 401, 200, 200],
  ["/books/x.pdf", 401, 403, 200],
  ["/monster-profiles/ghoul.json", 401, 403, 200],
  ["/api/auth/players", 401, 403, 200],
  ["/api/auth/players/reset", 401, 403, 200],
  ["/api/auth/dms", 401, 403, 200],
  ["/api/auth/sessions", 401, 403, 200],
  ["/api/v1/workshop/capabilities", 401, 200, 200],
  ["/api/v1/workshop", 401, 403, 200],
  ["/api/v1/workshop/anything-else", 401, 403, 200],
  ["/api/v1/workshop/inbox", 200, 200, 200], // (the route itself asks for an invitation's key)
  ["/api/v1/workshop/inbox/sub-1/file", 200, 200, 200],
  ["/api/v1/workshop/sources/src_1/sharing", 401, 403, 200],
  ["/api/v1/workshop/creators", 401, 403, 200],
  ["/api/v1/workshop/creators/a1", 401, 403, 200],
  ["/api/v1/workshop/submissions/sub-1/import", 401, 403, 200],
  ["/api/workshop/capabilities", 401, 403, 200],
  ["/api/v1/game/state", 401, 403, 200],
  ["/api/v1/game/backups", 401, 403, 200],
  ["/api/v1/game/backups/import", 401, 403, 200],
  ["/api/local-ai/status", 401, 403, 200],
  ["/api/hero-preview", 401, 403, 200],
  ["/api/map-configuration", 401, 403, 200],
  ["/api/elevation-ground", 401, 403, 200],
  ["/api/cover", 401, 403, 200],
  ["/api/area", 401, 403, 200],
  ["/api/map-setups/export", 401, 403, 200],
  ["/api/map-manage", 401, 403, 200],
  ["/api/map-upload", 401, 403, 200],
  ["/api/map-projects", 401, 403, 200],
  ["/api/v1/map-projects/map-1/commands", 401, 403, 200],
  ["/api/map-projects/map-1/validate", 401, 403, 200],
  ["/api/map-projects/map-1/preview", 401, 403, 200],
  ["/api/map-projects/map-1/templates", 401, 403, 200],
  ["/api/map-projects/map-1/templates/tpl-1", 401, 403, 200],
  ["/api/map-projects/map-1/publish", 401, 403, 200],
  ["/api/map-projects/map-1/atlas", 401, 403, 200],
  ["/api/map-projects/map-1/atlas/publish", 401, 403, 200],
  ["/api/map-projects/map-1/rename", 401, 403, 200],
  ["/api/map-projects/map-1/boards/b-1", 401, 403, 200],
  ["/api/builder/map", 401, 403, 200],
  ["/api/v1/builder/map/import", 401, 403, 200],
  ["/api/builder/map/map-1/file", 401, 403, 200],
  ["/api/builder/map/map-1/add", 401, 403, 200],
  ["/api/play/atlas", 401, 200, 200],
  ["/api/improvised", 401, 403, 200],
  ["/api/darkness-door", 401, 403, 200],
  ["/api/exit-seal", 401, 403, 200],
  ["/api/room-light-state", 401, 403, 200],
  ["/api/v1/room-light-state", 401, 403, 200],
  ["/api/creator", 401, 403, 200],
  ["/api/creator/picture", 401, 403, 200],
  ["/api/creator/creature", 401, 403, 200],
  ["/api/creator/scaling", 401, 403, 200],
  ["/api/creator/monsters", 401, 403, 200],
  ["/api/creator/goal", 401, 403, 200],
  ["/api/creator/rule", 401, 403, 200],
  ["/api/library/campaigns", 401, 403, 200],
  ["/api/library/campaigns/rename", 401, 403, 200],
  ["/api/library/campaigns/duplicate", 401, 403, 200],
  ["/api/library/campaigns/delete", 401, 403, 200],
  ["/api/games", 401, 403, 200],
  ["/api/games/running", 401, 200, 200],
  ["/api/games/g-1a2b3c4d5e", 401, 403, 200],
  ["/api/games/g-1a2b3c4d5e/rename", 401, 403, 200],
  ["/api/games/g-1a2b3c4d5e/duplicate", 401, 403, 200],
  ["/api/games/g-1a2b3c4d5e/delete", 401, 403, 200],
  ["/api/library/import", 401, 403, 200],
  ["/api/library/export", 401, 403, 200],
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
  assert.deepEqual(rows.find(r => r[0] === "/content/*"), ["/content/*", "player, then each file by contentAccess"]);
  assert.ok(rows.every(r => typeof r[1] === "string"));
});

// ----- campaign files: Authz.contentAccess, file by file -----
// What the game has revealed in these rows: the Essence of Dread awarded, the room "03 Hall" revealed (the start room has no
// door number and is always among the rooms), a Ghoul token shown on a board.
const FACTS = { awarded: new Set(["essence of dread"]), rooms: new Set(["lairs/images/00 start map.png", "lairs/images/03 hall map.jpg"]), creatures: new Set(["ghoul"]) };
const content = (path, who, mode = "protected", dm = false) => {
  const r = Authz.contentAccess({ mode, path, principal: who, dm, facts: FACTS }); return r.ok ? 200 : r.status;
};
const E = s => "/content/Handouts/images/Essences/" + encodeURIComponent(s);
// path, then: protected nobody, protected player, protected DM, trusted player (or nobody), trusted with the DM's content key
const CONTENT_MATRIX = [
  // what players need
  ["/content/Player%20Guide/Player's%20Guide.md", 401, 200, 200, 200, 200],
  ["/content/Handouts/Mansion%20Cover.webp", 401, 200, 200, 200, 200],
  ["/content/Handouts/images/Candy/Candy%20of%20Speed.webp", 401, 200, 200, 200, 200],
  ["/content/Lairs/images/00%20Start%20map.png", 401, 200, 200, 200, 200],
  ["/content/Lairs/images/03%20Hall%20map.jpg", 401, 200, 200, 200, 200],
  ["/content/Monsters/images/Ghoul%20token.png", 401, 200, 200, 200, 200],
  ["/content/Monsters/images/Ghoul.webp", 401, 200, 200, 200, 200],
  [E("Essence of Dread.webp"), 401, 200, 200, 200, 200],
  // undiscovered Essences, however the address is spelled
  [E("Essence of Fear.webp"), 401, 404, 200, 404, 200],
  [E("essence of fear.WEBP"), 401, 404, 200, 404, 200],
  ["/content/handouts//IMAGES/./essences/Essence%20of%20Fear.png", 401, 404, 200, 404, 200],
  ["/content/Handouts/images/x/..%2fEssences/Essence%20of%20Fear.webp", 401, 404, 200, 404, 200],
  ["/content/Handouts/Essence.md", 401, 404, 200, 404, 200],
  // a lair not yet revealed (its file name carries its door number), the die-to-lair table, lair notes
  ["/content/Lairs/images/04%20Crypt%20map.jpg", 401, 404, 200, 404, 200],
  ["/content/LAIRS/images/04%20Crypt%20map.JPG", 401, 404, 200, 404, 200],
  ["/content/Lairs/03%20Hall.md", 401, 404, 200, 404, 200],
  ["/content/Handouts/Monster-List.md", 401, 404, 200, 404, 200],
  // creatures not yet shown, the DM's monster, villain and NPC notes
  ["/content/Monsters/images/Banshee%20token.png", 401, 404, 200, 404, 200],
  ["/content/Villain/images/Umbraeth.jpg", 401, 404, 200, 404, 200],
  ["/content/NPCs/images/Guide.jpg", 401, 404, 200, 404, 200],
  ["/content/Monsters/Ghoul.md", 401, 404, 200, 404, 200],
  ["/content/Villain/Plan.md", 401, 404, 200, 404, 200],
  // counterplay, room scenes and checks, candy, map setups, DM Secrets, story notes, anything unknown
  ["/content/content/counterplay.json", 401, 404, 200, 404, 200],
  ["/content/content/room-scenes.json", 401, 404, 200, 404, 200],
  ["/content/content/room-checks.json", 401, 404, 200, 404, 200],
  ["/content/content/candy.json", 401, 404, 200, 404, 200],
  ["/content/content/map-configs/hall.json", 401, 404, 200, 404, 200],
  ["/content/DM%20Secrets/Plot.md", 401, 404, 200, 404, 200],
  ["/content/DM%20Secrets/villain.png", 401, 404, 200, 404, 200],
  ["/content/Story%20&%20Rules/Storyline.md", 401, 404, 200, 404, 200],
  ["/content/Player%20Guide", 401, 404, 200, 404, 200],
  ["/content/../secret.png", 401, 404, 200, 404, 200],
  ["/content/%E0%A4%A.png", 401, 404, 200, 404, 200],
];

test("campaign files: each answers nobody, a player and the DM, in both modes, as the content matrix says", () => {
  for (const [p, nobody, player, dm, tPlayer, tDm] of CONTENT_MATRIX) {
    assert.deepEqual([content(p, NOBODY), content(p, PLAYER), content(p, DM), content(p, NOBODY, "trusted"), content(p, PLAYER, "trusted"), content(p, NOBODY, "trusted", true)],
      [nobody, player, dm, tPlayer, tPlayer, tDm], p);
    // protected: the session decides, never a pass a player's browser happens to hold
    assert.equal(content(p, PLAYER, "protected", true), player, p + " (protected, a pass is not a session)");
  }
});

test("campaign files: nothing revealed reveals nothing; a refusal is a 404, the same as a missing file", () => {
  for (const p of ["/content/Lairs/images/03%20Hall%20map.jpg", "/content/Monsters/images/Ghoul.webp", E("Essence of Dread.webp")])
    assert.equal(Authz.contentNeed(p), "dm", p + " without facts");
  assert.equal(Authz.contentNeed("/content/Handouts/Mansion%20Cover.webp"), "player");
  assert.deepEqual(Authz.contentAccess({ mode: "trusted", path: E("Essence of Fear.webp"), facts: FACTS }), { ok: false, status: 404, code: "NOT_FOUND", message: "not found", need: "dm" });
  assert.equal(Authz.contentPath("/content/a/%2e%2e/%2e%2e/b.png"), null, "climbing out of the pack is no file");
  assert.equal(Authz.contentPath("/content/A%5Cb/C.PNG"), "a/b/c.png");
  assert.deepEqual(Authz.contentKind("villain/images/umbraeth, lord of shadows token.png"), { kind: "creature", key: "umbraeth, lord of shadows" });
});

// ----- every /api route of server.js has a row of its own (Phase 12) -----
// The DM default keeps a forgotten route closed, but a forgotten route is still a mistake: a player route left out of the
// table is refused to players in protected mode. So every /api path server.js answers, written as a string or as the start of
// a route pattern, must be matched by an explicit row of the table. The few dashboard routes that are the DM's by the default
// on purpose (docs/dm-dashboard.md: "routes not listed in engine/authorization.js are the DM's") are named here, one by one;
// a new route is in neither list and fails this test until it is given a row (or added here with its reason).
// Phase 7: the dashboard's routes have rows of their own now, so no route falls to the DM by default. A route that should is
// named here with the reason.
const DM_BY_DEFAULT = new Map([]);
// the /api/ prefix, the /api/v1/ alias and the sign-in dispatcher (each of its routes is found and checked on its own)
const STRUCTURAL = new Set(["/api/", "/api/v1/", "/api/auth/"]);
function serverApiPaths() {
  const src = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8"), out = new Set();
  for (const m of src.matchAll(/"(\/api\/[^"\s]*)"/g)) out.add(m[1]);
  // route patterns: /^\/api\/games\/([^/]+)... gives "/api/games/" (the literal start of the pattern)
  for (const m of src.matchAll(/\/\^((?:\\\/[\w-]+)+(?:\\\/)?)/g)) { const p = m[1].replace(/\\\//g, "/"); if (p.startsWith("/api/")) out.add(p); }
  return [...out].filter(p => !STRUCTURAL.has(p)).sort();
}
const explicitRow = p => Authz.ROUTES.find(r => r.path ? r.path === p : p.startsWith(r.prefix));

test("every /api route server.js answers has an explicit row in the table (or is a named DM-by-default dashboard route)", () => {
  const paths = serverApiPaths();
  assert.ok(paths.length >= 60, "the scan finds the server's routes: " + paths.length);
  for (const p of ["/api/events", "/api/action", "/api/cover", "/api/elevation-ground", "/api/games/", "/api/v1/game/backups/"]) assert.ok(paths.includes(p), p + " is found");
  const missing = paths.filter(p => !explicitRow(p) && !DM_BY_DEFAULT.has(p));
  assert.deepEqual(missing, [], "routes with no row in engine/authorization.js ROUTES: give each one a row with its need");
  // the named ones really are routes still, really have no row, and really fall to the DM
  for (const p of DM_BY_DEFAULT.keys()) {
    assert.ok(paths.includes(p), p + " is still a route (remove it from DM_BY_DEFAULT)");
    assert.equal(explicitRow(p), undefined, p + " now has a row (remove it from DM_BY_DEFAULT)");
    assert.equal(Authz.requirement("GET", p), "dm", p);
  }
});

test("the strict route scan catches a new route left out of the table", () => {
  const src = 'if (p === "/api/new-player-thing") x(); const m = p.match(/^\\/api\\/brand-new\\/([^/]+)$/);';
  const found = [...src.matchAll(/"(\/api\/[^"\s]*)"/g)].map(m => m[1]).concat([...src.matchAll(/\/\^((?:\\\/[\w-]+)+(?:\\\/)?)/g)].map(m => m[1].replace(/\\\//g, "/")));
  assert.deepEqual(found, ["/api/new-player-thing", "/api/brand-new/"]);
  assert.deepEqual(found.filter(p => !explicitRow(p) && !DM_BY_DEFAULT.has(p)), found, "neither has a row, so the test above would fail");
});

// Every row the table has is still a route: a row for a route that is gone is a stale grant.
test("every /api row of the table is still answered by server.js", () => {
  const paths = serverApiPaths();
  const stale = Authz.ROUTES.map(r => r.path || r.prefix).filter(x => x.startsWith("/api/")).filter(x => !paths.some(p => p === x || p.startsWith(x)));
  assert.deepEqual(stale, []);
});
