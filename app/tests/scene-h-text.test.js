const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../client/encounter-controls.js"), "utf8");

function element() {
  return {
    dataset: {}, children: [],
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; }
  };
}

test("room scene DM prose and roll buttons use the same current encounter H", () => {
  const scene = { title: "Test room", player: "Player text H d8", dm: "Trap H d8; spill H d6; repeat H d10; fixed 1d4.", rolls: [
    { label: "Trap", dice: "H d8" }, { label: "Spill", dice: "H d6" },
    { label: "Repeat", dice: "H d10", repeat: true }
  ] };
  const box = element(), actions = [], map = { name: "Test room" };
  const state = { visits: {} };
  const render = vm.runInNewContext(source.slice(source.indexOf("function renderRoomScene(")) + "\nrenderRoomScene", {
    $: () => box, document: { createElement: tag => ({ tag }) }, state,
    roomScene: () => scene, send: action => actions.push(action)
  });
  render(map, 3);
  assert.equal(box.children[2].textContent, "Trap H d8 (2d8); spill H d6 (2d6); repeat H d10 (2d10); fixed 1d4.");
  let buttons = box.children.filter(e => e.tag === "button");
  assert.deepEqual(buttons.map(e => e.textContent), ["Trap · 2d8", "Spill · 2d6"]);
  buttons[0].onclick();
  assert.equal(actions[0].expr, "2d8");
  assert.equal(actions[0].secret, true);
  state.visits[map.name] = { count: 2 };
  render(map, 6);
  assert.equal(box.children[2].textContent, "Trap H d8 (3d8); spill H d6 (3d6); repeat H d10 (3d10); fixed 1d4.");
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
    $: () => box, document: { createElement: tag => ({
      tag, set innerHTML(value) { throw Error("Unexpected HTML injection: " + value); }
    }) }, state: { visits: {} }, roomScene: () => scene
  });
  render(map, 3);
  assert.deepEqual(box.children.slice(0, 3).map(e => e.textContent), [
    "Test room: this room at a glance", "Players see: " + player, "Secret H d10 (2d10)"
  ]);
  assert.equal(box.children[1].tag, "p");
  delete scene.player;
  render(map, 5);
  assert.equal(box.children[1].textContent, "Secret H d10 (3d10)");
  assert.ok(!box.children.some(e => e.textContent?.startsWith("Players see:")));
});
