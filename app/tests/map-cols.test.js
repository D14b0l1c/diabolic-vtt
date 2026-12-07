const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");

// Exercise the actual catalog map construction with synthetic notes and images.
function columns(note) {
  const start = source.indexOf('const maps = listImages("Lairs/images")');
  const end = source.indexOf("const monsters = [];", start);
  assert.ok(start >= 0 && end > start);
  const maps = vm.runInNewContext(source.slice(start, end) + "\nmaps", {
    listImages: () => [{ file: "Test room map.jpg", url: "/map" }],
    read: () => note, mapDimensions: () => ({ width: 432, height: 338 }),
    path, CONTENT: "/test", enc: rel => "/content/" + rel
  });
  return maps[0].cols;
}

test("catalog reads explicit Size line in both lair note styles", () => {
  assert.equal(columns("D20 result 13; original map 42 x 31.\n\nSize: 42 x 31 squares\n"), 42);
  assert.equal(columns("A 19 x 15 map.\n\nSize: 19 x 15 squares\n"), 19);
  assert.equal(columns("Original map 18 × 21.\r\nSize: 18 × 21 squares\r\n"), 18);
});

test("explicit Size line takes precedence over legacy map wording", () => {
  assert.equal(columns("An old 30 x 30 map.\nSize: 16 x 13 squares\n"), 16);
});

test("catalog retains legacy map parsing and unknown-size fallback", () => {
  assert.equal(columns("A 14 x 15 map."), 14);
  assert.equal(columns("A 20 × 12 map."), 20);
  assert.equal(columns("No dimensions stated."), null);
});
