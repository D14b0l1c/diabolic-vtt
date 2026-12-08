"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../client/monsters.js"), "utf8");
function page() {
  const elements = {};
  const $ = id => elements[id] || (elements[id] = {
    hidden: true, value: "", listeners: {},
    addEventListener(type, fn) { this.listeners[type] = fn; }
  });
  const m = { name: "Witch", note: "/note" };
  const p = { $, map: "/lair", m };
  p.ctx = vm.createContext({
    $, catalog: { monsters: [m], maps: [] }, state: { sheets: [] },
    viewMap: () => p.map, fetch: async () => ({ text: async () => "" }),
    SheetRoles: { partyLevel: () => 1, heroes: () => [] },
    Scaling: { build: () => ({ H: 1, T: 1 }), sign: n => String(n) },
    esc: String
  });
  vm.runInContext(source, p.ctx);
  p.pick = async () => {
    $("#monsters").value = m.name;
    await $("#monsters").onchange({ target: $("#monsters") });
  };
  p.monster = () => vm.runInContext("monster", p.ctx);
  return p;
}

test("dismissal hides, clears and remembers the room; picking again opens and forgets", async () => {
  const p = page();
  await p.pick();
  assert.equal(p.$("#mpanel").hidden, false);
  p.ctx.dismissMonsterPanel();
  assert.equal(p.$("#mpanel").hidden, true);
  assert.equal(p.$("#monsters").value, "");
  assert.equal(p.monster(), null);
  assert.equal(p.ctx.monsterPanelClosedIn(p.map), true);
  await p.pick();
  assert.equal(p.$("#mpanel").hidden, false);
  assert.equal(p.$("#monsters").value, p.m.name);
  assert.equal(p.monster(), p.m);
  assert.equal(p.ctx.monsterPanelClosedIn(p.map), false);
  p.$("#mpanel").listeners.click({ target: { id: "mClose", dataset: {} } });
  assert.equal(p.$("#mpanel").hidden, true);
  assert.equal(p.$("#monsters").value, "");
  assert.equal(p.monster(), null);
  assert.equal(p.ctx.monsterPanelClosedIn(p.map), true);
});

test("dismissing a hidden monster card does not remember a different room", async () => {
  const p = page();
  p.ctx.dismissMonsterPanel();
  assert.equal(p.ctx.monsterPanelClosedIn(p.map), false);
  await p.pick();
  p.ctx.dismissMonsterPanel();
  p.map = "/other";
  p.ctx.dismissMonsterPanel();
  assert.equal(p.ctx.monsterPanelClosedIn("/other"), false);
  assert.equal(p.ctx.monsterPanelClosedIn("/lair"), true);
});
