"use strict";
// Diabolic VTT - the spells whose area stays on the map (SRD 5.1): what each one does to whoever enters it, starts or ends a
// turn in it, whether it can be moved, and the walls. The numbers of a casting (save, dice) come from the spell's own words;
// this table says when they count. engine/zone-play.js plays it. Pure: no game state, no I/O, no dice.
//
//   on      when it takes hold of a creature: "cast" (when it appears), "enter" (for the first time on a turn), "start" and
//           "end" (of the creature's own turn); once for each creature on one turn
//   cond    what a failed save puts on it: "restrained" (until it breaks free or the spell ends), "prone"
//   dice, up, type  damage the words do not give in one roll, and the dice each higher slot adds; sure: the damage has no save
//           except when the spell is cast
//   slow    feet of movement for each foot in it (difficult ground: 2) · low: on the ground, nothing for one that flies over it
//   thick   heavily obscured: nobody sees into, out of or through it · opaque: a wall nobody sees through
//   solid   a wall nobody walks through · drift: feet it moves away from the caster at the start of each of the caster's turns
//   foes    only the caster's enemies · step: damage for each 5 feet walked in it
//   move    the caster moves it on a later turn: { cost, feet, ram } · turn: the caster aims it anew (what that costs)
//   again   the caster uses it again on a later turn, without a slot (what that costs)
//   forms   a wall: its full length as a straight one, and its width across as a ring
const Areas = require("./spell-areas.js");

const RULES = Object.freeze({
  "moonbeam": { on: ["enter", "start"], move: { cost: "action", feet: 60 }, look: "light" },
  "spirit-guardians": { on: ["enter", "start"], foes: true, slow: 2, look: "light" },
  "cloudkill": { on: ["enter", "start"], thick: true, drift: 10, look: "poison" },
  "incendiary-cloud": { on: ["cast", "enter", "end"], thick: true, drift: 10, look: "fire" },
  "insect-plague": { on: ["cast", "enter", "end"], slow: 2, look: "dark" },
  "stinking-cloud": { on: ["start"], thick: true, retch: true, look: "poison" },
  "sleet-storm": { on: ["enter", "start"], cond: "prone", slow: 2, thick: true, shakes: true, look: "ice" },
  "web": { on: ["enter", "start"], cond: "restrained", slow: 2, inside: true, look: "dust" },
  "black-tentacles": { on: ["enter", "start"], cond: "restrained", slow: 2, low: true, squeeze: true, look: "dark" },
  "entangle": { on: ["cast"], cond: "restrained", slow: 2, low: true, look: "plant" },
  "grease": { on: ["cast", "enter", "end"], cond: "prone", slow: 2, low: true, look: "dust" },
  "spike-growth": { on: [], step: true, slow: 2, low: true, look: "plant" },
  "flaming-sphere": { on: ["end"], move: { cost: "bonus", feet: 30, ram: true }, ball: 5, look: "fire" },
  "gust-of-wind": { on: ["start"], push: 15, against: 2, turn: "bonus", look: "wind" },
  "call-lightning": { on: [], again: "action" },
  "sunbeam": { on: [], again: "action" },
  "wall-of-fire": { on: ["cast", "enter", "end"], sure: true, hot: 10, opaque: true, look: "fire", forms: { line: 60, ring: 20 } },
  "blade-barrier": { on: ["enter", "start"], slow: 2, look: "steel", forms: { line: 100, ring: 60 } },
  "wall-of-thorns": { on: ["cast", "enter", "end"], dice: "7d8", up: 1, type: "piercing", later: "slashing", half: true, slow: 4, opaque: true, look: "plant", forms: { line: 60, ring: 20 } },
  "wind-wall": { on: ["cast"], windy: true, look: "wind", forms: { line: 50, ring: 15 } },
  "wall-of-ice": { on: ["cast"], dice: "10d6", up: 2, type: "cold", half: true, solid: true, look: "ice", forms: { line: 100, ring: 20 } },
  "wall-of-stone": { on: [], solid: true, opaque: true, look: "stone", forms: { line: 100, ring: 20 } },
  "wall-of-force": { on: [], solid: true, unseen: true, look: "force", forms: { line: 100, ring: 20 } }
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
      return { rings: [round(at, R + wide), round(at, Math.max(0.5, R - wide))], ...(r.hot ? { hot: area.side > 0 ? [round(at, R + r.hot), round(at, R)] : [round(at, R), ...(R > r.hot ? [round(at, R - r.hot)] : [])] } : {}) };
    }
    const line = Areas.wallLine(area, at);
    return { rings: [band(line, -wide, wide)], ...(r.hot ? { hot: [band(line, 0, area.side * r.hot)] } : {}) };
  }
  if (r.ball) return { rings: [round(at, r.ball / 2, 16)], hot: [square(at, area.size)] };
  if (area.kind === "cube" && area.from === "point") return { rings: [square(at, area.size)] };
  if (area.kind === "line" && toward) { const d = Math.hypot(toward.x - at.x, toward.y - at.y) || 1, end = { x: at.x + (toward.x - at.x) / d * area.size, y: at.y + (toward.y - at.y) / d * area.size }, w = (area.width || 5) / 2; return { rings: [band([at, end], -w, w)] }; }
  return { rings: [round(at, area.size)] };
}
const square = (c, side) => { const h = side / 2; return [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => ({ x: c.x + x, y: c.y + y })); };
// The lines nobody gets past: both faces of the wall, so that nobody stops in the middle of it either.
function faces(area, at) {
  const closed = p => p.map((a, i) => ({ a, b: p[(i + 1) % p.length] })), wide = Math.max(1, area.width) / 2;
  if (area.form === "ring") return [...closed(round(at, area.size / 2 + wide, 16)), ...closed(round(at, area.size / 2 - wide, 16))];
  return closed(band(Areas.wallLine(area, at), -wide, wide));
}
// the one line nobody sees through
function screen(area, at) {
  const p = Areas.wallLine(area, at);
  return p.slice(1).map((b, i) => ({ a: p[i], b }));
}

module.exports = Object.freeze({ RULES, rule, roundsOf, shaped, outlines, faces, screen });
