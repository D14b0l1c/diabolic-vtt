"use strict";
// A drawn room: what the DM draws and edits, kept apart from the room setup the game plays (engine/scene-compile.js makes the
// one from the other; docs/map-scenes.md describes the fields). Pure, for the page and the server: validateScene gives back a
// checked copy with its fields in a fixed order, or throws a SceneError that names what is wrong and where.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./scene-geometry.js"));
  else root.SceneModel = factory(root.SceneGeometry);
})(typeof globalThis === "object" ? globalThis : this, function (Geometry) {
  const SCHEMA_VERSION = 1;
  const LIMITS = Object.freeze({ bytes: 8 * 1024 * 1024, entities: 10000, layers: 64, packs: 64, columns: 120, rows: 120, pixelsPerSquare: 256,
    imageSide: 16000, imagePixels: 64000000, elevationFt: 1000000000, points: 32, outline: 200, layerName: 40 }); // points: corners that matter in play; outline: of what is only painted
  // Ids are given once and never changed; a name shown to people is something else. 40 characters fit every id of a room setup.
  const ID = /^[a-z0-9][a-z0-9-]{0,39}$/, VERSION = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/;

  class SceneError extends Error {
    constructor(code, message, ids = []) { super(message); this.name = "SceneError"; this.code = code; this.ids = ids; }
  }
  const fail = (code, message, ...ids) => { throw new SceneError(code, message, ids); };

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  // label: what the sentence calls the thing; ids: the entity it is in
  function record(o, required, optional, label, ...ids) {
    if (!o || typeof o !== "object" || Array.isArray(o) || ![Object.prototype, null].includes(Object.getPrototypeOf(o))) fail("BAD_FIELDS", label + " must be an object.", ...ids);
    for (const k of Reflect.ownKeys(o)) if (!required.includes(k) && !optional.includes(k)) fail("BAD_FIELDS", label + " has an unknown field: " + String(k) + ".", ...ids);
    for (const k of required) if (!own(o, k)) fail("BAD_FIELDS", label + " has no " + k + ".", ...ids);
  }
  function list(v, max, label) {
    if (!Array.isArray(v)) fail("BAD_FIELDS", label + " must be a list.");
    if (v.length > max) fail("TOO_MANY", label + ": at most " + max + ".");
    return Array.from(v); // a hole becomes undefined, which no check below lets through
  }
  function whole(v, min, max, label, ...ids) {
    if (!Number.isInteger(v) || v < min || v > max) fail("BAD_NUMBER", label + " must be a whole number from " + min + " to " + max + ".", ...ids);
    return v || 0; // -0 is 0
  }
  function number(v, min, max, label) {
    if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) fail("BAD_NUMBER", label + " must be a number from " + min + " to " + max + ".");
    return v || 0;
  }
  function oneOf(v, choices, label, ...ids) {
    if (!choices.includes(v)) fail("BAD_CHOICE", label + " must be " + choices.join(" or ") + ".", ...ids);
    return v;
  }
  function flag(v, label, ...ids) {
    if (typeof v !== "boolean") fail("BAD_CHOICE", label + " must be true or false.", ...ids);
    return v;
  }
  function id(v, label) {
    if (typeof v !== "string" || !ID.test(v)) fail("BAD_ID", label + " must be 1 to 40 lower-case letters, digits or hyphens, not starting with a hyphen.");
    return v;
  }

  function gridOf(g) {
    const imported = !!g && typeof g === "object" && own(g, "squareSizePx");
    record(g, ["columns", "rows", "feetPerSquare", ...(imported ? ["widthPx", "heightPx", "squareSizePx", "offsetXPx", "offsetYPx"] : ["pixelsPerSquare"])], [], "grid");
    const out = { columns: whole(g.columns, imported ? 1 : 5, imported ? LIMITS.imageSide : LIMITS.columns, "grid.columns"), rows: whole(g.rows, imported ? 1 : 5, imported ? LIMITS.imageSide : LIMITS.rows, "grid.rows"),
      feetPerSquare: whole(g.feetPerSquare, Geometry.FEET_PER_SQUARE, Geometry.FEET_PER_SQUARE, "grid.feetPerSquare") };
    if (imported) {
      out.widthPx = whole(g.widthPx, 1, LIMITS.imageSide, "grid.widthPx"); out.heightPx = whole(g.heightPx, 1, LIMITS.imageSide, "grid.heightPx");
      out.squareSizePx = number(g.squareSizePx, 1, LIMITS.imageSide, "grid.squareSizePx");
      for (const k of ["offsetXPx", "offsetYPx"]) {
        out[k] = number(g[k], 0, out.squareSizePx, "grid." + k);
        if (out[k] === out.squareSizePx) fail("BAD_NUMBER", "grid." + k + " must be smaller than one square.");
      }
      const full = Geometry.fullSquares(out);
      if (full.columns !== out.columns || full.rows !== out.rows) fail("BAD_GRID", "The picture holds " + full.columns + " x " + full.rows + " whole squares, not " + out.columns + " x " + out.rows + ".");
    } else out.pixelsPerSquare = whole(g.pixelsPerSquare, 16, LIMITS.pixelsPerSquare, "grid.pixelsPerSquare");
    const { widthPx, heightPx } = Geometry.createSpace(out);
    if (Math.max(widthPx, heightPx) > LIMITS.imageSide || widthPx * heightPx > LIMITS.imagePixels)
      fail("TOO_LARGE", "The picture would be " + widthPx + " x " + heightPx + " px: at most " + LIMITS.imageSide + " px a side and " + LIMITS.imagePixels / 1e6 + " megapixels. Use fewer squares or fewer pixels for each.");
    return out;
  }
  function frameOf(f) {
    record(f, ["datumId", "originElevationFt", "axisSign"], [], "frame");
    return { datumId: id(f.datumId, "frame.datumId"), originElevationFt: whole(f.originElevationFt, -LIMITS.elevationFt, LIMITS.elevationFt, "frame.originElevationFt"),
      axisSign: f.axisSign === 1 || f.axisSign === -1 ? f.axisSign : fail("BAD_CHOICE", "frame.axisSign must be 1 or -1.") };
  }

  // How the computer made the room (engine/map-generators.js), so that a part of it can be made anew. What is drawn does not depend on
  // it: a drawing opens and plays the same when its generator is not known any more.
  function generatedOf(g, grid) {
    record(g, ["generator", "version", "seed", "params"], ["things", "try", "parts", "size", "free", "spots", "packs"], "generated"); const seed = (v, label) => whole(v, 0, 4294967295, label), square = (v, label, least) => Array.isArray(v) && v.length === 2 ? [whole(v[0], least, grid.columns, label), whole(v[1], least, grid.rows, label)] : fail("BAD_FIELDS", label + " must be two numbers.");
    const out = { generator: id(g.generator, "generated.generator"), version: whole(g.version, 1, 100000, "generated.version"), seed: seed(g.seed, "generated.seed"), params: {} };
    if (!g.params || typeof g.params !== "object" || Array.isArray(g.params) || Object.keys(g.params).length > 20) fail("BAD_FIELDS", "generated.params must be an object with at most 20 fields.");
    for (const k of Object.keys(g.params)) { const v = g.params[k]; if (!ID.test(k) || !(typeof v === "boolean" || Number.isSafeInteger(v) || (typeof v === "string" && ID.test(v)))) fail("BAD_FIELDS", "generated.params holds whole numbers, words, true and false."); out.params[k] = v; }
    if (own(g, "things")) out.things = seed(g.things, "generated.things"); if (own(g, "try")) out.try = whole(g.try, 0, 1000, "generated.try");
    if (own(g, "parts")) out.parts = list(g.parts, 20, "generated.parts").map(p => { record(p, ["area", "seed"], ["try"], "A part"); if (!Array.isArray(p.area) || p.area.length !== 4) fail("BAD_FIELDS", "A part's area is four numbers."); return { area: p.area.map((v, i) => whole(v, i > 1 ? 1 : 0, i % 2 ? grid.rows : grid.columns, "A part's area")), seed: seed(p.seed, "A part's seed"), ...(own(p, "try") ? { try: whole(p.try, 0, 1000, "A part's try") } : {}) }; });
    if (own(g, "size")) out.size = whole(g.size, 1, 4, "generated.size"); if (own(g, "free")) out.free = flag(g.free, "generated.free");
    if (own(g, "spots")) out.spots = list(g.spots, 40, "generated.spots").map(s => { record(s, ["name", "at", "size"], [], "A way in"); if (typeof s.name !== "string" || !s.name.trim() || s.name.length > 80 || /[\x00-\x1f\x7f<>]/.test(s.name)) fail("BAD_TEXT", "A way in has a name of 1 to 80 characters."); const at = square(s.at, "A way in", 0), size = square(s.size, "The size of a way in", 1); if (at[0] + size[0] > grid.columns || at[1] + size[1] > grid.rows) fail("OUTSIDE", "A way in lies outside the board."); return { name: s.name.trim(), at, size }; });
    if (own(g, "packs")) out.packs = list(g.packs, LIMITS.packs, "generated.packs").map(p => { record(p, ["id", "version"], [], "A pack"); if (typeof p.version !== "string" || !VERSION.test(p.version)) fail("BAD_VERSION", "A pack needs one exact version."); return { id: id(p.id, "A pack's id"), version: p.version }; });
    return out;
  }

  // the corners of something that is only painted
  const outlined = (e, c, least, what) => {
    if (!Array.isArray(e.points) || e.points.length < least || e.points.length > LIMITS.outline) fail("BAD_SHAPE", what + " needs " + least + " to " + LIMITS.outline + " corners.", e.id);
    return Array.from(e.points, p => c.point(p, "points"));
  };

  // ----- what is drawn -----
  const KINDS = {
    // heightFt: a low wall; without it the wall reaches the ceiling. blocks: a one-way wall. onLevel: the terrain it stands on.
    wall: { required: ["a", "b"], optional: ["material", "blocksSight", "blocksMovement", "heightFt", "blocks", "onLevel"], read(e, c) {
      const out = { a: c.point(e.a, "a"), b: c.point(e.b, "b") };
      if (out.a[0] === out.b[0] && out.a[1] === out.b[1]) fail("ZERO_LENGTH", "A wall needs two different ends.", e.id);
      if (own(e, "material")) out.material = c.asset(e.material, "material");
      for (const k of ["blocksSight", "blocksMovement"]) if (own(e, k)) out[k] = flag(e[k], k, e.id);
      if (out.blocksSight === false && out.blocksMovement === false) fail("BAD_CHOICE", "A wall must stop sight or movement.", e.id);
      if (own(e, "heightFt")) out.heightFt = whole(e.heightFt, 1, 500, "heightFt", e.id);
      if (own(e, "blocks")) out.blocks = oneOf(e.blocks, ["left", "right"], "blocks", e.id);
      if (own(e, "onLevel")) out.onLevel = id(e.onLevel, "onLevel");
      if (out.blocks && (out.heightFt || out.onLevel)) fail("BAD_CHOICE", "A one-way wall is full height and stands on the ground.", e.id);
      return out;
    } },
    // a door or a window in a wall: its place is counted along the wall, so it moves with it
    opening: { required: ["parentId", "offsetTicks", "widthTicks"], optional: ["type", "style", "initialState", "locked", "secret"], read(e, c) {
      const type = own(e, "type") ? oneOf(e.type, ["door", "window"], "type", e.id) : "door", max = Geometry.TICKS * LIMITS.imageSide;
      const out = { parentId: id(e.parentId, "parentId"), offsetTicks: whole(e.offsetTicks, 0, max, "offsetTicks", e.id), widthTicks: whole(e.widthTicks, 1, max, "widthTicks", e.id), type };
      if (own(e, "style")) out.style = c.asset(e.style, "style");
      if (type === "window") { if (["initialState", "locked", "secret"].some(k => own(e, k))) fail("BAD_CHOICE", "A window has no door state.", e.id); return out; }
      out.initialState = own(e, "initialState") ? oneOf(e.initialState, ["open", "closed"], "initialState", e.id) : "closed";
      for (const k of ["locked", "secret"]) if (own(e, k) && flag(e[k], k, e.id)) {
        if (out.initialState === "open") fail("BAD_CHOICE", "A " + k + " door starts closed.", e.id);
        out[k] = true;
      }
      return out;
    } },
    light: { required: ["at", "brightFt", "dimFt"], optional: ["heightFt"], read(e, c) {
      const out = { at: c.point(e.at, "at"), brightFt: whole(e.brightFt, 0, 100000, "brightFt", e.id), dimFt: whole(e.dimFt, 0, 100000, "dimFt", e.id) };
      if (out.dimFt < out.brightFt) fail("BAD_NUMBER", "Dim light reaches at least as far as bright light.", e.id);
      if (own(e, "heightFt")) out.heightFt = whole(e.heightFt, 0, 500, "heightFt", e.id);
      return out;
    } },
    // what the ground looks like, and a thing standing on it: for the picture only, the game takes nothing from them
    // smooth: its corners are rounded
    floor: { required: ["points", "material"], optional: ["smooth"], read(e, c) {
      return { points: outlined(e, c, 3, "A floor"), material: c.asset(e.material, "material"), ...(own(e, "smooth") && flag(e.smooth, "smooth", e.id) ? { smooth: true } : {}) };
    } },
    // a road, a river or a stroke of the brush: a line of some width through its points
    path: { required: ["points", "widthTicks", "material"], optional: ["smooth"], read(e, c) {
      return { points: outlined(e, c, 2, "A path"), widthTicks: whole(e.widthTicks, Geometry.TICKS / 8, Geometry.TICKS * 20, "widthTicks", e.id), material: c.asset(e.material, "material"), ...(own(e, "smooth") && flag(e.smooth, "smooth", e.id) ? { smooth: true } : {}) };
    } },
    // what covers a building seen from above; the picture players get leaves it out unless the DM asks for it
    roof: { required: ["points", "material"], optional: ["smooth"], read(e, c) {
      return { points: outlined(e, c, 3, "A roof"), material: c.asset(e.material, "material"), ...(own(e, "smooth") && flag(e.smooth, "smooth", e.id) ? { smooth: true } : {}) };
    } },
    // at is its middle; turn is clockwise, in steps of 15 degrees; mirror: left and right change places, before it is turned; percent: its size
    prop: { required: ["at", "asset"], optional: ["turn", "mirror", "percent"], read(e, c) {
      const out = { at: c.point(e.at, "at"), asset: c.asset(e.asset, "asset"), turn: own(e, "turn") ? whole(e.turn, 0, 345, "turn", e.id) : 0 };
      if (out.turn % 15) fail("BAD_NUMBER", "turn must be a multiple of 15 degrees.", e.id);
      if (own(e, "mirror") && flag(e.mirror, "mirror", e.id)) out.mirror = true;
      if (own(e, "percent") && whole(e.percent, 25, 400, "percent", e.id) !== 100) out.percent = e.percent;
      return out;
    } },
    // a part of the room that is not like the rest of it (engine/environment.js PLACES). fromFt, toFt: only from this height up to below that
    zone: { required: ["points", "place"], optional: ["priority", "fromFt", "toFt"], read(e, c) {
      if (!Array.isArray(e.points) || e.points.length < 3 || e.points.length > LIMITS.points) fail("BAD_SHAPE", "A part of a room needs 3 to " + LIMITS.points + " corners.", e.id);
      const out = { points: Array.from(e.points, p => c.point(p, "points")), place: oneOf(e.place, ["dry", "surface", "water", "space"], "place", e.id) };
      if (Math.abs(out.points.reduce((n, [x, y], i) => { const [a, b] = out.points[(i + 1) % out.points.length]; return n + x * b - a * y; }, 0)) < 2) fail("BAD_SHAPE", "A part of a room has to enclose something.", e.id);
      if (own(e, "priority") && whole(e.priority, 0, 99, "priority", e.id)) out.priority = e.priority;
      for (const k of ["fromFt", "toFt"]) if (own(e, k)) out[k] = whole(e[k], -500, 500, k, e.id);
      if (own(out, "fromFt") && own(out, "toFt") && out.fromFt >= out.toFt) fail("BAD_NUMBER", "fromFt must be below toFt.", e.id);
      return out;
    } },
    // ground that matters in play: engine/terrain.js checks its outline and heights when the room is made into a setup
    terrain: { required: ["points"], optional: ["label", "difficultTerrain", "obscured", "hazard", "elevationFt", "slope", "underFt"], read(e, c) {
      if (!Array.isArray(e.points) || e.points.length < 3 || e.points.length > LIMITS.points) fail("BAD_SHAPE", "A terrain area needs 3 to " + LIMITS.points + " points.", e.id);
      const out = { points: Array.from(e.points, p => c.point(p, "points")) };
      if (own(e, "label")) {
        if (typeof e.label !== "string" || !e.label.trim() || e.label.length > 60 || /[\x00-\x1f\x7f]/.test(e.label)) fail("BAD_TEXT", "A label is 1 to 60 characters on one line.", e.id);
        out.label = e.label.trim();
      }
      for (const k of ["difficultTerrain", "obscured", "hazard"]) if (own(e, k) && flag(e[k], k, e.id)) out[k] = true;
      const feet = (v, label) => whole(v, -500, 500, label, e.id);
      if (own(e, "elevationFt") && own(e, "slope")) fail("BAD_CHOICE", "A terrain area has a height or a slope, not both.", e.id);
      if (own(e, "elevationFt")) out.elevationFt = feet(e.elevationFt, "elevationFt");
      if (own(e, "slope")) {
        record(e.slope, ["toward", "fromFt", "toFt"], [], "slope", e.id);
        out.slope = { toward: oneOf(e.slope.toward, ["up", "down", "left", "right"], "slope.toward", e.id), fromFt: feet(e.slope.fromFt, "slope.fromFt"), toFt: feet(e.slope.toFt, "slope.toFt") };
      }
      if (own(e, "underFt")) { // a bridge or a balcony: something can pass below it
        out.underFt = feet(e.underFt, "underFt");
        if (!own(out, "elevationFt") || out.underFt >= out.elevationFt) fail("BAD_CHOICE", "A bridge's underside is below its own flat top.", e.id);
      }
      if (!["difficultTerrain", "obscured", "hazard", "elevationFt", "slope"].some(k => own(out, k))) fail("BAD_CHOICE", "A terrain area must do something: difficult, obscured, a hazard or a height.", e.id);
      return out;
    } },
  };

  function validateScene(scene) {
    record(scene, ["schemaVersion", "boardId", "role", "grid", "frame", "packRefs", "layers", "entities"], ["environmentId", "ambient", "background", "generated"], "The drawing");
    if (scene.schemaVersion !== SCHEMA_VERSION) fail("BAD_VERSION", "This drawing was made by another version (" + String(scene.schemaVersion) + "); this one reads version " + SCHEMA_VERSION + ".");
    const out = { schemaVersion: SCHEMA_VERSION, boardId: id(scene.boardId, "boardId"), role: oneOf(scene.role, ["tactical"], "role"), grid: gridOf(scene.grid), frame: frameOf(scene.frame) };
    if (own(scene, "environmentId")) out.environmentId = id(scene.environmentId, "environmentId");
    out.ambient = own(scene, "ambient") ? oneOf(scene.ambient, ["bright", "dim", "dark"], "ambient") : "bright";
    // the picture under an imported grid, by its content: what is kept is the picture itself, so it cannot be a different one later
    if (own(scene, "background")) {
      record(scene.background, ["digest"], [], "background");
      if (typeof scene.background.digest !== "string" || !/^sha256:[0-9a-f]{64}$/.test(scene.background.digest)) fail("BAD_ID", "background.digest must be sha256: and 64 hex digits.");
      if (!own(scene.grid, "squareSizePx")) fail("BAD_GRID", "A picture needs a grid that is lined up with it.");
      out.background = { digest: scene.background.digest };
    }
    if (own(scene, "generated")) out.generated = generatedOf(scene.generated, out.grid);
    const packs = new Set(), layers = new Set(), space = Geometry.createSpace(out.grid);
    out.packRefs = list(scene.packRefs, LIMITS.packs, "packRefs").map(p => {
      record(p, ["id", "version"], [], "A pack");
      if (packs.has(id(p.id, "A pack's id"))) fail("DUPLICATE_ID", "The pack " + p.id + " is listed twice.");
      if (typeof p.version !== "string" || !VERSION.test(p.version)) fail("BAD_VERSION", "The pack " + p.id + " needs one exact version, such as 1.0.0.");
      packs.add(p.id); return { id: p.id, version: p.version };
    });
    out.layers = list(scene.layers, LIMITS.layers, "layers").map(l => {
      record(l, ["id", "order"], ["locked", "name"], "A layer");
      if (layers.has(id(l.id, "A layer's id"))) fail("DUPLICATE_ID", "Two layers have the id " + l.id + ".");
      layers.add(l.id);
      if (own(l, "name") && (typeof l.name !== "string" || !l.name.trim() || l.name.length > LIMITS.layerName || /[\x00-\x1f\x7f<>]/.test(l.name))) fail("BAD_TEXT", "A layer's name is 1 to " + LIMITS.layerName + " characters on one line.");
      return { id: l.id, order: whole(l.order, -100000, 100000, "A layer's order"), locked: own(l, "locked") ? flag(l.locked, "locked") : false, ...(own(l, "name") ? { name: l.name.trim() } : {}) };
    });
    const byId = new Map();
    out.entities = list(scene.entities, LIMITS.entities, "entities").map(e => {
      const kind = e && typeof e === "object" && own(e, "kind") && typeof e.kind === "string" && own(KINDS, e.kind) ? KINDS[e.kind] : fail("BAD_KIND", "Everything drawn is a " + Object.keys(KINDS).join(", ") + ".");
      record(e, ["id", "kind", "layerId", ...kind.required], kind.optional, "A " + e.kind, ...(typeof e.id === "string" ? [e.id] : []));
      if (byId.has(id(e.id, "An id"))) fail("DUPLICATE_ID", "Two things have the id " + e.id + ".", e.id);
      if (!layers.has(e.layerId)) fail("MISSING_LAYER", e.id + " is on a layer that is not there.", e.id);
      const checked = { id: e.id, kind: e.kind, layerId: e.layerId, ...kind.read(e, {
        point(p, label) {
          if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isSafeInteger)) fail("BAD_POINT", label + " must be two whole numbers of ticks.", e.id);
          const at = [p[0] || 0, p[1] || 0];
          if (!space.inside(at)) fail("OUTSIDE", e.id + " reaches outside the picture.", e.id);
          return at;
        },
        // "pack/asset", from a pack this drawing names with its version
        asset(v, label) {
          const [pack, asset, more] = typeof v === "string" ? v.split("/") : [];
          if (!ID.test(pack || "") || !ID.test(asset || "") || more !== undefined) fail("BAD_ID", label + " must be a pack and an asset, such as harbor-kit/stone.", e.id);
          if (!packs.has(pack)) fail("MISSING_PACK", e.id + " uses the pack " + pack + ", which the drawing does not name.", e.id);
          return v;
        },
      }) };
      byId.set(e.id, checked); return checked;
    });
    links(out.entities, byId);
    return out;
  }
  // what one thing says about another
  function links(entities, byId) {
    const openings = new Map();
    for (const e of entities) {
      if (e.kind === "wall" && e.onLevel !== undefined) {
        const level = byId.get(e.onLevel);
        if (!level || level.kind !== "terrain" || level.underFt === undefined) fail("MISSING_LINK", e.id + " stands on " + e.onLevel + ", which is not a bridge or balcony of this drawing.", e.id, e.onLevel);
      }
      if (e.kind !== "opening") continue;
      const wall = byId.get(e.parentId);
      if (!wall || wall.kind !== "wall") fail("MISSING_LINK", e.id + " is in " + e.parentId + ", which is not a wall of this drawing.", e.id, e.parentId);
      if (e.offsetTicks + e.widthTicks > Geometry.length(wall.a, wall.b)) fail("OPENING_OUTSIDE", e.id + " is longer than what is left of the wall " + wall.id + ".", e.id, wall.id);
      if (!openings.has(wall.id)) openings.set(wall.id, []);
      openings.get(wall.id).push(e);
    }
    for (const inWall of openings.values()) {
      inWall.sort((a, b) => a.offsetTicks - b.offsetTicks);
      for (let i = 1; i < inWall.length; i++) if (inWall[i - 1].offsetTicks + inWall[i - 1].widthTicks > inWall[i].offsetTicks)
        fail("OPENINGS_OVERLAP", inWall[i - 1].id + " and " + inWall[i].id + " overlap in one wall.", inWall[i - 1].id, inWall[i].id);
    }
  }
  // The text a drawing is kept as: the same drawing always gives the same text, whatever the order of its fields was. The order
  // of entities is part of the drawing (of two terrain areas the later one decides).
  const sceneText = scene => {
    const text = JSON.stringify(validateScene(scene));
    if (new TextEncoder().encode(text).length > LIMITS.bytes) fail("TOO_LARGE", "The drawing is larger than " + LIMITS.bytes / 1048576 + " MB.");
    return text;
  };

  return Object.freeze({ SCHEMA_VERSION, LIMITS, KINDS: Object.freeze(Object.keys(KINDS)), SceneError, validateScene, sceneText });
});
