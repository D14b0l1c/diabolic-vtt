// Run from repository root: node --test app/tests/active-effects-client.test.js
// The active effects on the page (client/active-effects.js) and the Armor Class modes of the DM's monster attack
// (client/monster-combat.js). The page files run in a context with stand-in page pieces. No browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Effects = require("../engine/effects.js");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html");

// A stand-in element: its children, its handlers, and the fields of the Effects fold by their data-fx name.
function element() {
  const fields = {};
  const field = name => fields[name] || (fields[name] = { value: "", textContent: "", checked: false });
  return { className: "", innerHTML: "", textContent: "", title: "", hidden: false, children: [], handlers: {}, fields,
    appendChild(c) { this.children.push(c); }, addEventListener(t, fn) { this.handlers[t] = fn; },
    querySelector(q) { const m = /^\[data-fx="([a-z]+)"\]$/.exec(q); return m ? field(m[1]) : null; } };
}
function page(state, { dm = false } = {}) {
  const sent = [], toasts = [];
  const ctx = vm.createContext({ state, isDM: () => dm, phone: () => false, confirm: () => true, renderTokCard() {},
    toast: t => toasts.push(t), alertLog: t => toasts.push(t),
    sendTold: a => { sent.push(a); return Promise.resolve({ ok: true, status: 200, json: async () => ({ message: "done: " + a.type }) }); },
    document: { createElement: () => element() } });
  vm.runInContext(read("active-effects.js"), ctx);
  return { AE: vm.runInContext("ActiveEffects", ctx), sent, toasts };
}
const tick = () => new Promise(r => setImmediate(r));
const tokens = [{ id: "t-a", name: "Hero A", map: "/hall", sheetId: "hero-a" }, { id: "t-g", name: "Ghoul", map: "/hall" }, { id: "t-x", name: "Far", map: "/other" }];
const dmEffects = { active: [
  { instanceId: "fx-1", id: "bless", name: "Bless", tokenId: "t-a", map: "/hall", target: "Hero A", source: "the DM", duration: "10 rounds", roundsLeft: 7,
    does: ["+1 to attack rolls"], operations: [{ kind: "add", stat: "attack", value: 1 }], stack: "cumulative", group: "bless", removeOn: [] },
  { instanceId: "fx-2", id: "hex", name: "Hexed", tokenId: "t-a", map: "/hall", target: "Hero A", source: "Ghoul", duration: "until taken off", roundsLeft: null,
    does: ["-1 to ability checks"], operations: [], stack: "unique", group: "hex", removeOn: ["long-rest"], secret: true }],
  numbers: {}, ended: [{ instanceId: "fx-0", tokenId: "t-a", name: "Shield", reason: "1 round is up" }, { instanceId: "fx-9", tokenId: "t-g", name: "Mark", reason: "the DM took it off" }] };

test("the page loads active-effects.js before the Combat tab, has the room list and the three AC modes", () => {
  const at = s => html.indexOf(`<script src="${s}"></script>`);
  assert.ok(at("app.js") > 0 && at("app.js") < at("active-effects.js") && at("active-effects.js") < at("combat-tab.js") && at("active-effects.js") < at("player.js"));
  assert.match(html, /<section id="combatEffects" hidden><\/section>/);
  assert.match(html, /<select id="mcACMode"><option value="sheet">Sheet AC \+ active effects<\/option><option value="base">Override base AC \(effects added\)<\/option><option value="final">Override final AC \(used as typed\)<\/option><\/select>/);
  assert.match(read("app.js"), /ActiveEffects\.badge\(el, t\)/);
  assert.match(read("app.js"), /ActiveEffects\.decorate\(card, t\)/);
  assert.match(read("player.js"), /ActiveEffects\.heroPanel\(s, comps\)/);
});

test("every preset is an effect the server runs: supported operations only, a name, a stacking rule", () => {
  const { AE } = page({});
  assert.ok(AE.PRESETS.length >= 3 && AE.PRESETS.length <= 8, "a small list");
  for (const p of AE.PRESETS) {
    const { hint, ...d } = p, n = Effects.normalizeDefinition(JSON.parse(JSON.stringify(d)));
    assert.ok(n.name && hint, p.id);
    // limited uses: bonus dice only; otherwise the passive operations the server runs
    for (const o of n.operations) assert.ok(n.resource ? o.kind === "bonus-die" : o.kind === "roll-mode" || (o.kind === "add" && ["attack", "saves", "abilityChecks", "initiative", "ac", "speed"].includes(o.stat)), p.id + " " + o.kind);
    assert.ok(["permanent", "rounds"].includes(n.duration.kind) || (n.duration.kind === "turn" && n.duration.of === "target"), p.id); // never the DM's turn
  }
});

test("a player's marks are the names the server sent for that token; the DM's show every effect, a secret one marked", () => {
  const player = page({ tokens, effects: { onTokens: { "t-g": ["Marked", "Slowed", "Cursed"] } } }).AE;
  assert.deepEqual([...player.namesOn(tokens[1])], ["Marked", "Slowed", "Cursed"]);
  assert.deepEqual([...player.namesOn(tokens[0])], []);
  const el = element(); player.badge(el, tokens[1]);
  assert.deepEqual([el.children[0].className, el.children[0].textContent, el.children[0].title], ["fxmark", "Marked · Slowed +1", "Effects: Marked, Slowed, Cursed"]);
  const none = element(); player.badge(none, tokens[0]); assert.equal(none.children.length, 0);
  const dmPage = page({ tokens, effects: dmEffects }, { dm: true }).AE;
  assert.deepEqual([...dmPage.namesOn(tokens[0])], ["Bless", "🔒 Hexed"]);
});

test("the hero panel shows the owner's effects whole; nothing without effects, nothing on the DM's screen", () => {
  const state = { tokens, effects: { active: [{ instanceId: "fx-1", name: "Bless", tokenId: "t-a", target: "Hero A", source: "Hero B", duration: "10 rounds", roundsLeft: 1, does: ["+1 to attack rolls", "+1 to saving throws"] }] } };
  const out = page(state).AE.heroPanel({ id: "hero-a", name: "Hero A" }, []);
  assert.match(out, /<h3>Effects on my hero<\/h3>/);
  for (const s of ["Bless", "+1 to attack rolls; +1 to saving throws", "10 rounds · 1 round left · from Hero B"]) assert.ok(out.includes(s), s);
  assert.equal(page({ tokens, effects: {} }).AE.heroPanel({ id: "hero-a", name: "Hero A" }, []), "");
  assert.equal(page(state, { dm: true }).AE.heroPanel({ id: "hero-a", name: "Hero A" }, []), "");
  // names are written as text
  const sly = page({ tokens, effects: { active: [{ ...state.effects.active[0], name: "<img src=x>" }] } }).AE.heroPanel({ id: "hero-a", name: "Hero A" }, []);
  assert.ok(!sly.includes("<img") && sly.includes("&lt;img src=x&gt;"));
});

test("the DM's Effects fold: the list with inspect, and put on, take off, secret and events sent as the server's actions", async () => {
  const { AE, sent, toasts } = page({ tokens, effects: dmEffects }, { dm: true });
  const card = element(); AE.decorate(card, tokens[0]);
  const box = card.children[0], fold = box.innerHTML;
  for (const s of ["Effects: Bless, Hexed", "10 rounds · 7 rounds left · from the DM", ">secret<", "Make public", "Make secret", "Shield: 1 round is up", "Put on Hero A", "<option value=\"t-g\">Ghoul</option>"]) assert.ok(fold.includes(s), s);
  assert.ok(!fold.includes("Mark: the DM took it off"), "the ended effects of this token only");
  assert.ok(!fold.includes("<option value=\"t-x\">"), "a source is a token in the same room");
  const click = (fx, id) => box.handlers.click({ target: { dataset: { fx }, closest: () => (id ? { dataset: { fxId: id } } : null) } });
  click("remove", "fx-1"); click("secret", "fx-2"); click("secret", "fx-1");
  box.querySelector(`[data-fx="event"]`).value = "long-rest"; click("fire");
  // a preset fills the box; Put on sends it, from the chosen source, in secret
  box.handlers.change({ target: { dataset: { fx: "preset" }, value: "shield-of-faith" } });
  assert.match(box.fields.json.value, /"Shield of Faith"/);
  box.handlers.change({ target: { dataset: { fx: "source" }, value: "t-g" } });
  box.handlers.change({ target: { dataset: { fx: "hush" }, checked: true } });
  click("apply");
  await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [
    { type: "effectRemove", instanceId: "fx-1" }, { type: "effectSecret", instanceId: "fx-2", secret: false }, { type: "effectSecret", instanceId: "fx-1", secret: true },
    { type: "effectEvent", tokenId: "t-a", event: "long-rest" },
    { type: "effectApply", tokenId: "t-a", effect: { id: "shield-of-faith", name: "Shield of Faith", stack: "unique", operations: [{ kind: "add", stat: "ac", value: 2 }] }, sourceId: "t-g", secret: true }]);
  await tick();
  assert.ok(toasts.includes("done: effectApply"), "the server's answer is said");
  // custom JSON that is not an object is refused on the page, and nothing is sent
  box.fields.json.value = "{not json"; click("apply");
  box.fields.json.value = "[1]"; click("apply");
  assert.equal(sent.length, 5);
  assert.ok(toasts.includes("The effect is not valid JSON."));
  // a player's card gets no fold
  const theirs = page({ tokens, effects: dmEffects }).AE, other = element(); theirs.decorate(other, tokens[0]);
  assert.equal(other.children.length, 0);
});

test("the Combat tab lists the room's effects for the DM only", () => {
  const box = element();
  page({ tokens, effects: dmEffects }, { dm: true }).AE.renderRoom(box, "/hall");
  assert.equal(box.hidden, false);
  assert.match(box.innerHTML, /<b>Bless<\/b> on Hero A <small>7 rounds left<\/small>/);
  assert.match(box.innerHTML, /<b>Hexed<\/b> on Hero A <small class="fx-secret">secret<\/small> <small>until taken off<\/small>/);
  page({ tokens, effects: dmEffects }, { dm: true }).AE.renderRoom(box, "/other");
  assert.equal(box.hidden, true);
  page({ tokens, effects: dmEffects }).AE.renderRoom(box, "/hall");
  assert.deepEqual([box.hidden, box.innerHTML], [true, ""]);
});

test("the monster attack sends the AC mode: the sheet's with no AC, a typed base or final AC with it; the history says why", () => {
  const mc = read("monster-combat.js"), from = mc.indexOf("function mcAttackerLabel("), to = mc.indexOf("function mcHeroAC()");
  const { mcACRequest, mcResultLine, MC_AC_HINTS } = vm.runInNewContext(mc.slice(from, to) + "\nfunction mcHeroAC(){}\n" +
    mc.slice(mc.indexOf("function mcACRequest("), mc.indexOf("let mcAbilityKey")) + "\n({ mcACRequest, mcResultLine, MC_AC_HINTS })");
  assert.deepEqual({ ...mcACRequest("sheet", "17") }, { acMode: "sheet" });
  assert.deepEqual({ ...mcACRequest("base", "12") }, { acMode: "base", ac: 12 });
  assert.deepEqual({ ...mcACRequest("final", "18") }, { acMode: "final", ac: 18 });
  assert.deepEqual(Object.keys(MC_AC_HINTS), ["sheet", "base", "final"]);
  assert.equal(mcResultLine({ monster: "Ghoul", hero: "Hero B", attack: { total: 15 }, ac: 16, acReason: "AC 14 from the sheet → 16: effect Shield of Faith", hit: false, status: "miss" }),
    "Ghoul → Hero B: 15 vs AC 16 (AC 14 from the sheet → 16: effect Shield of Faith) · Miss");
});

test("concentration on the DM's token card: start, who is told, end, the saves asked for, and an effect held by a casting", async () => {
  const effects = { ...dmEffects, active: [{ ...dmEffects.active[0], concentration: "c-1" }],
    concentration: [{ id: "c-1", tokenId: "t-g", map: "/hall", target: "Ghoul", name: "Darkness", visibility: "secret", holds: 1, saves: [{ id: "s-1", dc: 12, damage: 24 }] }] };
  const { AE, sent } = page({ tokens, effects }, { dm: true });
  // a token that concentrates: what on, the save, the controls
  const card = element(); AE.decorate(card, tokens[1]);
  const box = card.children[0], fold = box.innerHTML;
  for (const s of ["Concentrating on Darkness", "holds 1 effect", "Constitution save DC 12", "(24 damage)", '<option value="secret" selected>', "End concentration"]) assert.ok(fold.includes(s), s);
  const click = (fx, row) => box.handlers.click({ target: { dataset: { fx }, closest: q => q === "[data-fx-save]" ? row : null } });
  const row = { dataset: { fxSave: "s-1" }, querySelector: () => ({ value: "3" }) };
  click("croll", row); click("cpass", row); click("cfail", row); click("cend");
  box.handlers.change({ target: { dataset: { fx: "cvis" }, value: "named" } });
  // a token that does not: a start, and an effect held by the source's casting
  const other = element(); AE.decorate(other, tokens[0]);
  const ob = other.children[0];
  assert.ok(ob.innerHTML.includes("Start concentration"));
  assert.ok(ob.innerHTML.includes("Not held by concentration"));
  ob.querySelector('[data-fx="spell"]').value = "Bless"; ob.handlers.click({ target: { dataset: { fx: "cstart" }, closest: () => null } });
  ob.handlers.change({ target: { dataset: { fx: "source" }, value: "t-g" } });
  assert.match(ob.fields.held.innerHTML, /<option value="c-1">The source&#39;s casting of Darkness<\/option>/);
  ob.handlers.change({ target: { dataset: { fx: "held" }, value: "c-1" } });
  ob.handlers.change({ target: { dataset: { fx: "preset" }, value: "shield-of-faith" } });
  ob.handlers.click({ target: { dataset: { fx: "apply" }, closest: () => null } });
  await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [
    { type: "concentrationSave", tokenId: "t-g", saveId: "s-1", bonus: 3 }, { type: "concentrationSave", tokenId: "t-g", saveId: "s-1", passed: true },
    { type: "concentrationSave", tokenId: "t-g", saveId: "s-1", passed: false }, { type: "concentrationEnd", tokenId: "t-g" },
    { type: "concentrationShow", tokenId: "t-g", visibility: "named" }, { type: "concentrationStart", tokenId: "t-a", name: "Bless" },
    { type: "effectApply", tokenId: "t-a", effect: { id: "shield-of-faith", name: "Shield of Faith", stack: "unique", operations: [{ kind: "add", stat: "ac", value: 2 }] }, sourceId: "t-g", concentration: "c-1" }]);
  // inspect says what holds an effect; the Combat tab lists the room's concentration
  box.handlers.click({ target: { dataset: { fx: "inspect" }, closest: () => ({ dataset: { fxId: "fx-1" } }) } });
  const again = element(); AE.decorate(again, tokens[0]);
  assert.ok(again.children[0].innerHTML.includes("Ghoul&#39;s concentration on Darkness"));
  const room = element(); AE.renderRoom(room, "/hall");
  assert.match(room.innerHTML, /Ghoul concentrates on <b>Darkness<\/b> <small class="fx-secret">secret<\/small> <small>1 save to answer<\/small>/);
});

test("the hero panel says what the player's own hero concentrates on, even with no effect on it", () => {
  const state = { tokens, effects: { concentration: [{ tokenId: "t-a", target: "Hero A", name: "Bless", saves: 1 }] } };
  const out = page(state).AE.heroPanel({ id: "hero-a", name: "Hero A" }, []);
  assert.match(out, /<h3>Concentration<\/h3>/);
  assert.ok(out.includes("<b>Concentrating on Bless</b> <small>a Constitution save is asked for</small>"));
});

test("limited uses: the uses left on the DM's card and the hero panel, and Use sends effectUse with an id of its own", async () => {
  const uses = (remaining, max) => ({ remaining, max, recovery: "long-rest", words: `${remaining} of ${max} uses left, back on a long rest` });
  const charged = { instanceId: "fx-3", id: "staff", name: "Staff", tokenId: "t-a", map: "/hall", target: "Hero A", source: "the DM", duration: "until taken off", roundsLeft: null,
    does: ["each use: the spell light"], operations: [{ kind: "grant", category: "spell", id: "light" }], stack: "cumulative", group: "staff", removeOn: [], uses: uses(2, 3) };
  const spent = { ...charged, instanceId: "fx-4", name: "Empty", uses: uses(0, 3) };
  const { AE, sent } = page({ tokens, effects: { ...dmEffects, active: [charged, spent] } }, { dm: true });
  const card = element(); AE.decorate(card, tokens[0]);
  const box = card.children[0];
  assert.ok(box.innerHTML.includes('<small class="fx-uses">2 of 3 uses left, back on a long rest</small>'));
  assert.equal((box.innerHTML.match(/data-fx="use"/g) || []).length, 1, "Use only while a use is left");
  const click = (fx, id) => box.handlers.click({ target: { dataset: { fx }, closest: () => ({ dataset: { fxId: id } }) } });
  click("use", "fx-3"); click("use", "fx-3"); click("use", "fx-4");
  await tick();
  assert.equal(sent.length, 2, "none for an effect with no use left");
  assert.deepEqual(sent.map(a => [a.type, a.instanceId]), [["effectUse", "fx-3"], ["effectUse", "fx-3"]]);
  assert.ok(sent.every(a => /^use-[A-Za-z0-9-]+$/.test(a.useId)) && sent[0].useId !== sent[1].useId, "each tap is a use of its own");
  click("inspect", "fx-3");
  const again = element(); AE.decorate(again, tokens[0]);
  assert.ok(again.children[0].innerHTML.includes("<dt>Uses</dt><dd>2 of 3 uses left, back on a long rest</dd>"));
  // the player's hero panel: the uses and a Use button, answered by heroClick (off until the server answers)
  const player = page({ tokens, effects: { active: [charged, spent] } });
  const out = player.AE.heroPanel({ id: "hero-a", name: "Hero A" }, []);
  assert.ok(out.includes("2 of 3 uses left, back on a long rest") && out.includes('data-fx-use="fx-3"') && !out.includes('data-fx-use="fx-4"'));
  const button = { disabled: false, getAttribute: () => "fx-3" }, ev = { target: { closest: q => q === "[data-fx-use]" ? button : null } };
  player.AE.heroClick(ev);
  assert.equal(button.disabled, true);
  player.AE.heroClick(ev);
  assert.equal(player.sent.length, 1, "a second tap while the first is on its way sends nothing");
  assert.deepEqual([player.sent[0].type, player.sent[0].instanceId], ["effectUse", "fx-3"]);
  await tick(); await tick();
  assert.equal(button.disabled, false);
  // a bonus die goes on the newest roll of its creature: the button says so and sends rollId "latest"
  const die = { ...charged, instanceId: "fx-5", name: "Bardic Inspiration", uses: { ...uses(1, 1), die: "d6" } };
  const bard = page({ tokens, effects: { active: [die] } });
  assert.ok(bard.AE.heroPanel({ id: "hero-a", name: "Hero A" }, []).includes("Add Bardic Inspiration (d6) to my last roll"));
  bard.AE.heroClick({ target: { closest: () => ({ disabled: false, getAttribute: () => "fx-5" }) } });
  assert.deepEqual([bard.sent[0].type, bard.sent[0].instanceId, bard.sent[0].rollId], ["effectUse", "fx-5", "latest"]);
  assert.equal("rollId" in player.sent[0], false, "a use that is no die is spent on its own");
  const dmDie = page({ tokens, effects: { ...dmEffects, active: [die] } }, { dm: true }), dmCard = element(); dmDie.AE.decorate(dmCard, tokens[0]);
  assert.ok(dmCard.children[0].innerHTML.includes(">Add d6 to the last roll</button>"));
  // the DM's screen answers no hero-panel button
  const dmPage = page({ tokens, effects: { active: [charged] } }, { dm: true });
  dmPage.AE.heroClick({ target: { closest: () => ({ disabled: false, getAttribute: () => "fx-3" }) } });
  assert.equal(dmPage.sent.length, 0);
});

test("the effects of the game's homebrew are in the DM's list, are sent as they are, and go when the game stops using them", async () => {
  const { AE, sent } = page({ tokens }, { dm: true });
  AE.setHomebrew([{ id: "hb-a:effect:legs", name: "Sea <Legs>", operations: [{ kind: "add", stat: "saves", value: 1 }], hint: "Steady." }]);
  const card = element(); AE.decorate(card, tokens[1]);
  const box = card.children[0];
  assert.ok(box.innerHTML.includes('<optgroup label="Homebrew"><option value="hb-a:effect:legs">Sea &lt;Legs&gt;</option></optgroup>'));
  box.handlers.change({ target: { dataset: { fx: "preset" }, value: "hb-a:effect:legs" } });
  assert.equal(box.fields.hint.textContent, "Steady.");
  box.handlers.click({ target: { dataset: { fx: "apply" }, closest: () => null } }); await tick();
  assert.deepEqual([sent[0].type, sent[0].tokenId, sent[0].effect.id, "hint" in sent[0].effect], ["effectApply", "t-g", "hb-a:effect:legs", false]);
  AE.setHomebrew([]);
  const after = element(); AE.decorate(after, tokens[1]); assert.ok(!after.children[0].innerHTML.includes("Homebrew"));
});
