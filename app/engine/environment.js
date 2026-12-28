"use strict";
// What is round a drawn room (docs/map-surroundings.md): in the air, under water, in space. A room names one of the surroundings below
// (its environmentId) and says how high it lies (its frame). They describe a place and give the drawing page something to start
// with. A part of a room can be otherwise (PLACES, a zone of the drawing): an air pocket in a flooded cave, a pool in a cave. They have
// no rules of their own: engine/environment-rules.js has those, for a region map whose DM chose them. Pure, for the page and the server.
//   medium: what is round a hero. support: what one stands on. moves: how one gets about there, as a hint for the DM
//   datum: what heights are counted from (HEIGHTS). heightFt: how high the room lies until the DM says otherwise. sign -1: up is down
//   light: the room without lamps. ground, floor, wall, door, props: art to begin with. shapes: [ground, corners], things: [prop, x, y],
//   in hundredths of the board
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Environment = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const H = "harbor-kit/", E = "expedition-kit/";
  const MEDIUMS = Object.freeze({ air: "air", water: "water", vacuum: "empty space" });
  const HEIGHTS = Object.freeze({ sea: ["above the sea", "below the sea"], ground: ["above the ground", "below the ground"], "far-side": ["above the far side's sea", "below the far side's sea"], space: null });
  const GROUPS = Object.freeze(["On land", "At sea", "Under water", "Under the ground", "In the air", "In space"]);
  const BAY = [[0, 62], [22, 55], [45, 64], [70, 54], [100, 60], [100, 100], [0, 100]], ISLE = [[18, 30], [38, 16], [66, 18], [86, 36], [82, 66], [60, 84], [32, 80], [14, 58]], POOL = [[58, 20], [80, 26], [86, 48], [72, 62], [54, 52]], PATH = [[42, 0], [58, 0], [54, 35], [62, 65], [56, 100], [40, 100], [46, 65], [38, 35]];
  const make = (id, group, name, words, set) => Object.freeze({ id, version: 1, group, name, words, medium: "air", support: "solid", light: "bright", gravity: "normal", temperature: "mild", pressure: "normal", moves: ["walk"], datum: "sea", heightFt: 0, sign: 1, ground: H + "grass", floor: H + "planks", wall: H + "stone-wall", door: H + "oak-door", props: [], shapes: [], things: [], ...set });
  const cave = { light: "dark", wall: E + "rock-wall", ground: E + "cave-rock", floor: H + "flagstones" }, hull = { floor: E + "deck-plates", wall: E + "hull-wall", door: E + "hatch" };
  const PRESETS = Object.freeze([
    make("open-land", "On land", "Open land", "Out in the open, on solid ground.", { props: [H + "bush", H + "rock", E + "pine"], shapes: [[H + "dirt", PATH]], things: [[H + "bush", 20, 24], [H + "rock", 78, 30], [H + "bush", 82, 76]] }),
    make("forest", "On land", "Forest", "Among tall trees.", { heightFt: 300, props: [E + "pine", H + "bush", H + "rock"], shapes: [[H + "dirt", PATH]], things: [[E + "pine", 16, 20], [E + "pine", 80, 24], [E + "pine", 20, 74], [E + "pine", 84, 78], [H + "bush", 70, 52]] }),
    make("mountain", "On land", "Mountain heights", "High up, where it is cold and the air is thin.", { heightFt: 9000, temperature: "cold", pressure: "thin", moves: ["walk", "climb"], ground: E + "snow", wall: E + "rock-wall", props: [H + "rock", E + "pine", E + "stalagmite"], shapes: [[E + "cave-rock", PATH]], things: [[H + "rock", 20, 30], [E + "stalagmite", 80, 22], [H + "rock", 76, 74]] }),
    make("desert", "On land", "Desert", "Hot sand as far as one can see.", { heightFt: 500, temperature: "hot", ground: H + "sand", props: [H + "rock"], shapes: [[H + "dirt", ISLE]], things: [[H + "rock", 24, 28], [H + "rock", 74, 66]] }),
    make("town", "On land", "Town street", "Between houses, on paved ground.", { heightFt: 20, ground: H + "flagstones", floor: H + "planks", wall: H + "timber-wall", props: [H + "barrel", H + "crate", H + "lantern"], things: [[H + "barrel", 14, 20], [H + "crate", 84, 24], [H + "lantern", 50, 50]] }),
    make("building", "On land", "Inside a building", "Indoors, under a roof.", { datum: "ground", light: "dim", ground: H + "planks", floor: H + "planks", props: [H + "table", H + "chair", H + "chest"] }),
    make("coast", "At sea", "Coast and harbor", "Where the land meets the sea.", { heightFt: 5, moves: ["walk", "swim", "sail"], ground: H + "sand", props: [H + "boat", H + "bollard", H + "net"], shapes: [[H + "shallows", BAY]], things: [[H + "rock", 16, 30], [H + "net", 76, 28], [H + "boat", 50, 80]] }),
    make("ship-deck", "At sea", "On a ship's deck", "On deck, with the sea all round.", { heightFt: 10, support: "deck", moves: ["walk", "sail"], ground: H + "planks", wall: H + "timber-wall", props: [E + "mast", E + "wheel", H + "rope"], things: [[E + "mast", 50, 50], [E + "wheel", 84, 50], [H + "rope", 20, 30]] }),
    make("ship-hold", "At sea", "Below a ship's deck", "Inside the ship, dry, and dark without a lamp.", { light: "dark", support: "deck", datum: "sea", heightFt: -5, ground: H + "planks", wall: H + "timber-wall", props: [H + "barrel", H + "crate", E + "ladder"], things: [[H + "crate", 16, 24], [H + "barrel", 82, 70], [E + "ladder", 50, 14]] }),
    make("sea-surface", "At sea", "Open sea", "On the open water, far from land.", { support: "water", medium: "air", moves: ["swim", "sail"], ground: H + "deep-water", props: [H + "boat", H + "rock"], shapes: [[H + "shallows", ISLE]], things: [[H + "boat", 30, 50]] }),
    make("reef", "Under water", "Sunlit reef", "Under water, where the sunlight still reaches.", { medium: "water", support: "none", pressure: "high", heightFt: -30, moves: ["swim"], ground: E + "sea-bed", wall: E + "rock-wall", props: [E + "coral", E + "kelp", H + "rock"], shapes: [[H + "shallows", POOL]], things: [[E + "coral", 18, 26], [E + "kelp", 34, 70], [E + "coral", 76, 78], [E + "kelp", 88, 20]] }),
    make("deep-water", "Under water", "Deep water", "Deep under water, in the half dark, with no ground below.", { medium: "water", support: "none", light: "dim", temperature: "cold", pressure: "high", heightFt: -600, moves: ["swim"], ground: H + "deep-water", wall: E + "rock-wall", props: [H + "rock"] }),
    make("sea-floor", "Under water", "Floor of the deep sea", "On the bottom of the sea, where no daylight comes.", { medium: "water", light: "dark", temperature: "cold", pressure: "crushing", heightFt: -6000, moves: ["walk", "swim"], ground: E + "deep-bed", wall: E + "rock-wall", door: E + "hatch", props: [E + "vent", E + "coral", H + "rock"], shapes: [[E + "sea-bed", ISLE]], things: [[E + "vent", 70, 30], [H + "rock", 24, 68]] }),
    make("flooded-cave", "Under water", "Flooded cave", "In a cave full of water.", { ...cave, medium: "water", support: "none", pressure: "high", heightFt: -200, moves: ["swim"], ground: E + "deep-bed", door: E + "hatch", props: [E + "stalagmite", E + "kelp"], things: [[E + "stalagmite", 20, 24], [E + "stalagmite", 80, 72]] }),
    make("cave", "Under the ground", "Cave", "In a cave, dry and dark.", { ...cave, datum: "ground", heightFt: -100, moves: ["walk", "climb"], props: [E + "stalagmite", E + "crystal", H + "rock"], things: [[E + "stalagmite", 18, 26], [E + "crystal", 82, 30], [E + "stalagmite", 74, 78]] }),
    make("mine", "Under the ground", "Mine", "In a tunnel that miners dug.", { ...cave, datum: "ground", heightFt: -300, moves: ["walk", "climb"], wall: H + "timber-wall", props: [E + "mine-cart", E + "ladder", E + "crystal"], shapes: [[H + "dirt", PATH]], things: [[E + "mine-cart", 50, 60], [E + "ladder", 48, 12]] }),
    make("inner-sea", "Under the ground", "Sea inside the world", "By a sea deep inside the world, lit by glowing moss.", { ...cave, light: "dim", datum: "ground", heightFt: -20000, pressure: "high", moves: ["walk", "swim", "sail"], ground: E + "glowmoss", props: [E + "mushrooms", E + "crystal", H + "boat"], shapes: [[H + "deep-water", BAY]], things: [[E + "mushrooms", 22, 24], [E + "crystal", 78, 28], [H + "boat", 50, 82]] }),
    make("fire-depths", "Under the ground", "Fiery depths", "Deep down among glowing rock, in great heat.", { ...cave, light: "dim", temperature: "burning", datum: "ground", heightFt: -50000, ground: E + "cave-rock", props: [E + "vent", E + "stalagmite"], shapes: [[E + "embers", POOL]], things: [[E + "vent", 24, 70], [E + "stalagmite", 20, 24]] }),
    make("upside-down", "Under the ground", "Upside-down world", "On the ceiling of the world below. What was up is down here, and one stands on it as on any ground.", { light: "dim", gravity: "turned round", datum: "ground", heightFt: -20000, sign: -1, ground: E + "cave-rock", floor: H + "flagstones", wall: E + "rock-wall", props: [E + "mushrooms", E + "crystal", H + "lantern"], shapes: [[E + "glowmoss", ISLE]], things: [[E + "mushrooms", 30, 34], [E + "crystal", 74, 66]] }),
    make("far-side", "On land", "Other side of the world", "On the other side of the world, under a sky of its own.", { datum: "far-side", props: [H + "bush", H + "rock", E + "mushrooms"], shapes: [[H + "sand", PATH]], things: [[H + "bush", 20, 30], [E + "mushrooms", 80, 70]] }),
    make("cloud-island", "In the air", "Floating island", "On an island in the sky, with nothing below its edge.", { heightFt: 5000, temperature: "cold", pressure: "thin", moves: ["walk", "fly"], ground: E + "clouds", props: [E + "pine", H + "rock", E + "shuttle"], shapes: [[H + "grass", ISLE]], things: [[E + "pine", 38, 38], [H + "rock", 66, 62]] }),
    make("open-sky", "In the air", "Open sky", "In the open sky, with nothing to stand on.", { support: "none", heightFt: 2000, temperature: "cold", moves: ["fly"], ground: E + "clouds", props: [H + "rock"] }),
    make("space-station", "In space", "Inside a ship or station", "Inside, with air to breathe. Empty space is just outside.", { ...hull, support: "deck", datum: "space", ground: E + "deck-plates", props: [E + "console", H + "crate", E + "ladder"], things: [[E + "console", 50, 14]] }),
    make("open-space", "In space", "Outside in space", "Outside, in empty space: no air, no ground and no up or down.", { ...hull, medium: "vacuum", support: "none", gravity: "none", temperature: "freezing", pressure: "none", light: "dim", datum: "space", moves: ["drift"], ground: E + "stars", props: [E + "asteroid", E + "shuttle"], shapes: [[E + "deck-plates", [[0, 30], [36, 30], [36, 70], [0, 70]]]], things: [[E + "asteroid", 76, 28], [E + "shuttle", 70, 74]] }),
    make("alien-ground", "In space", "Ground of an airless world", "On the bare rock of a world without air.", { ...hull, medium: "vacuum", gravity: "weak", temperature: "freezing", pressure: "none", datum: "space", ground: E + "cave-rock", props: [E + "asteroid", H + "rock", E + "shuttle"], things: [[H + "rock", 24, 30], [H + "rock", 80, 66]] }),
  ]);
  // what a part of a room can be, whatever is round it
  const PLACES = Object.freeze({ dry: Object.freeze({ name: "Dry, with air to breathe", medium: "air", support: "solid" }), surface: Object.freeze({ name: "In the water, head above it", medium: "air", support: "water" }),
    water: Object.freeze({ name: "Under water", medium: "water", support: "none" }), space: Object.freeze({ name: "Empty space, without air", medium: "vacuum", support: "none" }) });
  const byId = new Map(PRESETS.map(p => [p.id, p])), of = id => byId.get(id) || null;

  // the frame (engine/scene-model.js) of a room with these surroundings, at a height or at their own
  const frameOf = (preset, heightFt = preset.heightFt) => ({ datumId: preset.datum, originElevationFt: heightFt, axisSign: preset.sign });
  // "30 feet below the sea", or "" where a height says nothing. frame: { datumId, originElevationFt }
  function heightOf(frame) {
    const words = Object.prototype.hasOwnProperty.call(HEIGHTS, frame.datumId) ? HEIGHTS[frame.datumId] : null, n = frame.originElevationFt;
    return !words || !n ? "" : Math.abs(n).toLocaleString("en-US") + (Math.abs(n) === 1 ? " foot " : " feet ") + words[n > 0 ? 0 : 1];
  }
  // What players are told of a place: "Under water, where the sunlight still reaches. 30 feet below the sea." room: { environment, frame }
  function tell(room) {
    const p = room && of(room.environment), height = room ? heightOf(room.frame) : ""; if (!p) return "";
    return p.words + (height ? " " + height + "." : "");
  }
  // What a hero should know before going from one to the other, "" when nothing about it is new
  function change(from, to) {
    const a = from && of(from.environment), b = to && of(to.environment); if (!b || (a ? a.medium : "air") === b.medium) return "";
    return b.medium === "water" ? "You will be under water there." : b.medium === "vacuum" ? "There is no air to breathe there." : "There is air to breathe there.";
  }
  const inside = (p, points) => { let is = false; for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const [xi, yi] = points[i], [xj, yj] = points[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) is = !is; } return is; };
  const reaches = (z, height) => (z.fromFt === undefined || height >= z.fromFt) && (z.toFt === undefined || height < z.toFt);
  // What is round a point of a room: { medium, support, zone }. zone: the id of the part of the room that says so, or null for the room
  // itself. Of two parts the one with the higher priority counts. room: { environment?, zones? }, points and corners in one measure.
  function at(room, point, height = 0) {
    const whole = (room && of(room.environment)) || { medium: "air", support: "solid" };
    const z = ((room && room.zones) || []).filter(x => reaches(x, height) && inside(point, x.points)).sort((a, b) => (b.priority || 0) - (a.priority || 0) || (a.id < b.id ? -1 : 1))[0];
    // a room so many feet below the sea has its surface so many feet up
    const f = room && room.frame; if (!z && whole.medium === "water" && f && f.datumId === "sea" && f.originElevationFt < 0 && height >= -f.originElevationFt) return { medium: "air", support: "solid", zone: null };
    return z ? { medium: PLACES[z.place].medium, support: PLACES[z.place].support, zone: z.id } : { medium: whole.medium, support: whole.support, zone: null };
  }
  // Two parts that say different things of the same spot with the same priority: [id, id], or null.
  function clash(zones) {
    const turn = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])), edges = z => z.points.map((p, i) => [p, z.points[(i + 1) % z.points.length]]);
    const cross = ([a, b], [c, d]) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
    // a point well inside a shape: the middle of a slice through it, between two corners' heights
    const within = z => { const ys = [...new Set(z.points.map(p => p[1]))].sort((a, b) => a - b), y = (ys[0] + ys[1]) / 2, xs = edges(z).filter(([a, b]) => (a[1] > y) !== (b[1] > y)).map(([a, b]) => a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])).sort((a, b) => a - b); return [(xs[0] + xs[1]) / 2, y]; };
    const meet = (a, b) => edges(a).some(e => edges(b).some(f => cross(e, f))) || inside(within(a), b.points) || inside(within(b), a.points);
    for (let i = 0; i < zones.length; i++) for (let j = i + 1; j < zones.length; j++) {
      const a = zones[i], b = zones[j];
      if (a.place !== b.place && (a.priority || 0) === (b.priority || 0) && (a.toFt ?? Infinity) > (b.fromFt ?? -Infinity) && (b.toFt ?? Infinity) > (a.fromFt ?? -Infinity) && meet(a, b)) return [a.id, b.id];
    }
    return null;
  }
  // for the DM: [[what, how it is]]
  const facts = p => [["Round a hero", MEDIUMS[p.medium]], ["Underfoot", { solid: "solid ground", deck: "a deck", water: "water", none: "nothing" }[p.support]], ["Weight", p.gravity], ["Warmth", p.temperature], ["Pressure", p.pressure], ["Getting about", p.moves.join(", ")]];

  return Object.freeze({ GROUPS, MEDIUMS, DATUMS: Object.freeze(Object.keys(HEIGHTS)), PRESETS, PLACES, of, frameOf, heightOf, tell, change, at, clash, facts });
});
