// The bundled campaign's structured room data must stay loadable and must only name rooms that exist.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const camp = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
const lairs = fs.readdirSync(path.join(camp, "Lairs")).filter(f => f.endsWith(".md")).map(f => f.slice(0, -3));
const load = f => JSON.parse(fs.readFileSync(path.join(camp, "content", f), "utf8"));
const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
const SKILLS = ["Acrobatics", "Animal Handling", "Arcana", "Athletics", "Deception", "History", "Insight", "Intimidation", "Investigation", "Medicine", "Nature", "Perception", "Performance", "Persuasion", "Religion", "Sleight of Hand", "Stealth", "Survival"];

test("room checks: every room exists and every row is well formed", () => {
  const p = load("room-checks.json");
  assert.strictEqual(p.version, 1);
  for (const [room, rows] of Object.entries(p.rooms)) {
    if (room !== "*") assert.ok(lairs.includes(room), "unknown room " + room);
    for (const r of rows) {
      assert.ok(r.label && r.label.length <= 90, room + ": label");
      assert.ok(["check", "save"].includes(r.kind), r.label + ": kind");
      assert.ok(ABIL.includes(r.ability), r.label + ": ability");
      assert.ok(r.skills.every(s => s === "" || SKILLS.includes(s)), r.label + ": skills");
      assert.ok(["easy", "medium", "hard"].includes(r.dc) || (Number.isInteger(r.dc) && r.dc >= 1 && r.dc <= 30), r.label + ": dc");
      if (r.kind === "save") assert.strictEqual(r.skills.length, 0, r.label + ": a save has no skill");
      for (const k of ["trigger", "success", "failure"]) assert.strictEqual(typeof r[k], "string", r.label + ": " + k);
    }
  }
  assert.strictEqual(lairs.filter(l => !/^00/.test(l) && !p.rooms[l]).length, 0, "every lair has checks");
});

test("room scenes: rooms exist, dice use the campaign's H dice, arrival points are on the map", () => {
  const p = load("room-scenes.json");
  assert.strictEqual(p.version, 1);
  for (const [room, s] of Object.entries(p.rooms)) {
    assert.ok(lairs.includes(room), "unknown room " + room);
    assert.ok(s.player && s.player.length < 400 && !/\bDC\b|\bHP\b/.test(s.player), room + ": the player line gives no numbers away");
    for (const r of s.rolls || []) assert.match(r.dice, /^(H ?d(4|6|8|10|12)|\d+d\d+([+-]\d+)?)$/, room + ": " + r.label);
    if (s.arrival) { assert.strictEqual(s.arrival.y.length, 2); for (const v of [...s.arrival.x, ...s.arrival.y]) assert.ok(v >= 0 && v <= 1); }
  }
});

test("no room is hardcoded in the tabletop code", () => {
  for (const f of ["server.js", ...fs.readdirSync(path.join(__dirname, "..", "client")).filter(f => f.endsWith(".js")).map(f => "client/" + f)]) {
    const t = fs.readFileSync(path.join(__dirname, "..", f), "utf8");
    for (const l of lairs) if (!/^00/.test(l)) assert.ok(!t.includes(l), f + " names " + l);
  }
});
