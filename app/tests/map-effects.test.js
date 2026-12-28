// Run from repository root: node --test app/tests/map-effects.test.js
// Lighting and surface effects on the map (client/map-effects-core.js, map-effects-shaders.js, map-effects.js). No browser, so
// nothing here looks at pixels: it checks the choice kept in this browser, which lights and walls a screen may use, the
// arithmetic of the view and the blurs, and that the page offers every effect and falls back to the plain picture.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Core = require("../client/map-effects-core.js");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8").replace(/\r/g, "");
const memory = (start = {}) => { const m = new Map(Object.entries(start)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), map: m }; };
const MAP = "/content/hall.png", size = { w: 1000, h: 500 }, square = 50;

test("nothing stored, or something unreadable: the effects are off and the map is the plain picture", () => {
  for (const raw of [undefined, "", "bright", "toString", "{", "null", "7", '{"a":1}']) assert.deepEqual(Core.read(memory(raw === undefined ? {} : { [Core.KEY]: raw })), { level: "off", on: [] }, String(raw));
  assert.deepEqual(Core.read({ getItem() { throw new Error("blocked"); } }), { level: "off", on: [] });
});

test("a level or an own choice is read back after a reload; off leaves nothing behind", () => {
  const store = memory();
  Core.write(store, "full"); assert.deepEqual(Core.read(store), { level: "full", on: [...Core.LEVELS.full] });
  Core.write(store, "own", ["bloom", "fog", "lasers"]); assert.deepEqual(Core.read(store), { level: "own", on: ["fog", "bloom"] });
  Core.write(store, "own", []); assert.deepEqual(Core.read(store), { level: "own", on: [] });
  Core.write(store, "off"); assert.equal(store.map.size, 0);
  assert.ok(!Core.LEVELS.full.includes("clouds"), "clouds are for open-air maps and chosen by hand");
  assert.ok(Core.LEVELS.light.every(e => Core.EFFECTS.includes(e)));
});

const setup = { map: MAP, lightIds: ["a", "b"], vision: { ambient: "dark", lights: [{ position: { x: .1, y: .2 }, brightFeet: 20, dimFeet: 40 }, { position: { x: .9, y: .2 }, brightFeet: 5, dimFeet: 10 }],
  walls: [{ a: { x: 0, y: 0 }, b: { x: 1, y: 0 } }, { a: { x: 0, y: 1 }, b: { x: 1, y: 1 }, blocksSight: false }],
  doors: [{ a: { x: .5, y: 0 }, b: { x: .6, y: 0 }, state: "closed" }, { a: { x: .7, y: 0 }, b: { x: .8, y: 0 }, state: "open" }, { a: { x: .2, y: 0 }, b: { x: .3, y: 0 }, state: "closed", darknessOnly: true }] } };

test("lights: the DM's room setup without what was put out, in picture pixels with their reach", () => {
  assert.deepEqual(Core.lights({ map: MAP, size, square, configuration: setup }), [{ x: 100, y: 100, reach: 400 }, { x: 900, y: 100, reach: 100 }]);
  assert.deepEqual(Core.lights({ map: MAP, size, square, configuration: setup, extinguished: ["a"] }).map(l => l.x), [900]);
  assert.deepEqual(Core.lights({ map: "/content/other.png", size, square, configuration: setup }), [], "another room's setup is never used");
});

test("lights: a player's screen has only the markers it was sent and the lights heroes carry", () => {
  const markers = { map: MAP, markers: [{ x: .5, y: .5, lit: true }, { x: .6, y: .5, lit: false }] }, tokens = [{ id: "t", sheetId: "h", x: .2, y: .4 }, { id: "u", sheetId: "k", x: .3, y: .4 }];
  assert.deepEqual(Core.lights({ map: MAP, size, square, markers, tokens, carried: { h: "candle", k: "constructor" } }), [{ x: 500, y: 250, reach: 300 }, { x: 200, y: 200, reach: 100 }]);
  assert.deepEqual(Core.lights({ map: "/content/other.png", size, square, markers }), []);
});

test("only the lights that reach the view are drawn, nearest first and never more than the programs take", () => {
  const view = { x: 0, y: 0, w: 100, h: 100 }, many = Array.from({ length: 40 }, (_, i) => ({ x: i * 3, y: 50, reach: 30 })), near = Core.near(many, view);
  assert.equal(near.length, Core.MAX_LIGHTS); assert.equal(near[0].x, 51);
  assert.ok(near.every(l => l.x < 130));
  assert.match(read("map-effects-shaders.js"), new RegExp(`const int MOST=${Core.MAX_LIGHTS};`));
});

test("walls: what stops sight and shut doors throw shadows; open doors, low walls and doors of darkness do not", () => {
  assert.deepEqual(Core.walls(setup, MAP, size), [[0, 0, 1000, 0], [500, 0, 600, 0]]);
  assert.deepEqual(Core.walls(setup, "/content/other.png", size), []); assert.deepEqual(Core.walls(null, MAP, size), []);
});

test("the canvas covers the stage at any zoom and is never larger than allowed", () => {
  assert.deepEqual(Core.shown({ x: -100, y: 50, z: 2 }, { w: 800, h: 600 }), { x: 50, y: -25, w: 400, h: 300 });
  assert.deepEqual(Core.buffer({ w: 1000, h: 500 }, 2, 1e9, 1), { w: 2000, h: 1000 });
  const b = Core.buffer({ w: 3000, h: 2000 }, 3, 2200000, 1); assert.ok(b.w * b.h <= 2210000);
  assert.deepEqual(Core.buffer({ w: 1000, h: 500 }, 1, 1e9, .5), { w: 500, h: 250 });
});

test("motion blur follows a slide, is held back, and is none for a zoom or a jump", () => {
  const at = (x, y, w = 1000) => ({ x, y, w, h: 500 });
  assert.deepEqual(Core.velocity(null, at(0, 0)), [0, 0]); assert.deepEqual(Core.velocity(at(0, 0), at(0, 0)), [0, 0]);
  assert.deepEqual(Core.velocity(at(0, 0), at(10, 0)), [-.01, 0]);
  assert.ok(Math.abs(Math.hypot(...Core.velocity(at(0, 0), at(200, 100))) - .03) < 1e-9);
  assert.deepEqual(Core.velocity(at(0, 0), at(900, 0)), [0, 0]); assert.deepEqual(Core.velocity(at(0, 0), at(10, 0, 900)), [0, 0]);
});

test("the eye looks at whose turn it is, then the picked or own token, else the middle of the view", () => {
  const tokens = [{ id: "a", x: .1, y: .2 }, { id: "b", x: .5, y: .5 }], view = { x: 100, y: 0, w: 200, h: 100 };
  assert.deepEqual(Core.focus(tokens, ["b", "a"], size, view), [500, 250]); assert.deepEqual(Core.focus(tokens, [undefined, "gone", "a"], size, view), [100, 100]);
  assert.deepEqual(Core.focus(tokens, [null, null], size, view), [200, 50]);
});

test("a slow device is given fewer pixels step by step and at last a still picture; a fast one keeps them all", () => {
  const fast = Core.pace(); for (let i = 0; i < 100; i++) assert.equal(fast.frame(17), false); assert.equal(fast.scale, 1);
  const slow = Core.pace(); for (let i = 0; i < 100; i++) slow.frame(200); assert.equal(slow.scale, .4); assert.equal(slow.still, true);
  const once = Core.pace(); for (let i = 0; i < 36; i++) once.frame(i % 12 ? 17 : 900); assert.equal(once.scale, 1, "one long frame is not a slow device");
});

test("the page offers every effect once, off by default, and loads the scripts after app.js in order", () => {
  const html = read("index.html"), offered = [...html.matchAll(/data-effect="([a-z]+)"/g)].map(m => m[1]);
  assert.deepEqual([...offered].sort(), [...Core.EFFECTS].sort());
  assert.match(html, /<select id="setEffects"><option value="off">/);
  const order = ["app.js", "map-effects-core.js", "map-effects-shaders.js", "map-effects.js"].map(f => html.indexOf(`<script src="${f}">`));
  assert.ok(order.every((at, i) => at > 0 && (!i || at > order[i - 1])), String(order));
  assert.match(read("style.css"), /#board\.map-editing #mapEffects[^{]*\{ display: none; \}/, "the wall editor shows the exact picture");
});

test("every value the drawing hands to a program exists in a program", () => {
  const ctx = vm.createContext({}); vm.runInContext(read("map-effects-shaders.js") + ";this.all = MapEffectsShaders", ctx);
  const all = Object.values(ctx.all).join("\n"), used = read("map-effects.js");
  for (const [, on] of used.matchAll(/([a-z]+): on\("/g)) assert.match(all, new RegExp(`uniform [^;]*\\b${on}\\b`), on);
  for (const name of ["SURFACE", "HOLLOWS", "LIT", "GLOW", "FOG", "SCREEN", "BLADE"]) assert.match(ctx.all[name], /^#version 300 es/, name);
});
