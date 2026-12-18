// Run from repository root: node --test app/tests/goal-rules.test.js
// Goals that open or resolve by themselves (engine/goal-rules.js, docs/campaign-creator.md#goals): the conditions, the Creator's
// lines for them, rings of goals refused, and a game in which a goal opens when the party reaches a map and is done when the
// creature falls; each step once, never against the DM's own hand, and nothing of it in a player's state.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const GoalRules = require("../engine/goal-rules.js");
const AreaEvents = require("../engine/area-events.js");
const Creator = require("../engine/campaign-creator.js");
const { apiFixture, until } = require("./api-test-kit.js");

const pack = goals => AreaEvents.normalize({ version: 1, areas: [{ id: "goals-main", title: "Goals: Main", events: goals.map(g => ({ type: "Goal", frequency: "Once", ...g })) }, { id: "cellar", title: "Cellar", events: [{ id: "cellar-door", title: "Cellar door" }] }] });
const facts = (over = {}) => ({ maps: new Set(), items: new Set(), fallen: new Set(), standing: new Set(), status: {}, told: new Set(), ...over });

test("conditions: five kinds, checked; a list with one bad entry is left out whole, with a warning", () => {
  assert.deepEqual(GoalRules.conditionsOf([{ kind: "map", map: " Cottage " }, { kind: "goal", goal: "find-key" }, { kind: "event", event: "cellar-door" }, { kind: "defeated", creature: "Goblin Scout", map: "Cottage" }, { kind: "item", item: "Silver Key" }]),
    [{ kind: "map", map: "Cottage" }, { kind: "goal", goal: "find-key" }, { kind: "event", event: "cellar-door" }, { kind: "defeated", creature: "Goblin Scout", map: "Cottage" }, { kind: "item", item: "Silver Key" }]);
  const said = [];
  for (const bad of [[{ kind: "map" }], [{ kind: "goal", goal: "Not A Key" }], [{ kind: "spell", spell: "x" }], [{ kind: "item", item: "<b>" }], "map: x", Array(11).fill({ kind: "map", map: "x" })]) assert.equal(GoalRules.conditionsOf(bad, m => said.push(m)), null);
  assert.equal(said.length, 6);
  assert.equal(GoalRules.conditionsOf([]), null, "an empty list is no list");
  const p = pack([{ id: "g1", title: "One", opensWhen: [{ kind: "map", map: "Cottage" }], doneWhen: [{ kind: "nonsense" }] }]), warned = [];
  const q = AreaEvents.normalize({ version: 1, areas: [{ id: "a", title: "A", events: [{ id: "g1", title: "One", type: "Goal", doneWhen: [{ kind: "nonsense" }] }] }] }, m => warned.push(m));
  assert.deepEqual(p.areas[0].events[0].opensWhen, [{ kind: "map", map: "Cottage" }]); assert.equal(p.areas[0].events[0].doneWhen, undefined);
  assert.equal(q.areas[0].events[0].doneWhen, undefined); assert.match(warned.join(), /doneWhen has a condition that could not be used/);
  assert.equal(GoalRules.mapKey("/content/Lairs/images/01%20Old%20Cottage%20map.png"), "01 old cottage");
  assert.deepEqual(["Goblin Scout 2", "goblin scout #3", "Goblin Scout (4)", " GOBLIN  scout"].map(GoalRules.creatureKey), Array(4).fill("goblin scout"));
});

test("step: opens once, resolves only once told, both in one pass in order, and never against the DM's hand", () => {
  const p = pack([
    { id: "reach", title: "Reach the cottage", opensWhen: [{ kind: "map", map: "Start" }], doneWhen: [{ kind: "map", map: "Cottage" }] },
    { id: "slay", title: "Slay the scout", opensWhen: [{ kind: "goal", goal: "reach" }], doneWhen: [{ kind: "defeated", creature: "Goblin Scout" }] },
    { id: "key", title: "Find the key", doneWhen: [{ kind: "item", item: "Silver Key" }] },
    { id: "plain", title: "A goal the DM keeps" }]);
  let r = GoalRules.step(p, facts(), undefined);
  assert.deepEqual([r.open, r.resolve, r.auto.opened, r.auto.resolved], [[], [], [], []], "nothing holds: nothing happens");
  // the party is on the start map and already went to the cottage: told and then resolved, and the next goal opens from it
  r = GoalRules.step(p, facts({ maps: new Set(["start", "cottage"]) }), undefined);
  assert.deepEqual(r.open.map(g => g.id), ["reach", "slay"]); assert.deepEqual(r.resolve.map(g => g.id), ["reach"]);
  // once: the record says so, so the same facts do nothing more
  const again = GoalRules.step(p, facts({ maps: new Set(["start", "cottage"]), told: new Set(["reach", "slay"]), status: { reach: "resolved" } }), r.auto);
  assert.deepEqual([again.open, again.resolve], [[], []]);
  // the DM marks "reach" available again and takes "slay" back from the players: neither is done again
  const undone = GoalRules.step(p, facts({ maps: new Set(["start", "cottage"]) }), r.auto);
  assert.deepEqual([undone.open, undone.resolve], [[], []]);
  // a goal with only doneWhen waits until the players have been told of it
  const held = facts({ items: new Set(["silver key"]) });
  assert.deepEqual(GoalRules.step(p, held, r.auto).resolve, []);
  assert.deepEqual(GoalRules.step(p, { ...held, told: new Set(["key"]) }, r.auto).resolve.map(g => g.id), ["key"]);
  // the DM resolved it by hand first: written into the record, nothing said
  const byHand = GoalRules.step(p, { ...held, told: new Set(["key"]), status: { key: "resolved" } }, r.auto);
  assert.deepEqual(byHand.resolve, []); assert.ok(byHand.auto.resolved.includes("key"));
  // defeated: a fall seen and nobody of it standing; removed or hidden without a fall is no defeat
  const slay = p.areas[0].events[1].doneWhen[0];
  assert.equal(GoalRules.holds(slay, facts()), false, "removed without falling");
  assert.equal(GoalRules.holds(slay, facts({ fallen: new Set(["goblin scout|*"]), standing: new Set(["goblin scout|*"]) })), false, "one fell, another stands (hidden or not)");
  assert.equal(GoalRules.holds(slay, facts({ fallen: new Set(["goblin scout|*"]) })), true);
  assert.equal(GoalRules.holds({ kind: "defeated", creature: "Goblin Scout", map: "Cottage" }, facts({ fallen: new Set(["goblin scout|cellar", "goblin scout|*"]) })), false, "fell on another map");
  // the stored record is read with care
  assert.deepEqual(GoalRules.cleanAuto({ opened: ["ok", "Not ok", 3, "ok"], resolved: "x", fallen: ["a|b", "nobar", 5] }), { opened: ["ok"], resolved: [], fallen: ["a|b"] });
});

test("the Creator's lines: goals and events by title in, by title out; rings of goals and a goal waiting on itself are refused", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-goalrules-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id: "g", title: "G", features: {} }));
  Creator.putEvent(dir, { area: "Cellar", title: "Cellar door" });
  Creator.putGoal(dir, { title: "Reach the cottage", opensWhen: "map: Start", doneWhen: "map: Cottage\nevent: cellar door" });
  const goals = Creator.putGoal(dir, { title: "Slay the scout", opensWhen: "goal: Reach the cottage", doneWhen: "defeated: Goblin Scout on Cottage\nitem: Silver Key" });
  assert.deepEqual(goals.map(g => [g.title, g.opensWhen, g.doneWhen]), [["Reach the cottage", "map: Start", "map: Cottage\nevent: Cellar door"], ["Slay the scout", "goal: Reach the cottage", "defeated: Goblin Scout on Cottage\nitem: Silver Key"]]);
  const raw = JSON.parse(fs.readFileSync(path.join(dir, "content", "area-events.json"), "utf8")).areas.find(a => a.id === "goals-main-story").events;
  assert.deepEqual(raw[1].opensWhen, [{ kind: "goal", goal: "reach-the-cottage" }], "stored by id"); assert.deepEqual(raw[0].doneWhen[1], { kind: "event", event: "cellar-door" });
  const before = fs.readFileSync(path.join(dir, "content", "area-events.json"), "utf8"), code = (fn, c) => assert.throws(fn, e => e.code === c);
  code(() => Creator.putGoal(dir, { id: "reach-the-cottage", title: "Reach the cottage", opensWhen: "goal: Slay the scout" }), "GOAL_CYCLE");
  code(() => Creator.putGoal(dir, { id: "reach-the-cottage", title: "Reach the cottage", doneWhen: "goal: Reach the cottage" }), "BAD_GOAL");
  code(() => Creator.putGoal(dir, { title: "X", opensWhen: "goal: Nothing like it" }), "BAD_GOAL");
  code(() => Creator.putGoal(dir, { title: "X", opensWhen: "when the moon rises" }), "BAD_GOAL");
  code(() => Creator.putGoal(dir, { title: "X", opensWhen: [{ kind: "map" }] }), "BAD_GOAL");
  assert.equal(fs.readFileSync(path.join(dir, "content", "area-events.json"), "utf8"), before, "nothing refused was written");
  // emptied: the list goes
  assert.equal(Creator.putGoal(dir, { id: "slay-the-scout", title: "Slay the scout", doneWhen: "" })[1].doneWhen, "");
  // a ring written by hand is an error of the check
  const file = JSON.parse(before); file.areas.find(a => a.id === "goals-main-story").events[0].opensWhen = [{ kind: "goal", goal: "slay-the-scout" }];
  fs.writeFileSync(path.join(dir, "content", "area-events.json"), JSON.stringify(file));
  assert.ok(Creator.validatePack(dir).errors.some(e => /wait on each other/.test(e)));
});

test("in a game: the goal opens when the party reaches the map, is done when the creature falls, once; a player sees only the told goal", async t => {
  const f = await apiFixture(t, { rooms: ["00 Start", "01 Cottage"] });
  await f.s.stop();
  fs.mkdirSync(path.join(f.content, "content"), { recursive: true });
  fs.writeFileSync(path.join(f.content, "content", "area-events.json"), JSON.stringify({ version: 1, areas: [{ id: "goals-main", title: "Goals: Main", events: [
    { id: "reach", title: "Reach the cottage", type: "Goal", readAloud: "Find the old cottage.", opensWhen: [{ kind: "map", map: "Start" }], doneWhen: [{ kind: "map", map: "Cottage" }] },
    { id: "slay", title: "Slay the scout", type: "Goal", readAloud: "The scout must fall.", opensWhen: [{ kind: "goal", goal: "reach" }], doneWhen: [{ kind: "defeated", creature: "Goblin Scout", map: "Cottage" }] },
    { id: "hidden", title: "A goal the DM keeps", type: "Goal" }] }] }));
  await f.s.start();
  const maps = (await (await f.get("/api/catalog", f.dmHeaders())).json()).maps, url = n => maps.find(m => m.name.includes(n)).url;
  const dm = await f.screen("dm", "Test DM"), pl = await f.screen("player", "Pat");
  // the party is on the first map: "reach" is told to everybody
  await f.action({ type: "map", url: url("Start") });
  await until("reach told", () => (pl.last("state") || {}).state && JSON.stringify(pl.last("state").state).includes("Find the old cottage."));
  const said = () => pl.messages.filter(m => m.type === "chat").map(m => m.entry.text);
  assert.ok(said().includes("🎯 A goal for the party: Reach the cottage."));
  // the party goes to the cottage: "reach" is done, "slay" opens from it; the DM is told in secret
  await f.action({ type: "map", url: url("Cottage") });
  await until("reach done", () => said().includes("✅ Goal done: Reach the cottage."));
  assert.ok(said().includes("🎯 A goal for the party: Slay the scout."));
  await until("dm status", () => ((dm.last("state").state.areaEvents || {}).status || {}).reach === "resolved");
  assert.ok(dm.messages.some(m => m.type === "chat" && /Goal resolved by itself/.test(m.entry.text)) && !said().some(x => /by itself/.test(x)), "the DM's line is secret");
  // the scout: hidden, then removed, is no defeat; a second one dropped to 0 hit points is
  await f.action({ type: "add", name: "Goblin Scout", kind: "monster", map: url("Cottage"), hpMax: 7, hidden: true });
  const tok = () => JSON.parse(fs.readFileSync(f.stateFile, "utf8")).tokens.find(x => x.name === "Goblin Scout");
  await until("token saved", () => fs.existsSync(f.stateFile) && tok());
  await f.action({ type: "remove", id: tok().id });
  await f.action({ type: "add", name: "Goblin Scout 2", kind: "monster", map: url("Cottage"), hpMax: 7 });
  await new Promise(r => setTimeout(r, 200));
  assert.ok(!said().includes("✅ Goal done: Slay the scout."), "hiding and removing a scout did not defeat it");
  const id2 = (dm.last("state").state.tokens.find(x => x.name === "Goblin Scout 2") || {}).id;
  await f.action({ type: "update", id: id2, hp: 0 });
  await until("slay done", () => said().includes("✅ Goal done: Slay the scout."));
  // the player's state: the told goals, done; nothing of the conditions or the record
  const ps = pl.last("state").state;
  assert.deepEqual(ps.party.goals.map(g => [g.title, g.done]), [["Reach the cottage", true], ["Slay the scout", true]]);
  for (const k of ["opensWhen", "doneWhen", "goalAuto", "fallen"]) assert.ok(!JSON.stringify(ps).includes(k), k);
  // the DM undoes "slay": it stays as the DM left it, after more changes and after a restart
  await f.action({ type: "areaEvent", event: "slay", status: "available" });
  await f.action({ type: "map", url: url("Start") });
  const disk = () => JSON.parse(fs.readFileSync(f.stateFile, "utf8"));
  await until("saved", () => { const d = disk(); return d.map === url("Start") && d.goalAuto && d.goalAuto.resolved.includes("slay") && !((d.areaEvents || {}).status || {}).slay; }); // (a stop on Windows does not flush)
  await f.s.stop(); await f.s.start();
  const dm2 = await f.screen("dm", "Test DM");
  await f.action({ type: "map", url: url("Cottage") });
  await until("dm state", () => dm2.last("state"));
  await new Promise(r => setTimeout(r, 200));
  assert.equal(((dm2.last("state").state.areaEvents || {}).status || {}).slay, undefined, "the DM's undo is never overridden");
  const saved = JSON.parse(fs.readFileSync(f.stateFile, "utf8"));
  assert.deepEqual([saved.goalAuto.opened.sort(), saved.goalAuto.resolved.sort()], [["reach", "slay"], ["reach", "slay"]]);
  // a campaign reset forgets the record
  await f.action({ type: "campaignReset" });
  await until("record forgotten", () => { const g = JSON.parse(fs.readFileSync(f.stateFile, "utf8")).goalAuto; return !g || !g.resolved.length; });
});
