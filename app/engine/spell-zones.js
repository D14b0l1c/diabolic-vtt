"use strict";
// Diabolic VTT - the spells whose area stays on the map (SRD 5.1): what each one does to whoever enters it, starts or ends a
// turn in it, whether it can be moved, and the walls. The numbers of a casting (save, dice) come from the spell's own words;
// this table says when they count. engine/zone-play.js plays it. Pure: no game state, no I/O, no dice.
//
//   on      when it takes hold of a creature: "cast" (when it appears), "enter" (for the first time on a turn), "start" and
//           "end" (of the creature's own turn); once for each creature on one turn
//   cond    what a failed save puts on it: "restrained" (until it breaks free or the spell ends), "prone", "deafened"
//   glare   feet from which the sight of it blinds
//   dice, up, type  damage the words do not give in one roll, and the dice each higher slot adds; sure: the damage has no save
//           except when the spell is cast
//   slow    feet of movement for each foot in it (difficult ground: 2) · low: on the ground, nothing for one that flies over it
//   thick   heavily obscured: nobody sees into, out of or through it · opaque: a wall nobody sees through
//   solid   a wall nobody walks through · drift: feet it moves away from the caster at the start of each of the caster's turns
//   foes    only the caster's enemies · step: damage for each 5 feet walked in it
//   move    the caster moves it on a later turn: { cost, feet, ram } · turn: the caster aims it anew (what that costs)
//   again   the caster uses it again on a later turn, without a slot (what that costs)
//   breaks  a wall of sections 10 feet long, each with this armor class and these hit points, and what is weak: types it takes
//           twice the damage of; air: what a broken section leaves behind (a rule of its own)
//   burns   made of cubes of 5 feet that fire burns away in a round: the damage to whoever starts a turn in the fire
//   gas     fog, smoke or vapor a strong wind blows away: "now", or "round" (it lasts until the caster's next turn)
//   blows   a strong wind: what it reaches of such a cloud, it blows away · windy: ordinary shots do not get through
//   wider   feet each higher slot adds to its radius · half: whether a save still takes half, when the words are not about this damage · lasts: rounds the condition stays
//   storm   it does something else on each of the caster's turns (STORM) · prism: a wall of seven layers of light (LAYERS)
//   forms   a wall: its full length as a straight one, and its width across as a ring
const Areas = require("./spell-areas.js");

const RULES = Object.freeze({
  "moonbeam": { on: ["enter", "start"], move: { cost: "action", feet: 60 }, look: "light" },
  "spirit-guardians": { on: ["enter", "start"], foes: true, slow: 2, look: "light" },
  "cloudkill": { on: ["enter", "start"], thick: true, drift: 10, gas: "now", look: "poison" },
  "incendiary-cloud": { on: ["cast", "enter", "end"], thick: true, drift: 10, gas: "now", look: "fire" },
  "insect-plague": { on: ["cast", "enter", "end"], slow: 2, look: "dark" },
  "stinking-cloud": { on: ["start"], thick: true, retch: true, gas: "round", look: "poison" },
  "fog-cloud": { on: [], thick: true, gas: "now", wider: 20, look: "dust" },
  "storm-of-vengeance": { on: ["cast"], dice: "2d6", up: 0, type: "thunder", half: false, cond: "deafened", lasts: 50, storm: true, look: "wind" },
  "storm-gale": { on: [], slow: 2, thick: true, windy: true, blows: true, look: "ice" },
  "sleet-storm": { on: ["enter", "start"], cond: "prone", slow: 2, thick: true, shakes: true, look: "ice" },
  "web": { on: ["enter", "start"], cond: "restrained", slow: 2, inside: true, burns: "2d4", look: "dust" },
  "black-tentacles": { on: ["enter", "start"], cond: "restrained", slow: 2, low: true, squeeze: true, look: "dark" },
  "entangle": { on: ["cast"], cond: "restrained", slow: 2, low: true, look: "plant" },
  "grease": { on: ["cast", "enter", "end"], cond: "prone", slow: 2, low: true, look: "dust" },
  "spike-growth": { on: [], step: true, slow: 2, low: true, look: "plant" },
  "flaming-sphere": { on: ["end"], move: { cost: "bonus", feet: 30, ram: true }, ball: 5, look: "fire" },
  "gust-of-wind": { on: ["start"], push: 15, against: 2, turn: "bonus", blows: true, look: "wind" },
  "call-lightning": { on: [], again: "action" },
  "sunbeam": { on: [], again: "action" },
  "wall-of-fire": { on: ["cast", "enter", "end"], sure: true, hot: 10, opaque: true, look: "fire", forms: { line: 60, ring: 20 } },
  "blade-barrier": { on: ["enter", "start"], slow: 2, look: "steel", forms: { line: 100, ring: 60 } },
  "wall-of-thorns": { on: ["cast", "enter", "end"], dice: "7d8", up: 1, type: "piercing", later: "slashing", half: true, slow: 4, opaque: true, look: "plant", forms: { line: 60, ring: 20 } },
  "wind-wall": { on: ["cast"], windy: true, blows: true, look: "wind", forms: { line: 50, ring: 15 } },
  "wall-of-ice": { on: ["cast"], dice: "10d6", up: 2, type: "cold", half: true, solid: true, breaks: { ac: 12, hp: 30, weak: ["fire"], air: "frigid-air" }, look: "ice", forms: { line: 100, ring: 20 } },
  "frigid-air": { on: ["enter"], look: "dust" },
  "wall-of-stone": { on: [], solid: true, opaque: true, breaks: { ac: 15, hp: 180 }, look: "stone", forms: { line: 100, ring: 20 } },
  "wall-of-force": { on: [], solid: true, unseen: true, force: true, look: "force", forms: { line: 100, ring: 20 } },
  "prismatic-wall": { on: ["enter"], foes: true, opaque: true, prism: true, glare: 20, look: "light", forms: { line: 90, ring: 30 } }
});
// Storm of Vengeance on the caster's later turns, by the round of the spell (5: the same until its end)
const STORM = Object.freeze({ 2: { name: "acid rain", dice: "1d6", type: "acid" }, 3: { bolts: 6, name: "lightning", dice: "10d6", type: "lightning" }, 4: { name: "hail", dice: "2d6", type: "bludgeoning" }, 5: { name: "freezing rain", dice: "1d6", type: "cold", gale: true } });
// The layers of a Prismatic Wall from red to violet, the order in which they fall. type: 10d6 of it, half on a save; falls:
// what takes it down: so much damage of one type, a strong wind, or a spell.
const LAYERS = Object.freeze({
  red: { type: "fire", falls: { type: "cold", amount: 25 } }, orange: { type: "acid", falls: { wind: true } }, yellow: { type: "lightning", falls: { type: "force", amount: 60 } },
  green: { type: "poison", falls: { spell: "passwall" } }, blue: { type: "cold", falls: { type: "fire", amount: 25 } }, indigo: { cond: "restrained", falls: { spell: "daylight" } }, violet: { cond: "blinded", falls: { spell: "dispel-magic" } }
});
const rule = id => (Object.hasOwn(RULES, String(id)) ? RULES[id] : null);

// how many of the caster's turns it lasts ("Concentration, up to 1 minute": 10)
function roundsOf(def) {
  const m = /(\d+)\s*(round|minute|hour)/i.exec(String((def && def.duration) || ""));
  return m ? Number(m[1]) * { round: 1, minute: 10, hour: 600 }[m[2].toLowerCase()] : 10;
}
// a wall as the caster shapes it. how: { form, turn (degrees), side (1 or -1), long (feet) }, each one checked here
function shaped(area, r, how = {}) {
  if (!area || area.kind !== "wall") return area;
  const form = how.form === "ring" || how.form === "line" ? how.form : "line", most = r.forms[form], long = Number(how.long);
  const turn = Number.isFinite(Number(how.turn)) ? ((Math.round(Number(how.turn)) % 360) + 360) % 360 : 0;
  return { ...area, form, turn, side: Number(how.side) === -1 ? -1 : 1, size: long >= 10 && long <= most ? Math.round(long / 5) * 5 : most };
}

// ----- the shapes on the flat, in feet: rings of points [{ x, y }] -----
const round = (c, r, n = 24) => Array.from({ length: n }, (_, i) => ({ x: c.x + r * Math.cos(2 * Math.PI * i / n), y: c.y + r * Math.sin(2 * Math.PI * i / n) }));
// a band round the middle line of a straight wall, from `near` to `far` feet to one side of it
function band(line, near, far) {
  const [a, b] = line, len = Math.hypot(b.x - a.x, b.y - a.y) || 1, n = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len }, p = (q, d) => ({ x: q.x + n.x * d, y: q.y + n.y * d });
  return [p(a, near), p(b, near), p(b, far), p(a, far)];
}
// What is drawn of an area at a place: { rings, hot }. A ringed wall has two rings, one in the other.
function outlines(area, at, toward, r = {}) {
  if (area.kind === "wall") {
    const wide = Math.max(1, area.width) / 2;
    if (area.form === "ring") {
      const R = area.size / 2;
      if ((area.gone || []).length || area.only) return { rings: Areas.wallLines(area, at).map(line => ribbon(line, at, R, wide)) };
      return { rings: [round(at, R + wide), round(at, Math.max(0.5, R - wide))], ...(r.hot ? { hot: area.side > 0 ? [round(at, R + r.hot), round(at, R)] : [round(at, R), ...(R > r.hot ? [round(at, R - r.hot)] : [])] } : {}) };
    }
    const line = Areas.wallLine(area, at);
    return { rings: Areas.wallLines(area, at).map(p => band(ends(p), -wide, wide)), ...(r.hot ? { hot: [band(line, 0, area.side * r.hot)] } : {}) };
  }
  if (r.ball) return { rings: [round(at, r.ball / 2, 16)], hot: [square(at, area.size)] };
  if (area.kind === "cube" && area.from === "point") return { rings: [square(at, area.size), ...(area.gone || []).map(k => square(cell(area, at, k), 5))], ...((area.fire || []).length ? { hot: area.fire.map(k => square(cell(area, at, k), 5)) } : {}) };
  if (area.kind === "line" && toward) { const d = Math.hypot(toward.x - at.x, toward.y - at.y) || 1, end = { x: at.x + (toward.x - at.x) / d * area.size, y: at.y + (toward.y - at.y) / d * area.size }, w = (area.width || 5) / 2; return { rings: [band([at, end], -w, w)] }; }
  return { rings: [round(at, area.size)] };
}
const square = (c, side) => { const h = side / 2; return [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => ({ x: c.x + x, y: c.y + y })); };
// a cube as squares of 5 feet: how many, and the middle of each
const cells = area => Math.round(area.size / 5) ** 2;
const cell = (area, at, k) => { const n = Math.round(area.size / 5); return { x: at.x + ((k % n) + 0.5) * 5 - area.size / 2, y: at.y + (Math.floor(k / n) + 0.5) * 5 - area.size / 2 }; };
// both ends of a line, and a piece of a ring as wide as its wall
const ends = p => [p[0], p[p.length - 1]];
const ribbon = (line, c, R, wide) => { const at = far => line.map(p => ({ x: c.x + (p.x - c.x) * far / R, y: c.y + (p.y - c.y) * far / R })); return [...at(R + wide), ...at(R - wide).reverse()]; };
// The lines nobody gets past: both faces of the wall, so that nobody stops in the middle of it either.
function faces(area, at) {
  const closed = p => p.map((a, i) => ({ a, b: p[(i + 1) % p.length] })), wide = Math.max(1, area.width) / 2;
  if ((area.gone || []).length) return Areas.wallLines(area, at).flatMap(p => closed(area.form === "ring" ? ribbon(p, at, area.size / 2, wide) : band(ends(p), -wide, wide)));
  if (area.form === "ring") return [...closed(round(at, area.size / 2 + wide, 16)), ...closed(round(at, area.size / 2 - wide, 16))];
  return closed(band(Areas.wallLine(area, at), -wide, wide));
}
// the one line nobody sees through
function screen(area, at) {
  return Areas.wallLines(area, at).flatMap(p => p.slice(1).map((b, i) => ({ a: p[i], b })));
}

module.exports = Object.freeze({ RULES, STORM, LAYERS, rule, roundsOf, shaped, outlines, faces, screen, cells, cell });
