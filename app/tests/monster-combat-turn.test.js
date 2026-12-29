// Run from repository root: node --test app/tests/monster-combat-turn.test.js
// The DM's Monster combat panel starts its attacker list on the monster whose turn it is, keeps the DM's own pick until the
// turn moves on, and keeps the list's pick when it is no monster's turn. Loads the real monster-combat.js with a small page.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8").replace(/\r/g, "");
const slice = (text, from, to) => { const i = text.indexOf(from), j = to ? text.indexOf(to, i) : text.length; assert.ok(i >= 0 && j > i, "marker: " + from); return text.slice(i, j); };

// A select keeps its value only when one of its options has it, like the page's; the first option is chosen otherwise.
class Select {
  constructor() { this.options = []; this.dataset = {}; this._value = ""; }
  replaceChildren(...opts) { this.options = opts; this._value = opts.length ? opts[0].value : ""; }
  get value() { return this._value; }
  set value(v) { if (this.options.some(o => o.value === v)) this._value = v; }
}
class Box {
  constructor() { this.value = ""; this.textContent = ""; this.disabled = false; this.dataset = {}; }
  replaceChildren() {} append() {} contains() { return false; }
}

function page() {
  const els = { "#mcAttacker": new Select(), "#mcHero": new Select() };
  const $ = sel => els[sel] || (els[sel] = new Box());
  $("#mcACMode").value = "sheet";
  const room = "/maps/crypt.png";
  const state = {
    tokens: [
      { id: "g1", name: "Ghoul 1", kind: "monster", map: room, hp: 22 },
      { id: "g2", name: "Ghoul 2", kind: "monster", map: room, hp: 22 },
      { id: "g3", name: "Ghoul 3", kind: "monster", map: room, hp: 22 },
      { id: "h1", name: "Brann", kind: "player", map: room, hp: 27, sheetId: "s1" },
      { id: "x1", name: "Ghoul 9", kind: "monster", map: "/maps/other.png", hp: 22 },
    ],
    sheets: [{ id: "s1", name: "Brann", room, ac: 16 }],
    init: {},
    monsterCombatRolls: [],
  };
  const ctx = {
    $, state, catalog: { monsters: [] }, profCache: {}, Option: function (label, value) { this.label = label; this.value = value; },
    document: { activeElement: null, createElement: () => new Box() },
    Scaling: { key: s => String(s).toLowerCase(), sign: n => (n >= 0 ? "+" : "") + n },
    SheetRoles: { heroes: sheets => sheets || [], present: sheets => sheets || [] },
    isDM: () => true, viewMap: () => room, monsterStats: () => null,
    encounterSend() {}, encounterBonus() {}, confirm: () => true,
  };
  vm.createContext(ctx);
  vm.runInContext(slice(read("client/encounter-controls.js"), "function encounterOptions(", "function encounterBonus("), ctx);
  vm.runInContext(read("client/monster-combat.js"), ctx);
  const render = () => vm.runInContext("renderMonsterCombat()", ctx);
  const fight = (turn, round = 1, extra = {}) => {
    state.init[room] = { round, turn, order: [{ tokenId: "h1", name: "Brann" }, { tokenId: "g1", name: "Ghoul 1" }, { tokenId: "g2", name: "Ghoul 2" }, { tokenId: "g3", name: "Ghoul 3" }], ...extra };
  };
  const pick = id => { els["#mcAttacker"].value = id; els["#mcAttacker"].onchange(); };
  return { els, state, room, render, fight, pick, attacker: () => els["#mcAttacker"].value };
}

test("monster combat: the attacker starts on the monster whose turn it is", () => {
  const p = page();
  p.fight(2); // Ghoul 2 is up
  p.render();
  assert.equal(p.attacker(), "g2");
  p.fight(3); // the turn moves on to Ghoul 3
  p.render();
  assert.equal(p.attacker(), "g3");
  p.fight(1, 2); // round 2, Ghoul 1
  p.render();
  assert.equal(p.attacker(), "g1");
});

test("monster combat: the DM's own pick stands until the turn changes", () => {
  const p = page();
  p.fight(2);
  p.render();
  assert.equal(p.attacker(), "g2");
  p.pick("g3"); // the DM chooses another attacker on Ghoul 2's turn
  assert.equal(p.attacker(), "g3");
  p.render(); p.render(); // other updates in the same turn do not undo it
  assert.equal(p.attacker(), "g3");
  p.fight(3); // Ghoul 3's turn: already picked
  p.render();
  assert.equal(p.attacker(), "g3");
  p.pick("g1");
  p.fight(2, 2); // the next round, Ghoul 2 again: the same turn number in a new round is a new turn
  p.render();
  assert.equal(p.attacker(), "g2");
});

test("monster combat: no monster's turn keeps the list's pick as before", () => {
  const p = page();
  p.render(); // no fight: the first monster of the room, as before
  assert.equal(p.attacker(), "g1");
  p.pick("g3");
  p.fight(0); // the hero's turn: nothing is moved
  p.render();
  assert.equal(p.attacker(), "g3");
  p.fight(2, 1, { waiting: true }); // rolls awaited: nobody is up
  p.render();
  assert.equal(p.attacker(), "g3");
  // a monster of another room, or one at 0 HP, is not chosen
  p.state.init[p.room] = { round: 1, turn: 0, order: [{ tokenId: "x1", name: "Ghoul 9" }] };
  p.render();
  assert.equal(p.attacker(), "g3");
  p.state.tokens.find(t => t.id === "g2").hp = 0;
  p.fight(2);
  p.render();
  assert.equal(p.attacker(), "g3");
  assert.deepEqual(p.els["#mcAttacker"].options.map(o => o.value), ["g1", "g3"]);
});
