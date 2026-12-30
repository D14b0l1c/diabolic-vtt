// The tools a server offers (docs/dm-dashboard.md, Choosing the tools). The host names them once, in the environment, when the
// server starts; without that the server is the complete application. This is about the server, not about a campaign (its own
// feature switches are campaign-manifest.js) and not about a person (who may do what is authorization.js): a tool that is on
// gives nobody a right, and a tool that is off takes no content away. Pure: no state, no I/O.
"use strict";
const MapSetupBundle = require("./map-setup-bundle.js");

// Every tool: its name in a sentence, and the tools it cannot work without. The room setup tools, the guided builder and the
// Campaign Creator all work inside a game of the tabletop, so each needs play; the Creator's maps are made with the map tools.
const TOOLS = Object.freeze({
  play: { label: "The table", needs: [] },
  maps: { label: "Room setup and map editing", needs: ["play"] },
  characters: { label: "The guided character builder", needs: ["play"] },
  creator: { label: "The Campaign Creator", needs: ["play", "maps"] },
});
const NAMES = Object.freeze(Object.keys(TOOLS)), VARIABLE = "SERVER_TOOLS";

// The variable as written: names with commas between them. Unset or empty: every tool. Anything that cannot be meant is an
// error that stops the start, never a guess at what the host wanted.
function parse(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text) return new Set(NAMES);
  const names = text.toLowerCase().split(",").map(n => n.trim()).filter(Boolean), unknown = names.find(n => !Object.hasOwn(TOOLS, n));
  if (unknown !== undefined) throw new Error(`${VARIABLE} names a tool this server does not have: "${unknown.slice(0, 40)}". The tools are ${NAMES.join(", ")}. Leave it empty for all of them.`);
  if (!names.length) throw new Error(`${VARIABLE} names no tool. The tools are ${NAMES.join(", ")}. Leave it empty for all of them.`);
  const on = new Set(NAMES.filter(n => names.includes(n)));
  for (const n of on) for (const need of TOOLS[n].needs)
    if (!on.has(need)) throw new Error(`${VARIABLE}: ${n} does not work without ${need}. Add ${need}, or leave ${n} out.`);
  return on;
}

// ----- what belongs to which tool -----
// The one table a switched-off tool is refused by. Whatever is not here is play. tests/server-tools.test.js reads the routes
// and actions of server.js and fails when one is neither here nor in its list of what play has.
// A route row: a path (exact) or prefix, the methods (none: all), and who the route itself lets in, by the name of the server's
// own check. Somebody that check refuses is still answered by the route, exactly as with every tool on.
//   dm         the DM's connection (mapDM)
//   dashboard  the DM dashboard's authority
//   library    the dashboard's authority and the right to change the library
// inside: only part of the route belongs to the tool, or its own check needs what the request names. The route asks for this
// row itself, once it knows; the words say which part.
const ROUTES = Object.freeze([
  { tool: "maps", path: "/api/map-upload", methods: ["POST"], who: "dm" },
  { tool: "maps", path: "/api/map-manage", methods: ["POST"], who: "dm" },
  { tool: "maps", prefix: "/api/map-setups/", methods: ["GET", "POST"], who: "dm" },
  { tool: "maps", prefix: "/api/map-projects", who: "dm" },
  { tool: "maps", prefix: "/api/builder/map", who: "dashboard" },
  { tool: "maps", path: "/api/map-configuration", methods: ["POST"], inside: "a change to the setup itself; vision on or off, and opening, locking or revealing a door, are play" },
  { tool: "creator", prefix: "/api/creator", who: "dm" },
  { tool: "creator", path: "/api/library/campaigns", methods: ["POST"], who: "dashboard" },
  { tool: "creator", path: "/api/library/campaigns/rename", methods: ["POST"], who: "library" },
  { tool: "creator", path: "/api/library/campaigns/duplicate", methods: ["POST"], who: "library" },
  { tool: "creator", path: "/api/library/campaigns/delete", methods: ["POST"], who: "library" },
  { tool: "creator", path: "/api/games", methods: ["POST"], inside: "a Create session (mode authoring)" },
  { tool: "creator", path: "/api/games/{id}/resume", methods: ["POST"], inside: "a Create session" },
  { tool: "creator", path: "/api/games/{id}/save-to-library", methods: ["POST"], inside: "for the DM of that game" },
]);
// POST /api/action: a type, its tool, and (when) the part of it that belongs to the tool, from the action and what the server
// knows: { stored: the sheet it is about, own: may this sender change the custom entry it names }.
const ACTIONS = Object.freeze({
  grid: { tool: "maps" },
  gridStyle: { tool: "maps" },
  customAdd: { tool: "characters" },
  customEdit: { tool: "characters", when: (a, f) => f.own, part: "an entry the sender may change" },
  customRemove: { tool: "characters", when: (a, f) => f.own, part: "an entry the sender may change" },
  sheet: { tool: "characters", when: (a, f) => builderSave(a.sheet, f.stored), part: "a build that is new or changed; a sheet without one, or with the build it has, is play" },
  sheetClasses: { tool: "characters", when: (a, f) => !!(f.stored && f.stored.build), part: "the classes of a built hero" },
});
// What a build says, without the numbers typed over it on the sheet and the carried notes: those are the sheet's, not the builder's.
const choices = build => { const { overrides, inventoryNotes, ...rest } = build; return JSON.stringify(rest, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v)); };
function builderSave(sheet, stored) {
  const b = sheet && sheet.build;
  return b != null && !(stored && stored.build && typeof b === "object" && choices(b) === choices(stored.build));
}
// A room setup saved with nothing changed but its doors: opened or closed, locked or unlocked, a secret door shown to the
// players. The DM does that in play, and the page sends it as a save of the whole setup. before, after: checked setups.
function doorsOnly(before, after) {
  if (!before || !after) return false;
  const old = before.vision.doors, now = after.vision.doors;
  if (old.length !== now.length || now.some((d, i) => d.secret && !old[i].secret)) return false; // a door is not hidden in play
  const rest = c => JSON.stringify({ ...c, vision: { ...c.vision, doors: c.vision.doors.map(({ state, locked, secret, ...d }) => d) } });
  return rest(before) === rest(after);
}

// The row a request is refused by before its route runs, or null (inside rows are the route's to ask for).
const routeRow = (method, p) => ROUTES.find(r => !r.inside && (!r.methods || r.methods.includes(method)) && (r.path ? r.path === p : p.startsWith(r.prefix))) || null;
const insideRow = p => ROUTES.find(r => r.inside && r.path === p);
// The refusal every switched-off tool is answered with.
const refusal = tool => ({ status: 409, code: "TOOL_DISABLED", message: TOOLS[tool].label + " is switched off on this server." });

// ----- GET /api/capabilities -----
// The files a server takes in and gives out for another server, each with the tool it belongs to. All are the DM's.
const formats = campaignVersion => [
  { id: "campaign", tool: "play", file: "zip", version: campaignVersion, import: true, export: true },
  { id: "saved-game", tool: "play", file: "json", import: true, export: true },
  { id: MapSetupBundle.FORMAT, tool: "maps", file: "json", version: MapSetupBundle.VERSION, import: true, export: true },
];
// on: the server's tools. asks: who asks, { dm, player } (the DM is both). A tool that is off and one that is not for the
// asker read the same: false.
function capabilities(on, asks, campaignVersion) {
  const mine = { play: true, maps: asks.dm, characters: asks.player, creator: asks.dm };
  return { tools: Object.fromEntries(NAMES.map(n => [n, on.has(n) && !!mine[n]])), workspace: "play",
    formats: asks.dm ? formats(campaignVersion).filter(f => on.has(f.tool)).map(({ tool, ...f }) => f) : [] };
}

module.exports = { VARIABLE, TOOLS, NAMES, parse, ROUTES, ACTIONS, routeRow, insideRow, refusal, builderSave, doorsOnly, capabilities };
