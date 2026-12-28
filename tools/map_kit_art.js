// What every art kit of the map builder is drawn with: noise, colours, shapes with a pen line, and PNG files. Nothing is taken from
// anywhere else. Used by draw_map_kit.js and draw_expedition_kit.js. A change here must leave released kits as they are, byte for byte.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const crypto = require("node:crypto");

const PX = 96, SAMPLES = 3, THICK = PX / 4, T = PX * 2; // pixels to a square; samples across a pixel; a wall's thickness; a texture's side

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

// textures: { id: [name, kind, paint] }, two squares each way. strips: { id: [name, kind, squares long, paint] }, along a wall. props:
// { id: [name, squares wide, squares high, paint] }. paint(x, y) gives the colour of one point.
function writeKit({ id: ID, version: VERSION, name: NAME, textures, strips, props }) {
  const out = path.resolve(process.argv[2] || path.join(__dirname, "..", "app", "client", "map-kits", ID, VERSION));
  fs.mkdirSync(out, { recursive: true });
  const assets = [];
  function put(id, name, kind, squares, w, h, paint, opaque) {
    const bytes = png(w, h, draw(w, h, paint, opaque), opaque);
    fs.writeFileSync(path.join(out, id + ".png"), bytes);
    assets.push({ id, name, kind, file: id + ".png", digest: "sha256:" + crypto.createHash("sha256").update(bytes).digest("hex"), mime: "image/png", bytes: bytes.length, width: w, height: h, squares });
  }
  for (const [id, [name, kind, paint]] of Object.entries(textures)) put(id, name, kind, [2, 2], T, T, paint, true);
  for (const [id, [name, kind, long, paint]] of Object.entries(strips)) put(id, name, kind, [long, 0.25], long * PX, THICK, paint, kind === "wall");
  for (const [id, [name, w, h, paint]] of Object.entries(props)) put(id, name, "prop", [w, h], w * PX, h * PX, paint, false);
  const kit = { formatVersion: 1, id: ID, version: VERSION, name: NAME, creator: "Diabolic VTT",
    license: { id: "MIT", url: "https://github.com/D14b0l1c/diabolic-vtt/blob/main/LICENSE", attribution: "Diabolic VTT " + NAME.toLowerCase(), redistribution: "with-attribution" }, assets };
  fs.writeFileSync(path.join(out, "kit.json"), JSON.stringify(kit, null, 2) + "\n");
  console.log(assets.length + " pictures, " + Math.round(assets.reduce((n, a) => n + a.bytes, 0) / 1024) + " KB, in " + out);
}

module.exports = { PX, THICK, T, clamp, mix, smooth, fade, hash, noise, layers, rgb, lit, between, over, INK, NONE, circle, box, line, ring, fill, shadow, hand, grain, WOOD, DARKWOOD, IRON, STONE, GOLD, writeKit };
