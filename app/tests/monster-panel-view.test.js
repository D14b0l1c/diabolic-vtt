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
    SheetRoles: { partyLevel: () => 1, heroes: () => [], present: () => [] },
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

test("a homebrew monster opens with its numbers and page, is placed by its id, and a token keeps its own when the list has another", async () => {
  const profile = hp => ({ version: 1, name: "Bog Lurker", type: "Large monstrosity", speed: "20 ft.", abilities: { str: 17, dex: 10, con: 14, int: 3, wis: 12, cha: 5 },
    attacks: [{ name: "Bite", kind: "melee", reach: 5, damageType: "piercing", fixedDamage: "2d8+3" }], statLines: [{ levels: "1-20", pb: 2, hp, ac: 13, attack: 5, attacksPerAction: 1 }] });
  const p = page(), sent = [], asked = [], served = { aa: { profile: profile(45), note: "The old page" }, bb: { profile: profile(60), note: "The new page" } };
  Object.assign(p.ctx, { connection: "screen-1", isDM: () => true, sendTold: a => sent.push(a), md: s => s, section: () => "", CreatureProfiles: require("../engine/creature-profiles.js"),
    fetch: async (url, o) => { const id = url.split("/").pop(); asked.push([id, o.headers["X-Connection"]]); return { ok: true, json: async () => served[id] }; } });
  p.ctx.catalog.homebrew = [{ name: "Bog Lurker", brew: "bb", pack: true, villain: false, token: "/letter/B-1.svg", collection: { id: "harbor-lab", author: "Harbor Lab", version: "2.0.0" } }];
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../client/creature-profile-view.js"), "utf8"), p.ctx);
  const open = async (value, creature) => { p.$("#monsters").value = value; await p.$("#monsters").onchange({ target: p.$("#monsters"), creature }); await new Promise(r => setImmediate(r)); return p.$("#mpanel").innerHTML; };
  const html = await open("brew:bb");
  for (const s of ["Bog Lurker", "By Harbor Lab · harbor-lab 2.0.0", "<td>60</td>", "The new page", "Bite"]) assert.ok(html.includes(s), s);
  assert.ok(!html.includes('id="mEnc"'), "it has no groups that enter a lair");
  assert.ok(html.includes('id="mEncBrew"'));
  p.$("#mpanel").listeners.click({ target: { id: "mPlace", dataset: {} } });
  assert.deepEqual([sent.length, sent[0].type, sent[0].brew, sent[0].hidden], [1, "add", "bb", true]);
  const press = id => p.$("#mpanel").listeners.click({ target: { id, dataset: {} } }), listeners = p.$("#mpanel").listeners;
  p.ctx.confirm = () => false; press("mEncBrew"); assert.equal(sent.length, 1, "nothing without the DM's yes");
  p.ctx.confirm = text => /3 × Bog Lurker/.test(text); listeners.change({ target: { id: "mCount", value: "3" } }); press("mEncBrew");
  assert.deepEqual({ ...sent[1] }, { type: "encounter", brew: "bb", count: 3, map: "/lair" });
  const token = { id: "t1", name: "Bog Lurker", kind: "monster", brew: "aa" }, View = p.ctx.CreatureProfileView;
  assert.ok((await open("brew:aa", View.monsterOf(token))).includes("<td>45</td>"));
  assert.ok(!p.$("#mpanel").innerHTML.includes("mEncBrew"), "one the game's collections no longer have cannot be placed again");
  assert.equal(View.tokenStats(token).hp, 45);
  assert.equal(View.monsterOf({ name: "Bog Lurker Queen" }), null, "a campaign's creature is never taken for a homebrew one");
  assert.deepEqual(asked, [["bb", "screen-1"], ["aa", "screen-1"]], "each is asked for once");
});
