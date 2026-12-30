// Run from repository root: node --test app/tests/monster-statblock.test.js
// The monster builder and import (docs/monster-builder.md): the stat block's check, the reader of pasted text and of files, the
// profile made from it, what the builder's form gives back, the files the Creator writes, and one monster played through the server.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const S = require("../engine/monster-statblock.js");
const Profiles = require("../engine/creature-profiles.js");
const Creator = require("../engine/campaign-creator.js");
const Builder = require("../client/monster-builder.js");
const { apiFixture } = require("./api-test-kit.js");

const SRD = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "catalogs", "srd-5.1", "monsters.json"), "utf8"));
const srd = name => structuredClone(SRD.find(m => m.name === name));
const lurker = () => ({ name: "Bog Lurker", size: "Large", type: "monstrosity", alignment: "unaligned", ac: 13, hp: 45, hitDice: "6d10 + 12", speed: "20 ft., swim 40 ft.", abilities: { str: 17, dex: 10, con: 14, int: 3, wis: 12, cha: 5 }, cr: "2",
  actions: [{ name: "Bite", text: "Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 12 (2d8 + 3) piercing damage." },
    { name: "Mud Spray (Recharge 5-6)", text: "The lurker sprays mud in a 15-foot cone. Each creature in that area must make a DC 12 Dexterity saving throw, taking 10 (3d6) bludgeoning damage on a failed save, or half as much damage on a successful one." }] });
const errors = r => r.findings.filter(f => f.severity === "error").map(f => f.path);
const draft = t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-monster-")), dir = path.join(root, "pack"); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id: "test-keep", title: "Test Keep" })); return dir;
};
const refused = (fn, code) => assert.throws(fn, e => e instanceof Creator.CreatorError && e.code === code, "expected " + code);
const readProfile = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, "content", "monster-profiles", name + ".json"), "utf8"));

// A stat block as the SRD prints it, its lines broken at 58 letters.
function printed(d) {
  const wrap = s => { const out = []; let l = ""; for (const w of s.split(" ")) if (l && (l + " " + w).length > 58) { out.push(l); l = w; } else l = l ? l + " " + w : w; return [...out, l].join("\n"); };
  const score = v => v + " (" + (v < 10 ? "\u2212" + Math.ceil((10 - v) / 2) : "+" + Math.floor((v - 10) / 2)) + ")", list = l => (l || []).map(e => wrap(e.name + ". " + e.text));
  return [d.name, wrap(S.typeLine(d)), "Armor Class " + d.ac + (d.acNote ? " (" + d.acNote + ")" : ""), "Hit Points " + d.hp + " (" + d.hitDice + ")", "Speed " + d.speed, "STR DEX CON INT WIS CHA", S.ABIL.map(k => score(d.abilities[k])).join(" "),
    ...[["saves", "Saving Throws"], ["skills", "Skills"], ["vulnerabilities", "Damage Vulnerabilities"], ["resistances", "Damage Resistances"], ["immunities", "Damage Immunities"], ["conditionImmunities", "Condition Immunities"], ["senses", "Senses"], ["languages", "Languages"]].filter(x => d[x[0]]).map(x => wrap(x[1] + " " + d[x[0]])),
    "Challenge " + d.cr + " (" + d.xp.toLocaleString("en-US") + " XP)", ...list(d.traits), ...(d.actions ? ["Actions", ...list(d.actions)] : []), ...(d.reactions ? ["Reactions", ...list(d.reactions)] : []), ...(d.legendaryActions ? ["Legendary Actions", wrap(d.legendaryIntro), ...list(d.legendaryActions)] : [])].join("\n");
}
const same = (a, b) => { try { assert.deepStrictEqual({ ...a }, { ...b }); return true; } catch { return false; } };

test("every SRD monster passes the check and becomes a profile the tabletop accepts, with its armor class, hit points and rolls", () => {
  for (const m of SRD) {
    const { data, findings } = S.check(m); assert.ok(data, m.name + ": " + JSON.stringify(findings)); assert.deepEqual(findings, [], m.name);
    const { profile, support } = S.compile(data), p = Profiles.check(profile, x => assert.fail(x)), s = Profiles.stats(p, 9);
    assert.deepEqual([s.hp, s.ac], [m.hp, m.ac], m.name);
    assert.ok(s.attackList.every(a => a.expr), m.name + ": every attack rolls");
    for (const a of m.actions || []) if (/Attack: \+\d+ to hit.*Hit: \d/.test(a.text)) assert.equal(support.find(x => x.name === a.name).plays, "attack", m.name + ": " + a.name);
  }
});

test("a printed stat block is read back as it was: nearly every SRD monster word for word, every one with its numbers", () => {
  let exact = 0;
  for (const m of SRD) {
    const want = S.check(m).data, r = S.readFile(printed(want)); assert.equal(r.monsters.length, 1, m.name);
    const got = r.monsters[0].data; assert.ok(got, m.name + ": " + JSON.stringify(r.monsters[0].findings));
    for (const k of ["name", "size", "type", "alignment", "ac", "hp", "hitDice", "speed", "cr", "xp", "abilities", "saves", "senses"]) assert.deepEqual(got[k], want[k], m.name + ": " + k);
    if (same(got, want)) exact++;
  }
  assert.ok(exact >= 300, exact + " of " + SRD.length + " word for word"); // the rest have a named part inside a trait, which is read as a trait of its own
});

test("pasted text: several stat blocks, Markdown marks, a broken word, a two-line kind and one that cannot be used", () => {
  const text = "My notes\n\n> ## Goblin\n> *Small humanoid (goblinoid),\n> neutral evil*\n> - **Armor Class** 15 (leather armor)\n> - **Hit Points** 7 (2d6)\n> - **Speed** 30 ft.\n> |STR|DEX|CON|INT|WIS|CHA|\n> |:-:|:-:|:-:|:-:|:-:|:-:|\n> |8 (\u22121)|14 (+2)|10 (+0)|10 (+0)|8 (\u22121)|8 (\u22121)|\n> - **Challenge** 1/4 (50 XP)\n> ***Nimble Escape.*** It takes the Hide or Dis-\n> engage action.\n> ### Actions\n> ***Scimitar.*** *Melee Weapon Attack:* +4 to hit, reach 5 ft., one target. *Hit:* 5 (1d6 + 2) slashing damage.\n\nBroken Thing\nLarge beast, unaligned\nArmor Class tall\nHit Points 7";
  const r = S.readFile(text); assert.deepEqual(r.monsters.map(m => m.name), ["Goblin", "Broken Thing"]);
  const g = r.monsters[0].data; assert.deepEqual([g.tags, g.alignment, g.ac, g.cr, g.abilities.dex, g.abilities.cha], ["goblinoid", "neutral evil", 15, "1/4", 14, 8]);
  assert.equal(g.traits[0].text, "It takes the Hide or Dis-engage action."); assert.equal(S.attackRow(g.actions[0].text).damage, "1d6+2");
  assert.equal(r.monsters[1].data, null); assert.deepEqual(errors(r.monsters[1]), ["/data/ac", "/data/abilities"]);
  assert.equal(r.findings[0].code, "TEXT_SKIPPED");
  assert.equal(S.readFile("Dear diary").findings[0].code, "NO_MONSTER");
});

test("a wrong field is named by its path; markup, control characters and unknown fields never get through", () => {
  const r = S.check({ ...lurker(), name: "", ac: 0, hp: "many", abilities: { str: 40, dex: 10, con: 10, int: 10, wis: 10 }, cr: "1/3", saves: "all of them", actions: [{ name: "Bite" }, { text: "x" }] });
  assert.equal(r.data, null); assert.deepEqual(errors(r).sort(), ["/data/abilities/cha", "/data/abilities/str", "/data/ac", "/data/actions/0/text", "/data/actions/1/name", "/data/cr", "/data/hp", "/data/saves", "/name"]);
  assert.ok(r.findings.every(f => f.code && f.message && ["error", "warning"].includes(f.severity)));
  for (const bad of [null, 5, "x", []]) assert.equal(S.check(bad).data, null);
  const h = S.check(JSON.parse(JSON.stringify({ ...lurker(), name: "<img src=x> Lurker\u0007", script: "x" }).replace("{", '{"__proto__":{"a":1},')));
  assert.equal(h.data.name, "(img src=x) Lurker"); assert.equal(h.data.script, undefined); assert.equal(h.data.a, undefined); assert.equal(h.findings[0].code, "UNKNOWN_FIELD");
  assert.ok(!Builder.importHtml({ text: "</textarea><b>", result: S.readFile(JSON.stringify([{ ...lurker(), type: '"><script>' }])) }, []).match(/<script|<\/textarea><b>/));
});

test("files: an export is read back the same, other kinds are passed over by name, and another format, version or ruleset is refused", () => {
  const list = [S.check(lurker()).data, S.check(srd("Lich")).data], file = S.pack(list, { id: "Bog Tales" });
  assert.deepEqual([file.format, file.schemaVersion, file.ruleset, file.source.id, file.entries[0].id], ["diabolic-vtt-homebrew", 1, "5e-2014", "bog-tales", "bog-lurker"]);
  const back = S.readFile(JSON.stringify(file)); assert.ok(back.monsters.every((m, i) => same(m.data, list[i]))); assert.deepEqual(back.findings, []);
  const mixed = S.readFile(JSON.stringify({ ...file, entries: [{ kind: "item", id: "lens", name: "Lens", data: {} }, file.entries[0]] })); assert.deepEqual([mixed.monsters.length, mixed.skipped], [1, ["Lens (item)"]]);
  for (const change of [{ format: "other" }, { schemaVersion: 2 }, { ruleset: "5e-2024" }, { entries: 1 }]) { const r = S.readFile(JSON.stringify({ ...file, ...change })); assert.equal(r.monsters.length, 0); assert.equal(r.findings[0].severity, "error"); }
  // ids fit the file format: 60 letters for an entry, 77 for the collection, and none that belongs to the application
  const long = S.pack([{ ...lurker(), name: "Bog ".repeat(15).trim() }, { ...lurker(), name: "Bog ".repeat(15).trim() }], { id: "x".repeat(200) }), ids = long.entries.map(e => e.id);
  assert.ok(ids.every(k => k.length <= 60 && /^[a-z0-9-]*[a-z0-9]$/.test(k)) && new Set(ids).size === 2); assert.equal(long.source.id.length, 77);
  assert.equal(S.pack(list, { id: "Winter Wonderland" }).source.id, "my-winter-wonderland");
  assert.equal(S.readFile(JSON.stringify({ ...file, entries: [{ ...file.entries[0], kind: "creature" }] })).monsters[0].name, "Bog Lurker", "the engine's own word for a monster");
  assert.deepEqual(S.validate(file.entries[1]), []); assert.equal(S.validate({ name: "X", data: null })[0].severity, "error"); assert.ok(S.validate({ name: "", data: { ...lurker() } }).some(x => x.path === "/name"));
  assert.equal(S.readFile("{ broken").findings[0].severity, "error"); assert.equal(S.readFile("").findings[0].severity, "error");
  assert.equal(S.readFile(JSON.stringify(Array(201).fill(lurker()))).monsters.length, 0);
});

test("a monster that grows with the party's level is carried as its whole profile, and any other form is refused", t => {
  const dir = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland", "content", "monster-profiles"), all = fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
  assert.ok(all.length > 20);
  const back = S.readFile(JSON.stringify(S.pack(all.map(S.leveled)))); assert.equal(back.monsters.length, all.length);
  back.monsters.forEach((m, i) => { assert.deepEqual(m.findings, [], m.name); assert.deepEqual(m.data, { name: all[i].name, form: "levels", profile: all[i] }); assert.equal(S.compile(m.data).profile, m.data.profile); });
  assert.deepEqual(S.readFile(JSON.stringify(all[0])).monsters[0].data.profile, all[0], "a profile file on its own");
  const p = all.find(x => x.statLines.length > 1 && /^[a-z ]+$/i.test(x.name)), at = data => S.validate({ name: p.name, data }).map(f => f.path);
  assert.deepEqual(at({ form: "levels", profile: p }), []); assert.deepEqual(at({ form: "levels", profile: { ...p, name: "Other" } }), ["/data/profile/name"]);
  assert.deepEqual(at({ form: "levels" }), ["/data/profile"]); assert.deepEqual(at({ form: "levels", profile: { ...p, notes: ["x".repeat(2e5)] } }), ["/data/profile"]);
  const broken = S.validate({ name: p.name, data: { form: "levels", profile: { ...p, statLines: [{ levels: "1-4", hp: 5, ac: 10 }] } } }); assert.equal(broken[0].path, "/data/profile"); assert.match(broken[0].message, /at level 5/);
  for (const form of ["formula", "other", null, 1]) assert.deepEqual(at({ ...lurker(), form, profile: p }), ["/data/form"], String(form)); // never read as the stat block it also holds
  assert.match(Builder.importHtml({ text: "", result: back }, []), /numbers that change with the party's level/); assert.doesNotMatch(Builder.importHtml({ text: "", result: back }, []), /monsterOpen/);

  // in a campaign: the numbers are the file's, only paths to files of another campaign go, and a stat block never takes its place
  const here = draft(t), put = (d, replace) => Creator.putMonsters(here, { monsters: [{ data: d }], ...(replace ? { replace } : {}) })[0], one = S.leveled({ ...p, token: "Monsters/images/none.png" });
  const c = put(one), saved = readProfile(here, p.name), { token, powersNote, note, ...rest } = p;
  assert.deepEqual([c.scales, c.statBlock], [true, undefined]); assert.deepEqual(saved, { ...rest, note: "Monsters/" + p.name + ".md" });
  assert.deepEqual(Profiles.stats(Profiles.check(saved), 9), Profiles.stats(Profiles.check({ ...rest, note: "Monsters/" + p.name + ".md" }), 9));
  refused(() => put(one), "NAME_TAKEN"); refused(() => put({ ...lurker(), name: p.name }, true), "SCALING_PROFILE");
  Creator.putCreature(here, { ...c, description: "Seen at dusk." }); assert.equal(put(one, true).description, "Seen at dusk."); assert.deepEqual(readProfile(here, p.name), saved);
  // and in the place of a full monster, when asked
  put(lurker()); const grown = put(S.leveled({ ...p, name: "Bog Lurker" }), true); assert.deepEqual([grown.scales, grown.statBlock], [true, undefined]); assert.equal(readProfile(here, "Bog Lurker").statBlock, undefined);
});

test("a spot that was not read is a box in plain words: filled in, skipped with a stand-in the notes name, or asked again", () => {
  const r = S.readFile("Mud Thing\nLarge beast, unaligned\nArmor Class tall\nHit Points 7\nSpeed 30 ft.\nChallenge 1 (200 XP)\nActions\nBite. Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 5 (1d6 + 2) piercing damage."), m = r.monsters[0];
  assert.equal(m.data, null);
  const every = S.gaps(m.raw, m.findings), open = every.filter(g => !g.optional); assert.deepEqual(open.map(g => g.path), ["/data/ac", ...S.ABIL.map(k => "/data/abilities/" + k)]);
  // every other standard field of a stat block that is empty, as one it can do without
  assert.deepEqual(every.filter(g => g.optional).map(g => g.path.slice(6)), ["tags", "acNote", "hitDice", "saves", "skills", "vulnerabilities", "resistances", "immunities", "conditionImmunities", "senses", "languages"]);
  assert.ok(every.every(g => g.label && g.skip && ["text", "long", "number", "choice"].includes(g.box) && !/data|JSON|\bac\b/.test(g.label + g.help + g.skip)), "no field names");
  const before = JSON.stringify(m.raw), part = S.fill(m.raw, m.findings, { "/data/ac": "14", "/data/abilities/str": "18" }); assert.equal(JSON.stringify(m.raw), before, "what was read is not changed");
  const done = S.check(part.raw); assert.deepEqual(done.findings, []); assert.deepEqual([done.data.ac, done.data.abilities.str, done.data.abilities.dex], [14, 18, 10]);
  assert.equal(part.skipped.length, 5); assert.equal(part.skipped[0], "Dexterity: 10 is used.");
  const more = S.fill({ ...lurker(), actions: [] }, [], { "/data/senses": "darkvision 60 ft.", "/data/actions": "Bite. Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 5 (1d6 + 2) piercing damage.\nMud Spray. It sprays mud\nat everybody." });
  assert.deepEqual([more.skipped, more.raw.senses, more.raw.actions.map(a => a.name), more.raw.actions[1].text], [[], "darkvision 60 ft.", ["Bite", "Mud Spray"], "It sprays mud at everybody."]);
  // every spot of a hopeless entry can be skipped, whatever is wrong with it
  const wreck = { name: "", size: "big", type: 5, ac: 0, hp: "many", hitDice: "lots", saves: "all of them", cr: "1/3", xp: -1, senses: "x".repeat(900), abilities: { str: 99 }, traits: [{ name: "Odd" }, { text: "Nameless." }, { name: "Good", text: "Stays." }] };
  const all = S.fill(wreck, S.validate({ name: "", data: wreck }), {}), ok = S.check(all.raw); assert.ok(ok.data, JSON.stringify(ok.findings)); assert.deepEqual([ok.data.name, ok.data.size, ok.data.type, ok.data.hp, ok.data.traits], ["Unnamed monster", "Medium", "creature", 10, [{ name: "Good", text: "Stays." }]]);
  assert.deepEqual(S.gaps({ name: "X", form: "levels" }, S.validate({ name: "X", data: { form: "levels" } })), [], "a profile is not put right box by box"); assert.deepEqual(S.gaps(null, []), []);
  assert.ok(S.compile(ok.data).profile);

  // on the page: a bad answer stays in its box and says why, a skipped one is not asked again, two without a name do not share one
  const list = S.readFile(JSON.stringify([{ ...lurker(), name: "", ac: "x" }, { ...lurker(), name: "", cr: "" }])).monsters;
  list[0] = Builder.answered(list, 0, { "/data/ac": "99" }); assert.equal(list[0].data, null); assert.deepEqual(Builder.openGaps(list[0]).filter(g => !g.optional).map(g => g.path), ["/data/ac"]);
  let html = Builder.importHtml({ text: "", result: { monsters: list, skipped: [], findings: [] } }, []); assert.match(html, /data-gap="\/data\/ac" value="99"/); assert.match(html, /1 spot to fill in or skip/); assert.match(html, /whole number from 1 to 40/);
  list[0] = Builder.answered(list, 0, { "/data/ac": "9" }); list[1] = Builder.answered(list, 1, {}); assert.deepEqual(list.map(m => m.data.name), ["Unnamed monster", "Unnamed monster 2"]);
  assert.deepEqual(Builder.openGaps(list[1]).filter(g => !g.optional), [], "skipped: the open challenge rating is not asked again"); assert.match(Builder.skippedNote(list[1]), /Name: .*Challenge rating: /);
  html = Builder.importHtml({ text: "", result: { monsters: list, skipped: [], findings: [] } }, []); assert.doesNotMatch(html, /Leave it empty|class="bad"/); assert.equal(html.match(/<b class="">Ready<\/b>/g).length, 2);
  const evil = S.readFile(JSON.stringify([{ ...lurker(), ac: '"><img src=x onerror=1>', name: "<b>Z" }])); assert.doesNotMatch(Builder.importHtml({ text: "", result: evil }, []), /<img|<b>Z/);
  assert.match(S.readFile("%PDF-1.6 x").findings[0].message, /copy it, and paste/);
});

test("the profile: multiattack, thrown weapons, own save DCs, recharge, legendary numbers, and defenses the table must not guess", () => {
  const d = S.compile(S.check(srd("Adult Red Dragon")).data), s = Profiles.stats(Profiles.check(d.profile), 5), w = n => s.powers.find(p => p.name.startsWith(n));
  assert.deepEqual([s.attacks, s.legendaryActions, s.legendaryResistance, s.saves.con, s.saves.str], [3, 3, 3, 13, 8]);
  assert.deepEqual([w("Fire Breath").dc, w("Fire Breath").expr, w("Fire Breath").onSave, w("Fire Breath").recharge, w("Wing Attack").dc, w("Frightful").dc], [21, "18d6", "half", 5, 22, 19]);
  assert.equal(s.attackList[0].expr, "2d10+8+2d6");
  const gnoll = Profiles.stats(Profiles.check(S.compile(S.check(srd("Gnoll")).data).profile), 1); assert.deepEqual(gnoll.attackList.map(a => [a.name, a.kind, a.bonus]), [["Bite", "melee", 4], ["Spear", "melee", 4], ["Spear (thrown)", "ranged", 4], ["Longbow", "ranged", 3]]);
  // "bludgeoning, piercing, and slashing from nonmagical attacks" is no plain resistance to bludgeoning
  const { harm } = require("../engine/encounter-play.js"), wight = S.compile(S.check(srd("Wight")).data);
  assert.equal(harm(10, "bludgeoning", wight.profile.defenses).amount, 10); assert.equal(harm(10, "necrotic", wight.profile.defenses).amount, 5);
  assert.ok(wight.byHand.some(x => /nonmagical/.test(x)), "and the DM is told");
  // a used recharge power says how it comes back
  const p = Profiles.check(S.compile(S.check(lurker()).data).profile), t = { name: "Lurker", hp: 45, hpMax: 45 }; Profiles.lock(t, p, { L: 3 });
  assert.match(Profiles.usePower(t, p, "Mud Spray (Recharge 5-6)").text, /DEX save DC 12, half on a success.*recharges on 5 to 6/);
  assert.throws(() => Profiles.usePower(t, p, "Mud Spray (Recharge 5-6)"), /has not recharged/);
  Profiles.usePower(t, p, "Mud Spray (Recharge 5-6)", { undo: true }); Profiles.usePower(t, p, "Mud Spray (Recharge 5-6)");
  assert.equal(Profiles.check({ ...S.compile(S.check(lurker()).data).profile, powers: [{ name: "X", recharge: 9 }] }), null);
});

test("the builder's form gives back every SRD monster as it was opened, and marks a changed copy of a credited one", () => {
  for (const m of SRD) { const d = S.check(m).data, mb = Builder.openWith(d), r = Builder.dataFromForm(Object.fromEntries(Object.entries(Builder.valuesOf(mb)).map(([k, v]) => [k, String(v)])), null, d); assert.ok(r.data && same(r.data, d), m.name + ": " + JSON.stringify(r.findings)); }
  const html = Builder.builderHtml(Builder.openWith(S.check(srd("Goblin")).data), SRD); assert.match(html, /name="actions:0:damage" value="1d6\+2"/); assert.doesNotMatch(html, / style=| on[a-z]+=/);
  const v = Builder.valuesOf(Builder.openWith(Builder.blank())); assert.equal(Builder.dataFromForm({ ...v, "actions:0:name": "Claw", "actions:0:damage": "lots", name: "X", type: "beast", ac: "12", hp: "9" }).findings[0].path, "/data/actions/0/damage");
  const base = { ...S.check(srd("Goblin")).data, source: { ...Builder.SRD } };
  assert.equal(Builder.creditFor(base, base).source.attribution, Builder.SRD.attribution);
  const changed = Builder.creditFor({ ...base, hp: 20 }, base); assert.match(changed.source.attribution, /Changed from the original\.$/); assert.ok(S.check(changed).data.source.attribution.endsWith("Changed from the original."), "the mark fits the field");
  assert.equal(Builder.creditFor({ ...changed, hp: 21 }, changed).source.attribution, changed.source.attribution, "said once");
});

test("saving: note, profile and stat block; the DM's text is kept; a bad list writes nothing; no creature is replaced unasked", t => {
  const dir = draft(t), put = (monsters, replace) => Creator.putMonsters(dir, { monsters, ...(replace ? { replace } : {}) });
  const [c] = put([{ data: lurker(), description: "Sleeps by day." }]);
  assert.deepEqual([c.name, c.ac, c.hp, c.description, c.statBlock.cr], ["Bog Lurker", 13, 45, "Sleeps by day.", "2"]);
  const file = path.join(dir, "Monsters", "Bog Lurker.md"); assert.match(fs.readFileSync(file, "utf8"), /^---\ntype: "monster"\nac: 13\nhp: 45\n---\n# Bog Lurker\n[\s\S]*\*\*Bite\.\*\* Melee[\s\S]*## Notes\n\nSleeps by day\.\n$/);
  assert.ok(Profiles.check(readProfile(dir, "Bog Lurker"), m => assert.fail(m)));
  refused(() => put([{ data: { ...lurker(), hp: 60 } }]), "NAME_TAKEN");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("hp: 45", "hp: 45\naliases: [Mud]") + "\nAnd bites.\n");
  assert.deepEqual([put([{ data: { ...lurker(), hp: 60 } }], true)[0].hp, Creator.listCreatures(dir)[0].description], [60, "Sleeps by day.\n\nAnd bites."]); assert.match(fs.readFileSync(file, "utf8"), /aliases: \[Mud\]/);
  refused(() => Creator.putCreature(dir, { role: "monster", name: "Bog Lurker", ac: 10, hp: 5 }), "STAT_BLOCK");
  refused(() => put([{ data: { ...lurker(), name: "Good One" } }, { data: { ...lurker(), name: "Bad One", ac: 99 } }]), "BAD_MONSTER"); assert.equal(Creator.listCreatures(dir).length, 1);
  refused(() => put([{ data: { ...lurker(), name: "Twin" } }, { data: { ...lurker(), name: "twin" } }]), "BAD_MONSTER"); refused(() => put([]), "BAD_REQUEST");
  Creator.putCreature(dir, { role: "npc", name: "Old Tam", ac: 10, hp: 4 }); refused(() => put([{ data: { ...lurker(), name: "Old Tam" } }], true), "NAME_TAKEN");
  const scaling = { version: 1, name: "Shade", attacks: [], statLines: [{ levels: "1-10", hp: 10, ac: 10 }, { levels: "11-20", hp: 20, ac: 12 }] };
  fs.writeFileSync(path.join(dir, "content", "monster-profiles", "Shade.json"), JSON.stringify(scaling)); refused(() => put([{ data: { ...lurker(), name: "Shade" } }], true), "SCALING_PROFILE"); assert.deepEqual(readProfile(dir, "Shade"), scaling);
  assert.equal(put([{ data: { ...lurker(), name: "../../Evil/Name" } }])[0].name, "--Evil-Name"); assert.deepEqual(fs.readdirSync(path.dirname(dir)), ["pack"]);
  // a stat block somebody spoiled by hand is not shown as one, and the creature still opens
  const p = readProfile(dir, "Bog Lurker"); p.statBlock.ac = "<b>"; fs.writeFileSync(path.join(dir, "content", "monster-profiles", "Bog Lurker.json"), JSON.stringify(p)); assert.equal(Creator.listCreatures(dir).find(x => x.name === "Bog Lurker").statBlock, undefined);
});

test("through the server: two of the monster are hurt and spend apart; all of it is there after a restart", async t => {
  const f = await apiFixture(t), json = async r => JSON.parse(await r.text()), post = (p, b, h = {}) => f.post(p, b, { "content-type": "application/json", ...h });
  const rules = await f.get("/engine/monster-statblock.js"); assert.deepEqual([rules.status, rules.headers.get("cache-control")], [200, "no-cache"], "a page never works with the rules of the version before");
  const made = await json(await post("/api/library/campaigns", { title: "Bog Tales" })), g = await json(await post("/api/games", { campaign: made.ref, mode: "authoring" }));
  const key = "&gamekey=" + encodeURIComponent(g.dmKey); let dm = await f.screen("dm", "Builder", key); const h = () => ({ "x-connection": dm.id });
  const bad = await post("/api/creator/monsters", { monsters: [{ data: { ...lurker(), hp: 0 } }] }, h()); assert.equal(bad.status, 400); assert.match((await json(bad)).error.message, /Bog Lurker.*hp/);
  assert.equal((await post("/api/creator/monsters", { monsters: [{ data: lurker() }, { data: srd("Goblin") }] }, h())).status, 200);
  assert.deepEqual((await json(await f.get("/api/catalog", h()))).monsters.map(m => [m.name, m.pack, m.size]).sort(), [["Bog Lurker", true, 2], ["Goblin", true, undefined]]);
  // neither has a picture: each has its letter, the DM's Place button sends that address
  const listed = (await json(await f.get("/api/catalog", h()))).monsters; assert.ok(listed.every(m => /^\/letter\/[A-Z]-\d+\.svg$/.test(m.token)), JSON.stringify(listed.map(m => m.token)));
  assert.equal((await f.get(listed[0].token)).status, 200);
  const act = async a => { const r = await post("/api/action", a, h()); assert.ok(r.ok, a.type + ": " + await r.clone().text()); return r; };
  const state = () => dm.last("state").state.tokens.filter(x => /^Lurker/.test(x.name) || /^Bog Lurker/.test(x.name));
  const wait = async check => { for (let i = 0; i < 200; i++) { const v = dm.last("state") && state(); if (v && check(v)) return v; await new Promise(r => setTimeout(r, 20)); } assert.fail("the state did not follow: " + JSON.stringify(dm.last("state") && state())); };
  for (const n of [1, 2]) await act({ type: "add", name: "Bog Lurker " + n, kind: "monster", x: 0.3 * n, y: 0.5, hpMax: 45 });
  const [a, b] = await wait(v => v.length === 2);
  await act({ type: "monsterLevel", tokenId: a.id, level: 1 }); await act({ type: "monsterLevel", tokenId: b.id, level: 1 });
  await act({ type: "monsterPower", tokenId: a.id, power: "Mud Spray (Recharge 5-6)" }); await act({ type: "update", id: a.id, hp: 38 });
  const apart = v => { const x = v.find(k => k.id === a.id), y = v.find(k => k.id === b.id); return x && y && x.hp === 38 && y.hp === 45 && x.stat.used["Mud Spray (Recharge 5-6)"] === 1 && !Object.keys(y.stat.used).length; };
  await wait(apart);
  // the monster is changed: those on the map stay as they are
  assert.equal((await post("/api/creator/monsters", { monsters: [{ data: { ...lurker(), hp: 60 } }], replace: true }, h())).status, 200); assert.ok(apart(state()));
  await f.s.stop(); await f.s.start(); dm = await f.screen("dm", "Builder", key); await wait(apart);
  assert.equal((await json(await f.get("/api/creator", h()))).creatures.find(c => c.name === "Bog Lurker").hp, 60);
});
