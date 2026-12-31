// Run from repository root: node --test app/tests/dm-fight-screens.test.js
// What the DM's screen shows of scaling and rests: the scaling dialog waits for the connection and can be tried again, the monster panel has the
// numbers its scaled creatures fight with, and the answer to "Everyone rests" is shown.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const client = name => fs.readFileSync(path.join(__dirname, "..", "client", name), "utf8");
const until = async (what, check) => { for (let i = 0; i < 400; i++) { if (check()) return; await new Promise(r => setTimeout(r, 10)); } assert.fail(what); };

// The panel with a page of just enough: the dialog's body, and a server that answers what a test says.
function panel(answer) {
  const element = () => ({ listeners: {}, dataset: {}, innerHTML: "", open: false, className: "", setAttribute() {}, addEventListener(k, f) { this.listeners[k] = f; }, querySelector: () => null, querySelectorAll: () => [], showModal() { this.open = true; }, close() { this.open = false; } });
  const body = element(), dialog = Object.assign(element(), { querySelector: () => body }), asked = [];
  const ctx = vm.createContext({ console, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 5)), connection: "", me: { name: "Test DM", role: "dm" }, isDM: () => true, viewMap: () => "/hall",
    document: { createElement: () => dialog, body: { appendChild() {} }, addEventListener() {} },
    MonsterScaling: require("../engine/monster-scaling.js"), EncounterSpawn: require("../engine/encounter-spawn.js"), ScalingForm: require("../client/scaling-form.js"), CreatureProfiles: require("../engine/creature-profiles.js"),
    fetch: async (url, o) => { asked.push(o.headers["X-Connection"]); return answer(asked.length); } });
  vm.runInContext(client("scaling-panel.js"), ctx);
  return { ctx, body, asked, press: d => dialog.listeners.click({ target: { closest: s => s === "button" ? { dataset: d, closest: () => null } : null } }) };
}
const VIEW = { ok: true, json: async () => ({ schemaVersion: 1, authoring: false, campaign: null, game: null, maps: {}, monsters: [], rooms: [{ url: "/hall", name: "00 Start", level: 3, heroes: 4 }], level: 3, heroes: 4 }) };

test("opened before the DM's connection is there, the scaling dialog waits for it and then opens", async () => {
  const p = panel(() => VIEW); p.ctx.ScalingPanel.show("encounter");
  await new Promise(r => setTimeout(r, 60)); assert.equal(p.asked.length, 0, "the server is not asked by somebody it does not know"); assert.match(p.body.innerHTML, /Loading/);
  p.ctx.connection = "c-1"; await until("it opens", () => /data-add/.test(p.body.innerHTML)); assert.deepEqual(p.asked, ["c-1"]);
});

test("a refusal does not leave the scaling dialog stuck: it says so, and Try again asks once more", async () => {
  const p = panel(n => (n === 1 ? { ok: false, json: async () => ({ error: { message: "DM connection required" } }) } : VIEW)); p.ctx.connection = "c-1"; p.ctx.ScalingPanel.show("encounter");
  await until("the refusal", () => /DM connection required/.test(p.body.innerHTML)); assert.match(p.body.innerHTML, /data-do="reload">Try again/);
  p.press({ do: "reload" }); await until("it opens", () => /data-add/.test(p.body.innerHTML));
});

test("the monster panel shows what its scaled creatures on this map fight with, each set of numbers once", () => {
  const E = require("../engine/creature-profiles.js");
  const goblin = JSON.parse(fs.readFileSync(path.join(__dirname, "../../campaigns/winter-wonderland/content/monster-profiles/Astravex, the Hope Eater.json"), "utf8")), checked = E.check({ ...goblin, name: "Ice Imp" }), own = E.stats(checked, 1, { heroes: undefined });
  const token = (id, more) => ({ id, name: "Ice Imp " + id, kind: "monster", map: "/hall", hp: 52, hpMax: 52, ac: 13, scaled: "k1", ...more });
  const ctx = vm.createContext({ console, CreatureProfiles: E, isDM: () => true, viewMap: () => "/hall", SheetRoles: require("../client/sheet-roles.js"), ScalingPanel: { profile: () => checked, card() {} },
    catalog: { monsters: [{ name: "Ice Imp", pack: true }], forms: [] }, state: { sheets: [], map: "/hall", tokens: [token(1), token(2), token(3, { map: "/other" }), token(4, { scaled: undefined })] } });
  vm.runInContext(client("creature-profile-view.js"), ctx);
  const out = ctx.CreatureProfileView.scaledHere({ name: "Ice Imp" }, (expr, label, text) => `[${expr}|${label}|${text}]`);
  assert.equal(out.split("mp-scaled").length, 2); assert.match(out, /Ice Imp 1, Ice Imp 2</); assert.match(out, /52 HP · AC 13/); const a = own.attackList[0]; assert.ok(out.includes(`[1d20${E.sign(a.bonus)}|${a.name} to hit|`), out); assert.ok(out.includes(`[${a.expr}|${a.name} damage|`), out);
  ctx.state.tokens[1].hpMax = 100; const two = ctx.CreatureProfileView.scaledHere({ name: "Ice Imp" }, () => "");
  assert.match(two, /Ice Imp 1<\/b> <span class="kind">52 HP/); assert.match(two, /Ice Imp 2<\/b> <span class="kind">100 HP/, "one that the DM changed stands by itself"); ctx.state.tokens[1].hpMax = 52;
  ctx.catalog.monsters[0].pack = false; assert.match(ctx.CreatureProfileView.scaledHere({ name: "Ice Imp" }, () => ""), /Ice Imp 1, Ice Imp 2</, "a Halloween monster has no profile of the campaign's own");
  assert.equal(ctx.CreatureProfileView.scaledHere({ name: "Snow Bear" }, () => ""), "");
  assert.match(client("monsters.js"), /CreatureProfileView\.scaledHere\(m, r\)/);
});

test("the words that answer Everyone rests reach the DM", async () => {
  const src = client("app.js"), from = src.indexOf("const saidBack ="), said = [], ctx = vm.createContext({ toast: t => said.push(t), alertLog: t => said.push("log: " + t) });
  vm.runInContext(src.slice(from, src.indexOf("\n};", from) + 3) + "\nglobalThis.saidBack = saidBack;", ctx);
  await ctx.saidBack({ ok: true, status: 200, json: async () => ({ message: "Fully rested: A. Not B: in a fight." }) }); await ctx.saidBack({ ok: true, status: 204 }); await ctx.saidBack({ ok: false, status: 400 });
  assert.deepEqual(said, ["Fully rested: A. Not B: in a fight.", "log: Fully rested: A. Not B: in a fight."]);
});

test("the scaling dialog's messages stay in sight when it is scrolled", () => { assert.match(client("scaling.css"), /\.scaling-dialog \[data-note\]:not\(:empty\) \{ position: sticky; top: 0;/); });

test("a map thing's marker stands beside a creature that is on its square, so that a press reaches the creature", () => {
  const drawn = [], ctx = vm.createContext({ console, $: () => null, W: () => 1000, Hh: () => 1000, cell: () => 50, viewMap: () => "/hall", isDM: () => true, SheetRoles: require("../client/sheet-roles.js"),
    state: { sheets: [], things: [{ id: "a", map: "/hall", x: 0.5, y: 0.5, kind: "book", name: "Ledger" }], tokens: [] },
    document: { body: {}, createElement: () => { const c = new Set(); return { style: {}, classList: { add: k => c.add(k), has: k => c.has(k) }, setAttribute() {}, appendChild() {} }; } } });
  vm.runInContext(client("interact.js") + "\nglobalThis.Interact = Interact;", ctx);
  const draw = tokens => { ctx.state.tokens = tokens; drawn.length = 0; ctx.Interact.render({ appendChild: b => drawn.push(b) }); return drawn[0]; };
  const at = (kind, x, y, more) => ({ id: kind + x + y, kind, map: "/hall", x, y, size: 1, ...more });
  let b = draw([]); assert.deepEqual({ ...b.style }, { left: "500px", top: "500px" });
  b = draw([at("monster", 0.5, 0.5, { hp: 5 })]); assert.match(b.style.left, /^calc\(525px \+ 15px/); assert.match(b.style.top, /^calc\(500px \+ 0px/); assert.ok(b.classList.has("aside"));
  b = draw([at("monster", 0.5, 0.5, { hp: 5 }), at("player", 0.55, 0.5)]); assert.match(b.style.left, /^calc\(475px \+ -15px/, "not on the hero to the right");
  // shown small, a player's marker is larger and further out: the side is chosen by that size, so it does not cover the next monster instead
  const crowd = [at("monster", 0.5, 0.5, { hp: 5 }), at("monster", 0.6, 0.5, { hp: 5 })]; b = draw(crowd); assert.match(b.style.left, /^calc\(525px/);
  Object.assign(ctx, { isDM: () => false, view: { z: 0.25 } }); ctx.state.playerThings = { map: "/hall", markers: [{ handle: "h", kind: "book", x: 0.5, y: 0.5, tokenId: "t" }] };
  b = draw(crowd); assert.match(b.style.left, /^calc\(475px \+ -15px/); Object.assign(ctx, { isDM: () => true, view: undefined });
  for (const t of [at("player", 0.5, 0.5), at("monster", 0.5, 0.5, { hp: 0 }), at("monster", 0.5, 0.5, { hp: 5, map: "/other" }), at("monster", 0.7, 0.5, { hp: 5 })]) assert.equal(draw([t]).style.left, "500px");
});
