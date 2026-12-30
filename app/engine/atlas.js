"use strict";
// The region map of a map project (docs/region-maps.md): its places, one inside another, their outlines on the picture of the place
// around them, the spots where one can leave or arrive (anchors) and the ways between those (links). Being inside a place on the
// map moves nobody: only a link does. Pure: checks what it is given, says what is wrong with it, and what players may know of it.
//   places:  [{ id, parentId?, kind, name, discovery, boardId? }]        boardId: the drawn room one stands in there
//   regions: [{ id, overviewId, placeId, points: [[x, y], ...] }]        an outline on overviewId's picture, 0 to 1000 each way
//   anchors: [{ id, boardId, name, at: [column, row], size: [columns, rows], heightFt? }]   heightFt: where it is not on the floor
//   links:   [{ id, from, to, name, minutes, party, secret?, needs?: [{ kind: "doorOpen", doorId } | { kind: "beenTo", placeId }] }]
//     more needs: { kind: "doorShut", doorId } (the other door of an airlock), { kind: "canSwim" | "canFly" | "canBreathe" } (the hero
//     itself, there where the way leads), { kind: "vesselAt", vesselId, stopId }. A link's gives: "water" | "vacuum": those who take it
//     get something to breathe there with, until they are back in the room it leaves from
//   start:   an anchor's id, or null
//   and only where there are any:
//   rules:    "warn" | "apply", what water and empty space do (engine/environment-rules.js); without it they are only described
//   vessels:  [{ id, placeId, helm: an anchor's id, stops: [{ id, name, minutes }], start: a stop's id }]   a place that moves
//   airlocks: [{ id, boardId, doors: [doorId, doorId] }]                 of which only one can be open
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Atlas = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const SCHEMA_VERSION = 1, SPAN = 1000;
  const LIMITS = Object.freeze({ places: 200, regions: 400, points: 100, anchors: 400, links: 800, needs: 4, depth: 12, vessels: 20, airlocks: 100, stops: 20 });
  const KINDS = Object.freeze(["world", "region", "settlement", "ocean", "island", "vessel", "building", "room", "other", "system", "station", "sky", "cave"]);
  const DISCOVERY = Object.freeze(["known", "visit"]); // on the players' map from the start, or once a hero has been there
  const PARTY = Object.freeze(["one", "together"]);    // each for itself, or everybody who stands there when all have agreed
  const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
  class AtlasError extends Error { constructor(code, message, ids = []) { super(message); this.name = "AtlasError"; this.code = code; this.ids = ids; } }
  const fail = (code, message, ids) => { throw new AtlasError(code, message, ids); };

  function record(o, required, optional, what) {
    if (!o || typeof o !== "object" || Array.isArray(o)) fail("BAD_ATLAS", what + " must be an object.");
    for (const k of Object.keys(o)) if (!required.includes(k) && !optional.includes(k)) fail("BAD_ATLAS", what + " has an unknown field: " + k.slice(0, 40) + ".");
    for (const k of required) if (!Object.prototype.hasOwnProperty.call(o, k)) fail("BAD_ATLAS", what + " has no " + k + ".");
  }
  const whole = (v, min, max, what, ids) => Number.isInteger(v) && v >= min && v <= max ? v : fail("BAD_ATLAS", what + " must be a whole number from " + min + " to " + max + ".", ids);
  const oneOf = (v, list, what, ids) => list.includes(v) ? v : fail("BAD_ATLAS", what + " must be one of: " + list.join(", ") + ".", ids);
  const nameOf = (v, what, ids) => typeof v === "string" && v.trim() && v.trim().length <= 80 && !/[\x00-\x1f\x7f<>]/.test(v) ? v.trim() : fail("BAD_ATLAS", what + " needs a name of 1 to 80 characters, without < or >.", ids);
  const pair = (v, make) => Array.isArray(v) && v.length === 2 ? v.map(make) : fail("BAD_ATLAS", "A place on a map is two numbers.");
  const CAN = Object.freeze(["canSwim", "canFly", "canBreathe"]);
  const EMPTY = Object.freeze({ schemaVersion: SCHEMA_VERSION, places: [], regions: [], anchors: [], links: [], start: null });

  // boards: Map of a board's id to { columns, rows }. A clean copy of the atlas, or an AtlasError.
  function validate(atlas, boards) {
    record(atlas, ["schemaVersion", "places", "regions", "anchors", "links", "start"], ["rules", "vessels", "airlocks"], "The region map");
    if (atlas.schemaVersion !== SCHEMA_VERSION) fail("BAD_VERSION", "This region map was made by another version of Diabolic VTT.");
    const seen = new Set(), table = (key, make) => {
      if (atlas[key] === undefined && ["vessels", "airlocks"].includes(key)) return new Map();
      if (!Array.isArray(atlas[key]) || atlas[key].length > LIMITS[key]) fail("TOO_MANY", "A region map holds at most " + LIMITS[key] + " " + key + ".");
      const out = new Map();
      for (const o of atlas[key]) {
        const id = o && o.id; if (typeof id !== "string" || !ID.test(id) || seen.has(id)) fail("BAD_ID", "Something in the region map has an id that cannot be used, or that is used twice.");
        seen.add(id); out.set(id, make(o, [id]));
      }
      return out;
    };
    const board = (id, ids) => typeof id === "string" && boards.has(id) ? id : fail("NO_BOARD", "A room of the region map is not in this project.", ids);
    const places = table("places", (p, ids) => {
      record(p, ["id", "kind", "name", "discovery"], ["parentId", "boardId"], "A place");
      return { id: p.id, ...(p.parentId !== undefined ? { parentId: p.parentId } : {}), kind: oneOf(p.kind, KINDS, "The kind of a place", ids), name: nameOf(p.name, "A place", ids), discovery: oneOf(p.discovery, DISCOVERY, "discovery", ids), ...(p.boardId !== undefined ? { boardId: board(p.boardId, ids) } : {}) };
    });
    const place = (id, ids) => typeof id === "string" && places.has(id) ? id : fail("NO_PLACE", "The region map names a place that is not on it.", ids);
    const rooms = new Set();
    for (const p of places.values()) {
      if (p.boardId) { if (rooms.has(p.boardId)) fail("TWICE", "A room can be one place only: “" + p.name + "” has the room of another place.", [p.id]); rooms.add(p.boardId); }
      let up = p, depth = 0;
      while (up.parentId !== undefined) { up = places.get(place(up.parentId, [p.id])); if (up === p || ++depth > LIMITS.depth) fail("BAD_INSIDE", "“" + p.name + "” cannot be inside itself, or more than " + LIMITS.depth + " places deep.", [p.id]); }
    }
    const regions = table("regions", (r, ids) => {
      record(r, ["id", "overviewId", "placeId", "points"], [], "An outline");
      if (place(r.overviewId, ids) === place(r.placeId, ids)) fail("BAD_ATLAS", "A place is not drawn on its own map.", ids);
      if (!Array.isArray(r.points) || r.points.length < 3 || r.points.length > LIMITS.points) fail("BAD_ATLAS", "An outline has 3 to " + LIMITS.points + " corners.", ids);
      const points = r.points.map(p => pair(p, v => whole(v, 0, SPAN, "A corner", ids)));
      if (Math.abs(points.reduce((n, [x, y], i) => { const [a, b] = points[(i + 1) % points.length]; return n + x * b - a * y; }, 0)) < 200) fail("BAD_ATLAS", "An outline has to enclose something.", ids);
      return { id: r.id, overviewId: r.overviewId, placeId: r.placeId, points };
    });
    const anchors = table("anchors", (a, ids) => {
      record(a, ["id", "boardId", "name", "at", "size"], ["heightFt"], "A spot");
      const { columns, rows } = boards.get(board(a.boardId, ids)), size = pair(a.size, v => whole(v, 1, 20, "The size of a spot", ids)), at = pair(a.at, v => whole(v, 0, 500, "The square of a spot", ids)), name = nameOf(a.name, "A spot", ids);
      if (at[0] + size[0] > columns || at[1] + size[1] > rows) fail("OFF_BOARD", "“" + name + "” lies outside its room.", ids);
      return { id: a.id, boardId: a.boardId, name, at, size, ...(a.heightFt !== undefined ? { heightFt: whole(a.heightFt, -500, 500, "The height of a spot", ids) } : {}) };
    });
    const anchor = (id, ids) => typeof id === "string" && anchors.has(id) ? id : fail("NO_ANCHOR", "A way needs a spot to leave from and one to arrive at.", ids);
    const door = (id, ids) => typeof id === "string" && ID.test(id) ? id : fail("BAD_ATLAS", "The region map names a door that cannot be used.", ids);
    const vessels = table("vessels", (v, ids) => {
      record(v, ["id", "placeId", "helm", "stops", "start"], [], "A ship");
      if (!Array.isArray(v.stops) || v.stops.length < 2 || v.stops.length > LIMITS.stops) fail("BAD_ATLAS", "A ship has 2 to " + LIMITS.stops + " places to lie at.", ids);
      const stops = v.stops.map(s => { record(s, ["id", "name", "minutes"], [], "A place to lie at"); if (typeof s.id !== "string" || !ID.test(s.id)) fail("BAD_ID", "A place to lie at has an id that cannot be used.", ids); return { id: s.id, name: nameOf(s.name, "A place to lie at", ids), minutes: whole(s.minutes, 0, 525600, "The time it takes to sail there, in minutes,", ids) }; });
      if (new Set(stops.map(s => s.id)).size !== stops.length || !stops.some(s => s.id === v.start)) fail("BAD_ATLAS", "A ship starts at one of the places it lies at.", ids);
      return { id: v.id, placeId: place(v.placeId, ids), helm: anchor(v.helm, ids), stops, start: v.start };
    });
    if (new Set([...vessels.values()].map(v => v.placeId)).size !== vessels.size) fail("TWICE", "A place can be one ship only.");
    const locked = new Set(), airlocks = table("airlocks", (a, ids) => {
      record(a, ["id", "boardId", "doors"], [], "An airlock"); const doors = pair(a.doors, d => door(d, ids));
      for (const d of doors) { if (locked.has(d)) fail("TWICE", "A door belongs to one airlock only, and an airlock has two.", ids); locked.add(d); }
      return { id: a.id, boardId: board(a.boardId, ids), doors };
    });
    if (atlas.rules !== undefined) oneOf(atlas.rules, ["warn", "apply"], "The rules", []);
    const links = table("links", (l, ids) => {
      record(l, ["id", "from", "to", "name", "minutes", "party"], ["secret", "needs", "gives"], "A way");
      if (anchors.get(anchor(l.from, ids)).boardId === anchors.get(anchor(l.to, ids)).boardId) fail("BAD_ATLAS", "A way leads from one room to another.", ids);
      if (l.secret !== undefined && l.secret !== true) fail("BAD_ATLAS", "secret is true or left out.", ids);
      const needs = l.needs === undefined ? [] : Array.isArray(l.needs) && l.needs.length <= LIMITS.needs ? l.needs : fail("TOO_MANY", "A way has at most " + LIMITS.needs + " conditions.", ids);
      return { id: l.id, from: l.from, to: l.to, name: nameOf(l.name, "A way", ids), minutes: whole(l.minutes, 0, 525600, "The time a way takes, in minutes,", ids), party: oneOf(l.party, PARTY, "Who goes", ids), ...(l.secret ? { secret: true } : {}), ...(l.gives !== undefined ? { gives: oneOf(l.gives, ["water", "vacuum"], "What a way gives", ids) } : {}),
        ...(needs.length ? { needs: needs.map(n => {
          if (n && n.kind === "doorOpen") { record(n, ["kind", "doorId"], [], "A condition"); return typeof n.doorId === "string" && ID.test(n.doorId) ? { kind: n.kind, doorId: n.doorId } : fail("BAD_ATLAS", "A condition names a door that cannot be used.", ids); }
          if (n && n.kind === "beenTo") { record(n, ["kind", "placeId"], [], "A condition"); return { kind: n.kind, placeId: place(n.placeId, ids) }; }
          if (n && n.kind === "doorShut") { record(n, ["kind", "doorId"], [], "A condition"); return { kind: n.kind, doorId: door(n.doorId, ids) }; }
          if (n && CAN.includes(n.kind)) { record(n, ["kind"], [], "A condition"); return { kind: n.kind }; }
          if (n && n.kind === "vesselAt") { record(n, ["kind", "vesselId", "stopId"], [], "A condition"); const v = vessels.get(n.vesselId); return v && v.stops.some(s => s.id === n.stopId) ? { kind: n.kind, vesselId: v.id, stopId: n.stopId } : fail("BAD_ATLAS", "A way waits for a ship at a place where it never lies.", ids); }
          return fail("BAD_ATLAS", "A condition is one this version does not know.", ids);
        }) } : {}) };
    });
    return { schemaVersion: SCHEMA_VERSION, places: [...places.values()], regions: [...regions.values()], anchors: [...anchors.values()], links: [...links.values()], start: atlas.start === null ? null : anchor(atlas.start, []),
      ...(atlas.rules ? { rules: atlas.rules } : {}), ...(vessels.size ? { vessels: [...vessels.values()] } : {}), ...(airlocks.size ? { airlocks: [...airlocks.values()] } : {}) };
  }

  // The rooms a hero who starts at `from` (an anchor's id) can come to, when every door is opened that can be: a Set of board ids.
  // cannotOpen: Set of door ids nobody at the table can open. A way that needs a place counts once that place has been reached;
  // of a ship, an airlock and what a hero can do it is supposed that they can.
  function reach(atlas, from, cannotOpen = new Set()) {
    const at = new Map(atlas.anchors.map(a => [a.id, a.boardId])), placeBoard = new Map(atlas.places.map(p => [p.id, p.boardId])), been = new Set(at.has(from) ? [at.get(from)] : []);
    for (let more = true; more;) {
      more = false;
      for (const l of atlas.links) {
        if (!been.has(at.get(l.from)) || been.has(at.get(l.to)) || (l.needs || []).some(n => n.kind === "doorOpen" ? cannotOpen.has(n.doorId) : n.kind === "beenTo" && !within(atlas, n.placeId).some(id => been.has(placeBoard.get(id))))) continue;
        been.add(at.get(l.to)); more = true;
      }
    }
    return been;
  }
  // a place and everything inside it: ids
  function within(atlas, id) { const out = [id]; for (let i = 0; i < out.length; i++) for (const p of atlas.places) if (p.parentId === out[i] && !out.includes(p.id)) out.push(p.id); return out; }

  // What the DM should know before it is played: [{ severity, code, message, ids }]. nameOfBoard(id); locked: Set of door ids.
  function findings(atlas, nameOfBoard, locked = new Set()) {
    const out = [], say = (severity, code, message, ids) => out.push({ severity, code, message, ids }), at = new Map(atlas.anchors.map(a => [a.id, a]));
    if (!atlas.links.length) say("error", "NO_WAYS", "There is no way from one room to another yet.", []);
    if (!atlas.start) say("error", "NO_START", "Say where the heroes start.", []);
    if (out.length) return out;
    for (const v of atlas.vessels || []) if (!placesOf(atlas, at.get(v.helm).boardId).includes(v.placeId)) say("error", "HELM_ASHORE", "The helm of “" + atlas.places.find(p => p.id === v.placeId).name + "” is not in one of its rooms.", [v.id]);
    if (out.length) return out;
    const used = new Set(atlas.links.flatMap(l => [at.get(l.from).boardId, at.get(l.to).boardId])), home = at.get(atlas.start).boardId, there = reach(atlas, atlas.start), sure = reach(atlas, atlas.start, locked);
    for (const id of used) {
      if (!there.has(id)) say("warning", "UNREACHABLE", "Nobody can come to “" + nameOfBoard(id) + "” from the start.", [id]);
      else if (!sure.has(id)) say("warning", "BEHIND_A_LOCK", "“" + nameOfBoard(id) + "” is reached only through a locked door. Check that the heroes can open it.", [id]);
      else if (id !== home && !atlas.anchors.some(a => a.boardId === id && reach(atlas, a.id).has(home))) say("warning", "NO_WAY_BACK", "There is no way back to the start from “" + nameOfBoard(id) + "”.", [id]);
    }
    return out;
  }

  // The place a room is, and the places around it: ids, the room's own first
  function placesOf(atlas, boardId) {
    const out = []; let p = atlas.places.find(x => x.boardId === boardId);
    while (p && !out.includes(p.id)) { out.push(p.id); const up = p.parentId; p = atlas.places.find(x => x.id === up); }
    return out;
  }
  // What players may see: the places known from the start or found (a Set of ids), and the outlines of those on a map of one of
  // those. Nothing says that there is more. here: Set of place ids the asking player's heroes are in.
  // about(boardId or undefined, placeId): what is told of a place, or "".
  function known(atlas, found, here = new Set(), about = () => "") {
    const open = new Set(atlas.places.filter(p => p.discovery === "known" || found.has(p.id)).map(p => p.id)), names = new Map([...open].map((id, i) => [id, i]));
    const upTo = p => { let up = p.parentId, n = 0; while (up !== undefined && !open.has(up) && n++ < LIMITS.depth) up = atlas.places.find(x => x.id === up).parentId; return up; };
    return { places: atlas.places.filter(p => open.has(p.id)).map(p => { const up = upTo(p), said = about(p.boardId, p.id); return { id: names.get(p.id), name: p.name, kind: p.kind, ...(up !== undefined ? { inside: names.get(up) } : {}), ...(said ? { about: said } : {}), ...(here.has(p.id) ? { here: true } : {}) }; }),
      outlines: atlas.regions.filter(r => open.has(r.overviewId) && open.has(r.placeId)).map(r => ({ on: names.get(r.overviewId), place: names.get(r.placeId), points: r.points })) };
  }

  return Object.freeze({ SCHEMA_VERSION, SPAN, LIMITS, KINDS, DISCOVERY, PARTY, CAN, EMPTY, AtlasError, validate, reach, within, findings, placesOf, known });
});
