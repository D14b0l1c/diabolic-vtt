// Run from repository root: node --test app/tests/map-import.test.js
// A map from the file the DM has (client/map-import.js, docs/map-import.md): a picture, a page of a PDF, a Universal VTT file. What each says is
// read, the rest is asked for, and on a running server the map has its squares, walls and lights, or is not there at all. All maps here are invented.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const Maps = require("../client/map-import.js");
const Pdf = require("../client/pdf-text.js");
const Configuration = require("../engine/map-configuration.js");
const { game } = require("./auth-kit.js");

const crc = b => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; } return ~c >>> 0; }, four = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const part = (k, d) => { const all = Buffer.concat([Buffer.from(k), d]); return Buffer.concat([four(d.length), all, four(crc(all))]); };
const png = (w, h) => Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part("IHDR", Buffer.concat([four(w), four(h), Buffer.from([8, 0, 0, 0, 0])])), part("IDAT", zlib.deflateSync(Buffer.alloc(h * (w + 1), 90))), part("IEND", Buffer.alloc(0))]);
const line = (...p) => p.map(([x, y]) => ({ x, y })), file = (name, data, type = "") => Object.assign(new Blob([data], { type }), { name });
const vtt = (more = {}) => JSON.stringify({ format: 0.3, resolution: { map_origin: { x: 0, y: 0 }, map_size: { x: 20, y: 10 }, pixels_per_grid: 10 }, line_of_sight: [line([2, 2], [8, 2], [8, 8], [2, 8], [2, 2])], objects_line_of_sight: [line([12, 4], [13, 4])],
  portals: [{ position: { x: 5, y: 2 }, bounds: line([4.5, 2], [5.5, 2]), rotation: 0, closed: true, freestanding: false }, { bounds: line([8, 4], [8, 5]), closed: false }], environment: { baked_lighting: true, ambient_light: "ffffffff" }, lights: [{ position: { x: 5, y: 5 }, range: 6, intensity: 1, color: "ffeccd8b", shadows: true }], image: png(200, 100).toString("base64"), ...more });
const measure = async blob => { const b = Buffer.from(await blob.arrayBuffer()); if (b.toString("latin1", 12, 16) !== "IHDR") throw Error("no picture"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

test("a file name that says its squares is believed when it fits the picture", () => {
  for (const [name, w, h, n] of [["Old Mill 24x18.jpg", 2400, 1800, 24], ["ruin_[30 x 20]_night.png", 1500, 1000, 30], ["Cave 40\u00d740 140dpi.webp", 5600, 5600, 40], ["Cave 24x18.png", 1000, 1000, 0], ["photo 1920x1080.png", 1920, 1080, 0], ["map.png", 10, 10, 0]]) assert.equal(Maps.squaresIn(name, w, h), n, name);
});

test("a Universal VTT file: squares become fractions, closed portals doors and open ones windows, furniture can be looked over, a light is bright for half its range", () => {
  const v = Maps.universal(vtt()); assert.deepEqual([v.across, v.down, v.walls.length, v.doors, v.windows, v.notes], [20, 10, 5, [{ a: { x: 0.225, y: 0.2 }, b: { x: 0.275, y: 0.2 }, state: "closed" }], [{ a: { x: 0.4, y: 0.4 }, b: { x: 0.4, y: 0.5 } }], []]);
  assert.deepEqual(v.walls[0], { a: { x: 0.1, y: 0.2 }, b: { x: 0.4, y: 0.2 } }); assert.deepEqual(v.walls[4], { a: { x: 0.6, y: 0.4 }, b: { x: 0.65, y: 0.4 }, blocksSight: false }); assert.deepEqual(v.lights, [{ position: { x: 0.25, y: 0.5 }, brightFeet: 15, dimFeet: 30 }]);
  // an origin of its own, a wall that runs off the picture, nonsense among the lists
  const odd = Maps.universal(vtt({ resolution: { map_origin: { x: 5, y: 5 }, map_size: { x: 10, y: 10 } }, line_of_sight: [line([0, 10], [30, 10]), line([1, 1], [2, 2]), line([6, 6], [6, 6]), "x", [null, 5]], objects_line_of_sight: null, portals: [null, { bounds: [] }], lights: [{ position: { x: 99, y: 1 }, range: 3 }, { range: -1 }, 7] })); assert.deepEqual([odd.walls, odd.doors, odd.lights], [[{ a: { x: 0, y: 0.5 }, b: { x: 1, y: 0.5 } }], [], []]);
  // a cave with far more pieces than a room holds is made simpler, and is still a setup the game takes
  const cave = Array.from({ length: 12 }, (_, k) => Array.from({ length: 200 }, (_, i) => ({ x: 10 + (1 + k / 2) * Math.cos(i / 31.7), y: 5 + (0.3 + k / 3) * Math.sin(i / 31.7) }))), much = Maps.universal(vtt({ line_of_sight: cave, objects_line_of_sight: [] })); assert.ok(much.walls.length + 2 <= 500 && much.walls.length > 60, String(much.walls.length)); assert.match(much.notes[0], /simpler/);
  const maze = Array.from({ length: 900 }, (_, i) => line([i % 20, i / 100], [i % 20 + 0.5, i / 100 + 0.3])); assert.match(Maps.universal(vtt({ line_of_sight: maze })).notes[0], /The longest are taken/); assert.equal(Maps.universal(vtt({ line_of_sight: maze })).walls.length, 498);
  for (const [text, why] of [["{", /damaged/], ["{}", /no picture/], [vtt({ resolution: {} }), /how large/], [vtt({ image: "***" }), /damaged/]]) assert.throws(() => Maps.universal(text), why);
});

test("the pictures in a PDF come out as files a browser can show, the largest first", async () => {
  const image = (dict, data) => `<</Type/XObject/Subtype/Image${dict}/Length ${data.length}>>stream\n${Buffer.from(data).toString("latin1")}\nendstream`, bodies = [image("/Width 9/Height 9/Filter/DCTDecode/ColorSpace/DeviceRGB/BitsPerComponent 8", [255, 216, 255, 1]), image("/Width 2/Height 2/Filter/FlateDecode/ColorSpace/DeviceRGB/BitsPerComponent 8", zlib.deflateSync(Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))),
    image("/Width 3/Height 1/ColorSpace[/Indexed/DeviceRGB 1<0A0B0CFFFEFD>]/BitsPerComponent 1", [0b01000000]), image("/Width 4/Height 1/ColorSpace/DeviceGray/BitsPerComponent 2", [0b00011011]), image("/Width 1/Height 1/Filter/JPXDecode", [1])];
  const objects = [...bodies, `<</Type/Page/Parent 7 0 R/MediaBox[0 0 9 9]/Resources<</XObject<</A 2 0 R/B 1 0 R/C 3 0 R/D 4 0 R/E 5 0 R>>>>>>`, "<</Type/Pages/Count 1/Kids[6 0 R]>>", "<</Type/Catalog/Pages 7 0 R>>"];
  const doc = await Pdf.open(new Uint8Array(Buffer.from("%PDF-1.7\n" + objects.map((o, i) => `${i + 1} 0 obj\n${o}\nendobj\n`).join("") + "trailer\n<</Size 9/Root 8 0 R>>\n%%EOF", "latin1"))), all = doc.pictures(1); assert.deepEqual(all.map(p => [p.width, p.height]), [[9, 9], [2, 2], [4, 1], [3, 1], [1, 1]]);
  const dots = async p => { const { type, bytes } = await p.read(), b = Buffer.from(bytes); assert.equal(type, "image/png"); const n = b.readUInt32BE(33); assert.equal(b.readUInt32BE(41 + n), crc(b.subarray(37, 41 + n))); return [...zlib.inflateSync(b.subarray(41, 41 + n))]; };
  assert.deepEqual([(await all[0].read()).type, [...(await all[0].read()).bytes]], ["image/jpeg", [255, 216, 255, 1]]); assert.deepEqual(await dots(all[1]), [0, 1, 2, 3, 4, 5, 6, 0, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(await dots(all[2]), [0, 0, 0, 0, 85, 85, 85, 170, 170, 170, 255, 255, 255]); assert.deepEqual(await dots(all[3]), [0, 10, 11, 12, 255, 254, 253, 10, 11, 12]); assert.equal(await all[4].read(), null);
});

async function table(t, change = {}) {
  const s = await game(t, { mode: "trusted" }), screen = await s.screen(null, "role=dm&name=Someone"), as = { "x-connection": screen.id }, shown = [];
  const post = async (url, body) => { const r = await fetch(s.base + url, { method: "POST", headers: { ...as, "content-type": "application/json" }, body: JSON.stringify(body) }); if (!r.ok) throw Error((await r.json()).error.message); };
  const c = Maps.controller({ pdf: async () => Pdf, measure, smaller: async () => assert.fail("nothing here is too large"), render() {}, show: m => shown.push(m), grid: (url, cols) => post("/api/action", { type: "grid", url, cols }), configure: b => post("/api/map-configuration", b), remove: url => post("/api/map-manage", { type: "delete", url }),
    upload: async (blob, name) => { const r = await fetch(s.base + "/api/map-upload", { method: "POST", headers: { ...as, "x-map-name": name }, body: blob }); if (!r.ok) throw Error((await r.json()).error.message); return r.json(); }, ...change });
  const maps = async () => (await (await fetch(s.base + "/api/catalog", { headers: as })).json()).maps.filter(m => m.custom), setup = async url => (await fetch(s.base + "/api/map-configuration?map=" + encodeURIComponent(url), { headers: as })).json(); return { c, shown, maps, setup, s };
}

test("a plain picture: its width in squares is asked for, a wrong number is refused in words, skipping it adds the map all the same", async t => {
  const { c, shown, setup, maps } = await table(t), esc = s => String(s).replace(/</g, "&lt;");
  assert.equal(await c.take(file("Old <b>mill.png", png(480, 320), "image/png")), true, c.message); const page = Maps.html(c, esc); assert.match(page, /How many squares wide is it\?/); assert.match(page, /Leave it empty to skip: it counts as 30/); assert.ok(!page.includes("<b>mill")); assert.deepEqual(shown, []);
  assert.equal(await c.add({ "/name": "Mill", "/across": "900" }), false); assert.match(Maps.html(c, esc), /Write a whole number from 5 to 120/); assert.equal(await c.add({ "/name": "Mill", "/across": "24", "/ambient": "" }), true, c.message); assert.match(c.message, /"Mill" is a map/); assert.equal((await setup(shown[0].url)).configuration, null);
  await c.take(file("plain.png", png(480, 320), "image/png")); assert.equal(await c.add({}), true, c.message); assert.match(c.message, /Set Squares across/); assert.equal((await maps()).length, 2);
  await c.take(file("night 24x16.png", png(480, 320), "image/png")); assert.equal(c.draft.across, 24); assert.equal(await c.add({ "/ambient": "Dark" }), true, c.message); const dark = await setup(shown[2].url); assert.deepEqual([dark.configuration.vision.ambient, dark.enabled], ["dark", true]);
});

test("a Universal VTT file is a map with its walls, doors and lights, and players see what their heroes see; without them if the DM says so", async t => {
  const { c, shown, setup } = await table(t); assert.equal(await c.take(file("keep.dd2vtt", vtt())), true, c.message); assert.match(Maps.html(c, String), /20 squares wide, with 5 walls, 1 door, 1 window, 1 light/);
  assert.equal(await c.add({ "/name": "Keep", "/across": "20", "/setup": "Use them", "/ambient": "Dim", "/sight": "Yes" }), true, c.message); const made = await setup(shown[0].url); assert.equal(made.enabled, true); assert.deepEqual(made.configuration.grid, { squareSizePx: 10, offsetXPx: 0, offsetYPx: 0 }); assert.deepEqual([made.configuration.vision.walls.length, made.configuration.doorIds, made.configuration.vision.ambient], [5, ["door-1"], "dim"]); Configuration.validateEnvelope(made.configuration, shown[0].url);
  await c.take(file("keep.uvtt", vtt())); assert.equal(await c.add({ "/setup": "Leave them out" }), true, c.message); assert.equal((await setup(shown[1].url)).configuration, null);
});

test("no map without its walls: when the setup is refused the picture goes too; files that are something else are told what they are", async t => {
  const { c, shown, maps } = await table(t, { configure: async () => { throw Error("Too many corners."); } }); await c.take(file("keep.dd2vtt", vtt())); assert.equal(await c.add({}), false); assert.match(c.message, /was not added\. Too many corners\..*Leave them out/); assert.deepEqual([await maps(), shown], [[], []]); assert.ok(c.draft, "and nothing has to be typed again");
  for (const [f, why] of [[file("a.png", "nothing", "image/png"), /cannot be opened/], [file("a.zip", "PK\x03\x04"), /This is a ZIP/], [file("map-setups.json", '{"format":"diabolic-vtt-map-setup"}'), /room setups without a picture/], [file("x.uvtt", "{"), /damaged/], [file("x.pdf", "%PDF-1.7 nothing"), /PDF/]]) { assert.equal(await c.take(f), false, f.name); assert.match(c.message, why); assert.equal(c.draft, null); }
});
