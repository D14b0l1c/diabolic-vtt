#!/usr/bin/env node
// Draws the map builder's starter kit: every picture under app/client/map-kits/harbor-kit/<version>/ and the kit.json that
// describes them. The art is made here, from the shapes and the noise below; nothing is taken from anywhere else.
//   node tools/draw_map_kit.js            write the kit
//   node tools/draw_map_kit.js <folder>   write it somewhere else, to look at a change first
// A kit that has been released is never drawn again under the same version: a drawing names the version it was made with.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const crypto = require("node:crypto");

const ID = "harbor-kit", VERSION = "1.0.0", PX = 96, SAMPLES = 3; // pixels to a square; samples across a pixel
const out = path.resolve(process.argv[2] || path.join(__dirname, "..", "app", "client", "map-kits", ID, VERSION));

// ----- numbers -----
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t);
const fade = (a, b, v) => smooth(clamp((v - a) / (b - a)));
const hash = (x, y, seed) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647 - 1640531527); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// value noise that repeats every `period` cells, so a texture meets itself at its edges
function noise(x, y, cell, period, seed) {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell), fx = smooth(x / cell - gx), fy = smooth(y / cell - gy), at = (i, j) => hash(((i % period) + period) % period, ((j % period) + period) % period, seed);
  return mix(mix(at(gx, gy), at(gx + 1, gy), fx), mix(at(gx, gy + 1), at(gx + 1, gy + 1), fx), fy);
}
const layers = (x, y, size, cells, seed) => { let v = 0, sum = 0; cells.forEach((c, i) => { const w = 1 / (i + 1); v += w * noise(x, y, size / c, c, seed + i); sum += w; }); return v / sum; };

// ----- colours: [r, g, b, a], a from 0 to 1 -----
const rgb = (hex, a = 1) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).concat(a);
const lit = (c, k) => [clamp(c[0] * k, 0, 255), clamp(c[1] * k, 0, 255), clamp(c[2] * k, 0, 255), c[3]];
const between = (a, b, t) => a.map((v, i) => mix(v, b[i], clamp(t)));
const over = (under, top, a = 1) => { const t = top[3] * a, u = under[3] * (1 - t), w = t + u; return w ? [0, 1, 2].map(i => (top[i] * t + under[i] * u) / w).concat(w) : [0, 0, 0, 0]; };
const INK = rgb("#241a14"), NONE = [0, 0, 0, 0];

// ----- shapes: how far a point is outside, in pixels (inside is below 0) -----
const circle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;
const box = (x, y, x0, y0, x1, y1, r = 0) => { const dx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r, dy = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r; return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r; };
const line = (x, y, ax, ay, bx, by, r) => { const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)); return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) - r; };
const ring = (d, w) => Math.abs(d) - w;
// one filled shape with a dark pen line inside its edge
const fill = (c, d, colour, pen = 2.2) => d >= 0 ? c : over(c, d > -pen ? INK : colour);
const shadow = (c, d, reach = 7) => over(c, [0, 0, 0, 0.38], 1 - fade(-reach, reach, d));
// a shaky hand: moves the point a little before the shape is measured
const hand = (x, y, seed, by = 1.6) => [x + (noise(x, y, 17, 97, seed) - 0.5) * 2 * by, y + (noise(x, y, 17, 97, seed + 7) - 0.5) * 2 * by];
const grain = (x, y, seed, long = 40) => 0.86 + 0.24 * noise(x, y * (long / 5), long, 997, seed) + 0.06 * noise(x, y * 3, 6, 997, seed + 3);
const WOOD = rgb("#94683f"), DARKWOOD = rgb("#6b4629"), IRON = rgb("#5d6066"), STONE = rgb("#8d8a83"), GOLD = rgb("#d6a546");

// ----- ground and floors: two squares each way, repeating -----
const T = PX * 2;
const textures = {
  grass: ["Grass", "ground", (x, y) => {
    let c = between(rgb("#4f6b35"), rgb("#7a9148"), layers(x, y, T, [3, 7, 17], 11));
    for (let i = 0; i < 46; i++) { const gx = hash(i, 1, 21) * T, gy = hash(i, 2, 21) * T; for (const ox of [-T, 0, T]) for (const oy of [-T, 0, T]) { const d = line(x, y, gx + ox, gy + oy, gx + ox + (hash(i, 3, 21) - 0.5) * 7, gy + oy - 8, 1); if (d < 0) c = over(c, rgb(i % 3 ? "#3f5a2b" : "#93a95b", 0.75)); } }
    return c;
  }],
  sand: ["Sand", "ground", (x, y) => {
    const wave = Math.sin((y / T) * Math.PI * 2 * 6 + 3 * layers(x, y, T, [2, 5], 31) * Math.PI);
    return lit(between(rgb("#c8ab74"), rgb("#e0c68e"), layers(x, y, T, [4, 9, 24], 33)), 0.97 + 0.04 * wave + 0.05 * (noise(x, y, 2, T / 2, 35) - 0.5));
  }],
  dirt: ["Earth", "ground", (x, y) => {
    let c = lit(between(rgb("#6a4e36"), rgb("#8c6b4a"), layers(x, y, T, [3, 8, 21], 41)), 0.96 + 0.1 * noise(x, y, 3, T / 3, 43));
    for (let i = 0; i < 18; i++) { const gx = hash(i, 1, 45) * T, gy = hash(i, 2, 45) * T, r = 2 + hash(i, 3, 45) * 4; for (const ox of [-T, 0, T]) for (const oy of [-T, 0, T]) c = fill(c, circle(x, y, gx + ox, gy + oy, r), lit(rgb("#9a8a78"), 0.85 + 0.3 * hash(i, 4, 45)), 1.2); }
    return c;
  }],
  shallows: ["Shallow water", "ground", (x, y) => water(x, y, "#3f8f96", "#6fb9b2", "#d9f3e8", 51)],
  "deep-water": ["Deep water", "ground", (x, y) => water(x, y, "#1d4a66", "#2d6a85", "#8fc3d0", 61)],
  planks: ["Planks", "floor", (x, y) => {
    const wide = PX / 4, row = Math.floor(y / wide), shift = Math.floor(hash(row, 1, 71) * 8) * (T / 8), px = (x + shift) % T, end = Math.min(px, T - px), gap = Math.min(y % wide, wide - (y % wide));
    const board = lit(WOOD, (0.86 + 0.26 * hash(row, 3, 71)) * (0.88 + 0.18 * noise(px, y * 6, 24, 8, 73 + row) + 0.05 * noise(x, y, 3, T / 3, 75)));
    let c = gap < 1.2 || end < 1.2 ? lit(INK, 1.3) : gap < 2.4 ? lit(board, 0.8) : board;
    for (const nx of [7, T - 7]) if (circle(px, y % wide, nx, wide / 2, 1.8) < 0) c = lit(INK, 1.6);
    return c;
  }],
  flagstones: ["Flagstones", "floor", (x, y) => slabs(x, y, STONE, PX / 2, 81)],
  tiles: ["Clay tiles", "floor", (x, y) => {
    const s = PX / 4, i = Math.floor(x / s), j = Math.floor(y / s), g = Math.min(x % s, s - (x % s), y % s, s - (y % s));
    return g < 1.3 ? rgb("#4a342a") : lit((i + j) % 2 ? rgb("#a3583b") : rgb("#8a4a34"), (0.88 + 0.22 * hash(i, j, 91)) * (0.95 + 0.1 * noise(x, y, 4, T / 4, 93)));
  }],
};
function water(x, y, low, high, foam, seed) {
  const n = layers(x, y, T, [3, 6, 11], seed), ridge = 1 - Math.abs(2 * layers(x + 9 * n, y, T, [5, 9], seed + 5) - 1);
  return over(between(rgb(low), rgb(high), n), rgb(foam, 0.42), fade(0.93, 0.99, ridge));
}
function slabs(x, y, colour, size, seed) { // stones whose corners are moved a little, the same on both sides of an edge
  const [hx, hy] = [x + (noise(x, y, 16, T / 16, seed) - 0.5) * 6, y + (noise(x, y, 16, T / 16, seed + 1) - 0.5) * 6], n = T / size, j = Math.floor(hy / size), sx = hx + (j % 2 ? size / 2 : 0), i = Math.floor(sx / size), m = v => ((v % n) + n) % n;
  const fx = sx - i * size, fy = hy - j * size, g = Math.min(fx, size - fx, fy, size - fy), k = (0.84 + 0.28 * hash(m(i), m(j), seed + 2)) * (0.93 + 0.14 * layers(x, y, T, [12, 32], seed + 3));
  return g < 1.8 ? rgb("#39352f") : lit(colour, k * (g < 4.5 ? (fx < 4.5 || fy < 4.5 ? 1.12 : 0.86) : 1));
}

// ----- things that lie along a wall: a quarter square thick; a wall strip repeats along its length -----
const THICK = PX / 4;
const strips = {
  "stone-wall": ["Stone wall", "wall", 2, (x, y) => {
    const rows = 2, h = THICK / rows, j = Math.floor(y / h), w = PX / 3, sx = (x + (j ? w / 2 : 0)) % T, i = Math.floor(sx / w), g = Math.min(sx % w, w - (sx % w), y % h, h - (y % h));
    return y < 1.6 || y > THICK - 1.6 || g < 1 ? INK : lit(STONE, (0.8 + 0.34 * hash(i, j, 101)) * (0.92 + 0.16 * noise(x, y, 4, T / 4, 103)));
  }],
  "timber-wall": ["Timber wall", "wall", 2, (x, y) => {
    const post = Math.min(x % PX, PX - (x % PX));
    return y < 1.6 || y > THICK - 1.6 ? INK : post < 7 ? (post > 5.4 ? INK : lit(DARKWOOD, 0.8)) : Math.abs(y - THICK / 2) < 0.8 ? INK : lit(DARKWOOD, 0.95 + 0.25 * noise(x, y * 5, 24, 8, 111));
  }],
  "oak-door": ["Oak door", "door", 1, (x, y) => {
    let c = fill(NONE, box(x, y, 1, 5, PX - 1, THICK - 5, 2), lit(WOOD, grain(x, y, 121)));
    for (const hx of [18, PX - 18]) c = fill(c, box(x, y, hx - 4, 4, hx + 4, THICK - 4, 1), IRON, 1.4);
    return fill(c, circle(x, y, PX - 8, THICK / 2, 3.4), GOLD, 1.2);
  }],
  "iron-gate": ["Iron gate", "door", 1, (x, y) => {
    let c = fill(NONE, box(x, y, 1, THICK / 2 - 4, PX - 1, THICK / 2 + 4, 2), IRON, 1.6);
    for (let i = 0; i < 6; i++) c = fill(c, circle(x, y, 8 + i * 16, THICK / 2, 5), lit(IRON, 1.25), 1.6);
    return c;
  }],
  casement: ["Window", "window", 1, (x, y) => {
    let c = fill(NONE, box(x, y, 0, 3, PX, THICK - 3, 1), lit(DARKWOOD, 1.1));
    c = fill(c, box(x, y, 6, 8, PX - 6, THICK - 8), between(rgb("#9cc9d6"), rgb("#d8eef0"), (x + y) % 34 / 34), 1.2);
    return Math.abs(x - PX / 2) < 2 && y > 3 && y < THICK - 3 ? INK : c;
  }],
};

// ----- things that stand in a room; the light comes from the top left -----
const S = PX;
const chairBack = (x, y, cx, cy) => box(x, y, cx - 17, cy - 22, cx + 17, cy - 13, 3);
const props = {
  barrel: ["Barrel", 1, 1, (x, y) => {
    let c = shadow(NONE, circle(x, y, 52, 53, 32)); c = fill(c, circle(x, y, 48, 48, 33), lit(WOOD, 0.8));
    if (circle(x, y, 48, 48, 27) < 0) { const b = Math.floor((x - 21) / 9); c = (x - 21) % 9 < 1.3 ? INK : lit(WOOD, (0.95 + 0.25 * hash(b, 1, 201)) * grain(y, x, 203)); }
    c = fill(c, ring(circle(x, y, 48, 48, 29), 2.6), IRON, 1); return fill(c, circle(x, y, 48, 60, 4), DARKWOOD, 1.4);
  }],
  crate: ["Crate", 1, 1, (x, y) => {
    let c = shadow(NONE, box(x, y, 15, 16, 85, 86)), d = box(x, y, 12, 12, 81, 81, 2); if (d < 0) c = (y - 12) % 14 < 1.4 ? INK : lit(WOOD, (0.9 + 0.2 * hash(Math.floor((y - 12) / 14), 1, 211)) * grain(x, y, 213));
    c = fill(c, Math.max(line(x, y, 18, 18, 75, 75, 5), d), lit(WOOD, 1.12), 1.5); return fill(c, Math.max(d, -box(x, y, 21, 21, 72, 72)), lit(WOOD, 1.05 * grain(x, y, 215)));
  }],
  chest: ["Chest", 1, 1, (x, y) => {
    let c = shadow(NONE, box(x, y, 14, 28, 88, 78, 4)); c = fill(c, box(x, y, 10, 24, 84, 72, 5), lit(DARKWOOD, 1.15 * grain(x, y, 221)));
    if (Math.abs(y - 42) < 1.1 && x > 11 && x < 83) c = INK; for (const bx of [22, 72]) c = fill(c, box(x, y, bx - 5, 23, bx + 5, 73, 1), GOLD, 1.4);
    return fill(c, box(x, y, 41, 36, 53, 51, 2), GOLD, 1.6);
  }],
  table: ["Table", 2, 1, (x, y) => {
    const [hx, hy] = hand(x, y, 231); let c = shadow(NONE, box(x, y, 17, 19, 183, 89, 4)); const d = box(hx, hy, 12, 13, 178, 82, 5);
    if (d < 0) c = d > -2.4 ? INK : (hy - 13) % 23 < 1.5 ? lit(INK, 1.3) : lit(WOOD, (0.98 + 0.16 * hash(Math.floor((hy - 13) / 23), 1, 233)) * grain(x, y, 235)); return c;
  }],
  chair: ["Chair", 1, 1, (x, y) => {
    let c = shadow(NONE, box(x, y, 33, 32, 69, 72, 4)); c = fill(c, box(x, y, 30, 30, 66, 66, 5), lit(WOOD, 1.05 * grain(x, y, 241))); return fill(c, chairBack(x, y, 48, 46), lit(DARKWOOD, 1.2));
  }],
  bed: ["Bed", 1, 2, (x, y) => {
    let c = shadow(NONE, box(x, y, 14, 14, 88, 184, 4)); c = fill(c, box(x, y, 9, 8, 84, 180, 4), lit(WOOD, grain(y, x, 251))); c = fill(c, box(x, y, 14, 15, 79, 174, 5), rgb("#e6dcc4"), 1.4);
    const fold = 58 + 3 * Math.sin(x / 9); if (y > fold && box(x, y, 14, 15, 79, 174, 5) < 0) c = y < fold + 2 ? INK : lit(rgb("#7c3a3a"), 0.9 + 0.2 * noise(x, y, 15, 97, 253)); return fill(c, box(x, y, 21, 20, 72, 48, 8), rgb("#f6f0e0"), 1.6);
  }],
  bookshelf: ["Bookshelf", 2, 1, (x, y) => {
    let c = shadow(NONE, box(x, y, 10, 14, 190, 56, 2)); c = fill(c, box(x, y, 6, 8, 186, 48, 2), lit(DARKWOOD, grain(x, y, 261)));
    if (y > 15 && y < 42 && x > 13 && x < 179) { const i = Math.floor((x - 13) / 8.3), top = 16 + 7 * hash(i, 2, 263); c = (x - 13) % 8.3 < 1.2 || y < top ? INK : lit(rgb(["#8a3b32", "#355a6b", "#5f6d3a", "#b08a45", "#5a4463"][Math.floor(hash(i, 1, 263) * 5)]), 0.85 + 0.35 * hash(i, 3, 263)); } return c;
  }],
  rug: ["Rug", 2, 3, (x, y) => {
    const d = box(x, y, 14, 14, 178, 274, 3), n = 0.92 + 0.12 * noise(x, y, 3, 97, 271); let c = fill(NONE, d, lit(rgb("#7a2f2f"), n), 1.6);
    if (d < -9 && d > -15) c = lit(rgb("#d2ab62"), n); const k = Math.abs(x - 96) / 52 + Math.abs(y - 144) / 88; if (k < 1) c = k > 0.92 ? INK : lit(k > 0.6 ? rgb("#2f4a5c") : rgb("#c79a55"), n); return c;
  }],
  stairs: ["Stairs", 1, 2, (x, y) => {
    if (box(x, y, 3, 2, 93, 190) >= 0) return NONE; const step = 23.5, i = Math.floor((y - 2) / step), f = (y - 2) % step; return f < 1.8 || x < 5 || x > 91 ? INK : lit(STONE, (1.18 - 0.085 * i) * (f < 5 ? 1.12 : 1) * (0.94 + 0.12 * noise(x, y, 6, 97, 281)));
  }],
  pillar: ["Pillar", 1, 1, (x, y) => {
    let c = shadow(NONE, circle(x, y, 54, 55, 33)); c = fill(c, box(x, y, 14, 14, 82, 82, 3), lit(STONE, 0.85)); return fill(c, circle(x, y, 48, 48, 28), lit(STONE, 1.25 - 0.006 * (x + y - 40)));
  }],
  torch: ["Wall torch", 1, 1, (x, y) => {
    let c = over(NONE, rgb("#ffb545", 0.5), 1 - fade(6, 42, Math.hypot(x - 48, y - 38))); c = fill(c, line(x, y, 48, 84, 48, 48, 5), lit(DARKWOOD, 1.1)); c = fill(c, box(x, y, 38, 44, 58, 53, 2), IRON, 1.5);
    c = fill(c, Math.max(circle(x, y, 48, 36, 14), -circle(x, y, 30, 18, 15)), rgb("#f07a24"), 1.4); return fill(c, circle(x, y, 49, 38, 6.5), rgb("#ffe27a"), 0);
  }],
  lantern: ["Lantern", 1, 1, (x, y) => {
    let c = over(NONE, rgb("#ffd37a", 0.5), 1 - fade(8, 44, Math.hypot(x - 48, y - 48))); c = fill(c, circle(x, y, 48, 48, 18), IRON); c = fill(c, circle(x, y, 48, 48, 12), rgb("#ffe08a"), 1.2); for (const a of [0, 1]) if ((a ? Math.abs(x - 48) : Math.abs(y - 48)) < 1.3 && circle(x, y, 48, 48, 12) < 0) c = INK; return fill(c, ring(circle(x, y, 48, 27, 7), 2.2), IRON, 1);
  }],
  rope: ["Coil of rope", 1, 1, (x, y) => {
    const [hx, hy] = hand(x, y, 301, 2); let c = shadow(NONE, circle(x, y, 51, 52, 28)); for (const r of [26, 18, 10]) { const d = ring(circle(hx, hy, 48, 48, r), 4.6); if (d < 0) c = d > -1.3 || (Math.atan2(hy - 48, hx - 48) * r / 6 + 60) % 1 < 0.2 ? lit(INK, 1.6) : lit(rgb("#c9a56b"), 1.08 - 0.004 * (x + y - 60)); } return fill(c, line(hx, hy, 70, 66, 88, 82, 4.4), rgb("#c9a56b"), 1.4);
  }],
  bollard: ["Mooring post", 1, 1, (x, y) => {
    let c = shadow(NONE, circle(x, y, 53, 54, 21)); c = fill(c, circle(x, y, 48, 48, 21), lit(DARKWOOD, 0.95)); c = fill(c, ring(circle(x, y, 48, 48, 17), 3.6), rgb("#c9a56b"), 1.2); return fill(c, circle(x, y, 48, 48, 12), lit(WOOD, 0.85 + 0.25 * Math.sin(Math.hypot(x - 48, y - 48) * 1.6)), 1.4);
  }],
  boat: ["Rowing boat", 1, 3, (x, y) => {
    const hull = (g, v = clamp((y - 10 - g) / (268 - 2 * g))) => y < 10 + g || y > 278 - g ? 9 : Math.abs(x - 48) - (39 - g) * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.62)), 0.55); let c = shadow(NONE, hull(0), 9);
    c = fill(c, hull(0), lit(WOOD, 0.9 * grain(y, x, 311)), 2.6); if (hull(8) < 0) c = hull(8) > -2 ? INK : (x + 4) % 13 < 1.3 ? INK : lit(DARKWOOD, 1.05 * grain(y, x, 313)); for (const by of [92, 158, 220]) c = fill(c, Math.max(box(x, y, 6, by - 8, 90, by + 8), hull(4)), lit(WOOD, 1.15 * grain(x, y, 315)), 1.8); return c;
  }],
  rock: ["Rock", 1, 1, (x, y) => {
    const a = Math.atan2(y - 48, x - 48), r = 31 + 5 * Math.sin(a * 3 + 1) + 3 * Math.sin(a * 5 + 2); let c = shadow(NONE, circle(x, y, 53, 54, r)); c = fill(c, circle(x, y, 48, 48, r), lit(STONE, 1.2 - 0.006 * (x + y - 40) + 0.2 * (noise(x, y, 11, 97, 321) - 0.5)), 2.6); return Math.abs(line(x, y, 40, 30, 58, 60, 0)) < 1.1 ? INK : c;
  }],
  bush: ["Bush", 1, 1, (x, y) => {
    const a = Math.atan2(y - 48, x - 48), d = circle(x, y, 48, 48, 33 + 4 * Math.sin(a * 9)); let c = shadow(NONE, circle(x, y, 53, 54, 34)); if (d < 0) { const leaf = noise(x, y, 8, 97, 331); c = d > -2.4 ? INK : lit(between(rgb("#3f5f2c"), rgb("#86a34f"), leaf), 1.2 - 0.005 * (x + y - 40)); } return c;
  }],
  net: ["Fishing net", 1, 1, (x, y) => {
    const [hx, hy] = hand(x, y, 341, 4), d = circle(hx, hy, 48, 48, 37); if (d >= 0) return NONE; const p = (hx + hy + 200) % 11, q = (hx - hy + 200) % 11; if (d > -2.6 || p < 1.7 || q < 1.7) return rgb("#4c4335"); return p < 3 || q < 3 ? rgb("#b8a57e") : [0, 0, 0, 0.16];
  }],
};

// ----- pictures -----
function draw(w, h, paint, opaque) {
  const data = Buffer.alloc(w * h * (opaque ? 3 : 4)), n = SAMPLES * SAMPLES;
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let i = 0; i < SAMPLES; i++) for (let j = 0; j < SAMPLES; j++) { const c = paint(x + (i + 0.5) / SAMPLES, y + (j + 0.5) / SAMPLES); r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3]; }
    const q = v => Math.min(255, Math.round((a ? v / a : 0) / 4) * 4); // fewer shades: a third of the size, and no difference to see
    data[o++] = q(r); data[o++] = q(g); data[o++] = q(b); if (!opaque) data[o++] = Math.round(a / n * 255);
  }
  return data;
}
function png(w, h, data, opaque) {
  const chunk = (type, d) => { const b = Buffer.concat([Buffer.from(type), d]), c = Buffer.alloc(b.length + 8); c.writeUInt32BE(d.length, 0); b.copy(c, 4); c.writeUInt32BE(zlib.crc32(b), b.length + 4); return c; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = opaque ? 2 : 6;
  const bpp = opaque ? 3 : 4, row = w * bpp, rows = [];
  for (let y = 0; y < h; y++) { // each row with the filter that leaves the smallest numbers
    const at = (x, up) => { const i = (y - up) * row + x; return x < 0 || y - up < 0 ? 0 : data[i]; };
    const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
    const tries = [() => 0, x => at(x - bpp, 0), x => at(x, 1), x => (at(x - bpp, 0) + at(x, 1)) >> 1, x => paeth(at(x - bpp, 0), at(x, 1), at(x - bpp, 1))].map((guess, f) => { const r = Buffer.alloc(row + 1); r[0] = f; let sum = 0; for (let x = 0; x < row; x++) { r[x + 1] = at(x, 0) - guess(x); sum += r[x + 1] < 128 ? r[x + 1] : 256 - r[x + 1]; } return { r, sum }; });
    rows.push(tries.reduce((a, b) => b.sum < a.sum ? b : a).r);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.concat(rows), { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

fs.mkdirSync(out, { recursive: true });
const assets = [];
function put(id, name, kind, squares, w, h, paint, opaque) {
  const bytes = png(w, h, draw(w, h, paint, opaque), opaque);
  fs.writeFileSync(path.join(out, id + ".png"), bytes);
  assets.push({ id, name, kind, file: id + ".png", digest: "sha256:" + crypto.createHash("sha256").update(bytes).digest("hex"), mime: "image/png", bytes: bytes.length, width: w, height: h, squares });
}
for (const [id, [name, kind, paint]] of Object.entries(textures)) put(id, name, kind, [2, 2], T, T, paint, true);
for (const [id, [name, kind, long, paint]] of Object.entries(strips)) put(id, name, kind, [long, 0.25], long * PX, THICK, paint, kind === "wall");
for (const [id, [name, w, h, paint]] of Object.entries(props)) put(id, name, "prop", [w, h], w * S, h * S, paint, false);
const kit = { formatVersion: 1, id: ID, version: VERSION, name: "Harbor kit", creator: "Diabolic VTT",
  license: { id: "MIT", url: "https://github.com/D14b0l1c/diabolic-vtt/blob/main/LICENSE", attribution: "Diabolic VTT harbor kit", redistribution: "with-attribution" }, assets };
fs.writeFileSync(path.join(out, "kit.json"), JSON.stringify(kit, null, 2) + "\n");
console.log(assets.length + " pictures, " + Math.round(assets.reduce((n, a) => n + a.bytes, 0) / 1024) + " KB, in " + out);
