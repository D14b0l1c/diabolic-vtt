const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const source = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
const headerSource = source.slice(source.indexOf("function imageDimensions("), source.indexOf("let catCache"));
const parse = vm.runInNewContext(headerSource + "\nimageDimensions", { Buffer });

function check(b, width, height) {
  const d = parse(b);
  assert.equal(d?.width, width);
  assert.equal(d?.height, height);
}
function webp(type, payload) {
  const b = Buffer.alloc(20 + payload.length + (payload.length & 1));
  b.write("RIFF", 0); b.writeUInt32LE(b.length - 8, 4);
  b.write("WEBP", 8); b.write(type, 12); b.writeUInt32LE(payload.length, 16);
  payload.copy(b, 20);
  return b;
}
test("PNG IHDR dimensions are read from signature regardless of extension", () => {
  const b = Buffer.from("89504e470d0a1a0a0000000d49484452000001b000000152", "hex");
  check(b, 432, 338);
  assert.equal(parse(b.subarray(0, 20)), null);
});
test("WebP VP8X, VP8 and VP8L headers yield image dimensions", () => {
  const x = Buffer.alloc(10); x[0] = 0x20; // ICC profile flag
  x.writeUIntLE(1790, 4, 3); x.writeUIntLE(1022, 7, 3);
  check(webp("VP8X", x), 1791, 1023);
  const v = Buffer.from([0, 0, 0, 0x9d, 1, 0x2a, 0, 0, 0, 0]);
  v.writeUInt16LE(432, 6); v.writeUInt16LE(338, 8);
  check(webp("VP8 ", v), 432, 338);
  const l = Buffer.alloc(5); l[0] = 0x2f;
  l.writeUInt32LE((835 - 1) | ((892 - 1) << 14), 1);
  check(webp("VP8L", l), 835, 892);
  assert.equal(parse(webp("VP8X", x).subarray(0, 24)), null);
});
test("JPEG SOF dimensions follow metadata segments, including progressive SOF", () => {
  for (const marker of [0xc0, 0xc2]) {
    const b = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, marker, 0, 11, 8, 3, 124, 3, 67, 1, 1, 0x11, 0]);
    check(b, 835, 892);
    assert.equal(parse(b.subarray(0, 14)), null);
  }
  assert.equal(parse(Buffer.from("not an image")), null);
});
test("map dimensions are cached per file including square fallback", () => {
  const b = Buffer.from("89504e470d0a1a0a0000000d49484452000001b000000152", "hex");
  let opens = 0;
  const fake = {
    openSync(file) { opens++; if (file === "missing") throw Error("missing"); return 1; },
    fstatSync() { return { size: b.length }; },
    readSync(fd, dest) { return b.copy(dest); },
    closeSync() {}
  };
  const dimensions = vm.runInNewContext(headerSource + "\nmapDimensions", { Buffer, fs: fake });
  assert.equal(dimensions("map.jpg").width, 432);
  assert.equal(dimensions("map.jpg").height, 338);
  assert.equal(dimensions("missing").width, 1);
  assert.equal(dimensions("missing").height, 1);
  assert.equal(opens, 2);
});

for (const [name, width, height, cols] of [["square", 512, 512, 16], ["wide", 432, 338, 19], ["tall", 835, 892, 14]]) {
  test("arrival tokens match square pixel grid on " + name + " maps", () => {
    const map = { name: "Test room", url: "/map", width, height, cols };
    const state = { tokens: [], grid: {} };
    const arr = { x: [0.5, 0.4], y: [0.2, 0.6] };
    const start = source.indexOf("function putSheetToken("), end = source.indexOf("let saveTimer", start);
    const put = vm.runInNewContext(source.slice(start, end) + "\nputSheetToken", {
      state, crypto, heroUrl: () => "/token", catalog: () => ({ maps: [map] }),
      roomScenes: () => ({ [map.name]: { arrival: arr } })
    });
    for (let i = 0; i < 4; i++) put({ id: "hero-" + i, name: "Hero" }, map.url);
    const rows = cols * height / width, cell = width / cols, first = Math.floor(rows * arr.y[0]);
    const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + " != " + b);
    for (let i = 0; i < 4; i++) {
      const t = state.tokens[i];
      near(t.x * width, (Math.floor(cols * arr.x[i % 2]) + 0.5) * cell);
      near(t.y * height, (first + Math.floor(i / 2) + 0.5) * cell);
    }
    near((state.tokens[2].y - state.tokens[0].y) * height, cell);
    assert.equal(new Set(state.tokens.map(t => t.x + "," + t.y)).size, 4);
  });
}


for (const [name, width, height, cols, expected] of [
  ["tall", 835, 892, 14, [13, 12, 11, 10]],
  ["square", 512, 512, 14, [13, 12, 11, 10, 9]]
]) {
  test("arrival avoids partial bottom rows on " + name + " maps", () => {
    const map = { name: "Test room", url: "/map", width, height, cols };
    const state = { tokens: [], grid: {} };
    const arr = { x: [0.5], y: [0.95, 0.7] };
    const start = source.indexOf("function putSheetToken("), end = source.indexOf("let saveTimer", start);
    const put = vm.runInNewContext(source.slice(start, end) + "\nputSheetToken", {
      state, crypto, heroUrl: () => "/token", catalog: () => ({ maps: [map] }),
      roomScenes: () => ({ [map.name]: { arrival: arr } })
    });
    const rows = cols * height / width;
    const verify = (range, expectedRows) => {
      arr.y = range;
      state.tokens.length = 0;
      for (let i = 0; i < expectedRows.length; i++) {
        put({ id: "hero-" + i, name: "Hero" }, map.url);
        const t = state.tokens[i], row = expectedRows[i];
        assert.ok(Math.abs(t.y * rows - (row + 0.5)) < 1e-9);
        assert.ok(t.y - 0.5 / rows >= -1e-9);
        assert.ok(t.y + 0.5 / rows <= 1 + 1e-9);
      }
    };
    verify([0.95, 0.7], expected);
    // Clamp the other end as well when the arrival direction is reversed.
    verify([0.7, 1], name === "tall" ? [10, 11, 12, 13, 10] : [9, 10, 11, 12, 13, 9]);
    verify([1, 1], [13]);
    verify([0, 0], [0]);
  });
}
