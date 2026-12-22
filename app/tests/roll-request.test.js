// Run from repository root: node --test app/tests/roll-request.test.js
// "Ask a hero to roll": the modifier the DM's box fills in, and what the player gets: the pop-up, the request box with its Roll
// button, and the answer in the chat. Client code runs in a small stand-in for the page; the answer is a running server's.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const HeroCues = require("../client/hero-cues.js");
const { HALL, fixture } = require("./darkness-kit");
const code = fs.readFileSync(path.join(__dirname, "../client/encounter-controls.js"), "utf8");

function element(tag) {
  return { tag, children: [], dataset: {}, className: "", hidden: false, value: "", textContent: "", innerHTML: "", append(...x) { this.children.push(...x); }, replaceChildren(...x) { this.children = x; }, after() {}, setAttribute() {}, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null };
}
function page(dm) {
  const ids = new Map(), sent = [], toasts = [], alerts = [];
  const $ = q => { if (!ids.has(q)) ids.set(q, element("div")); return ids.get(q); };
  const ctx = { $, document: { createElement: element }, Option: function (label, value) { return { label, value }; }, HeroCues, isDM: () => dm, catalog: { maps: [], monsters: [] }, viewMap: () => "/m", state: { sheets: [], encounterRolls: [], tokens: [] },
    toast: (text, cls) => toasts.push([text, cls]), alert: t => alerts.push(t), send: async a => { sent.push(a); return { ok: true }; }, fetch: async () => ({ ok: false }), SheetRoles: { heroes: l => l.filter(s => !s.role) },
    ABILS: [["str", "Strength"], ["dex", "Dexterity"], ["wis", "Wisdom"]], SKILLS: [["Stealth", "dex"], ["Perception", "wis"]], confirm: () => true, console, structuredClone, setTimeout };
  vm.createContext(ctx);
  vm.runInContext(code + ";globalThis.render = renderEncounterControls; globalThis.askLabel = encounterAskLabel; globalThis.bonus = encounterBonus;", ctx);
  return { ctx, $, sent, toasts, alerts };
}
const texts = e => [e.textContent, e.innerHTML, ...e.children.flatMap(c => (typeof c === "string" ? [c] : texts(c)))].filter(Boolean);

test("the player's box names the hero, the roll and the dice; one pop-up for each new request; Roll answers that request", async () => {
  const p = page(false), box = p.$("#encounterRequests"), ask = (id, label, adv) => ({ id, sheetId: "h", label, expr: "1d20+5", adv, status: "pending" });
  p.ctx.state.sheets = [{ id: "h", name: "Ash" }];
  p.ctx.render(); assert.equal(box.hidden, true); assert.deepEqual(p.toasts, []);
  p.ctx.state.encounterRolls = [ask("a", "Dexterity (Stealth) check", "adv")]; p.ctx.render(); p.ctx.render();
  assert.equal(box.hidden, false);
  assert.deepEqual(texts(box), ["<b>The DM asks you to roll</b>", "Ash: Dexterity (Stealth) check (advantage)", "Roll: 1d20+5", "Roll"]);
  assert.deepEqual(p.toasts, [["The DM asks you to roll: Dexterity (Stealth) check", "good"]], "drawn twice, told once");
  // one answered while another comes in: still one request, but a new one
  p.ctx.state.encounterRolls = [ask("b", "Wisdom saving throw", null)]; p.ctx.render();
  assert.equal(p.toasts.length, 2); assert.equal(p.toasts[1][0], "The DM asks you to roll: Wisdom saving throw");
  const button = box.children[0].children.find(c => c.tag === "button"); button.onclick(); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(p.sent.map(a => [a.type, a.id]), [["encounterRespond", "b"]]);
  // a refusal is told in the pop-up, never in a dialog that stops the page
  p.ctx.send = async () => ({ ok: false }); button.onclick(); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual([p.toasts.at(-1)[1], p.alerts], ["bad", []]);
  p.ctx.state.encounterRolls = []; p.ctx.render(); assert.equal(box.hidden, true);
});

test("the DM's box fills in the hero's own number and follows it, but never writes over one the DM typed", () => {
  const p = page(true), v = id => p.$("#" + id), hero = { id: "h", name: "Ash", room: "/m", abil: { dex: 14 }, level: 1, build: {}, rolls: { init: 3, saves: { dex: 5 }, checks: { dex: 3 }, skills: { Stealth: 6 } } };
  p.ctx.state.sheets = [hero]; v("encounterHero").value = "h"; v("encounterKind").value = "check"; v("encounterAbility").value = "dex"; v("encounterSkill").value = "Stealth";
  p.ctx.bonus(); assert.equal(v("encounterBonus").value, "6"); assert.equal(p.ctx.askLabel(), "Dexterity (Stealth) check");
  p.ctx.state.sheets = [{ ...hero, rolls: { ...hero.rolls, skills: { Stealth: 7 } } }]; p.ctx.bonus(true); assert.equal(v("encounterBonus").value, "7");
  v("encounterBonus").value = "2"; p.ctx.state.sheets = [hero]; p.ctx.bonus(true); assert.equal(v("encounterBonus").value, "2");
  v("encounterKind").value = "save"; v("encounterSkill").value = ""; p.ctx.bonus(); assert.equal(v("encounterBonus").value, "5"); assert.equal(p.ctx.askLabel(), "Dexterity saving throw");
});

test("a running server: only that hero's player is asked; the answer goes to the chat and the DM learns pass or fail; a reload still asks", async t => {
  const f = await fixture(t, { configuration: null }), { one, two, table } = await f.players();
  await f.dm({ type: "encounterRequest", map: HALL, sheetId: "hero-00a", dc: 12, bonus: 4, adv: "", kind: "check", ability: "dex", label: "Dexterity (Stealth) check" });
  await f.sync(one, two, table, f.watcher);
  const [ask] = one.state().encounterRolls; assert.deepEqual([ask.label, ask.expr], ["Dexterity (Stealth) check", "1d20+4"]);
  assert.deepEqual([two.state().encounterRolls, table.state().encounterRolls], [[], []]);
  const again = await f.screen("player", "Player One", "hero-00a"); assert.equal(again.state().encounterRolls[0].id, ask.id);
  assert.equal((await f.action({ type: "encounterRespond", id: ask.id }, "Player Two", "player"))[0], 400);
  assert.equal((await f.action({ type: "encounterRespond", id: ask.id }, "Player One", "player"))[0], 204);
  await f.sync(one, two, f.watcher);
  assert.deepEqual(one.state().encounterRolls, []);
  const done = f.watcher.state().encounterRolls.find(r => r.id === ask.id); assert.equal(done.success, done.result.total >= 12);
  assert.ok(one.messages.some(m => m.type === "chat" && m.entry.label === "Hero A: Dexterity (Stealth) check"));
  assert.equal((await f.action({ type: "encounterRespond", id: ask.id }, "Player One", "player"))[0], 400, "once only");
});

test("the request also stays on the banner above the map, with its own Roll button, until it is rolled or hidden", () => {
  const player = fs.readFileSync(path.join(__dirname, "../client/player.js"), "utf8"), from = player.indexOf("const cueGone = new Set()"), to = player.indexOf("const renderSheetsBase");
  assert.ok(from > 0 && to > from);
  const box = element("div"), sent = [], toasts = []; let click; box.addEventListener = (type, f) => { click = f; };
  const ctx = { $: () => box, isDM: () => false, playing: () => ({ id: "h" }), screenName: () => "", me: { name: "Player One" }, HeroCues, state: { sheets: [{ id: "h", name: "<Ash>", owner: "Player One", hp: 5 }], init: {}, tokens: [], encounterRolls: [{ id: "a", sheetId: "h", label: "Wisdom saving throw" }] },
    viewMap: () => "/m", catalog: { maps: [] }, toast: t => toasts.push(t), esc: s => String(s).replace(/</g, "&lt;").replace(/>/g, "&gt;"), encounterSend: a => sent.push(a) };
  vm.createContext(ctx); vm.runInContext(player.slice(from, to) + ";globalThis.draw = renderTurnCues;", ctx);
  ctx.draw(); assert.equal(box.hidden, false);
  assert.match(box.innerHTML, /The DM asks &lt;Ash&gt; to roll: Wisdom saving throw<\/span><button data-request="a">Roll<\/button>/);
  assert.deepEqual(toasts, [], "the pop-up is the request box's");
  const press = dataset => click({ target: { closest: () => ({ dataset }) } });
  press({ request: "a" }); assert.equal(JSON.stringify(sent), '[{"type":"encounterRespond","id":"a"}]');
  press({ x: "roll:a" }); assert.equal(box.hidden, true, "hidden on the banner; the box under My hero is still there");
  ctx.state.encounterRolls = []; ctx.draw(); assert.equal(box.hidden, true);
});
