// Run from repository root: node --test app/tests/limited-use-effects-server.test.js
// Limited-use effects in live play (engine/effects.js useEffect through server.js effectSpend): a bonus die spent on a roll
// or after it, uses that give a spell or ability, each use spent once per request id, refused in words when it cannot be
// spent, regained on its rest or the end of a fight, gone with the effect or its concentration, kept across a restart and a
// backup restore, and shown only to the DM and the hero's own player.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fetchTimed: fetch, said: refusalOf } = require("./server-test-kit.js");
const { HALL, fixture } = require("./darkness-kit.js");

const post = async (f, a, screen) => {
  const r = await fetch(f.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": screen.id }, body: JSON.stringify(a) });
  const raw = await r.text(), text = refusalOf(raw), type = r.headers.get("content-type") || "";
  return [r.status, text !== raw ? text : text && type.includes("json") ? JSON.parse(text) : text];
};
const dm = async (f, a) => { const r = await post(f, a, f.watcher); await f.sync(f.watcher); return r; };
async function table(t) {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "add", name: "Ghoul", kind: "monster", map: HALL, x: 0.5, y: 0.2, hpMax: 22, url: "" });
  await f.sync(f.watcher);
  return f;
}
const rolls = s => s.messages.filter(m => m.type === "chat" && m.entry.roll).map(m => m.entry);
const said = s => s.messages.filter(m => m.type === "chat" && m.entry.sys).map(m => m.entry.text);
const active = s => ((s.state().effects || {}).active || []);
const inspiration = (extra = {}) => ({ id: "bardic-inspiration", name: "Bardic Inspiration", stack: "unique", resource: { max: 1, recovery: "never" },
  operations: [{ kind: "bonus-die", die: "d6", rolls: ["attack", "check", "save"] }], ...extra });
const charges = (extra = {}) => ({ id: "staff", name: "Staff Charges", resource: { max: 3, recovery: "long-rest" }, operations: [{ kind: "grant", category: "spell", id: "light" }], ...extra });
const put = (f, name, effect, extra = {}) => dm(f, { type: "effectApply", tokenId: f.token(name).id, effect, ...extra });
const idOf = (f, name) => active(f.watcher).find(e => e.name === name).instanceId;

test("a bonus die spent on a qualifying roll: added once, said, the effect ends with its last use; a repeat rolls nothing", async t => {
  const f = await table(t);
  const { one, two } = await f.players();
  assert.deepEqual(await put(f, "Hero A", inspiration(), { sourceId: f.token("Hero B").id }), [200, { message: "Bardic Inspiration is on Hero A." }]);
  const id = idOf(f, "Bardic Inspiration");
  // not passive: a save without the use gets nothing from it
  await post(f, { type: "roll", expr: "1d20+1", label: "Hero A: Wisdom save" }, one); await f.sync(f.watcher, one);
  assert.deepEqual([rolls(f.watcher).at(-1).roll.expr, rolls(f.watcher).at(-1).why], ["1d20+1", undefined]);
  // the owner and the DM see the uses; the other player only the name
  await f.sync(one, two);
  assert.deepEqual(active(one)[0].uses, { remaining: 1, max: 1, recovery: "never", die: "d6", words: "1 of 1 use left, not regained" });
  assert.deepEqual(active(one)[0].does, ["a d6 added to one attack roll, ability check or saving throw per use"]);
  assert.equal(active(f.watcher)[0].uses.remaining, 1);
  assert.deepEqual(two.state().effects, { onTokens: { [f.token("Hero A").id]: ["Bardic Inspiration"] } });
  // spent on the roll
  const a = { type: "roll", expr: "1d20+1", label: "Hero A: Wisdom save", useEffect: id, useId: "use-1" };
  assert.deepEqual(await post(f, a, one), [200, { message: "Bardic Inspiration: +1d6 added (0 of 1 use left, not regained)." }]);
  await f.sync(f.watcher, one, two);
  const r = rolls(f.watcher).at(-1);
  assert.deepEqual([r.roll.expr, r.why, r.roll.dice.length], ["1d20+1+1d6", "+1d6 effect Bardic Inspiration", 2]);
  assert.equal(r.roll.total, r.roll.dice[0] + r.roll.dice[1] + 1);
  assert.ok(r.roll.dice[1] >= 1 && r.roll.dice[1] <= 6);
  assert.ok(!JSON.stringify(rolls(two)).includes("of 1 use"), "the uses left are not in the line others read");
  assert.ok(said(f.watcher).includes("Bardic Inspiration on Hero A has ended: its last use was spent."));
  assert.deepEqual(active(f.watcher), []);
  // the same request again: nothing spent, nothing rolled
  const before = rolls(f.watcher).length;
  assert.deepEqual(await post(f, a, one), [200, { message: "That use was already spent: nothing was rolled again." }]);
  await f.sync(f.watcher);
  assert.equal(rolls(f.watcher).length, before);
  // a new request for the ended effect is refused in words, and nothing is rolled
  const [status, text] = await post(f, { ...a, useId: "use-2" }, one);
  assert.deepEqual([status, text], [400, "That effect is not one you can use: it has ended, or it is not on your hero."]);
  await f.sync(f.watcher);
  assert.equal(rolls(f.watcher).length, before);
});

test("eligibility is checked before anything is spent: the owner only, the right token, a die for that roll, a d20 roll", async t => {
  const f = await table(t);
  const { one, two } = await f.players();
  await put(f, "Hero A", inspiration({ operations: [{ kind: "bonus-die", die: "d8", rolls: ["save"] }] }));
  const id = idOf(f, "Bardic Inspiration");
  const tries = [
    [two, { type: "roll", expr: "1d20", label: "Hero A: Wisdom save", useEffect: id, useId: "u-a" }, /not one you can use/],
    [two, { type: "effectUse", instanceId: id, useId: "u-b" }, /not one you can use/],
    [one, { type: "roll", expr: "1d20+3", label: "Hero A: Longsword to hit", useEffect: id, useId: "u-c" }, /Bardic Inspiration: that effect gives no bonus die for this roll\./],
    [one, { type: "roll", expr: "1d20", label: "Hero B: Wisdom save", useEffect: id, useId: "u-d" }, /Bardic Inspiration is not on Hero B/],
    [one, { type: "roll", expr: "2d6", label: "Hero A: Wisdom save", useEffect: id, useId: "u-e" }, /added to a d20 roll for a token/],
    [one, { type: "roll", expr: "1d20", label: "Hero A: Wisdom save", useEffect: id }, /needs its own useId/],
    [one, { type: "roll", expr: "1d20", label: "Hero A: Wisdom save", useEffect: id, useId: "has space" }, /needs its own useId/]];
  for (const [screen, a, why] of tries) {
    const [status, text] = await post(f, a, screen);
    assert.equal(status, 400, JSON.stringify(a)); assert.match(text, why);
  }
  await f.sync(f.watcher);
  assert.equal(rolls(f.watcher).length, 0, "nothing was rolled");
  assert.equal(active(f.watcher)[0].uses.remaining, 1, "nothing was spent");
  // the DM may spend it, on the token it is on
  assert.equal((await dm(f, { type: "roll", expr: "1d20+2", label: "Hero A: Constitution save", useEffect: id, useId: "u-f" }))[0], 200);
  assert.equal(rolls(f.watcher).at(-1).roll.expr, "1d20+2+1d8");
});

test("a bonus die added after the roll: to the creature's newest roll only, once per effect, the natural d20 unchanged", async t => {
  const f = await table(t);
  const { one, two } = await f.players();
  await put(f, "Hero A", inspiration({ resource: { max: 3, recovery: "long-rest" } }));
  await put(f, "Hero A", inspiration({ id: "guidance", name: "Guidance", operations: [{ kind: "bonus-die", die: "d4", rolls: ["check"] }] }));
  const die = idOf(f, "Bardic Inspiration"), guide = idOf(f, "Guidance");
  const late = (screen, instanceId, useId, rollId = "latest") => post(f, { type: "effectUse", instanceId, useId, rollId }, screen);
  // no roll yet, or no rollId at all: refused, nothing spent
  assert.deepEqual(await late(one, die, "l-0"), [400, "Bardic Inspiration: there is no roll to add it to. Roll first (an attack roll, ability check or saving throw for the creature it is on), then use it."]);
  assert.match((await post(f, { type: "effectUse", instanceId: die, useId: "l-00" }, one))[1], /is a bonus die: add it on the roll itself/);
  await post(f, { type: "roll", expr: "1d20+2", label: "Hero A: Athletics" }, one); await f.sync(f.watcher, one, two);
  const first = rolls(f.watcher).at(-1);
  assert.match(first.rollId, /^roll-/);
  const [s1, b1] = await late(one, die, "l-1");
  assert.equal(s1, 200); assert.match(b1.message, /^Bardic Inspiration: \+[1-6] on the d6, the roll is now \d+ \(2 of 3 uses left, back on a long rest\)\.$/);
  await f.sync(f.watcher, one, two);
  const added = rolls(f.watcher).at(-1);
  assert.deepEqual([added.label, added.roll.expr, added.rollOf], ["Hero A: Athletics + Bardic Inspiration", "1d6", first.rollId]);
  assert.equal(added.why, `${first.roll.total} + ${added.roll.total} (d6) = ${first.roll.total + added.roll.total}; the natural d20 stays ${first.roll.nat}`);
  assert.ok(rolls(two).some(r => r.rollOf === first.rollId), "said where the roll was: everyone saw the roll");
  // the same effect again on that roll: refused; another effect (a d4 for checks) adds on top
  assert.match((await late(one, die, "l-2"))[1], /already added to that roll/);
  const [s3, b3] = await late(one, guide, "l-3", first.rollId);
  assert.equal(s3, 200, b3); assert.match(b3.message, /Guidance: \+[1-4] on the d4, the roll is now \d+ \(0 of 1 use left, not regained\)/);
  // a newer roll closes the older one; a die for another kind of roll, or on another creature's roll, is refused
  await post(f, { type: "roll", expr: "1d20+5", label: "Hero A: Longsword to hit" }, one); await f.sync(f.watcher);
  assert.match((await late(one, die, "l-4", first.rollId))[1], /no longer the newest/);
  await put(f, "Hero A", inspiration({ id: "g2", name: "Guided", operations: [{ kind: "bonus-die", die: "d4", rolls: ["check"] }] }));
  assert.match((await late(one, idOf(f, "Guided"), "l-5"))[1], /no bonus die for this roll/);
  await post(f, { type: "roll", expr: "1d20", label: "Hero B: Wisdom save" }, two); await f.sync(f.watcher);
  assert.match((await late(one, die, "l-6", rolls(f.watcher).at(-1).rollId))[1], /not on the creature that made that roll/);
  // a useId sent again by someone else is refused, not taken for a repeat
  assert.match((await post(f, { type: "effectUse", instanceId: die, useId: "l-1", rollId: "latest" }, f.watcher))[1], /already used for another request/);
  assert.equal(active(f.watcher).find(e => e.name === "Bardic Inspiration").uses.remaining, 2, "only the one use was spent");
});

test("a use that gives a spell is said; none left is refused until its rest; rests are said", async t => {
  const f = await table(t);
  const { one } = await f.players();
  await put(f, "Hero A", inspiration({ resource: { max: 2, recovery: "short-rest" } }));
  await put(f, "Hero A", charges());
  const die = idOf(f, "Bardic Inspiration"), staff = idOf(f, "Staff Charges");
  await post(f, { type: "roll", expr: "1d20", label: "Hero A: Wisdom save", useEffect: die, useId: "on-1" }, one);
  for (let i = 1; i <= 3; i++) assert.deepEqual(await post(f, { type: "effectUse", instanceId: staff, useId: "staff-" + i }, one), [200, { message: `Staff Charges used (${3 - i} of 3 uses left, back on a long rest).` }]);
  await f.sync(f.watcher, one);
  assert.ok(said(one).includes("Hero A uses Staff Charges: spell light."));
  const [s2, t2] = await post(f, { type: "effectUse", instanceId: staff, useId: "staff-4" }, one);
  assert.deepEqual([s2, t2], [400, "Staff Charges: no uses left (back on a long rest)."]);
  // still on the token at 0 uses (it is regained), and the Use is offered no more
  await f.sync(f.watcher, one);
  assert.deepEqual(active(one).find(e => e.name === "Staff Charges").uses.remaining, 0);
  // a short rest gives the die back, not the staff; a long rest both; both are said
  assert.deepEqual(await dm(f, { type: "effectEvent", tokenId: f.token("Hero A").id, event: "short-rest" }), [200, { message: "1 effect on Hero A regained its uses." }]);
  assert.deepEqual(active(f.watcher).map(e => [e.name, e.uses.remaining]), [["Bardic Inspiration", 2], ["Staff Charges", 0]]);
  assert.ok(said(f.watcher).includes("Bardic Inspiration on Hero A: uses back to 2 (a short rest)."));
  await f.dm({ type: "initEnd", map: f.token("Hero A").map }); // a hero rests when the fight is over
  await post(f, { type: "sheetRest", id: "hero-00a" }, one); await f.sync(f.watcher);
  assert.deepEqual(active(f.watcher).map(e => [e.name, e.uses.remaining]), [["Bardic Inspiration", 2], ["Staff Charges", 3]]);
  assert.ok(said(f.watcher).includes("Staff Charges on Hero A: uses back to 3 (a long rest)."));
});

test("uses that come back at the end of a fight, and a concentration that ends takes the uses it holds", async t => {
  const f = await table(t);
  await put(f, "Hero A", charges({ id: "surge", name: "Surge", resource: { max: 1, recovery: "encounter-end" } }));
  await dm(f, { type: "effectUse", instanceId: idOf(f, "Surge"), useId: "s-1" });
  assert.equal(active(f.watcher)[0].uses.remaining, 0);
  await dm(f, { type: "initRoll", map: HALL });
  await dm(f, { type: "initEnd", map: HALL });
  assert.equal(active(f.watcher)[0].uses.remaining, 1);
  // held by the Ghoul's concentration: when it ends, the effect and its uses are gone
  await put(f, "Hero B", inspiration({ id: "guided", name: "Guided" }), { sourceId: f.token("Ghoul").id, concentration: "new" });
  assert.equal(active(f.watcher).find(e => e.name === "Guided").uses.remaining, 1);
  await dm(f, { type: "concentrationEnd", tokenId: f.token("Ghoul").id });
  assert.equal(active(f.watcher).some(e => e.name === "Guided"), false);
});

test("a secret limited-use effect: the DM's alone, its die only on a secret roll; the player is sent nothing of it", async t => {
  const f = await table(t);
  const { one } = await f.players();
  await put(f, "Hero A", inspiration(), { secret: true });
  const id = idOf(f, "Bardic Inspiration");
  await f.sync(one);
  assert.equal(JSON.stringify(one.state()).includes("Bardic"), false);
  assert.match((await post(f, { type: "effectUse", instanceId: id, useId: "p-1" }, one))[1], /not one you can use/);
  assert.match((await post(f, { type: "roll", expr: "1d20", label: "Hero A: Wisdom save", useEffect: id, useId: "d-1" }, f.watcher))[1], /secret/);
  assert.equal((await dm(f, { type: "roll", expr: "1d20", label: "Hero A: Wisdom save", useEffect: id, useId: "d-2", secret: true }))[0], 200);
  await f.sync(one);
  assert.equal(JSON.stringify(one.messages).includes("Bardic"), false, "nothing of it reaches the player");
});

test("in play, limited uses hold bonus dice and spell or ability uses only; lasting modifiers with uses are refused", async t => {
  const f = await table(t);
  const refused = async (effect, why) => { const [status, text] = await put(f, "Hero A", effect); assert.equal(status, 400); assert.match(text, why); };
  await refused({ id: "x", resource: { max: 1, recovery: "long-rest" }, operations: [{ kind: "add", stat: "ac", value: 1 }] }, /limited uses.*"add ac" would be a lasting modifier/);
  await refused({ id: "x", resource: { max: 1, recovery: "long-rest" }, operations: [{ kind: "roll-mode", roll: "save", mode: "advantage" }] }, /"roll-mode" would be a lasting modifier/);
  await refused({ id: "x", resource: { max: 1, recovery: "long-rest" }, operations: [{ kind: "grant", category: "condition", id: "invisible" }] }, /"grant condition"/);
  await refused({ id: "x", operations: [{ kind: "bonus-die", die: "d6", rolls: ["save"] }] }, /needs limited uses/);
  await refused({ id: "x", operations: [{ kind: "grant", category: "spell", id: "light" }] }, /does not apply "grant spell"/);
  assert.deepEqual(active(f.watcher), []);
});

test("remaining uses and the uses spent survive a restart and a backup restore", async t => {
  const f = await table(t);
  await put(f, "Hero A", charges());
  const id = idOf(f, "Staff Charges");
  await dm(f, { type: "effectUse", instanceId: id, useId: "keep-1" });
  const saved = await f.saved();
  assert.deepEqual([saved.effects.ledger.effects[0].remaining, saved.effects.ledger.spent], [2, [{ useId: "keep-1", instanceId: id, by: "dm" }]]);
  await f.restart();
  assert.equal(active(f.watcher)[0].uses.remaining, 2);
  assert.deepEqual(await dm(f, { type: "effectUse", instanceId: id, useId: "keep-1" }), [200, { message: "That use was already spent: nothing changed." }]);
  assert.equal(active(f.watcher)[0].uses.remaining, 2, "a request repeated after the restart spends nothing");
  const headers = { "x-connection": f.watcher.id };
  const b = await (await fetch(f.base + "/api/v1/game/backups", { method: "POST", headers })).json();
  await dm(f, { type: "effectUse", instanceId: id, useId: "keep-2" });
  assert.equal(active(f.watcher)[0].uses.remaining, 1);
  const r = await fetch(f.base + "/api/v1/game/backups/" + encodeURIComponent(b.id) + "/restore", { method: "POST", headers });
  assert.equal(r.status, 200, await r.clone().text());
  await f.sync(f.watcher);
  assert.equal(active(f.watcher)[0].uses.remaining, 2);
});
