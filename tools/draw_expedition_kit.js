#!/usr/bin/env node
// Draws the map builder's second kit, for places away from the harbor (docs/map-surroundings.md): space, sky, snow, sea bed, caves
// and ship's corridors. Everything is made here, from the shapes and the noise in map_kit_art.js; nothing is taken from elsewhere.
//   node tools/draw_expedition_kit.js            write the kit
//   node tools/draw_expedition_kit.js <folder>   write it somewhere else, to look at a change first
// A kit that has been released is never drawn again under the same version: a drawing names the version it was made with.
"use strict";
const { PX, THICK, T, clamp, fade, hash, noise, layers, rgb, lit, between, over, INK, NONE, circle, box, line, ring, fill, shadow, hand, grain, WOOD, DARKWOOD, IRON, STONE, GOLD, writeKit } = require("./map_kit_art.js");

const HULL = rgb("#7d8794"), HULLDARK = rgb("#4a525d"), GLOW = rgb("#7fe3e0"), ROCK = rgb("#5e554c");
// how far a point is from a spot of a texture, the short way round: what lies over an edge goes on at the other side
const from = (x, y, sx, sy) => { const d = (a, b) => { const v = Math.abs(a - b); return Math.min(v, T - v); }; return Math.hypot(d(x, sx), d(y, sy)); };

const textures = {
  stars: ["Starry space", "ground", (x, y) => {
    let c = between(rgb("#0b0d1c"), rgb("#2a2146"), fade(0.45, 0.8, layers(x, y, T, [2, 5, 9], 401)));
    for (let i = 0; i < 44; i++) { const sx = hash(i, 1, 403) * T, sy = hash(i, 2, 403) * T, r = 0.6 + 1.3 * hash(i, 3, 403) ** 3, d = from(x, y, sx, sy); if (d < r + 0.7) c = over(c, i % 5 ? rgb("#e8ecff") : rgb("#ffdca8"), 1 - fade(r * 0.5, r + 0.7, d)); }
    return c;
  }],
  clouds: ["Clouds", "ground", (x, y) => { const n = layers(x, y, T, [3, 6, 13], 411); return over(between(rgb("#a9c3da"), rgb("#f7f8f6"), fade(0.3, 0.68, n)), rgb("#8ea9c4"), 0.35 * fade(0.5, 0.62, layers(x + 14, y + 18, T, [3, 6, 13], 411)) * (1 - fade(0.45, 0.6, n))); }],
  snow: ["Snow", "ground", (x, y) => lit(between(rgb("#d3dfe8"), rgb("#f8fafa"), layers(x, y, T, [3, 7, 15], 421)), 0.98 + 0.03 * noise(x, y, 2, T / 2, 423))],
  ice: ["Ice", "ground", (x, y) => { const n = layers(x, y, T, [2, 5, 9], 431), crack = 1 - Math.abs(2 * layers(x + 8 * n, y, T, [3, 7], 433) - 1); return over(between(rgb("#8fbfd4"), rgb("#cfe8ee"), n), rgb("#ffffff", 0.8), fade(0.95, 0.995, crack)); }],
  "sea-bed": ["Sea bed", "ground", (x, y) => {
    let c = lit(between(rgb("#3f7076"), rgb("#7c9c86"), layers(x, y, T, [3, 7, 19], 441)), 0.96 + 0.06 * Math.sin((y / T) * Math.PI * 10 + 4 * layers(x, y, T, [2, 5], 443) * Math.PI));
    for (let i = 0; i < 14; i++) { const sx = hash(i, 1, 445) * T, sy = hash(i, 2, 445) * T, r = 1.5 + 2.5 * hash(i, 3, 445); c = fill(c, from(x, y, sx, sy) - r, rgb(i % 3 ? "#b9c4a4" : "#c98f7c"), 0.9); }
    return c;
  }],
  "deep-bed": ["Deep sea bed", "ground", (x, y) => lit(between(rgb("#14242f"), rgb("#2c4653"), layers(x, y, T, [3, 7, 17], 451)), 0.94 + 0.12 * noise(x, y, 3, T / 3, 453))],
  "cave-rock": ["Cave floor", "ground", (x, y) => { const n = layers(x, y, T, [4, 9, 23], 461), crack = 1 - Math.abs(2 * layers(x, y, T, [4, 9], 463) - 1); return over(between(rgb("#453e38"), rgb("#7a6f63"), n), INK, 0.55 * fade(0.95, 0.99, crack)); }],
  embers: ["Glowing rock", "ground", (x, y) => { const n = layers(x, y, T, [3, 8, 17], 471), crack = 1 - Math.abs(2 * layers(x + 6 * n, y, T, [3, 7], 473) - 1); return over(between(rgb("#2a211f"), rgb("#4b3a34"), n), between(rgb("#d2491c"), rgb("#ffc24a"), fade(0.95, 1, crack)), fade(0.88, 0.95, crack)); }],
  glowmoss: ["Glowing moss", "ground", (x, y) => between(between(rgb("#26382f"), rgb("#3f6a4c"), layers(x, y, T, [4, 9, 21], 481)), GLOW, 0.55 * fade(0.72, 0.92, noise(x, y, 12, T / 12, 483)))],
  "deck-plates": ["Metal deck", "floor", (x, y) => {
    const s = PX / 2, gx = Math.min(x % s, s - (x % s)), gy = Math.min(y % s, s - (y % s)), g = Math.min(gx, gy), i = Math.floor(x / s), j = Math.floor(y / s);
    if (g < 1) return lit(HULLDARK, 0.6); if (Math.hypot(gx - 6, gy - 6) < 1.7) return lit(HULLDARK, 0.8);
    return lit(HULL, (0.86 + 0.14 * hash(i, j, 491)) * (g < 2.6 ? 1.14 : 1) * (0.96 + 0.08 * noise(x, y, 4, T / 4, 493)));
  }],
};

const strips = {
  "rock-wall": ["Rock wall", "wall", 2, (x, y) => {
    const edge = 2 + 3.5 * noise(x, 0, 12, T / 12, 501), far = THICK - 2 - 3.5 * noise(x, 0, 12, T / 12, 503); if (y < edge || y > far) return INK;
    const crack = 1 - Math.abs(2 * layers(x, y, T, [8, 16], 505) - 1); return over(lit(ROCK, 0.8 + 0.5 * noise(x, y, 8, T / 8, 507) - 0.008 * y), INK, 0.8 * fade(0.94, 0.99, crack));
  }],
  "hull-wall": ["Ship's hull", "wall", 2, (x, y) => {
    if (y < 2 || y > THICK - 2) return INK; const post = Math.min(x % (PX / 2), PX / 2 - (x % (PX / 2)));
    if (post < 1) return INK; if (Math.hypot(post - 6, y - 6) < 1.6 || Math.hypot(post - 6, y - THICK + 6) < 1.6) return HULLDARK; return lit(HULL, 1.18 - 0.02 * y);
  }],
  hatch: ["Pressure hatch", "door", 1, (x, y) => {
    let c = fill(NONE, box(x, y, 1, 3, PX - 1, THICK - 3, 4), lit(HULLDARK, 1.2)); c = fill(c, box(x, y, 8, 7, PX - 8, THICK - 7, 3), rgb("#c98a2e"), 1.4);
    if (box(x, y, 9.5, 8.5, PX - 9.5, THICK - 8.5) < 0 && (x + y) % 14 < 6) c = INK; return fill(c, circle(x, y, PX / 2, THICK / 2, 8), IRON, 1.8);
  }],
  porthole: ["Porthole", "window", 1, (x, y) => {
    let c = fill(NONE, box(x, y, 0, 3, PX, THICK - 3, 2), HULL); c = fill(c, box(x, y, 14, 7, PX - 14, THICK - 7, 5), between(rgb("#2f5f78"), rgb("#a8dbe4"), (x + y) % 40 / 40), 1.6); return c;
  }],
};

const blob = (x, y, cx, cy, r, k, seed) => { const a = Math.atan2(y - cy, x - cx); return circle(x, y, cx, cy, r * (1 + k * Math.sin(a * 3 + seed) + k * 0.6 * Math.sin(a * 5 + seed * 2))); };
const shade = (x, y, cx, cy, r) => 1.2 - 0.42 * clamp(((x - cx) + (y - cy)) / (2 * r) + 0.5);
const props = {
  coral: ["Coral", 1, 1, (x, y) => {
    let c = shadow(NONE, circle(x, y, 53, 56, 28)); const branches = [[48, 78, 26, 30], [48, 78, 40, 18], [48, 78, 60, 22], [48, 78, 74, 36], [34, 46, 18, 50], [64, 46, 80, 58]];
    branches.forEach(([ax, ay, bx, by], i) => { c = fill(c, line(x, y, ax, ay, bx, by, 7), lit(i % 2 ? rgb("#d9705e") : rgb("#e58f6a"), shade(x, y, 48, 48, 40)), 2); }); return c;
  }],
  kelp: ["Kelp", 1, 1, (x, y) => {
    let c = NONE; for (let i = 0; i < 5; i++) { const cx = 18 + i * 15 + 5 * Math.sin(y / 11 + i * 2), d = Math.max(Math.abs(x - cx) - 5.5 * Math.sin(Math.PI * clamp((y - 6 - i * 3) / (82 - i * 3))), Math.abs(y - 48) - 41); c = fill(c, d, lit(i % 2 ? rgb("#3d6b3f") : rgb("#5f8a3c"), 1.25 - 0.004 * y), 1.6); } return c;
  }],
  pine: ["Pine tree", 2, 2, (x, y) => {
    let c = shadow(NONE, circle(x, y, 106, 108, 70), 10); const a = Math.atan2(y - 96, x - 96);
    for (const [r, k] of [[80, 0.72], [60, 0.92], [40, 1.12], [20, 1.35]]) c = fill(c, circle(x, y, 96, 96, r * (0.88 + 0.12 * Math.cos(a * 11 + r))), lit(rgb("#3b5f43"), k * (0.92 + 0.16 * noise(x, y, 6, 97, 511))), 2); return c;
  }],
  asteroid: ["Asteroid", 2, 2, (x, y) => {
    let c = fill(NONE, blob(x, y, 96, 96, 76, 0.07, 1), lit(rgb("#81776d"), shade(x, y, 96, 96, 76) * (0.86 + 0.24 * noise(x, y, 14, 97, 521))), 3);
    for (const [cx, cy, r] of [[70, 74, 16], [118, 60, 9], [120, 118, 20], [68, 126, 10], [96, 96, 6]]) c = fill(c, circle(x, y, cx, cy, r), lit(rgb("#5a5149"), 1.1 - 0.006 * (cx + cy - x - y)), 1.8); return c;
  }],
  crystal: ["Crystals", 1, 1, (x, y) => {
    let c = over(NONE, GLOW, 0.4 * (1 - fade(14, 45, Math.hypot(x - 48, y - 50)))); for (const [bx, tx, ty, w] of [[30, 20, 26, 9], [66, 78, 30, 9], [48, 48, 10, 12]]) {
      const t = clamp((78 - y) / (78 - ty)), mid = bx + (tx - bx) * t, wide = w * (t > 0.75 ? (1 - t) * 4 : 1), d = Math.max(Math.abs(x - mid) - wide, y - 78, ty - y); c = fill(c, d, lit(rgb("#58b9c4"), x < mid ? 1.35 : 0.85), 1.8); } return c;
  }],
  stalagmite: ["Stone spikes", 1, 1, (x, y) => {
    let c = shadow(NONE, circle(x, y, 53, 54, 32)); for (const [cx, cy, r] of [[34, 60, 17], [64, 62, 15], [50, 38, 23]]) { c = fill(c, blob(x, y, cx, cy, r, 0.06, cx), lit(ROCK, shade(x, y, cx, cy, r) * 1.05), 2); c = fill(c, circle(x, y, cx - r / 5, cy - r / 5, r / 3), lit(ROCK, 1.6), 1.4); } return c;
  }],
  mushrooms: ["Giant mushrooms", 1, 1, (x, y) => {
    let c = shadow(NONE, circle(x, y, 53, 56, 30)); for (const [cx, cy, r] of [[32, 34, 18], [66, 64, 21], [28, 70, 11]]) { c = fill(c, circle(x, y, cx, cy, r), lit(rgb("#8d5aa3"), shade(x, y, cx, cy, r)), 2); for (let i = 0; i < 5; i++) c = fill(c, circle(x, y, cx + (hash(i, cx, 531) - 0.5) * r * 1.3, cy + (hash(i, cy, 533) - 0.5) * r * 1.3, r / 8 + 1), rgb("#f0dcf4"), 0.8); } return c;
  }],
  vent: ["Steam vent", 1, 1, (x, y) => {
    let c = shadow(NONE, circle(x, y, 53, 54, 32)); c = fill(c, blob(x, y, 48, 48, 32, 0.06, 4), lit(ROCK, shade(x, y, 48, 48, 32) * 0.9), 2.2); c = fill(c, circle(x, y, 48, 48, 15), rgb("#1a1311"), 2); return over(c, rgb("#e6eef0"), 0.75 * (1 - fade(3, 24, Math.hypot(x - 52, y - 42) + 10 * (noise(x, y, 10, 97, 541) - 0.5))));
  }],
  ladder: ["Ladder", 1, 1, (x, y) => {
    let c = NONE; for (let i = 0; i < 5; i++) c = fill(c, box(x, y, 28, 11 + i * 17, 70, 17 + i * 17, 2), lit(WOOD, 1.1), 1.4); for (const sx of [28, 68]) c = fill(c, box(x, y, sx - 5, 3, sx + 5, 93, 2), lit(WOOD, grain(y, x, 551)), 1.8); return c;
  }],
  mast: ["Mast", 1, 1, (x, y) => {
    let c = shadow(NONE, circle(x, y, 54, 55, 27)); c = fill(c, circle(x, y, 48, 48, 27), lit(DARKWOOD, 1.1)); for (const r of [19, 11]) if (Math.abs(circle(x, y, 48, 48, r)) < 1) c = INK; return fill(c, ring(circle(x, y, 48, 48, 24), 2.4), IRON, 0.8);
  }],
  wheel: ["Ship's wheel", 1, 1, (x, y) => {
    let c = shadow(NONE, ring(circle(x, y, 53, 54, 24), 5)); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4, dx = 38 * Math.cos(a), dy = 38 * Math.sin(a); c = fill(c, line(x, y, 48 - dx, 48 - dy, 48 + dx, 48 + dy, 3.4), lit(WOOD, 1.1), 1.3); } c = fill(c, ring(circle(x, y, 48, 48, 24), 5), WOOD, 1.8); return fill(c, circle(x, y, 48, 48, 8), GOLD, 1.8);
  }],
  console: ["Ship's controls", 2, 1, (x, y) => {
    let c = shadow(NONE, box(x, y, 14, 22, 186, 82, 8)); c = fill(c, box(x, y, 8, 14, 180, 74, 10), lit(HULL, 0.95), 2.4); c = fill(c, box(x, y, 60, 22, 128, 50, 4), between(rgb("#12363f"), GLOW, 0.3 + 0.3 * noise(x, y, 12, 97, 561)), 2);
    for (let i = 0; i < 6; i++) for (const cx of [18 + (i % 3) * 14, 142 + (i % 3) * 14]) c = fill(c, circle(x, y, cx, 30 + Math.floor(i / 3) * 16, 4), rgb(["#e0503e", "#f0b440", "#6fc06a"][(i + (cx > 90 ? 1 : 0)) % 3]), 1.2); return fill(c, box(x, y, 64, 56, 124, 67, 2), HULLDARK, 1.4);
  }],
  shuttle: ["Small shuttle", 2, 3, (x, y) => {
    const nose = clamp((y - 12) / 90), half = 44 * Math.sqrt(nose) + 4, body = y < 12 || y > 262 ? 9 : Math.abs(x - 96) - half; let c = shadow(NONE, Math.max(Math.abs(x - 102) - 46, 40 - y, y - 270), 9);
    for (const s of [-1, 1]) { const w = s * (x - 96); c = fill(c, Math.max(w - 88, 30 - w, 150 + 0.7 * w - 40 - y, y - 250), lit(HULLDARK, s < 0 ? 1.25 : 1.05), 2.4); }
    c = fill(c, body, lit(HULL, 1.25 - 0.004 * x), 2.8); c = fill(c, Math.max(Math.abs(x - 96) - 30 * Math.sqrt(clamp((y - 34) / 40)), 34 - y, y - 92), between(rgb("#1d4557"), rgb("#9fdbe6"), (x + y) % 60 / 60), 2.2);
    if (body < -4 && (Math.abs(y - 124) < 1 || Math.abs(y - 205) < 1)) c = INK; for (const cx of [72, 120]) c = fill(c, box(x, y, cx - 14, 252, cx + 14, 274, 4), IRON, 2); return c;
  }],
  "mine-cart": ["Mine cart", 1, 1, (x, y) => {
    let c = shadow(NONE, box(x, y, 21, 18, 81, 88, 4)); for (const cy of [24, 72]) c = fill(c, box(x, y, 10, cy - 7, 86, cy + 7, 3), IRON, 1.6); c = fill(c, box(x, y, 18, 12, 78, 84, 4), lit(DARKWOOD, grain(y, x, 571)), 2.2); c = fill(c, box(x, y, 25, 19, 71, 77, 3), rgb("#2b221c"), 1.8);
    for (let i = 0; i < 9; i++) c = fill(c, circle(x, y, 33 + (i % 3) * 15, 30 + Math.floor(i / 3) * 18, 9), lit(i % 4 ? STONE : GOLD, 0.8 + 0.4 * hash(i, 1, 573)), 1.8); return c;
  }],
};

writeKit({ id: "expedition-kit", version: "1.0.0", name: "Expedition kit", textures, strips, props });
