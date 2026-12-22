"use strict";
// Diabolic VTT - the rules behind playing an encounter with one press (server.js "encounter play", client/fight.js).
// What an attack can reach, how far two tokens are, which squares a monster can walk to, what a creature shrugs off, and the
// short plain words the table is told. Pure: no I/O, no clock, no dice.
const EPS = 0.25; // squares: tokens dropped a little off the grid still count as next to each other

const RANGED_NAME = /\b(long|short)?bow\b|crossbow|sling|dart|blowgun|bolt|blast|flame|\bray\b|\(spell\)/i;
const THROWN_NAME = /dagger|handaxe|javelin|spear|trident|light hammer/i;
const FINESSE_NAME = /rapier|dagger|shortsword|scimitar|whip|bow|sling|dart|crossbow/i;

// What one weapon row of a sheet reaches: { melee: feet (0 none), range: [normal, long] | null, finesse }.
// derived: the builder's own line for the same weapon, when the hero was made with the builder.
function reachOf(name, derived) {
  const n = String(name || "");
  if (derived && derived.kind === "weapon") {
    const props = derived.properties || [], nums = [...String(derived.range || "").matchAll(/(\d+)(?:\s*\/\s*(\d+))?/g)];
    const far = nums.find(m => m[2]), shot = props.includes("ammunition"), thrown = props.includes("thrown");
    return { melee: shot ? 0 : props.includes("reach") ? 10 : 5, range: (shot || thrown) && far ? [Number(far[1]), Number(far[2])] : null,
      finesse: props.includes("finesse") || shot };
  }
  const finesse = FINESSE_NAME.test(n);
  if (/\(spell\)/i.test(n) || /\bbolt\b|blast|flame|\bray\b/i.test(n)) return { melee: 0, range: [120, 120], finesse: false };
  if (RANGED_NAME.test(n)) return { melee: 0, range: /long/i.test(n) ? [150, 600] : [80, 320], finesse: true };
  if (THROWN_NAME.test(n)) return { melee: 5, range: [20, 60], finesse };
  return { melee: 5, range: null, finesse };
}
// A spell's written range ("120 feet", "Touch", "Self (15-foot cone)") in feet.
function spellReach(text) {
  const t = String(text || ""), n = /(\d+)/.exec(t);
  if (/^touch/i.test(t)) return 5;
  if (/^self/i.test(t)) return n ? Number(n[1]) : 5;
  return n ? Number(n[1]) : 30;
}
// How far apart two tokens are, in feet, from edge to edge as squares are counted (next to each other = 5).
// grid: { width, height, squareSizePx? | squaresAcross? } of the map's picture.
function feet(a, b, grid) {
  const sq = grid.squareSizePx ?? grid.width / grid.squaresAcross;
  const dx = Math.abs(a.x - b.x) * grid.width / sq, dy = Math.abs(a.y - b.y) * grid.height / sq;
  const gap = Math.max(dx, dy) - ((Number(a.size) || 1) - 1) / 2 - ((Number(b.size) || 1) - 1) / 2;
  return Math.max(1, Math.round(gap - EPS + 0.5)) * 5;
}
// The nearest square a token can walk to from which done(spot) is true, going no more than `squares` squares.
// free(spot): may a token stand there at the end; blocked(from, to): is a wall in the way of one step.
// Answers { path: [spot...] (empty: already there), found }. When nothing satisfies done, the path goes as close to `near` as
// the squares allow.
function walk({ from, grid, squares, done, free, blocked, near }) {
  const sq = grid.squareSizePx ?? grid.width / grid.squaresAcross, sx = sq / grid.width, sy = sq / grid.height;
  const start = { x: from.x, y: from.y };
  if (done(start)) return { path: [], found: true };
  const seen = new Set(["0,0"]), back = p => { const out = []; for (; p.prev; p = p.prev) out.unshift(p.at); return out; };
  let layer = [{ at: start, i: 0, j: 0, prev: null }], best = null, bestFar = near ? Math.hypot((near.x - start.x) / sx, (near.y - start.y) / sy) : 0;
  for (let step = 0; step < Math.min(squares, 40) && layer.length; step++) {
    const next = [];
    for (const node of layer) for (const [di, dj] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const i = node.i + di, j = node.j + dj, key = i + "," + j;
      if (seen.has(key)) continue;
      const at = { x: start.x + i * sx, y: start.y + j * sy };
      if (at.x < 0 || at.x > 1 || at.y < 0 || at.y > 1 || blocked(node.at, at)) continue;
      seen.add(key);
      const here = { at, i, j, prev: node };
      next.push(here);
      if (!free(at)) continue; // a square somebody stands on is walked past, never stopped on
      if (done(at)) return { path: back(here), found: true };
      if (near) { const far = Math.hypot((near.x - at.x) / sx, (near.y - at.y) / sy); if (far < bestFar - 1e-9) { bestFar = far; best = here; } }
    }
    layer = next;
  }
  return { path: best ? back(best) : [], found: false };
}
// What a creature's defenses make of one kind of damage: { amount, word } where word is "", "resists", "immune" or "weak".
// Only a plain name counts ("fire"); a defense with conditions written around it is left to the DM.
function harm(amount, type, defenses) {
  const d = defenses || {}, t = String(type || "").toLowerCase().split(/[ ,]/)[0];
  const has = list => !!t && (Array.isArray(list) ? list : []).some(v => String(v).toLowerCase().split(",").map(x => x.trim()).includes(t));
  if (has(d.damageImmunities) || has(d.immunities)) return { amount: 0, word: "immune" };
  if (has(d.vulnerabilities)) return { amount: amount * 2, word: "weak" };
  if (has(d.resistances) || has(d.resistance)) return { amount: Math.floor(amount / 2), word: "resists" };
  return { amount, word: "" };
}
const healthWord = (hp, max) => !Number.isFinite(hp) || !max ? "" : hp <= 0 ? "down" : hp >= max ? "not hurt" : hp * 2 > max ? "a bit hurt" : "badly hurt";
// The rogue's extra dice: 1d6 at levels 1-2, 2d6 at 3-4 and so on.
const sneakDice = level => (level > 0 ? Math.ceil(level / 2) + "d6" : "");
function classLevel(sheet, id) {
  if (Array.isArray(sheet && sheet.classes) && sheet.classes.length) return (sheet.classes.find(c => c && c.classId === id) || {}).level || 0;
  return new RegExp("\\b" + id + "\\b", "i").test((sheet && sheet.cls) || "") ? Number(sheet.level) || 1 : 0;
}
// "the Corrupted Elf" for a creature, "Eldrivar" for someone with a name of their own
const theName = (name, creature) => (creature && !/^(the) /i.test(name) && !/,/.test(name) ? "the " + name : name);
const capital = s => s.charAt(0).toUpperCase() + s.slice(1);

module.exports = Object.freeze({ reachOf, spellReach, feet, walk, harm, healthWord, sneakDice, classLevel, theName, capital });
