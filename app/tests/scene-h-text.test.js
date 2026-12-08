const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../client/encounter-controls.js"), "utf8");
const Scaling = require("../client/scaling.js");

// an element whose textContent is its own text followed by the text of what was appended to it
function element(tag) {
  return {
    tag, dataset: {}, children: [], own: "",
    set textContent(value) { this.own = String(value); this.children = []; },
    get textContent() { return this.own + this.children.map(c => typeof c === "string" ? c : c.textContent).join(""); },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; this.own = ""; }
  };
}
const calcs = el => el.children.filter(c => c.className === "calc").map(c => [c.textContent, c.title]);

test("room scene DM prose and roll buttons use the same current encounter H", () => {
  const scene = { title: "Test room", player: "Player text H d8", dm: "Trap H d8; spill H d6; repeat H d10; fixed 1d4.", rolls: [
    { label: "Trap", dice: "H d8" }, { label: "Spill", dice: "H d6" },
    { label: "Repeat", dice: "H d10", repeat: true }
  ] };
  const box = element(), actions = [], map = { name: "Test room" };
  const state = { visits: {} };
  const render = vm.runInNewContext(source.slice(source.indexOf("function renderRoomScene(")) + "\nrenderRoomScene", {
    $: () => box, document: { createElement: element }, state, Scaling,
    roomScene: () => scene, send: action => actions.push(action)
  });
  render(map, 3);
  assert.equal(box.children[2].textContent, "Trap 2d8; spill 2d6; repeat 2d10; fixed 1d4.");
  // the note's own wording stays available as a tooltip on each worked-out value
  assert.deepEqual(calcs(box.children[2]), [["2d8", "H d8: H = half of L, rounded up = 2 at L 3"], ["2d6", "H d6: H = half of L, rounded up = 2 at L 3"], ["2d10", "H d10: H = half of L, rounded up = 2 at L 3"]]);
  let buttons = box.children.filter(e => e.tag === "button");
  assert.deepEqual(buttons.map(e => e.textContent), ["Trap · 2d8", "Spill · 2d6"]);
  buttons[0].onclick();
  assert.equal(actions[0].expr, "2d8");
  assert.equal(actions[0].secret, true);
  state.visits[map.name] = { count: 2 };
  render(map, 6);
  assert.equal(box.children[2].textContent, "Trap 3d8; spill 3d6; repeat 3d10; fixed 1d4.");
  buttons = box.children.filter(e => e.tag === "button");
  assert.deepEqual(buttons.map(e => e.textContent), ["Trap · 3d8", "Spill · 3d6", "Repeat · 3d10"]);
  assert.equal(scene.dm, "Trap H d8; spill H d6; repeat H d10; fixed 1d4.");
});

test("player room scene line is rendered unchanged, without DM prose or rolls", () => {
  const scene = { title: "Test room", player: "Player text H d8", dm: "Secret H d10" };
  const box = element();
  const start = source.indexOf("function renderEncounterControls(");
  const end = source.indexOf('$("#encounterQuick").addEventListener', start);
  const render = vm.runInNewContext("let encounterSeen=0;\n" + source.slice(start, end) + "\nrenderEncounterControls", {
    $: () => box, state: { encounterRolls: [] }, isDM: () => false,
    roomScene: () => scene, document: { createElement: tag => ({ tag }) }
  });
  render();
  assert.equal(box.hidden, false);
  assert.deepEqual(box.children.map(e => e.textContent), ["Test room", "Player text H d8"]);
});

test("DM sees the literal player line first, above DM notes, only when present", () => {
  const player = '<img src=x onerror=alert(1)> Player text H d8 & more';
  const scene = { title: "Test room", player, dm: "Secret H d10" };
  const box = element(), map = { name: "Test room" };
  const render = vm.runInNewContext(source.slice(source.indexOf("function renderRoomScene(")) + "\nrenderRoomScene", {
    $: () => box, document: { createElement: tag => Object.defineProperty(element(tag), "innerHTML", {
      set(value) { throw Error("Unexpected HTML injection: " + value); }
    }) }, state: { visits: {} }, roomScene: () => scene, Scaling
  });
  render(map, 3);
  assert.deepEqual(box.children.slice(0, 3).map(e => e.textContent), [
    "Test room: this room at a glance", "Players see: " + player, "Secret 2d10"
  ]);
  assert.equal(box.children[1].tag, "p");
  delete scene.player;
  render(map, 5);
  assert.equal(box.children[1].textContent, "Secret 3d10");
  assert.ok(!box.children.some(e => e.textContent?.startsWith("Players see:")));
});
