"use strict";
// What water and empty space do to a hero, once the DM has chosen rules for a region map (docs/environment-rules.md). Pure: server.js
// knows the heroes, the time that passes and who is told. The rules are those of the SRD 5.1 for suffocating and swimming.
//   levels: "" tells what a place is like and no more, "warn" also counts the breath and says when it runs out, "apply" also acts on it
//   a hero's record: { seconds, air?: { left }, gear?: { water | vacuum: { name, board } } }
//     seconds: the time that has passed for this hero. air: held breath, there while the hero cannot breathe; below 0 it is choking
//     gear: what it was given to breathe with, and the room it goes back to
const LEVELS = Object.freeze(["", "warn", "apply"]), ROUND = 6, LONGEST = 366 * 86400;
const modifier = con => Math.floor((Math.max(1, Math.min(30, Number(con) || 10)) - 10) / 2);
// how long a breath is held: 1 minute and the Constitution modifier more, at least 30 seconds
const holds = con => Math.max(30, (1 + modifier(con)) * 60);
// and how long a hero then still stands: as many rounds as the modifier, at least one
const chokes = con => Math.max(1, modifier(con)) * ROUND;
const breathes = (hero, medium, more = []) => medium === "air" || !!(hero.gear && Object.hasOwn(hero.gear, medium)) || more.includes(medium);

// Where a hero is now. here: { medium, board }. Answers { hero, news }: "holds" when its breath starts to count, "breathes" when it
// can breathe again, "returned" when it is back in the room its gear belongs to.
function arrive(hero, here, { level, con, more = [] }) {
  const next = { ...hero }, news = [], gear = Object.fromEntries(Object.entries(hero.gear || {}).filter(([, g]) => !(here.medium === "air" && g.board === here.board)));
  if (Object.keys(gear).length !== Object.keys(hero.gear || {}).length) news.push("returned");
  if (Object.keys(gear).length) next.gear = gear; else delete next.gear;
  if (!level || breathes(next, here.medium, more)) { if (next.air) { delete next.air; news.push("breathes"); } }
  else if (!next.air) { next.air = { left: holds(con) }; news.push("holds"); }
  return { hero: next, news };
}
// Time passes for a hero, once for each thing that takes time. breathing: false while it could not breathe all that time.
// Answers { hero, news }: "low" (half of it is gone), "out" (it chokes), "down" (it falls to 0 hit points: only with "apply").
function pass(hero, seconds, { level, con, breathing = true }) {
  const time = Math.max(0, Math.min(LONGEST, Math.round(seconds))), next = { ...hero, seconds: Math.min(Number.MAX_SAFE_INTEGER, (hero.seconds || 0) + time) }, news = [];
  if (breathing || !level || !hero.air || !time) return { hero: next, news };
  const was = hero.air.left, end = -chokes(con), left = Math.max(end, was - time), half = holds(con) / 2; next.air = { left };
  if (left <= 0 && was > 0) news.push("out"); else if (left <= half && was > half) news.push("low");
  if (level === "apply" && left <= end) news.push("down");
  return { hero: next, news };
}
// would it still be on its feet after so many seconds without air?
const lasts = (hero, seconds, con) => (hero.air ? hero.air.left : holds(con)) >= seconds;

const time = seconds => {
  const parts = [[86400, "day"], [3600, "hour"], [60, "minute"], [1, "second"]]; let n = Math.max(0, Math.round(seconds)); const out = [];
  for (const [size, word] of parts) { const k = Math.floor(n / size); n -= k * size; if (k && out.length < 2) out.push(k + " " + word + (k > 1 ? "s" : "")); }
  return out.join(" and ") || "no time";
};
// What a file or a saved game says of a hero, checked; null when it cannot be used.
function readHero(raw) {
  const whole = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max; if (!raw || typeof raw !== "object" || !whole(raw.seconds, 0, Number.MAX_SAFE_INTEGER)) return null;
  const gear = Object.entries(raw.gear || {}).filter(([m, g]) => ["water", "vacuum"].includes(m) && g && typeof g.name === "string" && g.name.length <= 80 && (g.board === null || typeof g.board === "string"));
  return { seconds: raw.seconds, ...(raw.air && whole(raw.air.left, -3600, 3600) ? { air: { left: raw.air.left } } : {}), ...(gear.length ? { gear: Object.fromEntries(gear.map(([m, g]) => [m, { name: g.name, board: g.board }])) } : {}) };
}
module.exports = Object.freeze({ LEVELS, ROUND, holds, chokes, breathes, arrive, pass, lasts, time, readHero });
