const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../client/initiative.js"), "utf8");
const css = fs.readFileSync(path.join(__dirname, "../client/style.css"), "utf8");

function fixture(dm) {
  const scrolls = [], active = { getBoundingClientRect: () => ({ left: 900, right: 1040 }) };
  const list = { scrollLeft: 0, querySelector: selector => {
    assert.equal(selector, ".ini.now"); return active;
  }, getBoundingClientRect: () => ({ left: 10, right: 370 }), scrollTo: options => scrolls.push(options.left) };
  const input = { matches: selector => selector === "input[data-id]" };
  const document = { activeElement: { matches: () => false } };
  const bar = { innerHTML: "", contains: el => el === input, querySelector: selector => {
    assert.equal(selector, ".init-list"); return list;
  } };
  const order = Array.from({ length: 8 }, (_, i) => ({ id: "i" + i, name: "Hero " + i, value: 20 - i }));
  const state = { init: { room: { round: 2, turn: 7, order } }, tokens: [] };
  const render = vm.runInNewContext(source.slice(0, source.indexOf('$("#initBar").addEventListener')) + "\nrenderInit", {
    $: () => bar, state, viewMap: () => "room", document, isDM: () => dm, esc: String
  });
  return { render, bar, list, active, scrolls, state, document, input };
}

test("initiative round and DM controls are outside the independently scrolling list", () => {
  const { render, bar, scrolls } = fixture(true);
  render();
  const [head, entries] = bar.innerHTML.split('</div><div class="init-list"');
  assert.match(head, /Round 2/);
  for (const action of ["initPrev", "initNext", "initEnd"]) {
    assert.ok(head.includes('data-a="' + action + '"'));
    assert.ok(!entries.includes('data-a="' + action + '"'));
  }
  assert.equal((entries.match(/type="number"/g) || []).length, 8);
  assert.match(entries, /class="ini now /);
  assert.deepEqual(scrolls, [890]);
  assert.match(css, /#initBar \.init-list \{[^}]*overflow-x: auto/);
  assert.doesNotMatch(css, /#initBar \{[^}]*overflow-x: auto/);
});

test("player strip scrolls to active entry and omits DM controls", () => {
  const f = fixture(false);
  f.render();
  assert.match(f.bar.innerHTML, /Round 2/);
  assert.doesNotMatch(f.bar.innerHTML, /data-a="initNext"|type="number"/);
  assert.deepEqual(f.scrolls, [890]);
  f.state.init.room.turn = 0;
  f.active.getBoundingClientRect = () => ({ left: 20, right: 150 });
  f.render();
  assert.equal(f.scrolls.length, 1);
});

test("render preserves focused initiative input and resumes after editing", () => {
  const f = fixture(true);
  f.render();
  const before = f.bar.innerHTML;
  f.document.activeElement = f.input;
  f.state.init.room.turn = 0;
  f.render();
  assert.equal(f.bar.innerHTML, before);
  assert.equal(f.scrolls.length, 1);
  f.document.activeElement = { matches: () => false };
  f.render();
  assert.notEqual(f.bar.innerHTML, before);
  assert.equal(f.scrolls.length, 2);
});
