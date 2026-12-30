"use strict";
// Up and down in water and in empty space (docs/swimming-and-drifting.md): what holds a creature up there, how far it comes, and where it
// is after a move to another spot. Pure. Heights are whole feet above the room's own 0, as a flying height is (engine/flight.js).
//   around(height): what is round the creature with its feet at that height: { medium, support, level } (engine/environment.js at;
//                   level: the height of the water one swims on, where the head stays above it)
//   ground: the floor at that spot. slabs: [{ underFt, ft }] what hangs above it, a bridge or a sheet of ice. tall: the creature's height
const STEP = 5;
// "swim", "drift", or null where nothing holds a creature up that does not fly
const holds = (env, height) => !env ? null : env.medium === "water" ? "swim" : env.support === "water" ? (height <= env.level ? "swim" : null) : env.medium === "vacuum" && env.support === "none" ? "drift" : null;
// the same with what is just under it: at the very surface of the water one still swims, the head above it
const held = (around, height) => holds(around(height), height) || (around(height).medium === "air" && around(height - 1).medium === "water" ? "swim" : null);
const solid = (slabs, height, tall) => slabs.some(s => height < s.ft && height + tall > s.underFt);

// Straight up or down, foot by foot, so nothing between is passed over. Answers { at, pose, stop }: stop is "" when it got there, "top"
// where the water or the empty space ends, "solid" under something, "ground" on the floor or on top of something (pose is null there).
function rise({ from, to, around, ground, slabs = [], tall = 5 }) {
  const way = Math.sign(to - from); let at = from;
  while (at !== to) {
    const next = at + way;
    if (way < 0 && next <= ground) return { at: ground, pose: null, stop: "ground" };
    if (way < 0 && slabs.some(s => next < s.ft && at >= s.ft)) return { at, pose: null, stop: "ground" }; // on top of it
    if (solid(slabs, next, tall) && !solid(slabs, at, tall)) return { at, pose: held(around, at), stop: "solid" };
    if (!held(around, next)) return { at, pose: held(around, at), stop: "top" };
    at = next;
  }
  return { at, pose: held(around, at), stop: "" };
}
// A creature that does not fly comes to a spot with its feet at `height`. Answers { at, pose, fell }: it stays at its height where it is
// held up, goes down to what holds it, or to the floor. A step up to the floor is walked.
function settle({ height, around, ground }) {
  if (height <= ground + STEP && !(height > ground && held(around, height))) return { at: ground, pose: null, fell: 0 };
  for (let h = height; h > ground; h--) { const pose = held(around, h); if (pose) return { at: h, pose, fell: height - h }; }
  return { at: ground, pose: null, fell: height - ground };
}
// The floor for whoever comes there at that height: the bridge it is on or over, else the ground; and whether one is in the way of its body.
function floor(ground, slabs, height, tall) {
  const under = slabs.filter(s => s.ft <= height); return { ground: Math.max(ground, ...under.map(s => s.ft)), blocked: solid(slabs, height, tall) };
}
module.exports = Object.freeze({ STEP, holds, held, floor, rise, settle });
