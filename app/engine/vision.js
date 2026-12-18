"use strict";
// Pure normalized-coordinate vision engine (no DOM or Node dependencies).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Vision = factory();
})(typeof globalThis === "object" ? globalThis : this, function factory() {
  "use strict";
  const EPS = 1e-10, ANGLE_EPS = 1e-7, TAU = 2 * Math.PI;
  const LIMITS = Object.freeze({ segments: 500, lights: 64, crossings: 128, rayTests: 4500000, radiusFeet: 100000, imageDimension: 100000, squaresAcross: 120 });
  const levels_ = ["dark", "dim", "bright"];
  function record(v, keys, label, optional = []) {
    if (!v || typeof v !== "object" || Array.isArray(v) || ![Object.prototype, null].includes(Object.getPrototypeOf(v))) throw new TypeError(label + " must be a plain object");
    for (const k of Reflect.ownKeys(v)) if (!keys.includes(k) && !optional.includes(k)) throw new TypeError(label + ": unknown field " + String(k));
    for (const k of keys) if (!Object.prototype.hasOwnProperty.call(v, k)) throw new TypeError(label + ": missing field " + k);
  }
  function number(v, min, max, label) {
    if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw new RangeError(label + " must be a finite number in [" + min + ", " + max + "]");
    return v;
  }
  function point(v, label, bounded = true) {
    record(v, ["x", "y"], label);
    const min = bounded ? 0 : -Number.MAX_VALUE, max = bounded ? 1 : Number.MAX_VALUE;
    return { x: number(v.x, min, max, label + ".x"), y: number(v.y, min, max, label + ".y") };
  }
  function list(v, max, label) {
    if (!Array.isArray(v) || v.length > max) throw new RangeError(label + " must be an array of at most " + max + " entries");
    for (let i = 0; i < v.length; i++) if (!Object.prototype.hasOwnProperty.call(v, i)) throw new TypeError(label + " must not contain holes");
    return v;
  }
  // A door may also be locked or secret. Both are optional and stored only when true, so a setup without them is unchanged.
  // Neither changes sight or movement here: a closed door blocks and an open one does not, whatever its kind.
  const DOOR_FLAGS = ["locked", "secret", "exitSealed", "darknessOnly"];
  // A wall may be one-way: blocks names the side it cannot be seen through from, "left" or "right" of the way from a to b
  // (engine/one-way.js). Optional and stored only when set, so a setup without it is unchanged.
  // A wall may have a height (Phase 16D): whole feet from 1 to 500 above the ground under it. Optional and stored only when
  // set; a wall without one is full height and blocks every line through it, as ever. A one-way wall is always full height.
  const MAX_WALL_FEET = 500;
  function segment(v, label, door = false, wall = false) {
    record(v, door ? ["a", "b", "state"] : ["a", "b"], label, door ? DOOR_FLAGS : wall ? ["blocks", "blocksSight", "blocksMovement", "height", "onLevel"] : []);
    const a = point(v.a, label + ".a"), b = point(v.b, label + ".b");
    if (a.x === b.x && a.y === b.y) throw new RangeError(label + ": zero-length segment");
    if (door && !["open", "closed"].includes(v.state)) throw new RangeError(label + ".state must be open or closed");
    if (wall) {
      const out = { a, b };
      if (Object.prototype.hasOwnProperty.call(v, "blocks")) {
        if (v.blocks !== "left" && v.blocks !== "right") throw new RangeError(label + ".blocks must be left or right");
        out.blocks = v.blocks;
      }
      for (const k of ["blocksSight", "blocksMovement"]) if (Object.prototype.hasOwnProperty.call(v, k)) {
        if (typeof v[k] !== "boolean") throw new TypeError(label + "." + k + " must be true or false");
        if (!v[k]) out[k] = false;
      }
      if (out.blocksSight === false && out.blocksMovement === false) throw new RangeError("A wall must stop sight or movement.");
      if (Object.prototype.hasOwnProperty.call(v, "height")) {
        if (!Number.isInteger(v.height) || v.height < 1 || v.height > MAX_WALL_FEET) throw new RangeError(label + ".height must be a whole number of feet from 1 to " + MAX_WALL_FEET);
        if (out.blocks) throw new RangeError(label + ": a one-way wall is always full height");
        out.height = v.height;
      }
      // onLevel (Phase 16F): the level id of the level surface (a bridge, a balcony; engine/terrain.js levelId) the wall stands
      // on, not on the ground below it. Optional. A one-way wall is not on a level.
      if (Object.prototype.hasOwnProperty.call(v, "onLevel")) {
        if (typeof v.onLevel !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(v.onLevel)) throw new RangeError(label + ".onLevel must be a level id");
        if (out.blocks) throw new RangeError(label + ": a one-way wall cannot stand on a level");
        out.onLevel = v.onLevel;
      }
      return out;
    }
    if (!door) return { a, b };
    const out = { a, b, state: v.state };
    for (const k of DOOR_FLAGS) if (Object.prototype.hasOwnProperty.call(v, k)) {
      if (typeof v[k] !== "boolean") throw new TypeError(label + "." + k + " must be true or false");
      if (v[k]) out[k] = true;
    }
    if(out.darknessOnly&&(out.secret||out.state==="open"))throw new RangeError(label+": a darkness door must be closed and not secret");
    return out;
  }
  function validateConfig(v) {
    record(v, ["ambient", "walls", "doors", "windows", "lights"], "vision");
    if (!levels_.includes(v.ambient)) throw new RangeError("vision.ambient must be bright, dim or dark");
    for (const k of ["walls", "doors", "windows"]) list(v[k], LIMITS.segments, "vision." + k);
    if (v.walls.length + v.doors.length + v.windows.length > LIMITS.segments) throw new RangeError("vision: at most " + LIMITS.segments + " total segments");
    const walls = v.walls.map((s, i) => segment(s, "walls[" + i + "]", false, true));
    const doors = v.doors.map((s, i) => segment(s, "doors[" + i + "]", true));
    const windows = v.windows.map((s, i) => segment(s, "windows[" + i + "]"));
    const lights = list(v.lights, LIMITS.lights, "vision.lights").map((l, i) => {
      const label = "lights[" + i + "]";
      // heightFt (Phase 16D, optional): how far above the ground under it the light shines from, whole feet 0 to 500
      record(l, ["position", "brightFeet", "dimFeet"], label, ["heightFt"]);
      const brightFeet = number(l.brightFeet, 0, LIMITS.radiusFeet, label + ".brightFeet");
      const dimFeet = number(l.dimFeet, brightFeet, LIMITS.radiusFeet, label + ".dimFeet");
      const out = { position: point(l.position, label + ".position"), brightFeet, dimFeet };
      if (Object.prototype.hasOwnProperty.call(l, "heightFt")) {
        if (!Number.isInteger(l.heightFt) || l.heightFt < 0 || l.heightFt > MAX_WALL_FEET) throw new RangeError(label + ".heightFt must be a whole number of feet from 0 to " + MAX_WALL_FEET);
        out.heightFt = l.heightFt;
      }
      return out;
    });
    const config = { ambient: v.ambient, walls, doors, windows, lights };
    checkComplexity(config);
    return config;
  }
  // One geometry expansion for runtime, saved setup validation and room checks.
  // Terrain polygons are already structurally validated on the server.
  function effectiveGeometry(v, polygons = [], validate = true) {
    if (!polygons.length) return v;
    const walls = v.walls.concat(polygons.flatMap(poly => poly.map((a,i) => ({a,b:poly[(i+1)%poly.length],blocksMovement:false}))));
    const effective = {...v,walls};
    if (!validate) return effective;
    const over = walls.length + v.doors.length + v.windows.length - LIMITS.segments;
    if (over > 0) throw new RangeError("This room has " + over + " too many pieces for sight; use fewer or simpler obscured areas or walls.");
    try { return validateConfig(effective); }
    catch(e) { throw new RangeError("This room is too detailed for sight; use fewer or simpler obscured areas or walls, or fewer lights."); }
  }
  function validateGrid(v) {
    const calibrated = v && Object.prototype.hasOwnProperty.call(v, "squareSizePx");
    record(v, calibrated ? ["width", "height", "squareSizePx", "offsetXPx", "offsetYPx"] : ["squaresAcross", "width", "height"], "grid");
    const width = number(v.width, 1, LIMITS.imageDimension, "grid.width");
    const height = number(v.height, 1, LIMITS.imageDimension, "grid.height");
    if (!Number.isInteger(width) || !Number.isInteger(height)) throw new RangeError("grid image dimensions must be integers");
    if (calibrated) {
      const squareSizePx = number(v.squareSizePx, 1, LIMITS.imageDimension, "grid.squareSizePx");
      const offsetXPx = number(v.offsetXPx, 0, squareSizePx, "grid.offsetXPx");
      const offsetYPx = number(v.offsetYPx, 0, squareSizePx, "grid.offsetYPx");
      if (offsetXPx >= squareSizePx || offsetYPx >= squareSizePx) throw new RangeError("grid offsets must be smaller than one square");
      return { width, height, squareSizePx, offsetXPx, offsetYPx };
    }
    const squaresAcross = number(v.squaresAcross, 5, LIMITS.squaresAcross, "grid.squaresAcross");
    if (!Number.isInteger(squaresAcross)) throw new RangeError("grid.squaresAcross must be an integer");
    return { squaresAcross, width, height };
  }
  // Calibration changes the physical scale, not the normalized image origin.
  // Keep the original arithmetic order for legacy grids.
  function radiusXFor(feet, g) {
    return g.squareSizePx === undefined ? feet / (5 * g.squaresAcross) : (feet / 5) * g.squareSizePx / g.width;
  }
  function feetToMapUnits(feet, grid) {
    const g = validateGrid(grid);
    number(feet, 0, LIMITS.radiusFeet, "feet");
    const x = radiusXFor(feet, g);
    return { x, y: x * g.width / g.height };
  }
  const cross = (ax, ay, bx, by) => ax * by - ay * bx;
  const inside = p => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
  const boundary = [
    { a: { x: 0, y: 0 }, b: { x: 1, y: 0 } },
    { a: { x: 1, y: 0 }, b: { x: 1, y: 1 } },
    { a: { x: 1, y: 1 }, b: { x: 0, y: 1 } },
    { a: { x: 0, y: 1 }, b: { x: 0, y: 0 } }
  ];
  // top: the height in feet (above the map's 0 ft ground) of the segment's top edge; Infinity for a full-height one
  function prepare(s) {
    const { a, b } = s;
    const out = { x: a.x, y: a.y, dx: b.x - a.x, dy: b.y - a.y, length: Math.hypot(b.x - a.x, b.y - a.y), a, b, top: s.top === undefined ? Infinity : s.top };
    if (s.bottom !== undefined) out.bottom = s.bottom; // Phase 16F: a wall standing on a level surface starts there
    return out;
  }
  function sightSegments(c) { return c.walls.filter(w => w.blocksSight !== false).concat(c.doors.filter(d => d.state === "closed")).map(prepare); }
  function movementSegments(c) { return c.walls.filter(w => w.blocksMovement !== false).concat(c.doors.filter(d => d.state === "closed"), c.windows).map(prepare); }
  // The tolerance is a distance in normalized image coordinates, not an
  // unscaled cross product. Tiny and long segments use the same contact rule.
  function onSegment(p, s) {
    const qx = p.x - s.x, qy = p.y - s.y;
    if (Math.abs(cross(qx, qy, s.dx, s.dy)) > EPS * s.length) return false;
    const along = (qx * s.dx + qy * s.dy) / s.length;
    return along >= -EPS && along <= s.length + EPS;
  }
  // Distance along a unit ray. Positive collinear overlap blocks; a lone
  // contact at the origin does not. Point queries also allow target contact.
  function hit(ox, oy, dx, dy, s, max = Infinity) {
    const qx = s.x - ox, qy = s.y - oy;
    const det = cross(dx, dy, s.dx, s.dy);
    if (Math.abs(det) <= EPS * s.length) {
      if (Math.abs(cross(qx, qy, dx, dy)) > EPS) return Infinity;
      const a = qx * dx + qy * dy, b = a + s.dx * dx + s.dy * dy;
      const lo = Math.min(a, b), hi = Math.max(a, b);
      if (hi <= EPS || lo > max + EPS) return Infinity;
      return Math.max(0, lo);
    }
    const t = cross(qx, qy, s.dx, s.dy) / det;
    const u = cross(qx, qy, dx, dy) / det;
    return t > EPS && t <= max + EPS && u >= -EPS && u <= 1 + EPS ? t : Infinity;
  }
  // az, bz (Phase 16D): the heights in feet of the two ends of the line. A segment with a finite top blocks the line only
  // where the line runs at or below its top there (a tie blocks). A full-height segment blocks as ever, whatever the heights.
  // slabs (Phase 16F, optional): level surfaces, a bridge or a balcony floor, as { points, underFt, ft, box }: a line is blocked
  // where it runs over the surface's outline strictly between its underside and its top. A segment with a bottom (a wall on
  // a level surface) blocks the line only where it runs at or above its bottom.
  function clear(a, b, segments, az = 0, bz = 0, slabs) {
    if (!inside(a) || !inside(b)) return false;
    // Canonicalize endpoints so the floating-point computation is identical
    // in both directions, even for a near-parallel ray or endpoint contact.
    if (a.x > b.x || (a.x === b.x && a.y > b.y)) { [a, b] = [b, a]; [az, bz] = [bz, az]; }
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    if (length <= EPS) return true;
    const ux = dx / length, uy = dy / length;
    const over = (s, t) => { if (s.top === Infinity && s.bottom === undefined) return false; const z = az + (bz - az) * Math.min(1, Math.max(0, t / length)); return z > s.top || z < s.bottom; };
    for (const s of segments) {
      if (onSegment(a, s) || onSegment(b, s)) {
        // Endpoint-only contact is allowed at either end. An interval of the
        // sight line lying on the barrier still blocks in both directions.
        if (Math.abs(cross(ux, uy, s.dx, s.dy)) > EPS * s.length) continue;
        const t0 = (s.x - a.x) * ux + (s.y - a.y) * uy;
        const t1 = t0 + s.dx * ux + s.dy * uy;
        const lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(length, Math.max(t0, t1));
        if (hi - lo > EPS && !(over(s, lo) && over(s, hi))) return false;
        continue;
      }
      const h = hit(a.x, a.y, ux, uy, s, length);
      if (h < length - EPS && !over(s, h)) return false;
    }
    if (slabs) for (const s of slabs) if (slabBlocks(a, b, az, bz, s)) return false;
    return true;
  }
  // ----- Phase 16F: a level surface's floor between two heights -----
  function within(poly, p) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const c = poly[i], d = poly[j];
      if ((c.y > p.y) !== (d.y > p.y) && p.x < (d.x - c.x) * (p.y - c.y) / (d.y - c.y) + c.x) inside = !inside;
    }
    return inside;
  }
  function slabBlocks(a, b, az, bz, s) {
    const bx = s.box;
    if (Math.max(a.x, b.x) < bx.minX || Math.min(a.x, b.x) > bx.maxX || Math.max(a.y, b.y) < bx.minY || Math.min(a.y, b.y) > bx.maxY) return false;
    if (Math.max(az, bz) <= s.underFt || Math.min(az, bz) >= s.ft) return false;
    const dx = b.x - a.x, dy = b.y - a.y, ts = [0, 1], poly = s.points;
    for (let i = 0; i < poly.length; i++) {
      const c = poly[i], d = poly[(i + 1) % poly.length], ex = d.x - c.x, ey = d.y - c.y, det = dx * ey - dy * ex;
      if (Math.abs(det) < 1e-15) continue;
      const t = ((c.x - a.x) * ey - (c.y - a.y) * ex) / det, u = ((c.x - a.x) * dy - (c.y - a.y) * dx) / det;
      if (t > 0 && t < 1 && u >= -1e-12 && u <= 1 + 1e-12) ts.push(t);
    }
    ts.sort((x, y) => x - y);
    for (let i = 1; i < ts.length; i++) {
      const t0 = ts[i - 1], t1 = ts[i];
      if (t1 - t0 <= 1e-12) continue;
      const m = (t0 + t1) / 2;
      if (!within(poly, { x: a.x + dx * m, y: a.y + dy * m })) continue;
      const z0 = az + (bz - az) * t0, z1 = az + (bz - az) * t1;
      if (Math.min(z0, z1) < s.ft && Math.max(z0, z1) > s.underFt) return true;
    }
    return false;
  }
  // ----- end Phase 16F -----
  function lineOfSight(config, from, to) {
    return clear(point(from, "from", false), point(to, "to", false), sightSegments(validateConfig(config)));
  }
  function canMove(config, from, to) {
    return clear(point(from, "from", false), point(to, "to", false), movementSegments(validateConfig(config)));
  }
  // Proper crossings are additional angular events: without these, overlapping
  // or crossing walls can produce an incorrect edge between endpoint rays.
  function crossing(a, b) {
    const det = cross(a.dx, a.dy, b.dx, b.dy);
    if (Math.abs(det) <= EPS * a.length * b.length) return null;
    const qx = b.x - a.x, qy = b.y - a.y;
    const t = cross(qx, qy, b.dx, b.dy) / det, u = cross(qx, qy, a.dx, a.dy) / det;
    if (t <= EPS || t >= 1 - EPS || u <= EPS || u >= 1 - EPS) return null;
    return { x: a.x + t * a.dx, y: a.y + t * a.dy };
  }
  // Validate against the geometry with every door closed, and reserve a
  // viewer LOS, darkvision footprint and one footprint per light. This bounds
  // cold calls (including cache construction) without dropping occluders.
  function checkComplexity(c) {
    const segments = c.walls.filter(w => w.blocksSight !== false).concat(c.doors).map(prepare), n = segments.length;
    let crossings = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (crossing(segments[i], segments[j]) && ++crossings > LIMITS.crossings)
        throw new RangeError("vision: too many proper segment crossings (maximum " + LIMITS.crossings + ")");
    }
    // 6 endpoint rays per segment, 2 circle intersections, 128 regular
    // angles, 28 boundary/cardinal rays and at most 2 traces per crossing.
    const perFootprint = (8 * n + 156 + 2 * crossings) * n;
    const work = perFootprint * (c.lights.length + 2);
    const maxLights = perFootprint === 0 ? LIMITS.lights : Math.max(0, Math.min(LIMITS.lights, Math.floor(LIMITS.rayTests / perFootprint) - 2));
    if (work > LIMITS.rayTests) throw new RangeError(
      "vision: combined segment/light complexity exceeds ray budget: " + n +
      " sight-blocking segments (" + (c.walls.length + c.doors.length + c.windows.length) + " total), " +
      c.lights.length + " lights, " + crossings + " proper crossings; at most " +
      maxLights + " lights fit with this geometry. Remove lights or simplify walls and doors.");
    return { segments: n, crossings, lights: c.lights.length, maxLights, rayTests: work };
  }
  // Public diagnostic uses exactly the same validated budget as construction.
  function complexity(config) {
    return checkComplexity(validateConfig(config));
  }
  function eventsFor(segments) {
    const points = [];
    for (const s of segments) points.push(s.a, s.b);
    const crossings = [];
    for (let i = 0; i < segments.length; i++) for (let j = i + 1; j < segments.length; j++) {
      const p = crossing(segments[i], segments[j]); if (p) crossings.push(p);
    }
    return { points, crossings };
  }
  function polygon(origin, blockers, events, g, radiusFeet = null, work = null) {
    if (radiusFeet === 0) return [{ ...origin }];
    // A segment containing the source cannot occlude a positive-area wedge
    // under the symmetric endpoint-contact rule. Ignore it for polygon rays;
    // the exact point query still blocks collinear overlap on that segment.
    blockers = blockers.filter(s => !onSegment(origin, s));
    const scaleY = g.height / g.width;
    const radiusX = radiusFeet === null ? Infinity : radiusXFor(radiusFeet, g);
    const rays = [];
    const angle = p => Math.atan2(p.y - origin.y, p.x - origin.x);
    const add = a => { a %= TAU; if (a < 0) a += TAU; rays.push(a); };
    for (const p of events.points) {
      if (Math.hypot(p.x - origin.x, p.y - origin.y) <= EPS) continue;
      const a = angle(p); add(a - ANGLE_EPS); add(a); add(a + ANGLE_EPS);
    }
    // For a radius, include circle/segment crossing events and regular physical-angle
    // samples, so the circular boundary is approximated even on rectangular images.
    if (radiusFeet !== null) {
      for (let i = 0; i < 128; i++) {
        const a = TAU * i / 128; add(Math.atan2(Math.sin(a) / scaleY, Math.cos(a)));
      }
      for (const s of blockers) {
        const x = s.x - origin.x, y = (s.y - origin.y) * scaleY, dx = s.dx, dy = s.dy * scaleY;
        const A = dx * dx + dy * dy, B = 2 * (x * dx + y * dy), C = x * x + y * y - radiusX * radiusX;
        const D = B * B - 4 * A * C;
        if (D < 0 || A === 0) continue;
        for (const t of [(-B - Math.sqrt(D)) / (2 * A), (-B + Math.sqrt(D)) / (2 * A)]) {
          if (t >= 0 && t <= 1) add(angle({ x: s.x + t * s.dx, y: s.y + t * s.dy }));
        }
      }
    }
    const trace = a => {
      const dx = Math.cos(a), dy = Math.sin(a);
      let t = Math.min(radiusX / Math.hypot(dx, dy * scaleY),
        dx > EPS ? (1 - origin.x) / dx : dx < -EPS ? -origin.x / dx : Infinity,
        dy > EPS ? (1 - origin.y) / dy : dy < -EPS ? -origin.y / dy : Infinity);
      if (work) work.rayTests += blockers.length;
      for (const s of blockers) {
        const h = hit(origin.x, origin.y, dx, dy, s, t);
        if (h < t) t = h;
      }
      return t;
    };
    // Only visible crossings can change the outline. Cast once per crossing;
    // unlike endpoints they are continuous events, so no offset rays are needed.
    for (const p of events.crossings) {
      const length = Math.hypot(p.x - origin.x, p.y - origin.y);
      if (length > EPS) {
        const a = angle(p);
        if (trace(a) >= length - 1e-8) add(a);
      }
    }
    // Cardinal rays also handle a viewer at a map corner, where some boundary
    // endpoints coincide with the origin.
    for (let i = 0; i < 4; i++) add(i * Math.PI / 2);
    rays.sort((a, b) => a - b);
    const result = [];
    for (let i = 0; i < rays.length; i++) {
      const a = rays[i];
      if (i && a - rays[i - 1] < EPS) continue;
      const t = trace(a);
      const p = { x: Math.max(0, Math.min(1, origin.x + t * Math.cos(a))), y: Math.max(0, Math.min(1, origin.y + t * Math.sin(a))) };
      const last = result[result.length - 1];
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) > EPS) result.push(p);
    }
    if (result.length > 1 && Math.hypot(result[0].x - result.at(-1).x, result[0].y - result.at(-1).y) <= EPS) result.pop();
    return result;
  }
  // sided: for a room with one-way walls, a function from a point to the one-way walls that block from there, as ordinary
  // walls (engine/one-way.js wallsFor). Each viewer and each light is then worked out against the walls that block from
  // where it stands. Without it, and in a room with no one-way wall, every wall blocks from both sides and there is one
  // set of walls for everybody, as ever. What sided throws is thrown on: the caller shows less, never more.
  // elevation (Phase 16D, optional): heights in feet above the map's 0 ft ground, worked out by the caller from the room's
  // terrain (engine/vision-elevation.js). tops: for each wall in order, the height of its top (a number, or Infinity for a
  // full-height wall); without it a wall's own height counts from 0 ft. lightFt: for each light, the height it shines from;
  // without it the light's heightFt above 0 ft. eyeAt: the eye height of a viewer or target whose height is not given, from
  // its place; without it DEFAULT_EYE_FT. A room where every wall is full height is worked out exactly as before.
  // Phase 16F: bottoms: for each wall in order, the height of its foot when it stands on a level surface (else undefined:
  // it reaches down to the ground); slabs: the level surfaces (see clear).
  const DEFAULT_EYE_FT = 5;
  function createVision(config, grid, sided, elevation) {
    const c = validateConfig(config), g = validateGrid(grid), movers = movementSegments(c).map(s => ({ ...s, top: Infinity }));
    const el = elevation && typeof elevation === "object" ? elevation : {};
    c.walls.forEach((w, i) => {
      const top = Array.isArray(el.tops) ? el.tops[i] : w.height;
      if (typeof top === "number" && Number.isFinite(top)) w.top = top;
      const bottom = Array.isArray(el.bottoms) ? el.bottoms[i] : undefined; // Phase 16F
      if (typeof bottom === "number" && Number.isFinite(bottom)) w.bottom = bottom;
    });
    const slabs = Array.isArray(el.slabs) && el.slabs.length ? el.slabs.map(s => { const xs = s.points.map(p => p.x), ys = s.points.map(p => p.y);
      return { points: s.points, underFt: s.underFt, ft: s.ft, box: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) } }; }) : null; // Phase 16F
    const heights = !!slabs || c.walls.some(w => (w.top !== undefined || w.bottom !== undefined) && w.blocksSight !== false);
    const lightFt = c.lights.map((l, i) => { const z = Array.isArray(el.lightFt) ? el.lightFt[i] : undefined; return Number.isFinite(z) ? z : (l.heightFt || 0); });
    const eyeAt = p => { const z = typeof el.eyeAt === "function" ? el.eyeAt(p) : DEFAULT_EYE_FT; return Number.isFinite(z) ? z : DEFAULT_EYE_FT; };
    const height = (z, label) => z === undefined ? undefined : number(z, -LIMITS.radiusFeet, LIMITS.radiusFeet, label);
    const oneWay = typeof sided === "function" ? c.walls.filter(w => w.blocks && w.blocksSight !== false).length : 0;
    const scene = blockers => ({ blockers, events: eventsFor(blockers.concat(boundary.map(prepare))) });
    const whole = oneWay ? null : scene(sightSegments(c));
    const plain = oneWay ? sightSegments({ walls: c.walls.filter(w => !w.blocks), doors: c.doors }) : null;
    // One scene for each set of one-way walls in force, and the scene of each place asked about. Both are bounded.
    const scenes = new Map(), places = new Map();
    function from(origin) {
      if (!oneWay) return whole;
      const at = origin.x + "," + origin.y;
      let s = places.get(at);
      if (!s) {
        const active = list(sided({ x: origin.x, y: origin.y }), oneWay, "one-way walls").map((w, i) => segment(w, "one-way[" + i + "]"));
        const key = JSON.stringify(active);
        s = scenes.get(key);
        if (!s) { if (scenes.size >= 32) { scenes.clear(); places.clear(); } scenes.set(key, s = scene(plain.concat(active.map(prepare)))); }
        if (places.size >= 256) places.clear();
        places.set(at, s);
      }
      return s;
    }
    // The outline seen or lit from height z leaves out every wall whose top is below z: it is seen over. Each scene keeps one
    // filtered scene for each number of walls left out (the walls left out at a height are always the lowest ones).
    // Phase 16F: a wall whose bottom is above z is left out too (it stands on a level surface over the viewer); with such
    // walls the filtered scene is kept for each set of walls left out.
    const levels = new WeakMap(), bottoms = c.walls.some(w => w.bottom !== undefined);
    function at(base, z) {
      if (!heights) return base;
      const kept = base.blockers.filter(s => !(s.top < z) && !(s.bottom > z));
      if (kept.length === base.blockers.length) return base;
      let m = levels.get(base);
      if (!m) levels.set(base, m = new Map());
      const key = bottoms ? base.blockers.map(s => !(s.top < z) && !(s.bottom > z) ? 1 : 0).join("") : kept.length;
      let s = m.get(key);
      if (!s) { if (m.size >= 32) m.clear(); m.set(key, s = scene(kept)); }
      return s;
    }
    const lit = [], lightScene = i => oneWay ? lit[i] || (lit[i] = from(c.lights[i].position)) : whole;
    const distance = (a, b) => g.squareSizePx === undefined
      ? 5 * g.squaresAcross * Math.hypot(a.x - b.x, (a.y - b.y) * g.height / g.width)
      : Math.hypot((a.x - b.x) * g.width, (a.y - b.y) * g.height) / g.squareSizePx * 5;
    // Cache footprints lazily; each light's geometry is independent of the viewer.
    let lightMasks;
    const masks = work => lightMasks || (lightMasks = c.lights.map((l, i) => { if (!(l.dimFeet > 0)) return null; const s = at(lightScene(i), lightFt[i]); return polygon(l.position, s.blockers, s.events, g, l.dimFeet, work); }).filter(Boolean));
    function viewerInfo(v) {
      record(v, ["position", "darkvisionFeet"], "viewer", ["eyeFt"]);
      const position = point(v.position, "viewer.position");
      return { position, darkvisionFeet: number(v.darkvisionFeet, 0, LIMITS.radiusFeet, "viewer.darkvisionFeet"), eye: height(v.eyeFt, "viewer.eyeFt") ?? (heights ? eyeAt(position) : 0) };
    }
    const zOf = (p, z, label) => heights ? height(z, label) ?? eyeAt(p) : 0;
    function illuminationLevel(p, pz) {
      let level = levels_.indexOf(c.ambient);
      if (level < 2) for (let i = 0; i < c.lights.length; i++) {
        const l = c.lights[i], d = distance(l.position, p);
        if (d > l.dimFeet + EPS || !clear(l.position, p, lightScene(i).blockers, lightFt[i], pz, slabs)) continue;
        const n = l.brightFeet > 0 && d <= l.brightFeet + EPS ? 2 : l.dimFeet > 0 ? 1 : 0;
        level = Math.max(level, n);
        if (level === 2) break;
      }
      return level;
    }
    function classifyPrepared(v,p,pz){
      if (!clear(v.position,p,from(v.position).blockers,v.eye,pz,slabs)) return "unseen";
      let level=illuminationLevel(p,pz);
      if (v.darkvisionFeet > 0 && distance(v.position, p) <= v.darkvisionFeet + EPS) level = Math.min(2, level + 1);
      return levels_[level];
    }
    return Object.freeze({
      heights,
      lineOfSight: (a, b, aFt, bFt) => { const p = point(a, "from", false), q = point(b, "to", false); return clear(p, q, from(p).blockers, zOf(p, aFt, "fromFt"), zOf(q, bFt, "toFt"), slabs); },
      canMove: (a, b) => clear(point(a, "from", false), point(b, "to", false), movers),
      distanceFeet: (a, b) => distance(point(a, "from"), point(b, "to")),
      illuminationAt: (target, targetFt) => { const p = point(target,"target",false); return levels_[illuminationLevel(p, zOf(p, targetFt, "targetFt"))]; },
      classify: (viewer, target, targetFt) => { const p = point(target, "target", false); return classifyPrepared(viewerInfo(viewer), p, zOf(p, targetFt, "targetFt")); },
      visibility(viewer) {
        const work = { rayTests: 0 };
        const v = viewerInfo(viewer), { blockers, events } = at(from(v.position), v.eye), losPolygon = polygon(v.position, blockers, events, g, null, work);
        // Visible area is LOS intersected with the union of illumination masks.
        // Bright/dim ambient needs no mask; dark ambient can have disconnected islands.
        const illumination = c.ambient !== "dark" ? null : [
          ...(v.darkvisionFeet > 0 ? [polygon(v.position, blockers, events, g, v.darkvisionFeet, work)] : []),
          ...masks(work)
        ];
        // Single polygon where possible; otherwise LOS polygon plus the union masks.
        const single = illumination === null ? losPolygon : illumination.length === 0 ? [] :
          c.lights.every(l => l.dimFeet === 0) ? illumination[0] : null;
        return { polygon: single || losPolygon, losPolygon, illuminationMasks: illumination, singlePolygon: single !== null, rayTests: work.rayTests,
          classify: (target, targetFt) => { const p = point(target, "target", false); return classifyPrepared(v, p, zOf(p, targetFt, "targetFt")); } };
      }
    });
  }
  return Object.freeze({ LIMITS, DEFAULT_EYE_FT, MAX_WALL_FEET, slabBlocks, validateConfig, effectiveGeometry, validateGrid, feetToMapUnits, lineOfSight, canMove, createVision, complexity });
});
