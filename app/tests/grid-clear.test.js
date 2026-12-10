const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const server = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
const client = fs.readFileSync(path.join(__dirname, "../client/app.js"), "utf8");

function fixture() {
  const map = "/lair", other = "/other";
  const state = { grid: { [map]: 24, [other]: 18 }, sheets: [] };
  const catalog = { maps: [{ url: map, cols: 41 }, { url: other, cols: 23 }] };
  const img = { getAttribute: () => map };
  const field = { value: 24 };
  const $ = selector => selector === "#map" ? img : field;
  const start = server.indexOf("function act(a)"), end = server.indexOf("// ---------- http ----------", start);
  const num = server.match(/^const num = .*$/m)[0];
  let updates = 0;
  const act = vm.runInNewContext(num + "\n" + server.slice(start, end) + "\nact", {
    state, clean: String, validMap: url => catalog.maps.some(m => m.url === url),
    save() {}, broadcastState() { updates++; }
  });
  const render = vm.runInNewContext(client.slice(client.indexOf("function renderMap("), client.indexOf("function fit()")) +
    client.slice(client.indexOf("function cols()"), client.indexOf("const W =")) + "\nrenderMap", {
    $, state, catalog, viewMap: () => map, renderTokens() {}
  });
  const handler = client.match(/^.*\$\("#gridCols"\)\.onchange = .*$/m)[0];
  vm.runInNewContext(handler, { $, viewMap: () => map, send: a => { act({ ...a, role: "dm", who: "DM" }); render(false); } });
  return { state, map, other, field, act, updates: () => updates };
}

test("clearing Squares across restores the note width in the field", () => {
  const f = fixture();
  for (const value of ["", "0", "not a number"]) {
    f.state.grid[f.map] = 24;
    f.field.onchange({ target: { value } });
    assert.equal(Object.hasOwn(f.state.grid, f.map), false);
    assert.equal(f.field.value, 41);
    assert.equal(f.state.grid[f.other], 18);
  }
  assert.equal(f.updates(), 3);
});

test("server clears null, nonnumeric and zero overrides without affecting other maps", () => {
  const f = fixture();
  for (const cols of [null, undefined, "", 0, "0", "invalid", NaN, Infinity]) {
    f.state.grid[f.map] = 24;
    f.act({ type: "grid", role: "dm", who: "DM", url: f.map, cols });
    assert.equal(Object.hasOwn(f.state.grid, f.map), false);
    assert.equal(f.state.grid[f.other], 18);
  }
});

test("valid grid values and existing numeric bounds remain unchanged; only DM may change valid maps", () => {
  const f = fixture();
  for (const [value, expected] of [["5", 5], ["120", 120], ["37", 37], ["19.6", 20], ["2", 5], ["150", 120]]) {
    f.field.onchange({ target: { value } });
    assert.equal(f.state.grid[f.map], expected);
    assert.equal(f.field.value, expected);
  }
  assert.throws(() => f.act({ type: "grid", role: "player", who: "Hero", url: f.map, cols: 0 }), /Only the DM can do that/); // a player is refused
  assert.equal(f.state.grid[f.map], 120);
  f.act({ type: "grid", role: "dm", who: "DM", url: "/unknown", cols: 20 });
  assert.equal(Object.hasOwn(f.state.grid, "/unknown"), false);
});
