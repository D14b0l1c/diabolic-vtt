// Run from repository root: node --test app/tests/campaign-categories.test.js
// What the two campaigns publish beside their monsters (campaigns/<id>/content/collection.json): each thing in the category of the rules
// that it belongs to, with what it does as data. The tabletop goes on reading its own files, so here the numbers of both are compared:
// change one without the other and a test below fails.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Contract = require("../engine/content-contract.js");
const ContentEffects = require("../engine/content-effects.js");
const Packs = require("../engine/built-in-packs.js");
const EssencePowers = require("../engine/essence-powers.js");
const BuiltIn = require("../storage/built-in.js");

const ROOT = path.join(__dirname, "../.."), WINTER = "winter-wonderland", HALLOWEEN = "halloween-haunted-mansion", BOTH = [HALLOWEEN, WINTER];
const loaded = Object.fromEntries(BuiltIn.load().map(c => [c.id, c])), skip = BOTH.some(id => !loaded[id].pack) && "a campaign is not in this checkout";
const at = (id, f) => path.join(ROOT, "campaigns", id, f), content = (id, f) => JSON.parse(fs.readFileSync(at(id, "content/" + f), "utf8"));
const of = (id, ...kinds) => loaded[id].pack.entries.filter(e => kinds.includes(e.kind)), get = (id, kind, n) => of(id, kind).find(e => e.name === n || e.id === n);
const effect = (e, kind) => e.data.effects.filter(x => x.kind === kind), slug = ContentEffects.slug;
// the value of a field at a level: what the effect says itself, then what its levels change
const when = (x, field, level) => (x.levels || []).filter(l => l.level <= level && l[field] !== undefined).at(-1)?.[field] ?? x[field];

test("each kind of thing is where the rules have it, and what no rule knows is the campaign's own", { skip }, () => {
  const n = id => Object.fromEntries(Object.entries(loaded[id].kinds).sort());
  assert.deepEqual(n(HALLOWEEN), { ability: 27, item: 59, "magic-item": 31, mechanic: 66, monster: 20, npc: 4, trap: 51 });
  assert.deepEqual(n(WINTER), { ability: 71, feat: 30, item: 2, "magic-item": 41, mechanic: 49, monster: 23, npc: 31, trap: 2 });
  for (const id of BOTH) for (const e of of(id, "ability", "magic-item", "trap", "mechanic")) {
    if (["Sacred relic", "Corrupted weapon"].includes(e.data.type)) continue; // (as they were in 1.1.0)
    assert.ok(e.data.text && fs.existsSync(at(id, e.data.from)), `${e.id}: the file it comes from`);
    for (const x of e.data.effects || []) assert.ok(!x.from || fs.existsSync(at(id, x.from)), `${e.id}: ${x.from}`);
    assert.ok(e.kind === "mechanic" ? e.data.group : e.data.effects.length, e.id);
    assert.ok(e.kind !== "magic-item" || e.data.category === "wondrous item" && /^Wondrous item/.test(e.data.type), e.id);
  }
});

test("a player's list tells nothing that the players have not found", { skip }, () => {
  const open = id => of(id, "ability", "trap", "mechanic", "magic-item", "npc", "feat", "monster").filter(e => !e.dmOnly);
  assert.deepEqual([...new Set(open(HALLOWEEN).map(e => e.data.from))], ["Handouts/Tricks-or-Treats.md"]);
  assert.deepEqual(open(WINTER).map(e => e.data.type), Array(5).fill("Sacred relic")); // as in 1.1.0
});

// The 1.1.0 of the Halloween campaign, made again from the entries of today: its digest is the one it was published with.
const FIRST = { [HALLOWEEN]: "sha256:5079f1f937d8b837ac3745c8d751b486f0a73d83f795d3b713bc571a7f2774ae" };
const earlier = id => {
  const were = require("./fixtures/campaign-entries-1.1.0.json")[id], { pack } = loaded[id];
  return { ...pack, packVersion: "1.1.0", license: { ...pack.license, attribution: pack.license.attribution.replace("items, magic items, feats, powers, traps and rules", "items and feats") }, entries: pack.entries.filter(e => Object.hasOwn(were, e.kind + ":" + e.id)) };
};
// Winter Wonderland's 1.3.0 has other numbers for these, and for nothing else.
const CHANGED = ["avarice-golem", "corrupted-elf", "corrupted-nutcracker", "ember-imp", "fallen-star-sentinel", "frostbound-nymph", "frostwind-specter", "frozen-heart-elemental", "gift-mimic", "hollow-spirit", "ice-revenant", "molten-toy-soldier", "screaming-caroller", "weeping-harpy", "wraith-of-despair", "wrath-elemental"].map(n => "monster:" + n);
test("every entry of the version before is there as it was, so whatever names one finds it", { skip }, () => {
  for (const id of BOTH) {
    const were = require("./fixtures/campaign-entries-1.1.0.json")[id], now = new Map(loaded[id].pack.entries.map(e => [e.kind + ":" + e.id, e]));
    for (const k of id === WINTER ? CHANGED : []) assert.ok(now.has(k) && Contract.digestOf(Contract.canonicalJson(now.get(k))).slice(7, 23) !== were[k], k);
    for (const [k, digest] of Object.entries(were)) if (id !== WINTER || !CHANGED.includes(k)) assert.equal(now.has(k) && Contract.digestOf(Contract.canonicalJson(now.get(k))).slice(7, 23), digest, `${id}:${k} changed, so HOLDS in built-in-packs.js is no longer true`);
    if (id === HALLOWEEN) assert.equal(Contract.packDigest(earlier(id), { builtIn: true }), FIRST[id], id);
    assert.deepEqual([["1.0.0"], ["1.1.0"], ["1.2.0"], ["2.0.0"]].map(v => Packs.accepts(id, v, loaded[id].version)), id === WINTER ? [false, false, false, false] : [true, true, true, false]);
  }
});

test("a thing whose kind was wrong has an entry of the right one, with the same id and name", { skip }, () => {
  const pairs = of(HALLOWEEN, "magic-item", "mechanic").filter(e => e.data.replaces);
  assert.equal(pairs.length, 42);
  for (const e of pairs) assert.deepEqual([e.data.replaces, e.name, !!e.dmOnly], [`${HALLOWEEN}:item:${e.id}`, get(HALLOWEEN, "item", e.id).name, !!get(HALLOWEEN, "item", e.id).dmOnly]);
  // every link leads to an entry of the same campaign
  for (const id of BOTH) for (const e of loaded[id].pack.entries) for (const l of ContentEffects.links(e.data)) { const k = Contract.parseKey(l.ref); assert.ok(k.namespace === id && of(id, k.kind).some(x => x.id === k.id), `${e.id}: ${l.ref}`); }
});

// ---------- the numbers of the tables and of the tabletop ----------
test("candy: the same changes as in candy.json", { skip }, () => {
  const { treats, tricks } = content(HALLOWEEN, "candy.json"), STAT = { speed: "speed", ac: "ac", attack: "attack", crit: "criticalThreshold" }, ABIL = ["str", "dex", "con", "int", "wis", "cha"];
  for (const [list, kind] of [[treats, "magic-item"], [tricks, "mechanic"]]) for (const c of list) {
    const e = get(HALLOWEEN, kind, c.name), [x, ...more] = e.data.effects;
    assert.deepEqual([more.length, x.usedUp], [0, true], c.name);
    if (c.restore) { assert.deepEqual([x.kind, x.plus, x.range], ["heal", "the full hit point maximum", 5]); continue; }
    // one more on the critical range is one less on the roll that is needed
    assert.deepEqual([x.kind, [x.stat].flat(), x.value, x.stack, x.duration.event], ["add", c.stat === "random" ? ABIL.map(a => "ability." + a) : [ABIL.includes(c.stat) ? "ability." + c.stat : STAT[c.stat]], c.stat === "crit" ? -c.delta : c.delta, "cumulative", "campaign-end"], c.name);
  }
});

test("essences: the same powers as the Power lines that the tabletop reads", { skip }, () => {
  const notes = fs.readFileSync(at(HALLOWEEN, "Handouts/Essence.md"), "utf8").split(/^### \d+\. /m).slice(1);
  assert.equal(notes.length, 20);
  for (const note of notes) {
    const name = note.split("\n")[0].trim(), p = EssencePowers.normalize(JSON.parse(/^Power: `(.*)`/m.exec(note)[1])), e = get(HALLOWEEN, "magic-item", name), b = p.button, all = e.data.effects;
    const rolls = effect(e, "roll-mode"), used = all.filter(x => x.uses);
    assert.ok(all.every(x => x.stack === "unique"), name);
    assert.deepEqual(rolls.filter(x => x.roll.startsWith("check.")).map(x => x.roll.slice(6)), (p.advantage?.checks || []).map(slug), name);
    assert.deepEqual([rolls.filter(x => x.roll === "save").map(x => x.when), rolls.some(x => x.roll === "death-save")], [(p.advantage?.saves || []).map(c => "against becoming " + c), !!p.advantage?.deathSaves], name);
    assert.deepEqual([effect(e, "defense").flatMap(x => x.damage), effect(e, "condition-immunity").map(x => x.id), effect(e, "grant").filter(x => x.category === "skill").map(x => x.id)], [p.resist || [], p.immune || [], (p.proficient || []).map(slug)], name);
    assert.deepEqual(effect(e, "damage").map(x => [x.dice, x.damage]), [p.damage, b?.kind === "damage" && b].filter(Boolean).map(d => [d.dice, d.type]), name);
    assert.equal(all.find(x => x.when === "a critical hit")?.value ?? 0, p.critDice || 0, name);
    assert.deepEqual(used.map(x => [x.uses, x.recharge]), b?.per === "day" ? [[1, "long rest"]] : [], name);
    if (b) assert.deepEqual({ reroll: x => [x.kind, x.roll], spell: x => x.id, learn: x => x.highest, stabilize: x => x.range, condition: x => [x.id, x.duration.rounds, x.range], damage: x => x.dice, regen: x => [x.dice, x.duration.rounds] }[b.kind](b.kind === "learn" ? all[0] : used[0]),
      { reroll: ["reroll", "attack"], spell: b.spell, learn: b.maxLevel, stabilize: b.feet, condition: [b.cond, b.rounds, b.feet], damage: b.dice, regen: [b.dice, b.rounds] }[b.kind], name);
  }
});

test("the villain: the same powers as villain-powers.json, at each of the three tiers", { skip }, () => {
  const { powers } = content(HALLOWEEN, "villain-powers.json"), H = "half the level, rounded up", tier = (v, i) => Array.isArray(v) ? v[i] : v;
  const dice = d => d && d.replace(/^(\d*)H/, (_, n) => n || "1"), LEVELS = [1, 5, 11];
  for (const p of Object.values(powers)) {
    const e = get(HALLOWEEN, "ability", p.power), hurt = effect(e, "damage"), cond = effect(e, "condition");
    assert.equal(e.data.partOf, HALLOWEEN + ":npc:umbraeth");
    assert.ok(hurt.every(x => x.times === H), p.power);
    LEVELS.forEach((level, i) => {
      const there = hurt.filter(x => (x.level ?? 1) <= level).map(x => [when(x, "dice", level), x.damage]), want = [p.rider, p.move, p.ranged, p.back].filter(r => r?.dice && tier(r.dice, i)).map(r => [dice(tier(r.dice, i)), r.type]);
      assert.deepEqual(there, want, `${p.power} at level ${level}`);
      const got = cond.filter(x => (x.level ?? 1) <= level).at(-1), c = p.rider?.cond ? p.rider : p.move?.cond ? p.move : p.strike;
      assert.equal(got?.id, c && tier(c.cond, i), p.power);
      if (got) assert.equal(got.save.ability, c.save);
      const m = p.move && e.data.effects.find(x => x.action === "action");
      if (m) assert.deepEqual([when(m, "range", level), m.save.ability, when(m, "targets", level) ?? 1], [tier(p.move.feet, i), p.move.save, tier(p.move.targets, i) ?? 1], p.power);
      if (p.returns) assert.equal(when(effect(e, "minimum")[0], "uses", level), p.returns[i]);
      if (p.copies) assert.equal(when(effect(e, "other")[0], "value", level), p.copies[i]);
      if (p.luck) assert.deepEqual([when(effect(e, "other")[0], "dice", level), when(effect(e, "other")[0], "range", level)], ["1d" + p.luck.die[i], p.luck.feet[i]]);
      if (p.summon) assert.equal(when(effect(e, "other")[0], "uses", level), p.summon.uses[i]);
      const words = { H, L: "the level", "2L": "twice the level", "3L": "three times the level" }, heal = p.heal || p.regen;
      if (heal) { const x = effect(e, "heal")[0]; assert.equal((x.level ?? 1) <= level ? when(x, "text", level) ?? x.plus : undefined, words[heal[i]], p.power); }
    });
  }
});

test("traps and hazards: every saving throw of the lairs is in the tables, with the same difficulty, damage and conditions", { skip }, () => {
  const DC = { easy: /^10 \+ a quarter/, medium: /^12 \+ a third/, hard: /^14 \+ half/, monster: /^the scaled difficulty/ }, traps = of(HALLOWEEN, "trap").filter(e => e.data.save), left = new Set(traps);
  for (const [room, checks] of Object.entries(content(HALLOWEEN, "room-checks.json").rooms)) for (const c of checks.filter(c => c.kind === "save" && room !== "*")) {
    const e = traps.find(x => slug(x.name) === slug(c.label)), hit = /H (d\d+) ([a-z]+)/.exec(c.failure), hurt = effect(e, "damage");
    left.delete(e);
    assert.deepEqual([e.data.save, DC[c.dc].test(e.data.dc)], [c.ability, true], c.label);
    assert.deepEqual(hurt.map(x => [x.dice, x.damage, x.save.half]), hit ? [["1" + hit[1], hit[2], /half/i.test(c.success)]] : [], c.label);
    for (const x of e.data.effects) assert.deepEqual([x.save.ability, x.save.dc], [e.data.save, e.data.dc], c.label);
    for (const id of ["prone", "blinded", "poisoned", "restrained", "grappled"]) assert.equal(effect(e, "condition").some(x => x.id === id), new RegExp(`\\b${id}\\b`, "i").test(c.failure), c.label + " " + id);
  }
  assert.deepEqual([...left], []);
  const whispers = Object.values(content(WINTER, "room-checks.json").rooms).flat().filter(c => c.kind === "save");
  for (const c of whispers) { const e = get(WINTER, "trap", c.label.split(": ").at(-1)); assert.ok(e && e.data.save === c.ability && (e.data.dc === c.dc || /proficiency/.test(e.data.dc) && c.dc === 12), c.label); }
  const pages = effect(get(WINTER, "trap", "Living Manuscript"), "damage")[0], text = whispers.find(c => /Living/.test(c.label)).failure;
  for (const [, d, level] of text.matchAll(/(\dd4) at (?:levels )?(\d+)/g)) assert.equal(when(pages, "dice", Number(level)), d);
});

test("the books: the rewards of lore-boosts.json, on the book and on its feat; and every power that a book teaches", { skip }, () => {
  const { books, limits, ready, instead } = content(WINTER, "lore-boosts.json"), ACTION = { none: "none", action: "action", bonus: "bonus action", reaction: "reaction", minute: "minute" }, uses = u => typeof u === "object" ? u : { 1: u };
  let powers = 0;
  for (const b of books) {
    const book = get(WINTER, "magic-item", b.book), feat = get(WINTER, "feat", b.boost), last = b.stages.some(s => s.stage === "mastered");
    assert.deepEqual([!!book, !!feat], [true, last], b.book);
    assert.deepEqual(effect(book, "grant").filter(x => x.category === "feat").map(x => x.id), last ? [feat.id] : []);
    const spells = stages => stages.flatMap(s => s.gives).filter(g => g.kind === "spell").map(g => g.spell);
    assert.deepEqual(effect(book, "grant").filter(x => x.category === "spell").map(x => x.id), spells(b.stages.filter(s => s.stage !== "mastered")), b.book);
    if (feat) assert.equal(ContentEffects.of("feat", feat.data).length, b.stages.flatMap(s => s.gives).length, b.boost);
    for (const g of b.stages.flatMap(s => s.gives).filter(g => g.kind === "power")) {
      const e = get(WINTER, "ability", g.name), first = e.data.effects[0]; powers++;
      assert.deepEqual([e.data.partOf, first.recharge], [[`${WINTER}:feat:${feat.id}`, `${WINTER}:magic-item:${book.id}`], "long rest"], g.name);
      for (const x of e.data.effects) assert.equal(x.action, ACTION[g.action], g.name);
      for (const [level, n] of Object.entries(uses(g.uses))) assert.equal(when(first, "uses", Number(level)), n, g.name);
      // the dice and the levels that the words name are those of the data, and the reach too
      const said = [...g.how.matchAll(/(\d*d\d+)(?: from level (\d+))?/g)].map(m => [m[1].replace(/^d/, "1d"), Number(m[2] || 1)]), rolled = e.data.effects.find(x => x.dice);
      assert.deepEqual(rolled ? [[rolled.dice, 1], ...(rolled.levels || []).filter(l => l.dice).map(l => [l.dice, l.level])] : [], said, g.name);
      const feet = /within (\d+) feet/.exec(g.how); if (feet) assert.equal(first.range, Number(feet[1]), g.name);
    }
  }
  assert.equal(powers, 32);
  assert.ok(of(WINTER, "mechanic").some(e => e.name.toLowerCase() === instead.name.toLowerCase()));
  const rule = n => get(WINTER, "mechanic", n).data.effects, known = rule("Limits of Knowledge");
  assert.deepEqual([when(known[0], "value", 1), when(known[0], "value", limits.abilityPointsEarly.belowLevel), known[1].value, known[2].value], [limits.abilityPointsEarly.most, limits.abilityPoints, limits.abilityScore, limits.skills]);
  assert.deepEqual([1, ...ready.more.map(m => m.level)].map(l => when(rule("Prepared Knowledge")[0], "value", l)), [ready.books, ...ready.more.map(m => m.books)]);
});

test("the corrupted weapons: the dice, saves and reaches of the profile that is played", { skip }, () => {
  const p = content(WINTER, "monster-profiles/The Forsaken Claus.json"), span = l => { const [a, b = a] = l.levels.split("-").map(Number); return n => n >= a && n <= b; };
  const at = (name, level) => p.statLines.filter(l => l.damage?.[name] && span(l)(level)).at(-1)?.damage[name];
  for (const w of p.powers.filter(w => w.damage && w.kind === "action")) {
    const e = get(WINTER, "ability", w.name), hurt = effect(e, "damage");
    assert.ok(hurt.length, w.name);
    for (const x of hurt) {
      assert.deepEqual([x.save.ability, x.save.half], [w.save, w.onSave === "half"], w.name);
      for (let level = 1; level <= 20; level++) assert.equal(level >= x.level ? when(x, "dice", level) : undefined, at(w.damage, level), `${w.name} at level ${level}`);
    }
    assert.deepEqual([e.data.effects[0].uses, e.data.effects[0].recharge], [w.uses, w.per], w.name);
    assert.ok(e.data.effects.every(x => (x.level ?? 1) >= w.level), w.name);
  }
  for (const r of p.defenses.resistances) { const [, type, weapon] = /^(\w+) \(while the ([\w ]+?) (?:is|are)/.exec(r); assert.deepEqual(effect(get(WINTER, "ability", "Resistance of the " + weapon), "defense").map(x => [x.damage, x.mode]), [[type, "resistance"]]); }
  const frost = effect(get(WINTER, "ability", "Frozen Compassion"), "damage")[0];
  for (let level = 1; level <= 20; level++) assert.equal(when(frost, "dice", level), at("Frost Grasp", level));
});

test("the relics: the numbers of the campaign's own inventory of its powers", { skip }, () => {
  const rows = fs.readFileSync(at(WINTER, "Mechanics/Mechanical Inventory.md"), "utf8").split("## Sacred relic powers")[1].split("\n## ")[0].split("\n").filter(l => /\| \[\[/.test(l)).map(l => l.slice(2, -2).split(" | "));
  assert.equal(rows.length, 16);
  for (const [name, relic, , , , action, uses, , does, lasts] of rows) {
    const e = get(WINTER, "ability", name), [x] = e.data.effects, all = e.data.effects.flatMap(y => [y.dice, ...(y.levels || []).map(l => l.dice)]).filter(Boolean);
    assert.equal(e.data.partOf, `${WINTER}:magic-item:${slug(relic.replace(/\[|\]/g, ""))}`);
    assert.deepEqual([x.action, x.charges ?? 0, x.recharge], [action.replace(/ \(.*/, ""), Number(/^(\d) charge/.exec(uses)?.[1] ?? 0), /once per long rest/.test(uses) ? "long rest" : undefined], name);
    // every die the row names is in the data, and the other way round
    const said = [...does.replace(/\(proficiency bonus\)d6/, "").matchAll(/(\d*d\d+)(?: \+ (\d+))?/g)].map(m => m[1].replace(/^d/, "1d") + (m[2] ? "+" + m[2] : ""));
    assert.deepEqual([...new Set(all)].sort(), [...new Set(said)].sort(), name);
    if (/concentration, up/.test(lasts)) assert.ok(e.data.effects.every(y => y.concentration), name);
  }
});
