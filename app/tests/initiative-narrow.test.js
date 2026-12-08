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
  const offsets = new Map(), stageOffsets = new Map(), attributes = new Set();
  const style = values => ({ setProperty: (key, value) => values.set(key, value), removeProperty: key => values.delete(key) });
  const root = { style: style(offsets), setAttribute: key => attributes.add(key), removeAttribute: key => attributes.delete(key) };
  const stage = { style: style(stageOffsets), clientTop: 0, getBoundingClientRect: () => ({ top: 48 }) };
  const document = { activeElement: { matches: () => false }, documentElement: root };
  const resizeHandlers = {}, observed = [];
  const bar = { innerHTML: "", getBoundingClientRect: () => ({ bottom: 175 }), contains: el => el === input, querySelector: selector => {
    assert.equal(selector, ".init-list"); return list;
  } };
  const order = Array.from({ length: 8 }, (_, i) => ({ id: "i" + i, name: "Hero " + i, value: 20 - i }));
  const state = { init: { room: { round: 2, turn: 7, order } }, tokens: [] };
  const render = vm.runInNewContext(source.slice(0, source.indexOf('$("#initBar").addEventListener')) + "\nrenderInit", {
    $: selector => selector === "#stage" ? stage : bar, state, viewMap: () => "room", document, isDM: () => dm, esc: String,
    HeroCues: require("../client/hero-cues.js"), me: { name: "Player" }, playing: () => null,
    window: { addEventListener: (type, fn) => { resizeHandlers[type] = fn; } },
    ResizeObserver: function(fn) { resizeHandlers.observer = fn; this.observe = el => observed.push(el); }
  });
  return { render, bar, list, active, scrolls, state, document, input, offsets, stageOffsets, attributes, stage, resizeHandlers, observed };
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

test("initiative overlays use measured strip bottom and restore their default positions when hidden", () => {
  const f = fixture(true);
  f.render();
  assert.equal(f.attributes.has("data-init-visible"), true);
  assert.equal(f.offsets.get("--init-overlay-top"), "183px");
  assert.equal(f.stageOffsets.get("--init-room-top"), "135px");
  assert.deepEqual(f.observed, [f.bar, f.stage]);

  // A different viewport / wrapped strip changes both offsets, even during inline editing.
  f.document.activeElement = f.input;
  f.bar.getBoundingClientRect = () => ({ bottom: 147.5 });
  f.stage.getBoundingClientRect = () => ({ top: 42 });
  f.stage.clientTop = 1;
  f.resizeHandlers.observer();
  assert.equal(f.offsets.get("--init-overlay-top"), "156px");
  assert.equal(f.stageOffsets.get("--init-room-top"), "113px");

  f.bar.getBoundingClientRect = () => ({ bottom: 200 });
  f.resizeHandlers.resize();
  assert.equal(f.offsets.get("--init-overlay-top"), "208px");
  assert.equal(f.stageOffsets.get("--init-room-top"), "165px");

  delete f.state.init.room;
  f.render();
  assert.equal(f.bar.hidden, true);
  assert.equal(f.attributes.has("data-init-visible"), false);
  assert.equal(f.offsets.has("--init-overlay-top"), false);
  assert.equal(f.stageOffsets.has("--init-room-top"), false);
  // Extract complete 900px media blocks, including nested rule braces.
  const phoneBlocks = [...css.matchAll(/@media\s*\(max-width:\s*900px\)\s*\{/g)].map(match => {
    const start = match.index + match[0].length;
    let depth = 1, end = start;
    while (end < css.length && depth) {
      if (css[end] === "{") depth++;
      if (css[end] === "}") depth--;
      end++;
    }
    assert.equal(depth, 0);
    return { start: match.index, end, body: css.slice(start, end - 1) };
  });
  const phoneCss = phoneBlocks.map(block => block.body).join("\n");
  assert.match(phoneCss, /html\[data-init-visible\] #roomJump\s*\{[^}]*top: var\(--init-room-top\)/);
  assert.match(phoneCss, /html\[data-init-visible\] #sceneShow\s*\{[^}]*top: var\(--init-overlay-top\)/);
  // Every combat-specific overlay selector must be inside a phone block.
  for (const match of css.matchAll(/html\[data-init-visible\]\s+#(?:roomJump|sceneShow|menuShow)\b/g)) {
    assert.ok(phoneBlocks.some(block => match.index >= block.start && match.index < block.end));
  }
  assert.doesNotMatch(css, /html\[data-init-visible\]\s+#menuShow\b/);
});
