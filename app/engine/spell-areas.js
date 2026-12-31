"use strict";
// Diabolic VTT - the area of a spell and who may be caught in it (SRD 5.1, p. 102 and 103), and how many creatures a spell
// for a group reaches. Read from the spell's own text, so a spell a campaign writes itself has the area its own words give;
// the few whose words do not say it in the usual way are named below. Pure: no game state, no I/O, no dice.
//
// An area: { kind, size, from, ... }
//   kind    "sphere" | "cylinder" (size: the radius; height) | "cube" (size: its side) | "cone" | "line" (size: the length; width) | "wall"
//   from    "point": a place the caster chooses within the range · "self": it starts at the caster and is aimed (a cone, a
//           line, a cube) or lies around the caster (a sphere)
//   around  it spreads around corners
//   choose  the caster chooses who is meant: friends are never caught. A number: that many at the most
// A creature is caught when its body overlaps the shape (engine/area-3d.js). Lengths are feet.
const Area3d = require("./area-3d.js");

const point = (kind, size, more = {}) => ({ kind, size, from: "point", ...more });
const self = (kind, size, more = {}) => ({ kind, size, from: "self", ...more });
// a wall: size its length (a ring: its width across), width its thickness; turn: degrees from the picture's left-to-right line;
// side: 1 or -1, the side that harms, when only one does; clip: how far it gets each way from its middle before the room ends
const wall = (size, width, height) => ({ kind: "wall", form: "line", size, width, height, from: "point", turn: 0, side: 1 });
// Not read from the words: what the words tell in another way, or name for something else than who is caught.
const NAMED = Object.freeze({
  "call-lightning": point("sphere", 5),
  "fire-storm": point("cube", 30),                   // ten cubes of 10 feet side by side, laid out as a square
  "spirit-guardians": self("sphere", 15, { choose: true }),
  "gust-of-wind": self("line", 60, { width: 10 }),
  "slow": point("cube", 40, { choose: 6 }),
  "reverse-gravity": point("cylinder", 50, { height: 100 }),
  "sleep": point("sphere", 20),
  "web": point("cube", 20),
  "sleet-storm": point("cylinder", 40, { height: 20 }),
  "spike-growth": point("cylinder", 20, { height: 5 }),
  "flaming-sphere": point("cube", 15),               // the ball is 5 feet across; it burns whoever is within 5 feet of it
  // the walls: size and form are the caster's (engine/spell-zones.js), here the longest straight one
  "wall-of-fire": wall(60, 1, 20), "blade-barrier": wall(100, 5, 20), "wall-of-thorns": wall(60, 5, 10), "wind-wall": wall(50, 1, 15),
  "wall-of-ice": wall(100, 1, 10), "wall-of-stone": wall(100, 1, 10), "wall-of-force": wall(100, 1, 10), "prismatic-wall": wall(90, 1, 30),
  "fog-cloud": point("sphere", 20, { around: true }),
  "storm-of-vengeance": point("cylinder", 360, { height: 5000, sky: true }), // (sky: it comes down from above, so no wall of the map keeps it off)
  // one creature, or more than an area: none here
  "disintegrate": null, "branding-smite": null, "flame-blade": null, "produce-flame": null, "fire-shield": null
});
// What a failed save does besides the damage. push: feet away from the caster.
const RIDERS = Object.freeze({ "thunderwave": { push: 10 }, "sunburst": { cond: "blinded", rounds: 10 }, "sunbeam": { cond: "blinded", rounds: 1 }, "black-tentacles": { cond: "restrained", rounds: 10 }, "weird": { cond: "frightened", rounds: 10 } });
// Damage of two types, or dice the words do not give in one roll. up: what each slot level above the spell's own adds to the first.
const PARTS = Object.freeze({
  "flame-strike": { dice: [["4d6", "fire"], ["4d6", "radiant"]], up: 1 }, "ice-storm": { dice: [["2d8", "bludgeoning"], ["4d6", "cold"]], up: 1 },
  "meteor-swarm": { dice: [["20d6", "fire"], ["20d6", "bludgeoning"]], up: 0 }, "delayed-blast-fireball": { dice: [["12d6", "fire"]], up: 1 }, "prismatic-spray": { rays: true }
});
const partsOf = (id, steps) => { const p = PARTS[id]; return p && p.dice ? p.dice.map(([d, type], i) => ({ dice: i ? d : d.replace(/^\d+/, n => Number(n) + Math.max(0, steps || 0) * p.up), type })) : null; };
// Spells that come down in several places at once: how many. A creature in more than one of them is caught once.
const BURSTS = Object.freeze({ "meteor-swarm": 4 });
// whether a spell also harms the things in its area that nobody wears or carries (a wall of stone, a wall of ice)
const breaksThings = def => /damages objects in the area|object that isn't being worn or carried also takes the damage/i.test(tidy(def));
// The rays of Prismatic Spray by the d8 (8: two of the others)
const RAYS = Object.freeze([["red", "fire"], ["orange", "acid"], ["yellow", "lightning"], ["green", "poison"], ["blue", "cold"], ["indigo", "", "restrained"], ["violet", "", "blinded"]]);
// Spells the game sums up in a sentence (engine/spell-outcomes.js) whose area catches every creature in it, friend or foe.
const EVERYBODY = new Set([...Object.keys(PARTS), "color-spray", "confusion", "earthquake", "entangle", "faerie-fire", "fear", "grease", "gust-of-wind", "hypnotic-pattern", "reverse-gravity", "sleep", "sleet-storm", "slow", "stinking-cloud", "web",
  "spike-growth", "wall-of-thorns", "wall-of-ice", "wall-of-stone", "wall-of-force"]);
const tidy = def => [].concat((def && def.description) || []).join(" ").replace(/-{2,}\s*/g, "-").replace(/\s+/g, " ");
const CAUGHT = /\b(?:each|any|every|all|a) (?:other )?(?:creatures?|targets?|humanoids?)\b|\bcreatures? (?:in|within|that)\b/i;

function areaOf(def) {
  if (!def) return null;
  if (Object.hasOwn(NAMED, def.id)) return NAMED[def.id];
  const text = tidy(def), range = String(def.range || "").replace(/-{2,}\s*/g, "-");
  if (!CAUGHT.test(text)) return null;
  const around = /spreads? around corners/i.test(text) ? { around: true } : {}, n = Number;
  let m;
  const wide = () => n((/(\d+)[ -]f(?:ee|oo)t[ -]wide/i.exec(text) || [])[1]) || 5;
  // from the caster
  if ((m = /^self \((\d+)-foot[ -](cone|line|cube|radius|sphere)/i.exec(range))) {
    const kind = m[2].toLowerCase();
    return self(kind === "radius" ? "sphere" : kind, n(m[1]), { ...(kind === "line" ? { width: wide() } : {}), ...around });
  }
  if (/^self/i.test(range) && (m = /(\d+)-foot cone/i.exec(text))) return self("cone", n(m[1]));
  if (/^(self|touch)/i.test(range)) return null;
  // around a place within the range
  if ((m = /(\d+)-foot-? ?radius(?:, (\d+)-foot(?:-| )(?:high|tall))? (sphere|cylinder|circle)/i.exec(text))) {
    const high = n(m[2]) || (m[3].toLowerCase() === "cylinder" ? 40 : 0);
    return point(high ? "cylinder" : "sphere", n(m[1]), { ...(high ? { height: high } : {}), ...around });
  }
  if ((m = /(\d+)-foot(?:-| )radius centered on a point/i.exec(text)) || (m = /creature within (\d+) feet of (?:that|the) point/i.exec(text))) return point("sphere", n(m[1]), around);
  if ((m = /(\d+)-foot(?:-| )(?:cube|square)/i.exec(text))) return point("cube", n(m[1]), around);
  return null;
}

// the area a harmful spell is cast with, or null. summed: the game knows it by its outcome, not by a roll of its own
const areaFor = (def, summed) => (!def || (summed && !EVERYBODY.has(def.id)) ? null : areaOf(def));

// A breath or another power that says its shape in a few words: "15-foot cone", "5 by 30 feet line". Null when it does not.
function areaOfWords(shape, range) {
  const text = `${range || ""} ${shape || ""}`, cone = /(\d+)[ -]?(?:foot|feet|ft\.?)?[ -]*cone/i.exec(text), both = /(\d+)\s*(?:by|x|×)\s*(\d+)/i.exec(text), long = /(\d+)/.exec(text);
  if (cone) return self("cone", Number(cone[1]));
  if (/line/i.test(text) && both) return self("line", Math.max(Number(both[1]), Number(both[2])), { width: Math.min(Number(both[1]), Number(both[2])) });
  if (/line/i.test(text) && long) return self("line", Number(long[1]), { width: 5 });
  if (/cone/i.test(text) && long) return self("cone", Number(long[1]));
  return null;
}
// "up to six creatures of your choice" that get hit points back: how many, how far, and whether they stand around a point
function groupOf(def) {
  const text = tidy(def), NUM = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
  const m = /up to (\w+) creatures/i.exec(text), most = m && (NUM[m[1].toLowerCase()] || Number(m[1]));
  if (!most || !/regains? (?:a number of )?hit points/i.test(text)) return null;
  const around = /(\d+)-foot-? ?radius sphere/i.exec(text);
  return { most, ...(around ? { radius: Number(around[1]) } : {}) };
}

// the shape in a few words for a button: "20-foot ball", "15-foot cone"
const words = a => (a.kind === "wall" ? (a.form === "ring" ? `ring of ${a.size} feet across` : `${a.size}-foot wall`) : a.kind === "sphere" || a.kind === "cylinder" ? `${a.size}-foot ${a.from === "self" ? "ring around you" : "ball"}` : a.kind === "line" ? `${a.size}-foot line` : `${a.size}-foot ${a.kind}`);
const aimed = a => a.from === "self" && a.kind !== "sphere";

// ----- walls -----
// the middle line of a wall whose middle is at o: its points, in feet
function wallLine(area, o) {
  if (area.form === "ring") return Array.from({ length: 25 }, (_, i) => ({ x: o.x + area.size / 2 * Math.cos(Math.PI * i / 12), y: o.y + area.size / 2 * Math.sin(Math.PI * i / 12) }));
  const a = (Number(area.turn) || 0) * Math.PI / 180, [back, on] = area.clip || [area.size / 2, area.size / 2];
  return [{ x: o.x - Math.cos(a) * back, y: o.y - Math.sin(a) * back }, { x: o.x + Math.cos(a) * on, y: o.y + Math.sin(a) * on }];
}
// A wall that can be breached is made of sections 10 feet long: how many it has. (gone: the numbers of those that are broken;
// only: those that are meant, and no others)
const sections = area => Math.max(1, area.form === "ring" ? Math.round(Math.PI * area.size / 10) : Math.ceil(((area.clip || [area.size / 2, area.size / 2]).reduce((a, b) => a + b, 0)) / 10 - 1e-6));
const whole = area => !area.only && !(area.gone || []).length;
const stands = (area, k) => !(area.gone || []).includes(k) && (!area.only || area.only.includes(k));
// the middle line of one section
function sectionLine(area, o, k) {
  const n = sections(area);
  if (area.form === "ring") return Array.from({ length: 5 }, (_, i) => { const a = 2 * Math.PI * (k + i / 4) / n; return { x: o.x + area.size / 2 * Math.cos(a), y: o.y + area.size / 2 * Math.sin(a) }; });
  const [a, b] = wallLine(area, o), len = Math.hypot(b.x - a.x, b.y - a.y) || 1, at = d => { const u = Math.min(1, d / len); return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }; };
  return [at(k * 10), at((k + 1) * 10)];
}
// the middle lines of what stands of a wall: one for a whole wall, else one for each run of sections
function wallLines(area, o) {
  if (whole(area)) return [wallLine(area, o)];
  const out = [];
  for (let k = 0, last = -2; k < sections(area); k++) if (stands(area, k)) { const line = sectionLine(area, o, k); if (last === k - 1) out[out.length - 1].push(...line.slice(1)); else out.push(line); last = k; }
  return out;
}
// how far a creature's space (a foot in from its edges: a wall along a grid line stands beside it, not in it) is from a line, on the flat
function farFrom(line, c) {
  const h = Math.max(0.1, (c.size > 0 ? Math.min(6, c.size) : 1) * 2.5 - 1), out = (v, m) => Math.max(0, Math.abs(v - m) - h);
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    // (the distance from a point of the line to the box is convex along it: narrowed down to the nearest point)
    const a = line[i - 1], b = line[i], at = t => Math.hypot(out(a.x + (b.x - a.x) * t, c.x), out(a.y + (b.y - a.y) * t, c.y));
    let lo = 0, hi = 1;
    for (let k = 0; k < 24; k++) { const p = lo + (hi - lo) / 3, q = hi - (hi - lo) / 3; if (at(p) <= at(q)) hi = q; else lo = p; }
    best = Math.min(best, at((lo + hi) / 2), at(0), at(1));
  }
  return best;
}
const beside = (area, o, c) => c.z < o.z + (area.height || 10) - 1e-6 && c.z + (c.tall > 0 ? c.tall : 5) > o.z + 1e-6;
const nearestOf = (area, o, c) => Math.min(...wallLines(area, o).map(line => farFrom(line, c)));
const inWall = (area, o, c) => beside(area, o, c) && nearestOf(area, o, c) < Math.max(1, area.width) / 2 - 1e-6;
// within so many feet of the side of the wall that harms
function bySide(area, o, c, feet) {
  if (!beside(area, o, c) || nearestOf(area, o, c) >= feet - 1e-6) return false;
  if (area.form === "ring") return (Math.hypot(c.x - o.x, c.y - o.y) - area.size / 2) * area.side > 0;
  const a = (Number(area.turn) || 0) * Math.PI / 180;
  return ((c.y - o.y) * Math.cos(a) - (c.x - o.x) * Math.sin(a)) * area.side > 0;
}

// The ids of the creatures whose bodies the area overlaps. origin and toward: { x, y, z } in feet; creatures: [{ id, x, y, z, size, tall }].
function caught(area, { origin, toward, creatures, exclude = [] }) {
  const list = creatures.filter(c => !exclude.includes(c.id));
  if (area.kind === "wall") return list.filter(c => inWall(area, origin, c)).map(c => c.id);
  if (area.kind === "cube" && area.from === "point") {
    const half = area.size / 2;
    return list.filter(c => {
      const r = (c.size > 0 ? Math.min(6, c.size) : 1) * 2.5, tall = c.tall > 0 ? c.tall : 5;
      return Math.abs(c.x - origin.x) < half + r - 1e-6 && Math.abs(c.y - origin.y) < half + r - 1e-6 && c.z < origin.z + area.size - 1e-6 && c.z + tall > origin.z + 1e-6;
    }).map(c => c.id);
  }
  // a cube that starts at the caster is as wide as it is long
  const shape = area.kind === "cube" ? { kind: "line", size: area.size, width: area.size } : area.kind === "cylinder" ? { kind: "cylinder", size: area.size, height: area.height || 40 } : { kind: area.kind, size: area.size, ...(area.kind === "line" ? { width: area.width || 5 } : {}) };
  return Area3d.within({ shape, origin: area.sky ? { ...origin, z: origin.z - shape.height / 2 } : origin, toward, creatures: list }); // (under the sky, also what stands lower than its middle)
}

module.exports = Object.freeze({ BURSTS, breaksThings, areaOf, areaFor, areaOfWords, partsOf, PARTS, RAYS, RIDERS, groupOf, words, aimed, caught, wallLine, wallLines, sections, stands, sectionLine, farFrom, inWall, bySide, NAMED });
