// Seeded dice for a test server. Not a test file itself.
// The server rolls every die with crypto.randomInt. A test that needs to know its dice starts the server with diceEnv(seed):
// Node's own NODE_OPTIONS then loads this file into the server process before server.js, and with TEST_DICE_SEED set it
// replaces crypto.randomInt by a seeded sequence. The server itself is not changed. The test works out the same dice with
// dice(seed): the n-th int(min, max) it asks for is the server's n-th roll.
// fixed: { sides: value }, dice that always show one value: diceEnv(1, { 20: 15 }) makes every d20 a 15, in whatever order the
// server rolls (a fight's timers decide that order, so a seed alone does not say which roll an attack gets).
"use strict";
const crypto = require("node:crypto");
const path = require("node:path");

// mulberry32: small, fast and the same on every machine
function dice(seed) {
  let a = Number(seed) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // as crypto.randomInt: min included, max excluded
  return { next, int: (min, max) => min + Math.floor(next() * (max - min)) };
}

function diceEnv(seed, fixed = {}) {
  const file = path.resolve(__filename).replace(/\\/g, "/");
  return { TEST_DICE_SEED: String(seed), TEST_DICE_FIXED: JSON.stringify(fixed), NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require "${file}"`].filter(Boolean).join(" ") };
}

if (process.env.TEST_DICE_SEED !== undefined && require.main !== module) {
  const seeded = dice(process.env.TEST_DICE_SEED), fixed = JSON.parse(process.env.TEST_DICE_FIXED || "{}");
  crypto.randomInt = function randomInt(min, max, callback) {
    if (typeof max !== "number") { callback = max; max = min; min = 0; }
    const rolled = seeded.int(min, max), v = Object.hasOwn(fixed, max - min) ? min + fixed[max - min] - 1 : rolled;
    if (typeof callback === "function") { process.nextTick(callback, null, v); return undefined; }
    return v;
  };
}

module.exports = { dice, diceEnv };
