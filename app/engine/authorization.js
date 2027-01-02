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
// /api/v1/ alias is taken off (/api/v1/x is /api/x), except /api/v1/game/... and /api/v1/workshop/..., which keep their names.
const ROUTES = Object.freeze([
  // signing in
  { path: "/api/auth/session", need: "public" },
  { path: "/api/auth/login", need: "public" },
  { path: "/api/auth/logout", need: "public" },
  { prefix: "/api/auth/players", need: "dm" },
  { prefix: "/api/auth/dms", need: "dm" }, // and of the DMs only the server's own: authRoute asks
  { prefix: "/api/auth/sessions", need: "dm" },
  // about the server, no game data
  { path: "/api/health", need: "public" },
  { path: "/api/version", need: "public" },
  { path: "/api/capabilities", need: "public" }, // the answer is cut down to who asks (server-tools.js capabilities)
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
  { path: "/api/homebrew/by-creator", need: "player" }, // the game's homebrew by who made it, as the rules lists tell the asker
  { path: "/api/upload", need: "player" },
  { path: "/api/play/atlas", need: "player" },   // the region maps, as far as the asking screen may know them
  { path: "/api/saved-heroes", need: "player" },  // which of them a player is offered is decided by the server (savedHeroList)
  { prefix: "/api/saved-heroes/", need: "player" }, // hero files: only of a hero on that list; an imported one is the importer's own
  // the DM's own routes
  { prefix: "/api/local-ai/", need: "dm" },
  { path: "/api/hero-preview", need: "dm" },
  { path: "/api/darkness-door", need: "dm" },
  { path: "/api/exit-seal", need: "dm" },
  { path: "/api/room-light-state", need: "dm" },
  { path: "/api/map-configuration", need: "dm" },
  { path: "/api/elevation-ground", need: "dm" },   // the ground under the DM ruler's ends (area heights are the DM's)
  { path: "/api/cover", need: "dm" },              // cover advice between two tokens (Phase 16D), the DM's only
  { path: "/api/area", need: "dm" },               // who an area of effect touches (Phase 16E), the DM's only
  { prefix: "/api/map-setups/", need: "dm" },
  { path: "/api/map-manage", need: "dm" },
  { path: "/api/map-upload", need: "dm" },
  { path: "/api/map-projects", need: "dm" },       // rooms being drawn (docs/map-drafts.md)
  { prefix: "/api/map-projects/", need: "dm" },
  { path: "/api/builder/map", need: "dm" },        // the Map Builder's own page (docs/map-library.md)
  { prefix: "/api/builder/map/", need: "dm" },
  // the campaign library and the Campaign Creator (docs/campaign-creator.md): making, saving, uploading, exporting and importing
  { path: "/api/improvised", need: "dm" },         // improvised actions: settings, rulings, things on a map, the DM's log
  { prefix: "/api/creator", need: "dm" },
  { prefix: "/api/library/", need: "dm" },
  { path: "/api/builder", need: "dm" },            // what is made with the builders (docs/builder-library.md)
  { prefix: "/api/builder/", need: "dm" },
  { prefix: "/api/homebrew-builder/", need: "dm" }, // what the Homebrew Builder needs beside that library (docs/homebrew-builder.md)
  // the DM dashboard's games (Start, Resume, rename, duplicate, delete, DM key, save to library) and the trusted table's join
  // code routes: the DM's in protected mode, where everybody signs in instead (they were the DM's by the default row before)
  { path: "/api/games", need: "dm" },
  { path: "/api/games/running", need: "player" }, // its name, for whoever plays in it: a player adds a hero of their own from the Character Builder page
  { prefix: "/api/games/", need: "dm" },
  { path: "/api/join", need: "dm" },
  // the Workshop (docs/workshop.md, off unless WORKSHOP=1): what it can do is told to anybody in the game; the rest of it is the DM's
  { path: "/api/v1/workshop/capabilities", need: "player" },
  // (an invited creator is nobody of the game: the key they send is asked for by the route itself)
  { path: "/api/v1/workshop/inbox", need: "public" },
  { prefix: "/api/v1/workshop/inbox/", need: "public" },
  { path: "/api/v1/workshop/creators", need: "dm" },
  { prefix: "/api/v1/workshop/creators/", need: "dm" },
  { prefix: "/api/v1/workshop/submissions/", need: "dm" },
  { path: "/api/v1/workshop/imports", need: "dm" },
  { prefix: "/api/v1/workshop/imports/", need: "dm" },
  { path: "/api/v1/workshop/export", need: "dm" },
  { path: "/api/v1/workshop/rooms", need: "dm" },
  { path: "/api/v1/workshop/rooms/export", need: "dm" },
  { path: "/api/v1/workshop/browse", need: "dm" },
  { path: "/api/v1/workshop/browse/entry", need: "dm" },
  { path: "/api/v1/workshop/sources", need: "dm" },
  { prefix: "/api/v1/workshop/sources/", need: "dm" }, // and only of what that DM keeps: workshop-library.js asks
  { prefix: "/api/v1/workshop/games/", need: "dm" },
  { prefix: "/api/v1/workshop/creatures/", need: "dm" },
  { path: "/api/scaling", need: "dm" },          // monster scaling: the DM's settings, previews and kept numbers
  { path: "/api/scaling/preview", need: "dm" },
  { prefix: "/api/scaling/kept/", need: "dm" },
  { path: "/api/v1/game/state", need: "dm" },
  { path: "/api/v1/game/backups", need: "dm" },
  { prefix: "/api/v1/game/backups/", need: "dm" },
  // files. The campaign pack needs a signed-in person here; which of its files a player may have is decided file by file
  // when the file is asked for (contentAccess below: in both modes, from what the game has revealed). Uploaded maps and
  // token pictures are pictures. Rulebooks are the DM's unless the DM opens them to players (AUTH_PLAYER_BOOKS=1). Monster
  // profiles are only read by the DM's monster panel.
  { prefix: "/content/", need: "player" },
  { prefix: "/map-uploads/", need: "player" },
  { prefix: "/uploads/", need: "player" },
  { prefix: "/saved-heroes/", need: "player" },
  { prefix: "/books/", need: (p, o) => (o.playerBooks ? "player" : "dm") },
  { prefix: "/monster-profiles/", need: "dm" },
  { path: "/api/homebrew-pictures", need: "player" }, // the community homebrew's pictures; what is the DM's to know the route asks itself
  { prefix: "/homebrew-pictures/", need: "player" },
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
  return path.startsWith("/api/v1/") && !/^\/api\/v1\/(game|v1|workshop)(\/|$)/.test(path) ? "/api/" + path.slice(8) : path;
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
  const say = { "/books/": "dm (player with AUTH_PLAYER_BOOKS=1)" };
  return ROUTES.map(r => [r.path || r.prefix + "*", typeof r.need === "function" ? say[r.prefix] : r.prefix === "/content/" ? "player, then each file by contentAccess" : r.need]);
}

// ----- campaign files (/content/...): what a player's screen may fetch, file by file -----
// The repository is public, so this keeps play at the table honest; it is not secrecy. A player's screen may have:
//   guide     anything under "Player Guide/"
//   picture   a picture anywhere else that is not one of the kinds below (the cover, candy cards, theme pictures)
//   essence   an Essence card (Handouts/images/Essences/<type>.<picture>): once that type has been awarded
//   room      a picture under "Lairs/" (the room maps, whose file names carry the Devil's Die door number): only the map of a
//             room the game has revealed (a room without a door number is always revealed)
//   creature  a picture under "Monsters/", "NPCs/" or "Villain/" (art and tokens): once a token of that creature has been
//             shown on a board
//   note      a note the campaign opens to players (facts.openNotes, see contentNeed)
//   book      a book cover of the campaign's Library (campaign.json "library"): once the DM has shown that book to the players
// and nothing else: notes, the Monster List, lair notes, campaign data files (counterplay, room scenes, room checks, candy,
// map setups) and anything under "DM Secrets/" are the DM's. A refusal is a 404, the same answer as a file that is not there,
// so asking never tells a player that an undiscovered file exists.
const CREATURE_DIRS = ["monsters", "npcs", "villain"];
// The address as the file it names: each part decoded once, "." and empty parts dropped, ".." taken back, lower case (a
// case-insensitive disk serves "LAIRS/x.JPG" as "Lairs/x.jpg"). null when it is not a /content/ path or climbs out of it.
function contentPath(p) {
  const s = String(p == null ? "" : p).replace(/[?#].*$/, "");
  if (!s.startsWith("/content/")) return null;
  const out = [];
  for (const raw of s.slice(9).split("/")) {
    let part; try { part = decodeURIComponent(raw); } catch { return null; }
    for (const seg of part.split(/[\\/]/)) {
      if (seg === "" || seg === ".") continue;
      if (seg === "..") { if (!out.length) return null; out.pop(); } else out.push(seg.toLowerCase());
    }
  }
  return out.length ? out.join("/") : null;
}
const stem = name => name.replace(/\.[^.]*$/, "");
// The pictures a campaign keeps for the DM: content/dm-only-pictures.json, { "version": 1, "paths": [...] }, each path a picture
// or, ending in "/", a folder inside the campaign pack. dmOnlyPictures reads the parsed file into the lower-case list
// contentNeed takes; anything it cannot read as that gives an empty list. At most 500 paths.
// The file may also say "arrival": [{ "map": "<a map's name>", "paths": [...] }]: pictures (files, not folders) kept for the DM
// until the party has been on that map, and the players' from then on. They are in dmOnlyPictures' list too; arrivalPictures
// gives [{ map (lower case), paths }] for the server to add to facts.shown once the map is visited. At most 50 maps.
function listedPaths(list, folders) {
  const out = [];
  for (const raw of (Array.isArray(list) ? list : []).slice(0, 500)) {
    if (typeof raw !== "string" || !raw.trim() || raw.length > 300) continue;
    const rel = contentPath("/content/" + raw.split("/").map(encodeURIComponent).join("/")), folder = /\/\s*$/.test(raw);
    if (rel && (folders || !folder)) out.push(folder ? rel + "/" : rel);
  }
  return out;
}
function arrivalPictures(file) {
  if (!file || typeof file !== "object" || file.version !== 1 || !Array.isArray(file.paths) || !Array.isArray(file.arrival)) return [];
  const out = [];
  for (const e of file.arrival.slice(0, 50)) {
    if (!e || typeof e !== "object" || typeof e.map !== "string" || !e.map.trim() || e.map.length > 200) continue;
    const paths = listedPaths(e.paths, false);
    if (paths.length) out.push({ map: e.map.trim().toLowerCase(), paths });
  }
  return out;
}
function dmOnlyPictures(file) {
  if (!file || typeof file !== "object" || file.version !== 1 || !Array.isArray(file.paths)) return [];
  const out = listedPaths(file.paths, true);
  for (const e of arrivalPictures(file)) for (const p of e.paths) if (!out.includes(p)) out.push(p);
  return out.slice(0, 500);
}
function dmOnlyPicture(rel, list) {
  return !!rel && Array.isArray(list) && list.some(e => typeof e === "string" && (e.endsWith("/") ? rel.startsWith(e) : rel === e));
}
// rel: contentPath's answer. { kind, key }: key is what the facts are looked up by (the type, the room's path, the creature).
function contentKind(rel) {
  if (!rel) return { kind: "dm" };
  const parts = rel.split("/"), top = parts[0], file = parts[parts.length - 1];
  if (top === "dm secrets") return { kind: "dm" };
  if (top === "player guide" && parts.length > 1) return { kind: "guide" };
  if (!PICTURE.test(file)) return { kind: "dm" };
  if (rel.startsWith("handouts/images/essences/")) return { kind: "essence", key: stem(file) };
  if (top === "lairs") return { kind: "room", key: rel };
  if (CREATURE_DIRS.includes(top)) return { kind: "creature", key: stem(file).replace(/ token$/, "") };
  return { kind: "picture" };
}
// facts: what the game has revealed, all in lower case: { awarded: Set of Essence types, rooms: Set of room map paths
// (contentPath of the map's address), creatures: Set of creature names }. Missing facts reveal nothing.
// A campaign may also keep other pictures for the DM (dmOnlyPictures below): facts.dmOnly is its list and facts.shown the Set of
// picture paths on tokens the players are shown, which are theirs to load. Without a list every other picture is everybody's.
// facts.shown also holds the listed pictures the DM has shown by hand (the showContent action) and those whose map the party
// has reached (arrivalPictures).
// facts.openNotes: the Set of note paths a campaign lists for its players (campaign.json "extraNotes" with audience "players"
// whose own front matter says visibility: player-open; the server works it out), the handouts the DM has shown (extraNotes
// with reveal "dm"), and the manuscript notes of the Library's books the DM has shared. Never one under "DM Secrets/".
// facts.bookCovers: the Set of every Library book's cover path, and facts.shownCovers those of the books shown to the players;
// a listed cover is the DM's until its book is shown, and then the players' (even when the DM-only picture list has it).
function contentNeed(p, facts = {}) {
  const rel = contentPath(p), { kind, key } = contentKind(rel), has = set => !!set && typeof set.has === "function" && set.has(key);
  const isSet = set => !!set && typeof set.has === "function";
  if (kind === "picture" && isSet(facts.bookCovers) && facts.bookCovers.has(rel)) return isSet(facts.shownCovers) && facts.shownCovers.has(rel) ? "player" : "dm";
  if (kind === "dm" && rel && rel.split("/")[0] !== "dm secrets" && /\.md$/.test(rel) && facts.openNotes && typeof facts.openNotes.has === "function" && facts.openNotes.has(rel)) return "player";
  if (kind === "picture" && dmOnlyPicture(rel, facts.dmOnly) && !(facts.shown && typeof facts.shown.has === "function" && facts.shown.has(rel))) return "dm";
  if (kind === "guide" || kind === "picture") return "player";
  if (kind === "essence") return has(facts.awarded) ? "player" : "dm";
  if (kind === "room") return has(facts.rooms) ? "player" : "dm";
  if (kind === "creature") return has(facts.creatures) ? "player" : "dm";
  return "dm";
}
// One /content/ request. protected: the signed-in session decides (nobody signed in: 401, as every route). trusted: dm is
// whether the request carries the DM's content key for this game (the server's own check, never role=dm in the address).
// Answers { ok: true, need } or { ok: false, status, code, message, need }.
function contentAccess({ mode = "trusted", path, principal = null, dm = false, facts } = {}) {
  const need = contentNeed(path, facts);
  const isDm = mode === "protected" ? !!principal && principal.role === "dm" : !!dm;
  if (mode === "protected" && (!principal || (principal.role !== "dm" && principal.role !== "player")))
    return { ok: false, status: 401, code: "AUTH_REQUIRED", message: "Sign in to this game first.", need };
  if (isDm || need === "player") return { ok: true, need };
  return { ok: false, status: 404, code: "NOT_FOUND", message: "not found", need };
}

// AUTH_MODE as written: unset or empty is trusted. A value that is neither mode is an error, never a quiet fall back to the
// open mode (a mistyped "protected" must not leave the game open).
function mode(value) {
  const m = String(value == null ? "" : value).trim().toLowerCase();
  if (!m) return "trusted";
  if (!MODES.includes(m)) throw new Error(`AUTH_MODE must be "trusted" or "protected", not "${String(value).slice(0, 40)}".`);
  return m;
}

module.exports = { MODES, NEEDS, ROUTES, requirement, routePath, decide, check, controlsSheet, matrix, mode, contentPath, contentKind, contentNeed, contentAccess, dmOnlyPictures, dmOnlyPicture, arrivalPictures };
