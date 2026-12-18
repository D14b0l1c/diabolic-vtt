// A room check row may give dc "monster": the save DC of the room's lair monster at the campaign's level, worked out from the
// monster's own profile (scaling.dc) by Scaling.saveDC, with the formula shown to the DM. No campaign names are read here.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const Scaling = require("../client/scaling.js");
const client = name => fs.readFileSync(path.join(__dirname, "..", "client", name), "utf8");
const profiles = fs.readdirSync(path.join(__dirname, "..", "monster-profiles")).filter(f => f.endsWith(".json"))
  .map(f => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "monster-profiles", f), "utf8")));

const standard = { name: "Standard", scaling: { dc: { base: 10, levelDivisor: 2 } } };
const plusOne = { name: "Plus One", scaling: { dc: { base: 11, levelDivisor: 2 } } };

test("the standard formula: 10 + floor(L/2)", () => {
  assert.deepStrictEqual([1, 2, 5, 9, 20].map(L => Scaling.saveDC(standard, L).dc), [10, 11, 12, 14, 20]);
  assert.strictEqual(Scaling.saveDC(standard, 5).formula, "10 + floor(L/2)");
});

test("a profile's own formula: 11 + floor(L/2), rounding down", () => {
  assert.deepStrictEqual([1, 2, 5, 9, 20].map(L => Scaling.saveDC(plusOne, L).dc), [11, 12, 13, 15, 21]);
  assert.strictEqual(Scaling.saveDC(plusOne, 5).formula, "11 + floor(L/2)");
});

test("no formula, or a bad one, is the shared baseline; the level is kept to 1-20", () => {
  for (const p of [null, {}, { scaling: {} }, { scaling: { dc: { base: "x" } } }, { scaling: { dc: { base: 12, levelDivisor: 0 } } }])
    assert.deepStrictEqual(Scaling.saveDC(p, 7), { L: 7, dc: 13, formula: "10 + floor(L/2)" });
  assert.strictEqual(Scaling.saveDC({ scaling: { dc: { base: 12 } } }, 7).dc, 15, "a base without a divisor divides by 2");
  assert.deepStrictEqual([0, 25, "x"].map(L => Scaling.saveDC(standard, L).L), [1, 20, 1]);
});

test("the monster DC is always the DC the monster's stat block shows, for every shipped profile and level", () => {
  assert.ok(profiles.length > 0);
  assert.ok([10, 11].every(b => profiles.some(p => Scaling.saveDC(p, 1).formula === b + " + floor(L/2)")), "both formulas are shipped");
  for (const p of profiles) for (let L = 1; L <= 20; L++) assert.strictEqual(Scaling.saveDC(p, L).dc, Scaling.build(p, L).dc, p.name + " L " + L);
});

// the DM's check list (client/room-check-controls.js), run on a made-up catalog
function checkList({ map, monsters, cache, pack }) {
  const src = client("room-check-controls.js"), body = src.slice(0, src.indexOf("function loadRoomChecks()"));
  const fetched = [];
  const ctx = {
    Scaling, SKILLS: [["Perception", "wis"]], profCache: cache || {}, viewMap: () => map,
    lairMonster: url => (monsters || {})[url] || null, packStats: () => pack || null,
    fetch: u => { fetched.push(u); return new Promise(() => {}); }, renderRoomCheckDetail: () => {}
  };
  vm.runInNewContext(body + "\nthis.out={roomCheckValid,roomCheckDC,roomCheckMonsterDC};", ctx);
  return { ...ctx.out, fetched };
}
const row = dc => ({ label: "Twist", kind: "save", ability: "dex", skills: [], dc, trigger: "t", success: "s", failure: "f" });

test("the check list accepts dc monster and nothing else new", () => {
  const { roomCheckValid } = checkList({});
  assert.ok(roomCheckValid(row("monster")));
  for (const dc of ["easy", "hard", 15]) assert.ok(roomCheckValid(row(dc)));
  for (const dc of ["boss", "Monster", 0, 31, null]) assert.ok(!roomCheckValid(row(dc)), String(dc));
});

test("the check list works the monster DC out from the room's lair monster and shows the formula", () => {
  const monsters = { "/a": { name: "Brute", profile: "/p/brute.json" }, "/b": { name: "Trickster", profile: "/p/trickster.json" } };
  const cache = { Brute: standard, Trickster: plusOne };
  let c = checkList({ map: "/a", monsters, cache });
  assert.deepStrictEqual({ ...c.roomCheckMonsterDC(5) }, { dc: 12, formula: "Brute's save DC 10 + floor(L/2), L 5" });
  c = checkList({ map: "/b", monsters, cache });
  assert.deepStrictEqual({ ...c.roomCheckMonsterDC(5) }, { dc: 13, formula: "Trickster's save DC 11 + floor(L/2), L 5" });
  assert.strictEqual(c.roomCheckMonsterDC(20).dc, 21);
  // a monster with no profile at all has the baseline
  c = checkList({ map: "/c", monsters: { "/c": { name: "Plain", profile: null } }, cache: {} });
  assert.strictEqual(c.roomCheckMonsterDC(4).dc, 12);
  // a pack profile gives its stat line's DC
  c = checkList({ map: "/d", monsters: { "/d": { name: "Beast", pack: true } }, pack: { L: 3, dc: 14 } });
  assert.deepStrictEqual({ ...c.roomCheckMonsterDC(3) }, { dc: 14, formula: "Beast's stat line at L 3" });
});

test("on a map with no lair monster the check list says so, and while the profile loads it waits", () => {
  let c = checkList({ map: "/hall", monsters: {} });
  assert.match(c.roomCheckMonsterDC(5).error, /no lair monster/);
  c = checkList({ map: "/a", monsters: { "/a": { name: "Brute", profile: "/p/brute.json" } }, cache: {} });
  assert.match(c.roomCheckMonsterDC(5).error, /Loading Brute's profile/);
  c.roomCheckMonsterDC(5);
  assert.deepStrictEqual(c.fetched, ["/p/brute.json"], "the profile is asked for once");
  assert.ok(!/Halloween|Clown|Troll/.test(client("room-check-controls.js") + Scaling.saveDC.toString()), "no campaign names in the resolver");
});
