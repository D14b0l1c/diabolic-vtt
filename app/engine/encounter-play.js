"use strict";
// Diabolic VTT - the rules behind playing an encounter with one press (server.js "encounter play", client/fight.js).
// What an attack can reach, how far two tokens are, which squares a monster can walk to, what a creature shrugs off, and the
// short plain words the table is told. Pure: no I/O, no clock, no dice.
const EPS = 0.25; // squares: tokens dropped a little off the grid still count as next to each other

const RANGED_NAME = /\b(long|short)?bow\b|crossbow|sling|dart|blowgun|bolt|blast|flame|\bray\b|\(spell\)/i;
const THROWN_NAME = /dagger|handaxe|javelin|spear|trident|light hammer/i;
const FINESSE_NAME = /rapier|dagger|shortsword|scimitar|whip|bow|sling|dart|crossbow/i;

// weapons that are swung with Strength whatever the hero's scores are
const STRENGTH_NAME = /longsword|greatsword|battleaxe|greataxe|handaxe|mace|maul|hammer|club|quarterstaff|flail|glaive|halberd|pike|lance|morningstar|spear|trident|javelin|sickle/i;
// A row of a hand-filled sheet that is a feature's extra damage and not a weapon ("Sneak Attack (once a turn)"): it is never
// offered as an attack; its dice are what the feature adds when the hero's classes do not tell.
const FEATURE_ROW = /^\s*(sneak attack|divine smite|improved divine smite|rage damage|colossus slayer)\b/i;
const featureRow = row => FEATURE_ROW.test(String((row && row.name) ?? ""));
function sneakRow(rows) {
  const row = (Array.isArray(rows) ? rows : []).find(r => r && /^\s*sneak attack\b/i.test(String(r.name ?? ""))), m = row && /(\d{1,2}d6)/i.exec(String(row.dmg ?? "") + " " + String(row.name ?? ""));
  return m ? m[1].toLowerCase() : "";
}
// A row whose own attack bonus is the proficiency bonus and the Dexterity modifier (with up to +3 of magic on top), on a hero
// whose Dexterity is the higher score: the weapon is used with Dexterity, as only a finesse weapon can be, whatever its name.
function usesDexterity(name, uses) {
  if (!uses || STRENGTH_NAME.test(String(name || "")) || ![uses.hit, uses.prof, uses.str, uses.dex].every(Number.isFinite) || !(uses.dex > uses.str)) return false;
  const over = uses.hit - uses.prof - uses.dex;
  return over >= 0 && over <= 3;
}

// What one weapon row of a sheet reaches: { melee: feet (0 none), range: [normal, long] | null, finesse }.
// derived: the builder's own line for the same weapon, when the hero was made with the builder.
// uses: { hit, prof, str, dex } of a hand-filled row: its attack bonus, the proficiency bonus and the two modifiers.
function reachOf(name, derived, uses) {
  const n = String(name || "");
  if (derived && derived.kind === "weapon") {
    const props = derived.properties || [], nums = [...String(derived.range || "").matchAll(/(\d+)(?:\s*\/\s*(\d+))?/g)];
    const far = nums.find(m => m[2]), shot = props.includes("ammunition"), thrown = props.includes("thrown");
    return { melee: shot ? 0 : props.includes("reach") ? 10 : 5, range: (shot || thrown) && far ? [Number(far[1]), Number(far[2])] : null,
      finesse: props.includes("finesse") || shot };
  }
  const finesse = FINESSE_NAME.test(n) || usesDexterity(n, uses);
  if (/\(spell\)/i.test(n) || /\bbolt\b|blast|flame|\bray\b/i.test(n)) return { melee: 0, range: [120, 120], finesse: false };
  if (RANGED_NAME.test(n)) return { melee: 0, range: /long/i.test(n) ? [150, 600] : [80, 320], finesse: true };
  if (THROWN_NAME.test(n)) return { melee: 5, range: [20, 60], finesse };
  return { melee: 5, range: null, finesse };
}
// A spell's written range ("120 feet", "Touch", "Self (15-foot cone)") in feet. words: the spell's own text; a spell held
// by the caster and thrown (range "Self", a ranged spell attack at a creature within so many feet) reaches that far.
function spellReach(text, words) {
  const t = String(text || ""), n = /(\d+)/.exec(t);
  if (/^touch/i.test(t)) return 5;
  const thrown = /^self$/i.test(t.trim()) && /ranged spell attack/i.test(String(words || "")) ? /within (\d+) feet/i.exec(String(words)) : null;
  if (thrown) return Number(thrown[1]);
  if (/^self/i.test(t)) return n ? Number(n[1]) : 5;
  if (/\bmiles?\b/i.test(t)) return (n ? Number(n[1]) : 1) * 5280;
  if (/^(sight|unlimited)/i.test(t)) return 1000;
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
// One that stands between two squares (dragged there, or put there by an old save) steps onto the squares that near stands on
// with its first step: from half a square off, no square of its own would ever be next to anybody.
// Answers { path: [spot...] (empty: already there), found }. When nothing satisfies done, the path goes as close to `near` as
// the squares allow.
function walk({ from, grid, squares, done, free, blocked, near }) {
  const sq = grid.squareSizePx ?? grid.width / grid.squaresAcross, sx = sq / grid.width, sy = sq / grid.height;
  const start = { x: from.x, y: from.y };
  if (done(start)) return { path: [], found: true };
  // how far the middle of this square is from the nearest one in line with near (a big creature's middle lies on a corner)
  const across = t => Math.max(1, Math.round(Number(t.size) || 1)), half = near ? (across(from) + across(near)) / 2 : 0;
  const off = (a, b, s) => { if (!near) return 0; const d = (b - a) / s - half, o = d - Math.round(d); return Math.abs(o) < 0.01 ? 0 : o; };
  const ox = off(start.x, near && near.x, sx), oy = off(start.y, near && near.y, sy), between = !!(ox || oy), first = { x: start.x + ox * sx, y: start.y + oy * sy };
  const seen = new Set(between ? [] : ["0,0"]), back = p => { const out = []; for (; p.prev; p = p.prev) out.unshift(p.at); return out; };
  let layer = [{ at: start, i: 0, j: 0, prev: null }], best = null, bestFar = near ? Math.hypot((near.x - start.x) / sx, (near.y - start.y) / sy) : 0;
  for (let step = 0; step < Math.min(squares, 40) && layer.length; step++) {
    const next = [];
    for (const node of layer) for (const [di, dj] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], ...(between && !node.prev ? [[0, 0]] : [])]) {
      if (between && !node.prev && Math.max(Math.abs(ox + di), Math.abs(oy + dj)) > 1.01) continue; // its first step is one square at most
      const i = node.i + di, j = node.j + dj, key = i + "," + j;
      if (seen.has(key)) continue;
      const at = { x: first.x + i * sx, y: first.y + j * sy };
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
// Only a plain name counts ("fire"); a defense with conditions written around it is left to the DM, but for one: "from
// nonmagical attacks" counts for a plain weapon (o.plain), never for a spell or a weapon that is more than a plain one.
function harm(amount, type, defenses, o = {}) {
  const d = defenses || {}, t = String(type || "").toLowerCase().split(/[ ,]/)[0];
  const has = list => !!t && (Array.isArray(list) ? list : []).some(v => { const s = String(v).toLowerCase(); return s.split(",").map(x => x.trim()).includes(t) || (!!o.plain && /\bnon-?magical\b/.test(s) && !/\b(while|until)\b/.test(s) && !(/silver/.test(s) && /silver/i.test(o.name)) && !(/adamantine/.test(s) && /adamantine/i.test(o.name)) && new RegExp("\\b" + t + "\\b").test(s)); });
  if (has(d.damageImmunities) || has(d.immunities)) return { amount: 0, word: "immune" };
  const resists = has(d.resistances) || has(d.resistance);
  if (has(d.vulnerabilities)) return resists ? { amount: Math.floor(amount / 2) * 2, word: "" } : { amount: amount * 2, word: "weak" }; // both: resistance first
  if (resists) return { amount: Math.floor(amount / 2), word: "resists" };
  return { amount, word: "" };
}
const healthWord = (hp, max) => !Number.isFinite(hp) || !max ? "" : hp <= 0 ? "down" : hp >= max ? "not hurt" : hp * 2 > max ? "a bit hurt" : "badly hurt";
// The rogue's extra dice: 1d6 at levels 1-2, 2d6 at 3-4 and so on.
const sneakDice = level => (level > 0 ? Math.ceil(level / 2) + "d6" : "");
const CLASS_WORDS = ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"];
function classLevel(sheet, id) {
  if (Array.isArray(sheet && sheet.classes) && sheet.classes.length) return (sheet.classes.find(c => c && c.classId === id) || {}).level || 0;
  // a hand-filled sheet: the level written beside the class word in its class line ("Fighter 2 / Wizard 3" is a wizard of
  // level 3). Where the line gives no number for it: the first class the line names has the hero's whole level, and any
  // class named after it counts as level 1 (the line does not say how the levels are shared, so nothing more is guessed).
  // Words in brackets are a note, not a class ("Fighter (once a ranger)").
  const line = String((sheet && sheet.cls) || "").replace(/\([^)]*\)/g, " ");
  const at = new RegExp("\\b" + id + "\\b", "i").exec(line);
  if (!at) return 0;
  const beside = new RegExp("\\b" + id + "\\b[^/,;&+\\d]*(\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)?[- ]*(?:level)?[ ]*\\b" + id + "\\b", "i").exec(line);
  if (beside) return Math.min(20, Number(beside[1] || beside[2]));
  const first = CLASS_WORDS.map(c => new RegExp("\\b" + c + "\\b", "i").exec(line)).filter(Boolean).sort((a, b) => a.index - b.index)[0];
  return first && first.index < at.index ? 1 : Number(sheet.level) || 1;
}
// "the Corrupted Elf" for a creature, "Eldrivar" for someone with a name of their own
const theName = (name, creature) => (creature && !/^(the) /i.test(name) && !/,/.test(name) ? "the " + name : name);
// Which attacks a Multiattack is made of, when its text says so ("one with its bite and two with its claws"); else null.
// When the whole text names more than n (another way to do it follows), the first sentence that names exactly n counts.
const NUMBER = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
function planOf(text, attacks, n) {
  const whole = String(text || "").toLowerCase();
  for (const say of [whole, ...whole.split(/[.;]\s+/)]) {
    const plan = [];
    for (const a of attacks) {
      const name = a.name.toLowerCase().replace(/s$/, "").replace(/[^a-z ]/g, "."), m = new RegExp("\\b(one|two|three|four|five|six)\\b(?: [a-z']+){0,3}? " + name + "s?\\b").exec(say);
      if (m) for (let i = 0; i < NUMBER[m[1]]; i++) plan.push(a);
    }
    if (plan.length === n) return plan;
  }
  return null;
}
const capital = s => s.charAt(0).toUpperCase() + s.slice(1);

module.exports = Object.freeze({ featureRow, sneakRow, usesDexterity, reachOf, spellReach, feet, walk, harm, healthWord, sneakDice, classLevel, theName, capital, planOf });
