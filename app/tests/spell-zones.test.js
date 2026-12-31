// Run from repository root: node --test app/tests/spell-zones.test.js
// Spells that stay on the map (SRD 5.1): the rules by themselves (engine/spell-zones.js, engine/spell-areas.js), then played on
// a running server by a DM's screen and a player's. A square is 0.05 wide and 5 feet; every d20 shows 3 (a failed save).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { HALL, envelope, room, seg } = require("./darkness-kit.js");
const { table, make } = require("./spell-table-kit.js");

const ALL = { concurrency: 2 };
const SLOTS = "Spell slots: four level 1, three level 2, three level 3, three level 4, three level 5, two level 6, one level 7, one level 8, two level 9. ";
const DRUID = { cls: "Druid", level: 15, hp: 80, hpMax: 80, ac: 14, speed: 30, abil: { str: 10, dex: 14, con: 14, int: 10, wis: 18, cha: 10 }, attacks: [],
  spells: SLOTS + "Moonbeam, Flaming Sphere, Call Lightning, Entangle, Spike Growth, Wall of Fire, Insect Plague, Wall of Stone, Wall of Thorns, Gust of Wind, Sleet Storm, Fog Cloud, Storm of Vengeance" };
const PRIEST = { ...DRUID, cls: "Cleric", spells: SLOTS + "Spirit Guardians, Blade Barrier, Insect Plague" };
const MAGE = { ...DRUID, cls: "Wizard", abil: { ...DRUID.abil, int: 18 }, spells: SLOTS + "Cloudkill, Stinking Cloud, Web, Grease, Black Tentacles, Wall of Force, Wall of Ice, Wall of Fire, Wind Wall, Incendiary Cloud, Sunbeam, Fire Bolt, Fireball, Disintegrate, Burning Hands, Fog Cloud, Gust of Wind, Shatter, Prismatic Wall, Cone of Cold, Passwall" };
const zones = f => f.watcher.state().zones || [];
// a monster's turn, played by the game, and on to the hero's
const play = async (f, name) => { await f.turn(name); await f.as({ type: "monsterGo" }); };


test("the rules: how long each lasts, the shapes of the walls, and who stands in one or by its burning side", () => {
  const Zones = require("../engine/spell-zones.js"), Areas = require("../engine/spell-areas.js"), SPELLS = require("../catalogs/srd-5.1/spells.json"), spell = id => SPELLS.find(s => s.id === id);
  for (const id of Object.keys(Zones.RULES).filter(id => !["frigid-air", "storm-gale"].includes(id))) assert.ok(Areas.areaOf(spell(id)), id + " has an area");
  assert.deepEqual(["moonbeam", "cloudkill", "web", "grease"].map(id => Zones.roundsOf(spell(id))), [10, 100, 600, 10]);
  const rule = Zones.rule("wall-of-fire"), wall = how => Zones.shaped(Areas.areaOf(spell("wall-of-fire")), rule, how), at = (x, y) => ({ id: "a", x, y, z: 0, size: 1, tall: 5 }), o = { x: 50, y: 50, z: 0 };
  assert.deepEqual([wall({ long: 500 }).size, wall({ long: 30 }).size, wall({ form: "ring" }).size, wall({ turn: -90 }).turn], [60, 30, 20, 270]);
  assert.deepEqual([Areas.inWall(wall({}), o, at(52.5, 50)), Areas.inWall(wall({}), o, at(52.5, 52.5)), Areas.inWall(wall({ turn: 90 }), o, at(50, 72.5))], [true, false, true], "one along the edge of a square stands beside it");
  assert.deepEqual([[1, 57.5], [1, 42.5], [-1, 42.5], [1, 67.5]].map(([side, y]) => Areas.bySide(wall({ side }), o, at(50, y), 10)), [true, false, true, false]);
  assert.deepEqual([[1, 65], [-1, 50], [-1, 65]].map(([side, y]) => Areas.bySide(wall({ form: "ring", side }), o, at(50, y), 10)), [true, true, false], "outside and inside of a ring");
});

test("the player's screen: a wall is drawn as it will stand and can be turned; an area keeps its hole and its name in the picture", () => {
  const { outline } = require("../client/area-aim.js"), Fight = require("../client/fight.js"), Layer = require("../client/spell-zones.js"), Zones = require("../engine/spell-zones.js");
  const o = outline({ kind: "wall", form: "line", size: 60, width: 1, turn: 90, side: 1, hot: 10 }, { x: 0, y: 0 }, { x: 100, y: 100 }, 1);
  assert.deepEqual([Math.min(...o.points.map(p => p.y)), Math.max(...o.points.map(p => p.y)), Math.round(Math.min(...o.hot.points.map(p => p.x)))], [70, 130, 90]);
  assert.equal(outline({ kind: "wall", form: "ring", size: 20, width: 1, side: 1, hot: 10 }, {}, { x: 5, y: 5 }, 1).hot.circle.r, 20);
  const html = Fight.aimHtml({ label: "Cast Wall of Fire", words: "", movable: true, at: { x: 0, y: 0 }, how: {}, tune: [{ label: "Turn it", how: {} }] }); assert.match(html, /data-fight="tune" data-i="0">Turn it/);
  assert.equal(Layer.path([[[0, 0], [1, 0], [1, 1]], [[0.2, 0.1]]], 100, 50), "M0 0L100 0L100 50Z"); assert.deepEqual(Layer.label([[[0.4, -0.2], [0.6, 0.3]]], 100, 100, 12), { x: 50, y: 12 });
  for (const r of Object.values(Zones.RULES)) if (r.look) assert.ok(Layer.LOOKS.includes(r.look), r.look);
  const css = require("node:fs").readFileSync(require("node:path").join(__dirname, "../client/style.css"), "utf8"); for (const look of Layer.LOOKS) assert.ok(css.includes("#spellZones .zone-" + look), look);
});

test("Moonbeam lies where it is put: nothing at the casting, harm at the start of a turn in it, moved as an action", ALL, async t => {
  const f = await table(t, { hero: DRUID, dice: { 10: 4 } });
  await f.monster("Goblin", 0.475, 0.525); await f.monster("Troll", 0.675, 0.525); await f.fight();
  const aim = await f.aim("Cast Moonbeam", "Goblin");
  assert.equal(aim.words, "In it now: 1 monster. It works on whoever walks in or starts a turn there.");
  await f.cast("Cast Moonbeam", "Goblin");
  assert.equal(f.lost("Goblin"), 0, "nothing yet"); assert.equal(zones(f).length, 1); assert.equal(zones(f)[0].name, "Moonbeam");
  await f.turn("Goblin"); assert.equal(f.lost("Goblin"), 8, "2d10");
  await f.turn();
  assert.equal(await f.choice("Cast Moonbeam", "Goblin").then(c => c.off), undefined, "it may be cast anew, with another slot");
  await f.cast("Move Moonbeam", "Troll"); assert.equal(f.lost("Troll"), 0, "moved onto it: its own turn has to start in it");
  await f.turn("Goblin"); assert.equal(f.lost("Goblin"), 8, "the light has gone from it");
  await f.turn("Troll"); assert.equal(f.lost("Troll"), 8);
  // the hero lets it go
  await f.turn(); await f.cast("Let Moonbeam go", "Hero A"); assert.equal(zones(f).length, 0);
  assert.ok(!(f.token("Hero A").conds || []).includes("concentrating"));
});

test("a stronger slot, a made save, and one concentration at a time", ALL, async t => {
  const f = await table(t, { hero: DRUID, dice: { 10: 4 }, d20: 20 });
  await f.monster("Goblin", 0.475, 0.525); await f.fight();
  await f.cast("Moonbeam: level 4 slot", "Goblin");
  await f.turn("Goblin"); assert.equal(f.lost("Goblin"), 8, "4d10, half on a save");
  await f.turn(); await f.cast("Cast Entangle", "Goblin");
  assert.deepEqual(zones(f).map(z => z.name), ["Entangle"], "the new one ended the other");
});

test("Spirit Guardians goes with the caster, harms enemies only, and slows them", ALL, async t => {
  const f = await table(t, { hero: PRIEST });
  await f.monster("Goblin", 0.375, 0.525); await f.monster("Ogre", 0.725, 0.525); await f.put("Hero B", 0.225, 0.625); await f.fight();
  await f.cast("Cast Spirit Guardians", "Hero A"); assert.equal(f.lost("Goblin"), 0);
  await f.turn("Hero B"); assert.equal(f.hero("Hero B").hp, 90);
  await f.turn("Goblin"); assert.equal(f.lost("Goblin"), 15, "3d8");
  // the ogre walks in on its own turn:  the spirits strike it once
  await play(f, "Ogre"); assert.equal(f.lost("Ogre"), 15);
  await f.turn(); await f.send({ type: "move", id: f.id("Hero A"), x: 0.225, y: 0.375 });
  const ring = zones(f)[0].rings[0], mid = ring.reduce((n, p) => n + p[1], 0) / ring.length; assert.ok(Math.abs(mid - 0.375) < 0.01, "it came along");
});

test("Cloudkill drifts away from the caster, hides what is in it, and catches a hero too", ALL, async t => {
  const f = await table(t, { hero: MAGE });
  await f.monster("Goblin", 0.525, 0.525); await f.put("Hero B", 0.575, 0.525); await f.fight();
  await f.cast("Cast Cloudkill", "Goblin", { at: { id: f.id("Goblin") } });
  assert.deepEqual([f.lost("Goblin"), f.hero("Hero B").hp], [0, 90]);
  assert.ok(!f.one.state().tokens.some(t => t.name === "Goblin"), "nobody sees into the cloud");
  await f.turn("Hero B"); assert.equal(f.hero("Hero B").hp, 65, "5d8");
  await f.turn("Goblin"); assert.equal(f.lost("Goblin"), 25);
  await f.turn(); const c = zones(f)[0].rings[0], mid = c.reduce((n, p) => n + p[0], 0) / c.length;
  assert.ok(Math.abs(mid - 0.625) < 0.01, "ten feet on: " + mid);
});

test("Web holds whoever starts a turn in it until it breaks free or the spell ends", ALL, async t => {
  const f = await table(t, { hero: MAGE });
  await f.monster("Ogre", 0.525, 0.525); await f.fight();
  await f.cast("Cast Web", "Ogre", { at: { id: f.id("Ogre") } }); assert.deepEqual(f.token("Ogre").conds || [], []);
  await play(f, "Ogre"); assert.deepEqual(f.token("Ogre").conds, ["restrained"]);
  assert.ok(f.lines().some(e => /struggles but is held fast/.test(e.text || "")));
  await f.turn(); await f.cast("Let Web go", "Hero A"); assert.deepEqual(f.token("Ogre").conds, []);
});

test("Black Tentacles squeeze one they hold; Stinking Cloud takes the action; Grease trips", ALL, async t => {
  const f = await table(t, { hero: MAGE });
  await f.monster("Ogre", 0.525, 0.525); await f.fight();
  await f.cast("Cast Black Tentacles", "Ogre", { at: { id: f.id("Ogre") } });
  await f.turn("Ogre"); assert.equal(f.lost("Ogre"), 9); assert.deepEqual(f.token("Ogre").conds, ["restrained"]);
  await f.again(); await f.turn("Ogre"); assert.equal(f.lost("Ogre"), 18, "3d6 more, without a save");
  await f.turn(); await f.cast("Cast Stinking Cloud", "Ogre", { at: { id: f.id("Ogre") } }); assert.deepEqual(f.token("Ogre").conds, [], "the tentacles are gone");
  const x = f.token("Ogre").x; await play(f, "Ogre"); assert.ok(f.lines().some(e => /can only cough and gasp/.test(e.text || ""))); assert.ok(f.token("Ogre").x !== x, "it staggers out");
});

test("Grease and Entangle act when they are cast; Spike Growth hurts for every five feet", ALL, async t => {
  const f = await table(t, { hero: { ...DRUID, spells: DRUID.spells + ", Grease" }, dice: { 4: 2 } });
  await f.monster("Ogre", 0.525, 0.525); await f.fight();
  await f.cast("Cast Grease", "Ogre"); assert.deepEqual(f.token("Ogre").conds, ["prone"]);
  await f.again(); await f.cast("Cast Entangle", "Ogre"); assert.deepEqual(f.token("Ogre").conds.sort(), ["prone", "restrained"]);
  await f.again(); await f.cast("Cast Spike Growth", "Ogre", { at: { x: 0.525, y: 0.525 } });
  await f.as({ type: "conditions", id: f.id("Ogre"), conds: [] }).catch(() => 0);
  await play(f, "Ogre"); const walked = Math.round(Math.abs(0.525 - f.token("Ogre").x) / 0.05); assert.ok(walked > 0 && walked <= 4, "half its speed at most: " + walked);
  assert.equal(f.lost("Ogre"), walked * 4, "2d4 for each square");
});

test("Flaming Sphere burns what ends its turn beside it, and rolls into a monster", ALL, async t => {
  const f = await table(t, { hero: DRUID });
  await f.monster("Ogre", 0.525, 0.525); await f.monster("Troll", 0.525, 0.725); await f.fight();
  await f.cast("Cast Flaming Sphere", "Ogre"); assert.equal(f.lost("Ogre"), 0);
  await f.turn("Ogre"); assert.equal(f.lost("Ogre"), 0); await f.as({ type: "initNext" }); assert.equal(f.lost("Ogre"), 6, "2d6");
  await f.turn(); await f.cast("Move Flaming Sphere", "Troll"); assert.equal(f.lost("Troll"), 12, "2d6, doubled by a troll's weakness to fire");
});

test("Call Lightning strikes again on later turns without a slot", ALL, async t => {
  const f = await table(t, { hero: DRUID, dice: { 10: 4 } });
  await f.monster("Ogre", 0.525, 0.525); await f.fight();
  assert.equal(await f.choice("Call Lightning again", "Ogre"), undefined);
  await f.cast("Cast Call Lightning", "Ogre"); assert.equal(f.lost("Ogre"), 12); assert.equal(zones(f).length, 0, "nothing to draw");
  const left = async () => (await f.choice("Cast Call Lightning", "Ogre")).sub;
  await f.again(); const before = await left(); await f.cast("Call Lightning again", "Ogre"); assert.equal(f.lost("Ogre"), 24);
  await f.again(); assert.equal(await left(), before);
});

test("Wall of Fire: burns where it rises and on its hot side, is turned and ringed by the player, and hides what is behind", ALL, async t => {
  const f = await table(t, { hero: MAGE });
  await f.monster("Ogre", 0.525, 0.525); await f.monster("Goblin", 0.525, 0.425); await f.put("Hero B", 0.525, 0.625); await f.fight();
  const aim = await f.aim("Cast Wall of Fire", "Ogre"); assert.equal(aim.shape.kind, "wall"); assert.equal(aim.words, "Catches 2 monsters."); assert.equal(aim.friends, 0);
  assert.deepEqual(aim.tune.map(x => x.label), ["Turn it", "Burn the other side", "Make it a ring", "Half as long"]);
  const flat = await f.aim("Cast Wall of Fire", "Ogre", { how: { form: "line", turn: 0, side: -1, long: 30 } });
  assert.equal(flat.words, "Catches 2 monsters.", "the goblin is ten feet away on the burning side");
  const other = await f.aim("Cast Wall of Fire", "Ogre", { how: flat.tune[1].how }); assert.equal(other.words, "Catches 1 monster and Hero B.");
  await f.cast("Cast Wall of Fire", "Ogre", { at: flat.at, how: flat.how });
  assert.deepEqual([f.lost("Ogre"), f.lost("Goblin"), f.hero("Hero B").hp], [25, 0, 90], "cast: only who stands in it");
  await f.turn("Goblin"); await f.as({ type: "initNext" }); assert.equal(f.lost("Goblin"), 25, "its turn ended near the hot side");
  assert.equal(zones(f)[0].look, "fire"); assert.ok(zones(f)[0].hot);
  // raised across the way, it takes the sight of what is behind it
  await f.turn(); assert.ok(f.one.state().tokens.some(t => t.name === "Goblin"));
  assert.equal(await f.aim("Cast Wall of Force", "Hero A").then(a => a.off), "Choose a place on the map.");
  await f.cast("Cast Wall of Fire", "Hero A", { at: { x: 0.375, y: 0.525 }, how: { form: "line", turn: 90, side: 1, long: 60 } });
  assert.ok(!f.one.state().tokens.some(t => t.name === "Goblin" || t.name === "Ogre"), "behind the flames");
});

test("a wall's later burns leave nothing to dodge, not even for a hero with Evasion", ALL, async t => {
  const f = await table(t, { hero: MAGE, other: { build: make("rogue", 9, []) } }), had = f.hero("Hero B").hp;
  await f.monster("Ogre", 0.525, 0.525); await f.put("Hero B", 0.525, 0.425); await f.fight();
  await f.cast("Cast Wall of Fire", "Ogre", { at: { x: 0.525, y: 0.525 }, how: { form: "line", turn: 0, side: -1, long: 30 } });
  assert.equal(f.hero("Hero B").hp, had);
  await f.turn("Hero B"); await f.as({ type: "initNext" }); assert.equal(f.hero("Hero B").hp, had - 25);
});

test("who flies above a wall of flames looks over it, on a plain map and on one with walls and light", ALL, async t => {
  for (const walls of [null, room("open")]) {
    const f = await table(t, { hero: MAGE, walls }), sees = () => f.one.state().tokens.some(t => t.name === "Ogre");
    const fly = async (name, feet) => { await f.as({ type: "tokenFly", id: f.id(name), feet }); assert.equal(f.token(name).fly, feet); };
    await f.monster("Ogre", 0.625, 0.525); await f.fight(); assert.ok(sees());
    await f.cast("Cast Wall of Fire", "Hero A", { at: { x: 0.375, y: 0.525 }, how: { form: "line", turn: 90, side: 1, long: 60 } });
    assert.ok(!sees(), "behind the flames");
    await fly("Hero A", 20); assert.ok(!sees(), "the line down to it still passes through the flames");
    await fly("Ogre", 30); assert.ok(sees(), "both are above the wall");
  }
});

test("Wall of Force stops a walk and a shot, Wall of Ice pushes aside and cuts, a wall ends at the walls of the room", ALL, async t => {
  const f = await table(t, { hero: MAGE });
  await f.monster("Ogre", 0.525, 0.525); await f.fight();
  await f.cast("Cast Wall of Force", "Ogre"); assert.equal(f.lost("Ogre"), 0);
  const x = f.token("Ogre").x, before = zones(f)[0].rings[0]; assert.ok(before.every(p => p[0] < x), "between the ogre and the caster");
  await f.send({ type: "move", id: f.id("Hero A"), x: 0.575, y: 0.525 }); assert.ok(f.token("Hero A").x < x, "the hero does not come through");
  assert.ok((await f.card("Ogre")).choices.filter(c => /^Cast (Fireball|Disintegrate|Cloudkill)$/.test(c.label)).every(c => c.off), "and no spell does");
  await play(f, "Ogre"); const o = f.token("Ogre"); assert.ok(o.x > 0.5 || Math.abs(o.y - 0.525) > 0.4, "it did not come through");
  await f.turn(); await f.cast("Let Wall of Force go", "Hero A"); await f.cast("Cast Wall of Ice", "Ogre", { at: { id: f.id("Ogre") }, how: { form: "line", turn: 0, side: 1, long: 50 } });
  assert.equal(f.lost("Ogre"), 30, "10d6"); assert.ok(Math.abs(f.token("Ogre").y - o.y) > 0.04, "pushed to one side");
});

test("a wall that ends in the middle of the last square before the edge leaves no way by", ALL, async t => {
  const f = await table(t, { hero: MAGE });
  await summon(f, "mage", "Mage", 0.725, 0.425); await f.put("Hero B", 0.225, 0.625); await f.fight();
  // 100 feet long across a room 100 feet deep, put on the middle of a square: it ends half a square short of the upper edge
  await f.cast("Cast Wall of Force", "Hero A", { at: { x: 0.375, y: 0.525 }, how: { form: "line", turn: 90, side: 1, long: 100 } });
  const ys = zones(f)[0].rings[0].map(p => p[1]); assert.ok(Math.abs(Math.min(...ys) - 0.025) < 1e-6 && Math.max(...ys) > 0.999, "from half a square under the edge to the other edge: " + ys);
  for (let i = 0; i < 3; i++) { await play(f, "Mage"); assert.ok(f.token("Mage").x > 0.38, "round " + (i + 1) + ": it stays behind the wall, at " + f.token("Mage").x + ", " + f.token("Mage").y); }
  assert.deepEqual([f.hero("Hero A").hp, f.hero("Hero B").hp], [80, 90], "and reaches nobody");
});

test("a monster does not go out of a sealed way out and in again round the end of a wall", ALL, async t => {
  // the room ends at 0.1, with an open mouth from 0.4 to 0.6 that nobody leaves by while a monster lives
  const mouth = envelope(HALL, { walls: [seg(0.1, 0, 0.1, 0.4), seg(0.1, 0.6, 0.1, 1)], doors: [{ ...seg(0.1, 0.4, 0.1, 0.6), state: "open", exitSealed: true }] }, { doorIds: ["mouth"] });
  for (const size of [1, 2]) {
    const f = await table(t, { walls: mouth, hero: { ...MAGE, ...HUGE }, d20: 12 });
    await summon(f, "ogre", "Ogre", size === 1 ? 0.225 : 0.25, size === 1 ? 0.375 : 0.35); await f.as({ type: "update", id: f.id("Ogre"), size });
    await f.put("Hero A", 0.225, 0.725); await f.put("Hero B", 0.275, 0.775); await f.fight();
    // from a hair inside the mouth to the far edge
    await f.cast("Cast Wall of Force", "Hero A", { at: { x: 0.602, y: 0.5 }, how: { form: "line", turn: 0, side: 1, long: 100 } });
    const xs = zones(f)[0].rings[0].map(p => p[0]); assert.ok(Math.min(...xs) > 0.1 && Math.min(...xs) < 0.11 && Math.max(...xs) > 0.975, "" + xs);
    for (let i = 0; i < 4; i++) { await play(f, "Ogre"); const o = f.token("Ogre"); assert.ok(o.x > 0.1 && o.y < 0.5, `size ${size}, round ${i + 1}: ${o.x}, ${o.y}`); }
  }
});

test("the sealed way out does not bring back a low wall that a flying monster passes over", ALL, async t => {
  const pts = (l, top, r, b) => [[l, top], [r, top], [r, b], [l, b]].map(([x, y]) => ({ x, y }));
  const hall = { ...envelope(HALL, { walls: [seg(0.5, 0.6, 0.5, 1), { ...seg(0.5, 0.7, 1, 0.7), height: 3 }], doors: [{ ...seg(0.5, 0.4, 0.5, 0.6), state: "open", exitSealed: true }] }, { doorIds: ["mouth"] }),
    terrain: [{ points: pts(0, 0, 0.1, 0.1), difficultTerrain: false, obscured: false, hazard: false, elevation: 10, underFt: 9, levelId: "ledge" }] };
  const f = await table(t, { walls: hall, hero: { ...MAGE, ...HUGE }, d20: 12 });
  await summon(f, "ogre", "Ogre", 0.725, 0.825); await f.put("Hero B", 0.225, 0.625); await f.as({ type: "tokenFly", id: f.id("Ogre"), feet: 10, held: true }); await f.fight();
  await play(f, "Ogre"); assert.ok(f.token("Ogre").y < 0.7, "over the wall: " + f.token("Ogre").x + ", " + f.token("Ogre").y);
});

test("a fight that is won ends what was cast for it, and a new campaign starts without any", ALL, async t => {
  const f = await table(t, { hero: DRUID });
  await f.monster("Goblin", 0.475, 0.525, { hpMax: 1 }); await f.fight(); await f.cast("Cast Moonbeam", "Goblin");
  for (let i = 0; i < 3 && f.token("Goblin").hp > 0; i++) await f.as({ type: "initNext" });
  assert.equal(f.token("Goblin").hp, 0);
  await f.as({ type: "initEnd" }); assert.equal(zones(f).length, 0); assert.equal(Object.keys((f.watcher.state().init) || {}).length, 0);
});

test("a hero walks slowly through webs, breaks free, and cannot walk through a wall", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, attacks: [] } });
  await f.monster("Ogre", 0.725, 0.525); await f.put("Hero B", 0.225, 0.925); await f.fight();
  await f.cast("Cast Web", "Hero A", { at: { x: 0.425, y: 0.525 } });
  await f.again();
  const r = await f.send({ type: "move", id: f.id("Hero A"), x: 0.425, y: 0.525 });
  const a = f.token("Hero A"); assert.deepEqual(a.conds.filter(c => c !== "concentrating"), ["restrained"], r.message);
  assert.ok(Math.abs(a.x - 0.325) < 0.001 || Math.abs(a.x - 0.375) < 0.001, "held where it came in: " + a.x);
  await f.again(); assert.equal((await f.choice("Break free", "Hero A")).off, undefined);
});

test("a witch's Cloudkill stays on the map, works at the start of the heroes' turns and goes with the witch", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, attacks: [], hp: 400, hpMax: 400 }, other: { level: 15, hp: 400, hpMax: 400 } });
  await f.monster("Witch", 0.725, 0.525); await f.put("Hero B", 0.225, 0.625); await f.fight();
  for (let i = 0; i < 9 && !zones(f).length; i++) { await play(f, "Witch"); if (!zones(f).length) await f.as({ type: "initNext" }); }
  assert.deepEqual(zones(f).map(z => z.name), ["Cloudkill"]);
  assert.ok(f.one.state().zones.some(z => z.name === "Cloudkill"), "the players see it too");
  const hurt = f.hero("Hero A").hp + f.hero("Hero B").hp; await f.turn("Hero A"); await f.turn("Hero B"); await f.turn("Witch");
  assert.ok(f.hero("Hero A").hp + f.hero("Hero B").hp < hurt, "25 poison damage at the start of a turn in it");
  await f.as({ type: "remove", id: f.id("Witch") }); assert.equal(zones(f).length, 0, "nobody holds it any more");
});

test("Wind Wall takes a shot out of the air", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, attacks: [{ name: "Shortbow", hit: 20, dmg: "1d6+3 piercing" }] } });
  await f.monster("Ogre", 0.525, 0.525); await f.fight(); await f.cast("Cast Wind Wall", "Ogre"); await f.again();
  const hp = f.token("Ogre").hp; assert.match((await f.cast("Attack with Shortbow", "Ogre")).message, /wind throws/); assert.equal(f.token("Ogre").hp, hp);
});

test("a restart keeps what lies on the map", ALL, async t => {
  const f = await table(t, { hero: MAGE });
  await f.monster("Ogre", 0.525, 0.525); await f.fight(); await f.cast("Cast Cloudkill", "Ogre", { at: { id: f.id("Ogre") } });
  const before = zones(f); await f.restart(); f.one = await f.screen("player", "Player One", "hero-00a"); await f.now(); assert.deepEqual(zones(f), before);
  await f.turn("Ogre"); assert.equal(f.lost("Ogre"), 25);
});

// ----- walls that break, webs that burn, monsters that raise walls -----
const SWORD = [{ name: "Longsword", hit: 20, dmg: "1d8+3 slashing" }], HUGE = { hp: 400, hpMax: 400 };
test("the sections of a wall, straight and ringed, and what is left when one is gone", () => {
  const Areas = require("../engine/spell-areas.js"), Zones = require("../engine/spell-zones.js"), o = { x: 100, y: 100, z: 0 }, wall = more => ({ kind: "wall", form: "line", turn: 0, side: 1, size: 50, width: 1, height: 10, ...more }), at = (x, y) => ({ x, y, z: 0, size: 1, tall: 5 });
  assert.deepEqual([wall({}), wall({ clip: [25, 12.5] }), wall({ form: "ring", size: 20 })].map(Areas.sections), [5, 4, 6]);
  const gap = wall({ gone: [2] }); assert.deepEqual([[100, 100], [82.5, 100]].map(p => Areas.inWall(gap, o, at(...p))), [false, true]);
  assert.equal(Areas.wallLines(gap, o).length, 2); assert.equal(Zones.outlines(gap, o).rings.length, 2); assert.equal(Zones.faces(gap, o).length, 8); assert.equal(Zones.screen(gap, o).length, 4);
  const ring = wall({ form: "ring", size: 20, gone: [0] }); assert.equal(Zones.outlines(ring, o).rings.length, 1); assert.equal(Areas.inWall(ring, o, at(90, 100)), true); assert.equal(Areas.inWall(ring, o, at(108.7, 105)), false);
});

test("Wall of Ice: a sword breaks a section, fire hurts it twice, the hole lets a hero through and bites", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, ...HUGE, attacks: SWORD }, d20: 12, dice: { 10: 10 } });
  await f.monster("Ogre", 0.725, 0.525); await f.fight();
  await f.cast("Cast Wall of Ice", "Hero A", { at: { x: 0.275, y: 0.525 }, how: { form: "line", turn: 90, side: 1, long: 50 } }); const whole = zones(f); assert.equal(whole[0].rings.length, 1);
  await f.again(); const c = await f.choice("Break the Wall of Ice with Longsword", "Ogre");  assert.deepEqual([c.group, c.off || ""], ["attack", ""], "the way to the ogre is barred");
  assert.match((await f.cast("Break the Wall of Ice with Longsword", "Ogre")).message, /hits the Wall of Ice with Longsword for 8 damage!$/);
  await f.again(); const told = (await f.cast("Break the Wall of Ice with Fire Bolt", "Ogre")).message; assert.match(told, /for 60 damage! A piece of the Wall of Ice breaks and leaves freezing air behind!/, "3d10 fire, twice");
  assert.deepEqual(zones(f).map(z => [z.name, z.rings.length]), [["Wall of Ice", 2], ["Frigid Air", 1]]);
  await f.again(); const hp = f.hero("Hero A").hp, r = await f.send({ type: "move", id: f.id("Hero A"), x: 0.325, y: 0.525 });
  assert.ok(Math.abs(f.token("Hero A").x - 0.325) < 0.001, r.message); assert.equal(hp - f.hero("Hero A").hp, 15, "5d6 cold, the save missed");
  await f.cast("Let Wall of Ice go", "Hero A"); assert.equal(zones(f).length, 0, "the air goes with the wall");
});

test("Wall of Stone takes 180 damage a section; Disintegrate ends a Wall of Force", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, ...HUGE, attacks: [{ name: "Maul", hit: 20, dmg: "20d8+20 bludgeoning" }] } });
  await f.monster("Ogre", 0.725, 0.525); await f.fight();
  const how = { form: "line", turn: 90, side: 1, long: 50 }, at = { x: 0.275, y: 0.525 };
  const g = await table(t, { hero: { ...MAGE, cls: "Druid", spells: DRUID.spells, ...HUGE, attacks: [{ name: "Maul", hit: 20, dmg: "20d8+20 bludgeoning" }] } });
  await g.monster("Ogre", 0.725, 0.525); await g.fight(); await g.cast("Cast Wall of Stone", "Hero A", { at, how });
  await g.again(); assert.match((await g.cast("Break the Wall of Stone with Maul", "Hero A")).message, /for 120 damage!$/); await g.again(); assert.match((await g.cast("Break the Wall of Stone with Maul", "Hero A")).message, /A piece of the Wall of Stone breaks!$/);
  assert.equal(zones(g)[0].rings.length, 2);
  await f.cast("Cast Wall of Force", "Hero A", { at, how }); await f.again();
  assert.equal((await f.card("Hero A")).choices.some(c => /^Break the Wall of Force/.test(c.label)), false, "no blow hurts it");
  assert.match((await f.cast("Disintegrate the Wall of Force", "Hero A")).message, /thin green ray/); assert.equal(zones(f).length, 0);
});

test("Disintegrate does not reach a Wall of Force through a wall of the room", ALL, async t => {
  const f = await table(t, { walls: room("closed"), hero: { ...MAGE, ...HUGE } }); // (a wall at 0.5 with a closed door)
  await f.monster("Ogre", 0.725, 0.525); await f.fight();
  await f.cast("Cast Wall of Force", "Hero A", { at: { x: 0.4, y: 0.525 }, how: { form: "line", turn: 90, side: 1, long: 20 } }); await f.again();
  const offered = async () => (await f.card("Hero A")).choices.some(c => c.label === "Disintegrate the Wall of Force");
  assert.equal(await offered(), true, "on this side"); await f.put("Hero A", 0.625, 0.525); assert.equal(zones(f).length, 1); assert.equal(await offered(), false, "from the next room");
});

test("webs burn where fire touches them: a round of fire, then they are gone and hold nobody", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, ...HUGE }, dice: { 4: 2 } });
  await f.monster("Ogre", 0.525, 0.525); await f.fight(); await f.cast("Cast Web", "Ogre", { at: { id: f.id("Ogre") } });
  await f.turn("Ogre"); assert.ok(f.token("Ogre").conds.includes("restrained")); await f.turn(); const lost = f.lost("Ogre");
  await f.cast("Cast Fire Bolt", "Ogre"); assert.ok(f.lines().some(e => /The Web catches fire!/.test(e.text || ""))); assert.ok(zones(f)[0].hot.length >= 1);
  const now = f.lost("Ogre"); assert.ok(now > lost); await f.turn("Ogre"); assert.equal(f.lost("Ogre") - now, 4, "2d4 at the start of its turn in the fire");
  await f.turn(); assert.equal(zones(f)[0].hot, undefined); assert.ok(zones(f)[0].rings.length > 1, "holes in it"); assert.ok(!f.token("Ogre").conds.includes("restrained"), "nothing holds it");
  await f.cast("Cast Fireball", "Ogre", { at: { id: f.id("Ogre") } }); await f.again(); assert.equal(zones(f).length, 0, "burned to the last thread");
});

test("a player sets webs alight with Fire Bolt", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, ...HUGE } });
  await f.monster("Ogre", 0.825, 0.525); await f.fight(); await f.cast("Cast Web", "Hero A", { at: { x: 0.475, y: 0.525 } }); await f.again();
  assert.match((await f.cast("Burn webs with Fire Bolt", "Hero A", { at: { x: 0.225, y: 0.925 } })).message, /no webs/);
  await f.cast("Burn webs with Fire Bolt", "Hero A", { at: { x: 0.425, y: 0.525 } }); assert.ok(zones(f)[0].hot.length);
});

const summon = async (f, id, name, x, y) => { await f.as({ type: "encounterBuild", hidden: false, entries: [{ monster: "srd-5-1:monster:" + id, count: 1 }] }); await f.put(name, x, y); };
const until = async (f, name) => { for (let i = 0; i < 6 && !zones(f).length; i++) { await play(f, name); if (!zones(f).length) await f.as({ type: "initNext" }); } };
test("a pit fiend raises a Wall of Fire on the heroes, an archmage parts them with a Wall of Force", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, ...HUGE }, other: { ...HUGE } });
  await summon(f, "pit-fiend", "Pit Fiend", 0.725, 0.525); await f.put("Hero B", 0.225, 0.625); await f.fight(); const hp = f.hero("Hero A").hp + f.hero("Hero B").hp;
  await until(f, "Pit Fiend"); assert.deepEqual(zones(f).map(z => z.name), ["Wall of Fire"]); assert.ok(f.hero("Hero A").hp + f.hero("Hero B").hp < hp);
  const g = await table(t, { hero: { ...MAGE, ...HUGE }, other: { ...HUGE } });
  await summon(g, "archmage", "Archmage", 0.725, 0.525); await g.put("Hero B", 0.625, 0.525); await g.fight(); await until(g, "Archmage");
  assert.deepEqual(zones(g).map(z => z.name), ["Wall of Force"]); const [a, b] = zones(g)[0].rings[0], side = n => { const t = g.token(n); return Math.sign((b[0] - a[0]) * (t.y - a[1]) - (b[1] - a[1]) * (t.x - a[0])); };
  assert.notEqual(side("Hero A"), side("Hero B"), "between the two heroes"); assert.ok(new Set(["Hero A", "Hero B"].map(side)).has(side("Archmage")));
});

test("an ice devil's own wall has armor class 5 and falls with it; a monster shut in hacks its way out", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, ...HUGE }, other: { ...HUGE }, dice: { 10: 10 } });
  await summon(f, "ice-devil", "Ice Devil", 0.725, 0.525); await f.put("Hero B", 0.225, 0.625); await f.fight(); await until(f, "Ice Devil");
  assert.deepEqual(zones(f).map(z => z.name), ["Wall of Ice"]); await f.turn();
  await f.cast((await f.card("Hero A")).choices.find(c => /^Break the Wall of Ice with Fire Bolt/.test(c.label)).label, "Hero A"); assert.deepEqual(zones(f).map(z => z.name), ["Wall of Ice", "Frigid Air"]);
  await f.as({ type: "remove", id: f.id("Ice Devil") }); assert.equal(zones(f).length, 0, "the freezing air goes too");
  const g = await table(t, { hero: { ...MAGE, ...HUGE }, d20: 18 });
  await summon(g, "ogre", "Ogre", 0.525, 0.525); await g.fight(); await g.cast("Cast Wall of Ice", "Ogre", { at: { id: g.id("Ogre") }, how: { form: "ring", turn: 0, side: 1, long: 20 } });
  await play(g, "Ogre"); assert.ok(g.lines().some(e => /The ogre hacks at the Wall of Ice for \d+ damage/i.test(e.text || "")), g.lines().slice(-4).map(e => e.text).join(" | "));
});

test("a fog grows with its slot; a strong wind blows clouds away, a Stinking Cloud by the caster's next turn", ALL, async t => {
  const f = await table(t, { hero: MAGE, other: { ...MAGE, hp: 90, hpMax: 90 } });
  await f.monster("Goblin", 0.475, 0.525); await f.put("Hero B", 0.225, 0.625); await f.fight();
  await f.cast("Fog Cloud: level 2 slot", "Goblin");
  const ring = zones(f)[0].rings[0].map(p => p[0]); assert.ok(Math.abs(Math.max(...ring) - Math.min(...ring) - 0.8) < 0.02, "40 feet each way from a level 2 slot");
  await f.turn("Hero B"); await f.two("Cast Gust of Wind", "Hero B", { at: { x: 0.225, y: 0.05 } }); assert.equal(zones(f).length, 1, "the fog is gone, the wind blows on");
  await f.turn(); await f.cast("Cast Stinking Cloud", "Goblin"); assert.equal(zones(f).length, 2, "the wind blows the other way");
  await f.turn("Hero B"); await f.two("Turn Gust of Wind", "Hero B", { at: { x: 0.475, y: 0.525 } }); assert.equal(zones(f).length, 2, "it is torn, and there until the caster's next turn");
  await f.turn(); assert.deepEqual(zones(f).map(z => z.name), ["Gust of Wind"]);
  await f.cast("Cast Cloudkill", "Goblin"); assert.deepEqual(zones(f).map(z => z.name), ["Gust of Wind"], "it does not even gather");
  assert.ok(!(f.token("Hero A").conds || []).includes("concentrating"));
});

test("Shatter breaks what it reaches of a wall, and hurts who stands there", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, ...HUGE }, dice: { 8: 8, 10: 1 } });
  await f.monster("Ogre", 0.725, 0.525); await f.monster("Goblin", 0.225, 0.375); await f.fight();
  const how = { form: "line", turn: 90, side: 1, long: 50 }; await f.cast("Cast Wall of Ice", "Hero A", { at: { x: 0.275, y: 0.525 }, how }); await f.again();
  const aim = await f.aim("Break the Wall of Ice with Shatter", "Ogre"); assert.ok(Math.abs(aim.at.x - 0.27) < 0.02, "put on the wall"); assert.equal(aim.off, undefined);
  const told = (await f.cast("Break the Wall of Ice with Shatter", "Ogre", { at: { x: 0.265, y: 0.425 } })).message; assert.match(told, /The Wall of Ice takes 24 damage in 3 places!/); assert.equal(f.lost("Goblin"), 24); assert.equal(f.lost("Ogre"), 0);
  await f.again(); assert.match((await f.cast("Break the Wall of Ice with Shatter", "Hero A", { at: { x: 0.265, y: 0.425 } })).message, /takes 24 damage in 3 places! A piece of the Wall of Ice breaks and leaves freezing air behind!/);
  // cast at a monster beside the wall it does the same
  await f.again(); await f.put("Goblin", 0.225, 0.675); assert.match((await f.cast("Cast Shatter", "Goblin")).message, /The Wall of Ice takes 24 damage/);
});

test("Shatter on a wall with a stronger slot does the damage of that slot", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, ...HUGE, spells: "Spell slots: one level 3, one level 6. Wall of Ice, Shatter" }, dice: { 8: 5, 10: 1 } });
  await f.monster("Ogre", 0.725, 0.525); await f.fight(); await f.cast("Cast Wall of Ice", "Hero A", { at: { x: 0.275, y: 0.525 }, how: { form: "line", turn: 90, side: 1, long: 50 } });
  await f.again(); assert.equal((await f.choice("Break the Wall of Ice with Shatter", "Hero A")).sub, "Uses a level 3 slot");
  assert.match((await f.cast("Break the Wall of Ice with Shatter", "Hero A")).message, /takes 20 damage/, "4d8");
});

test("Storm of Vengeance: thunder, acid, six bolts, hail, then wind and rain that hides everything", ALL, async t => {
  const f = await table(t, { hero: { ...DRUID, ...HUGE }, other: { hp: 400, hpMax: 400 }, d20: 9 });
  await f.monster("Goblin", 0.475, 0.525); await f.monster("Ogre", 0.725, 0.525); await f.put("Hero B", 0.225, 0.725); await f.fight();
  const aim = await f.aim("Cast Storm of Vengeance", "Goblin"); assert.match(aim.words, /2 monsters/); assert.match(aim.words, /YOU/); assert.match(aim.words, /Hero B/);
  await f.cast("Cast Storm of Vengeance", "Goblin"); assert.deepEqual([f.lost("Goblin"), f.lost("Ogre")], [6, 6], "2d6 thunder"); assert.ok(f.token("Ogre").conds.includes("deafened"));
  await f.again(); assert.equal(f.lost("Goblin"), 9, "1d6 acid");
  const b = f.hero("Hero B").hp;
  await f.again(); assert.equal(f.lost("Goblin"), 9, "the bolts wait for the caster");
  await f.cast("Call down a lightning bolt", "Goblin"); assert.equal(f.lost("Goblin"), 24, "10d6, half on a save"); await f.send({ type: "fightDo", targetId: f.id("Goblin"), key: "zone:storm-of-vengeance:bolt" }); assert.equal(f.lost("Goblin"), 24, "never twice on one");
  await f.as({ type: "initNext" }); assert.equal(f.lost("Ogre"), 39, "the others fall as the turn ends"); assert.equal(f.hero("Hero B").hp, b, "on enemies only");
  await f.turn(); assert.equal(f.lost("Goblin"), 30, "2d6 hail");
  await f.again(); assert.equal(f.lost("Goblin"), 33, "1d6 cold"); assert.equal(zones(f)[0].look, "ice");
  assert.equal(await f.card("Goblin"), undefined, "nobody sees far in it"); await f.put("Goblin", 0.275, 0.525); assert.ok(await f.card("Goblin"), "one right beside the hero can still be fought");
});

test("Prismatic Wall: seven layers for an enemy that goes through, nothing for a friend, and its sight blinds", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, ...HUGE }, dice: { 10: 1, 6: 1 } });
  await f.monster("Ogre", 0.525, 0.525); await f.monster("Goblin", 0.925, 0.925); await f.fight();
  const how = { form: "line", turn: 90, side: 1, long: 90 };
  const no = await f.aim("Cast Prismatic Wall", "Ogre", { at: { x: 0.525, y: 0.525 }, how }); assert.match(no.off, /fails where somebody stands/);
  await f.cast("Cast Prismatic Wall", "Ogre", { at: { x: 0.4, y: 0.525 }, how }); assert.equal(zones(f).length, 1);
  await f.again(); assert.equal(await f.card("Ogre"), undefined, "nobody sees through it"); assert.match((await f.aim("Cast Web", "Hero A", { at: { x: 0.6, y: 0.525 } })).off, /in the way/, "and no spell goes through the indigo light");
  assert.ok(f.token("Ogre").conds.includes("blinded"), "it stood within 20 feet as its turn began"); assert.ok(!(f.token("Goblin").conds || []).includes("blinded"));
  const hp = f.hero("Hero A").hp; await f.send({ type: "move", id: f.id("Hero A"), x: 0.425, y: 0.525 }); assert.equal(f.hero("Hero A").hp, hp); assert.ok(f.token("Hero A").x > 0.4, "the caster walks through"); await f.again();
  await f.send({ type: "move", id: f.id("Hero A"), x: 0.275, y: 0.525 });
  // the ogre goes through: five kinds of harm, held by the sixth
  await f.turn("Ogre"); await f.walk("Ogre", 0.325, 0.525); assert.equal(f.lost("Ogre"), 50, "five times 10d6"); assert.ok(f.token("Ogre").conds.includes("restrained"));
  await f.turn(); assert.ok(f.token("Ogre").hp <= 0, "the violet light sends it to another world");
});

test("a Prismatic Wall falls layer by layer: cold, wind, force, Passwall", ALL, async t => {
  const f = await table(t, { hero: { ...MAGE, ...HUGE }, other: MAGE, dice: { 8: 5 } });
  await f.monster("Ogre", 0.725, 0.525); await f.put("Hero B", 0.225, 0.625); await f.fight();
  await f.cast("Cast Prismatic Wall", "Hero A", { at: { x: 0.4, y: 0.525 }, how: { form: "line", turn: 90, side: 1, long: 90 } }); const saved = () => f.lines().map(l => l.text || "").join(" ");
  await f.monster("Goblin", 0.325, 0.525); await f.again(); await f.cast("Cast Cone of Cold", "Goblin"); assert.match(saved(), /The red layer of the Prismatic Wall is gone/);
  await f.turn("Hero B"); await f.two("Cast Gust of Wind", "Goblin"); assert.match(saved(), /The orange layer of the Prismatic Wall is gone/);
  await f.turn(); assert.equal(await f.choice("Take down the green layer with Passwall", "Hero A"), undefined, "the yellow one comes first");
});

test("the indigo light turns to stone after three failed saves, and lets go after three made ones", () => {
  const run = made => {
    const m = { id: "m", map: "a", name: "Troll", hp: 50, conds: ["restrained"] }, state = { tokens: [m], zones: [], timed: [{ tokenId: "m", map: "a", cond: "restrained", abil: "con", dc: 15, stone: { won: 0, lost: 0 } }] };
    const play = require("../engine/zone-play.js").create({ state: () => state, sheetOf: () => null, isFoe: () => true, standing: () => true, shrugs: () => false, capital: s => s, spoken: () => "The troll", say() {}, table() {}, save: () => ({ nat: 1, made: () => made }),
      lift: (t, c) => { t.conds = t.conds.filter(x => x !== c); state.timed = []; } });
    const seen = []; for (let i = 0; i < 4; i++) { play.turn("a", { tokenId: "m" }, "end"); seen.push(m.conds.join()); } return seen;
  };
  assert.deepEqual(run(false), ["restrained", "restrained", "petrified", "petrified"]); assert.deepEqual(run(true), ["restrained", "restrained", "", ""]);
});
