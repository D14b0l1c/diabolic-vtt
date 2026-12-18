// Run from repository root: node --test app/tests/rules-catalog.test.js
// The rules catalog: SRD 5.1 files, the campaign's optional content/rules-catalog.json and the custom entries people add,
// merged into one list of options per kind; the server's route for it and the customAdd / customEdit / customRemove actions.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const Rules = require("../engine/rules-catalog.js");
const { actionHeaders } = require("./server-test-kit.js"); // actions carry the sender's connection, as the page sends them

const app = path.join(__dirname, "..");
const SRD_DIR = path.join(app, "catalogs", "srd-5.1");
const FILES = ["weapons", "armor", "gear", "tools", "packs", "mounts-vehicles", "magic-items", "spells", "feats", "conditions"];
const srd = Object.fromEntries(FILES.map(f => [f, JSON.parse(fs.readFileSync(path.join(SRD_DIR, f + ".json"), "utf8"))]));
// how many options the SRD files give each kind: the tests count the files, they do not repeat the numbers
const N = { weapon: srd.weapons.length, armor: srd.armor.length, spell: srd.spells.length, magic: srd["magic-items"].length,
  item: srd.gear.length + srd.tools.length + srd.packs.length + srd["mounts-vehicles"].length };
const plain = v => JSON.parse(JSON.stringify(v));
const DM = { who: "DM", dm: true }, ANN = { who: "Ann", dm: false }, BEN = { who: "Ben", dm: false };
const campaign = () => ({ version: 1, entries: [
  { kind: "weapon", id: "bone-club", name: "Bone Club", text: "A femur, mostly.", damage: "1d6", damageType: "bludgeoning", properties: ["light"] },
  { kind: "armor", id: "pumpkin-shell", name: "Pumpkin Shell", baseAc: 13, dex: "max2", category: "medium" },
  { kind: "magic-item", id: "candle-of-truth", name: "Candle of Truth", text: "Its flame turns blue near a lie.", attunement: true, saveBonus: 1 },
  { kind: "spell", id: "ghostlight", name: "Ghostlight", level: 1, school: "illusion", references: ["srd-5-1:spell:light"] },
  { kind: "feat", id: "grave-touched", name: "Grave-Touched", benefits: ["You have advantage on death saving throws."] },
  { kind: "ability", id: "essence-surge", name: "Essence Surge", text: "The DM's secret reward.", dmOnly: true },
  { kind: "race", id: "scarecrow", name: "Scarecrow", text: "Stuffed with straw and spite." },
] });
const build = (extra = {}) => Rules.createRulesCatalog({ srd, ...extra });

test("the three sources merge into one list per kind, each option labelled with where it comes from", () => {
  const custom = [];
  const mine = Rules.customAdd(custom, { kind: "weapon", name: "Moon Blade", text: "Glows faintly.", damage: "1d8", damageType: "radiant" }, ANN);
  const c = build({ campaign: campaign(), custom });
  assert.deepEqual(c.warnings, []);
  assert.equal(c.campaignLoaded, true);
  const weapons = c.list("weapon");
  assert.equal(weapons.length, srd.weapons.length + 2);
  assert.deepEqual(Object.fromEntries(["srd", "campaign", "custom"].map(s => [s, weapons.filter(w => w.source === s).length])), { srd: N.weapon, campaign: 1, custom: 1 });
  assert.deepEqual(weapons.map(w => w.name), [...weapons.map(w => w.name)].sort((a, b) => a.localeCompare(b)), "sorted by name");
  assert.deepEqual(weapons.find(w => w.source === "campaign"),
    { id: "campaign:weapon:bone-club", kind: "weapon", name: "Bone Club", source: "campaign", damage: "1d6", damageType: "bludgeoning", properties: ["light"] });
  assert.deepEqual(weapons.find(w => w.source === "custom"),
    { id: "custom:weapon:" + mine.id, kind: "weapon", name: "Moon Blade", source: "custom", damage: "1d8", damageType: "radiant", creator: "Ann" });
  assert.ok(weapons.every(w => !("text" in w)), "lists carry no descriptions");
  assert.equal(c.list("weapon", { text: true }).find(w => w.source === "custom").text, "Glows faintly.");
  assert.equal(c.get("campaign:weapon:bone-club").text, "A femur, mostly.");
  assert.equal(c.get("custom:weapon:" + mine.id).creator, "Ann");
  assert.equal(c.get("campaign:magic-item:candle-of-truth").saveBonus, 1);
  assert.equal(c.list("race")[0].id, "campaign:race:scarecrow");
});

test("ids are namespaced and the SRD files' own ids are kept", () => {
  const c = build();
  for (const [file, kind] of [["weapons", "weapon"], ["armor", "armor"], ["gear", "item"], ["tools", "item"], ["magic-items", "magic-item"], ["spells", "spell"], ["feats", "feat"], ["conditions", "condition"]])
    for (const e of srd[file]) {
      const got = c.get(`srd-5-1:${kind}:${e.id}`);
      assert.ok(got, `${kind} ${e.id}`);
      assert.equal(got.name, e.name);
      assert.equal(got.source, "srd");
    }
  const sword = c.get("srd-5-1:weapon:longsword");
  assert.deepEqual([sword.damage, sword.damageType, sword.versatile, sword.category, sword.weaponKind], ["1d8", "slashing", "1d10", "martial", "melee"]);
  const mail = c.get("srd-5-1:armor:chain-mail");
  assert.deepEqual([mail.baseAc, mail.dex, mail.strength, mail.stealthDisadvantage], [16, "none", 13, true]);
  const fireball = c.get("srd-5-1:spell:fireball");
  assert.deepEqual([fireball.level, fireball.school, fireball.classes], [3, "evocation", ["sorcerer", "wizard"]]);
  assert.match(fireball.text, /8d6 fire damage/);
  assert.match(fireball.text, /At higher levels\./);
  assert.equal(c.get("srd-5-1:feat:grappler").benefits.length, 2);
  assert.match(c.get("srd-5-1:condition:blinded").text, /can't see/);
  assert.equal(c.get("srd-5-1:item:thieves-tools").tool, true);
  // the one id two SRD tables share stays apart: the gear entry and the magic item
  assert.equal(c.get("srd-5-1:item:potion-of-healing").cost.amount, 50);
  assert.equal(c.get("srd-5-1:magic-item:potion-of-healing").category, "potion");
  // the same id in another namespace is another entry; anything else is nothing
  assert.equal(c.get("campaign:weapon:longsword"), null);
  for (const bad of ["longsword", "srd-5-1:weapon", "srd-5-1:sword:longsword", "srd-5-1:spell:longsword", "", null, 7, "a:b:c:d", "srd-5-1:item:magic-item-potion-of-healing-x"])
    assert.equal(c.get(bad), null, String(bad));
  assert.deepEqual(Rules.parseId("custom:magic-item:wand-1"), { namespace: "custom", kind: "magic-item", id: "wand-1" });
});

test("the number of options of each kind matches the SRD files", () => {
  const c = build(), counts = Object.fromEntries(c.kinds().map(k => [k.kind, k.count]));
  assert.deepEqual(counts, { race: 0, class: 0, background: 0, feat: srd.feats.length, spell: srd.spells.length, weapon: srd.weapons.length,
    armor: srd.armor.length, item: N.item, "magic-item": srd["magic-items"].length, ability: 0, condition: srd.conditions.length });
  for (const [flag, file] of [["tool", "tools"], ["pack", "packs"], ["mountOrVehicle", "mounts-vehicles"]]) assert.equal(c.list("item").filter(e => e[flag]).length, srd[file].length, flag);
  assert.equal(c.list("item").filter(e => !e.tool && !e.pack && !e.mountOrVehicle).length, srd.gear.length, "ordinary gear carries no flag");
  assert.ok(N.weapon > 30 && N.armor > 10 && N.spell > 300 && N.magic > 200 && N.item > 150, "the files are not empty");
  for (const k of Rules.KINDS) assert.equal(c.list(k).length, counts[k], k);

  assert.deepEqual(c.kinds().filter(k => !k.custom).map(k => k.kind), ["condition"]);
  assert.ok(c.kinds().every(k => k.label));
  assert.throws(() => c.list("monster"), /Unknown kind/);
  // a missing SRD file is an empty list, not a failure
  assert.equal(Rules.createRulesCatalog({ srd: { weapons: srd.weapons } }).list("spell").length, 0);
});

test("equipment packs and mounts and vehicles are items, marked so a list can filter them", () => {
  const c = build(), items = c.list("item");
  for (const p of srd.packs) {
    const got = c.get("srd-5-1:item:" + p.id);
    assert.deepEqual([got.name, got.pack, got.group, got.cost], [p.name, true, p.group, p.cost], p.id);
    assert.deepEqual(got.contents.map(x => x.quantity), p.contents.map(x => x.quantity), p.id);
    assert.deepEqual(got.contents.map(x => x.id), p.contents.map(x => "srd-5-1:item:" + x.id), p.id);
    for (const x of got.contents) assert.ok(c.get(x.id), p.id + " holds " + x.id); // every content is itself an option
  }
  for (const v of srd["mounts-vehicles"]) {
    const got = c.get("srd-5-1:item:" + v.id);
    assert.deepEqual([got.name, got.mountOrVehicle, got.group], [v.name, true, v.group], v.id);
    for (const k of ["cost", "speed", "capacity", "costMultiplier", "weightMultiplier"]) assert.deepEqual(got[k], v[k] ?? undefined, v.id + " " + k);
  }
  assert.deepEqual([...new Set(items.filter(e => e.mountOrVehicle).map(e => e.group))].sort(), [...new Set(srd["mounts-vehicles"].map(v => v.group))].sort());
  assert.ok(items.filter(e => e.pack).every(e => e.group === "Equipment pack"));
  // gear the packs name that has no price in the gear table is still an option
  for (const g of srd.gear.filter(g => !g.cost)) assert.equal("cost" in c.get("srd-5-1:item:" + g.id), false, g.id);
  // the same fields are open to a campaign pack and to custom entries
  const custom = [];
  const kit = Rules.customAdd(custom, { kind: "item", name: "Ghost-Hunting Kit", pack: true, group: "Equipment pack",
    contents: [{ id: "srd-5-1:item:candle", quantity: "5" }, { id: "not an id", quantity: 1 }, { id: "srd-5-1:item:bell" }] }, ANN);
  assert.deepEqual(kit.contents, [{ id: "srd-5-1:item:candle", quantity: 5 }, { id: "srd-5-1:item:bell" }]);
  const cart = { kind: "item", id: "hearse", name: "Hearse", mountOrVehicle: true, group: "Tack, harness, and drawn vehicles", speed: { amount: 30, unit: "ft." }, capacity: 600 };
  assert.deepEqual(build({ campaign: { version: 1, entries: [cart] }, custom }).list("item").filter(e => e.source !== "srd").map(e => e.name), ["Ghost-Hunting Kit", "Hearse"]);
  for (const wrong of [{ speed: { amount: 30, unit: "knots" } }, { speed: { amount: 30, unit: "ft.", gait: "trot" } }, { contents: [{ id: "candle", quantity: 1 }] }, { contents: [{ quantity: 1 }] }, { pack: "yes" }])
    assert.equal(build({ campaign: { version: 1, entries: [{ ...cart, ...wrong }] } }).warnings.length, 1, JSON.stringify(wrong));
});

test("the structured fields of the SRD magic items come through: bonuses as this catalog's bonus fields, the rest as written", () => {
  const c = build(), list = c.list("magic-item");
  const BONUS = { ac: "acBonus", attack: "attackBonus", damage: "damageBonus", saves: "saveBonus", abilityChecks: "abilityCheckBonus", spellAttack: "spellAttackBonus", spellDc: "spellDcBonus" };
  const AS_WRITTEN = ["bonusChoices", "bonusTo", "bonusRarity", "baseItem", "charges", "attunementBy", "consumable"];
  const seen = new Set();
  for (const m of srd["magic-items"]) {
    const got = list.find(o => o.id === "srd-5-1:magic-item:" + m.id);
    assert.ok(got, m.id);
    assert.equal("bonus" in got, false, m.id);
    for (const k of Object.keys(m.bonus || {})) assert.ok(k in BONUS, m.id + ": a bonus this catalog has no field for: " + k);
    for (const [from, to] of Object.entries(BONUS)) { assert.equal(got[to], (m.bonus || {})[from], m.id + " " + to); if (got[to] != null) seen.add(to); }
    for (const k of AS_WRITTEN) { assert.deepEqual(got[k], m[k], m.id + " " + k); if (m[k] != null) seen.add(k); }
    const known = ["id", "name", "category", "type", "rarity", "attunement", "page", "description", "bonus", ...AS_WRITTEN];
    assert.deepEqual(Object.keys(m).filter(k => !known.includes(k)), [], m.id + ": a field of the file this catalog does not pass on");
  }
  assert.deepEqual([...seen].sort(), [...Object.values(BONUS), ...AS_WRITTEN].sort(), "every structured field occurs in the files");
  const cloak = c.get("srd-5-1:magic-item:cloak-of-protection");
  assert.deepEqual([cloak.acBonus, cloak.saveBonus, cloak.attunement], [1, 1, true]);
  // a campaign or custom magic item uses the same fields
  const custom = [];
  const ring = Rules.customAdd(custom, { kind: "magic-item", name: "Ring of the Seance", spellDcBonus: 1, abilityCheckBonus: "2", consumable: false, bonusChoices: [1, 2, 99],
    bonusTo: ["ac"], bonusRarity: { 1: "rare", 2: "very rare", x: "odd" }, charges: { max: 3, recharge: "all daily at dawn", colour: "red" },
    attunementBy: { kind: "class", values: ["cleric"] }, baseItem: { kind: "wand" } }, ANN);
  assert.deepEqual([ring.spellDcBonus, ring.abilityCheckBonus, ring.consumable, ring.bonusChoices, ring.bonusRarity, ring.charges, ring.attunementBy, "baseItem" in ring],
    [1, 2, false, [1, 2, 10], { 1: "rare", 2: "very rare" }, { max: 3, recharge: "all daily at dawn" }, { kind: "class", values: ["cleric"] }, false]);
  const blade = { kind: "magic-item", id: "pumpkin-carver", name: "Pumpkin Carver", attackBonus: 1, damageBonus: 1, baseItem: { kind: "weapon", ids: ["dagger"] }, charges: { max: 3 } };
  assert.deepEqual(build({ campaign: { version: 1, entries: [blade] }, custom }).get("campaign:magic-item:pumpkin-carver").baseItem, { kind: "weapon", ids: ["dagger"] });
  for (const wrong of [{ bonus: { attack: 1 } }, { baseItem: { kind: "wand" } }, { charges: { max: 3, colour: "red" } }, { charges: 3 }, { attunementBy: { kind: "mood" } }, { bonusRarity: { x: "rare" } }, { bonusChoices: [1.5] }, { spellDcBonus: 11 }])
    assert.equal(build({ campaign: { version: 1, entries: [{ ...blade, ...wrong }] } }).warnings.length, 1, JSON.stringify(wrong));
});

test("entries for the DM only are left out for players, in lists, counts and lookups", () => {
  const custom = [];
  const secret = Rules.customAdd(custom, { kind: "magic-item", name: "Cursed Locket", text: "Do not tell them.", dmOnly: true }, DM);
  const open = Rules.customAdd(custom, { kind: "magic-item", name: "Lucky Coin", dmOnly: true }, ANN); // a player cannot hide an entry
  assert.equal(secret.dmOnly, true);
  assert.equal("dmOnly" in open, false);
  const c = build({ campaign: campaign(), custom });
  assert.deepEqual(c.list("ability"), []);
  assert.deepEqual(c.list("ability", { role: "dm" }).map(e => [e.id, e.dmOnly]), [["campaign:ability:essence-surge", true]]);
  assert.equal(c.get("campaign:ability:essence-surge"), null);
  assert.equal(c.get("campaign:ability:essence-surge", { role: "dm" }).text, "The DM's secret reward.");
  assert.equal(c.get("custom:magic-item:" + secret.id), null);
  assert.equal(c.get("custom:magic-item:" + secret.id, { role: "dm" }).name, "Cursed Locket");
  const names = role => c.list("magic-item", { role }).filter(e => e.source !== "srd").map(e => e.name);
  assert.deepEqual(names("player"), ["Candle of Truth", "Lucky Coin"]);
  assert.deepEqual(names("dm"), ["Candle of Truth", "Cursed Locket", "Lucky Coin"]);
  const count = role => c.kinds({ role }).find(k => k.kind === "ability").count;
  assert.deepEqual([count("player"), count("dm"), count("anyone")], [0, 1, 0]);
  assert.ok(c.list("spell").every(e => !e.dmOnly), "the SRD is open to everyone");
});

test("a campaign pack is optional, and a malformed one is rejected whole while the rest of the catalog still loads", () => {
  for (const none of [undefined, null, "", "  \n"]) {
    const c = build({ campaign: none });
    assert.deepEqual([c.warnings.length, c.campaignLoaded, c.list("weapon").length], [0, false, N.weapon]);
  }
  assert.equal(build({ campaign: JSON.stringify(campaign()) }).list("weapon").length, N.weapon + 1, "the file's text is accepted as it is");
  const entry = (extra, base = campaign().entries[0]) => ({ version: 1, entries: [campaign().entries[1], { ...base, ...extra }] });
  const bad = {
    "not JSON": "{ version: 1,",
    "a list": [],
    "a string": '"weapons"',
    "no version": { entries: [] },
    "another version": { version: 2, entries: [] },
    "no entries": { version: 1 },
    "entries not a list": { version: 1, entries: {} },
    "an unknown pack field": { version: 1, entries: [], items: [] },
    "an entry that is not an object": { version: 1, entries: ["Bone Club"] },
    "an unknown kind": entry({ kind: "vehicle" }),
    "a kind the content catalog knows but this catalog does not offer": entry({ kind: "creature" }),
    "no kind": entry({ kind: undefined }),
    "no id": entry({ id: undefined }),
    "an id with capitals": entry({ id: "Bone-Club" }),
    "an id with a namespace": entry({ id: "campaign:weapon:bone-club" }),
    "no name": entry({ name: " " }),
    "a name that is not text": entry({ name: 12 }),
    "a name that is too long": entry({ name: "x".repeat(81) }),
    "text that is not text": entry({ text: ["a"] }),
    "text that is too long": entry({ text: "x".repeat(16001) }),
    "damage that is not dice": entry({ damage: "a lot" }),
    "damage as a number": entry({ damage: 8 }),
    "properties not a list": entry({ properties: "light" }),
    "a bonus out of range": entry({ attackBonus: 11 }),
    "a bonus that is not whole": entry({ attackBonus: 1.5 }),
    "a misspelt field": entry({ damgeType: "fire" }),
    "a field of another kind": entry({ baseAc: 12 }),
    "an armor value out of range": entry({ baseAc: 31 }, campaign().entries[1]),
    "an unknown dex rule": entry({ dex: "half" }, campaign().entries[1]),
    "a spell level out of range": entry({ level: 10 }, campaign().entries[3]),
    "dmOnly that is not true or false": entry({ dmOnly: "yes" }),
    "a creator": entry({ creator: "Ann" }),
    "a duplicate id": { version: 1, entries: [campaign().entries[0], campaign().entries[0]] },
    "a reference to nothing": entry({ references: ["srd-5-1:spell:no-such-spell"] }),
    "a reference that is not an id": entry({ references: ["Light"] }),
    "a reference to a custom entry": entry({ references: ["custom:spell:light-abc123"] }),
    "a player-visible entry that references a DM-only one": { version: 1, entries: [campaign().entries[5], { ...campaign().entries[0], references: ["campaign:ability:essence-surge"] }] },
    "too many entries": { version: 1, entries: Array.from({ length: 1501 }, (_, i) => ({ kind: "item", id: "item-" + i, name: "Item " + i })) },
  };
  for (const [what, pack] of Object.entries(bad)) {
    const c = build({ campaign: pack });
    assert.equal(c.warnings.length, 1, what);
    assert.match(c.warnings[0], /^Campaign rules catalog rejected: /, what);
    assert.equal(c.campaignLoaded, false, what);
    assert.equal(c.list("armor").length, N.armor, what + ": no part of a rejected pack is used");
    assert.equal(c.list("weapon").length, N.weapon, what);
    assert.equal(c.list("spell").length, N.spell, what + ": the SRD is still there");
  }
  assert.match(build({ campaign: entry({ damage: "a lot" }) }).warnings[0], /entry 2 \(bone-club\): Invalid damage/, "the warning names the entry and the field");
  assert.throws(() => Rules.campaignPack(entry({ kind: "vehicle" })), /Unknown kind: vehicle/);
  // custom entries are kept when the campaign pack is rejected
  const custom = [];
  Rules.customAdd(custom, { kind: "weapon", name: "Moon Blade" }, ANN);
  assert.equal(build({ campaign: "{", custom }).list("weapon").length, N.weapon + 1);
  // a magic item and an item may share an id; references to either kind resolve
  const ok = build({ campaign: { version: 1, license: "Original work", entries: [
    { kind: "item", id: "lantern", name: "Lantern of the Hall" }, { kind: "magic-item", id: "lantern", name: "Lantern of Souls", references: ["campaign:item:lantern", "srd-5-1:magic-item:potion-of-healing"] }] } });
  assert.deepEqual(ok.warnings, []);
  assert.equal(ok.get("campaign:magic-item:lantern").name, "Lantern of Souls");
  assert.equal(ok.get("campaign:item:lantern").name, "Lantern of the Hall");
});

test("custom entries: every kind people may add, cleaned and size-limited", () => {
  const list = [];
  for (const kind of Rules.CUSTOM_KINDS) Rules.customAdd(list, { kind, name: "My " + kind, text: "notes" }, ANN);
  assert.deepEqual(list.map(e => e.kind), ["race", "class", "background", "feat", "spell", "weapon", "armor", "item", "magic-item", "ability"]);
  assert.ok(list.every(e => /^my-[a-z-]+-[a-z0-9]{6}$/.test(e.id) && e.creator === "Ann" && e.text === "notes"));
  assert.equal(new Set(list.map(e => e.id)).size, list.length);
  const c = build({ custom: list });
  for (const e of list) assert.equal(c.get(`custom:${e.kind}:${e.id}`).name, e.name);
  // kinds that cannot be added, and entries that are not entries
  for (const kind of ["condition", "creature", "monster", "", undefined, null, 3, "__proto__", "constructor"])
    assert.throws(() => Rules.customAdd(list, { kind, name: "X" }, DM), /Custom entries can be/, String(kind));
  for (const raw of [undefined, null, "sword", [], 5]) assert.throws(() => Rules.customAdd(list, raw, DM), /An entry is required/);
  for (const name of [undefined, "", "   ", "<>"]) assert.throws(() => Rules.customAdd(list, { kind: "item", name }, DM), /A name is required/);
  assert.equal(list.length, 10, "nothing was stored by a refused add");

  const w = Rules.customAdd(list, { kind: "weapon", name: "  <b>Great</b> " + "x".repeat(200), text: "t".repeat(7000), damage: " 2D6 + 1 ", damageType: "fire".repeat(20),
    properties: ["heavy", 7, "", "p".repeat(99), ...Array(20).fill("more")], range: [20, "60"], versatile: "lots", attackBonus: "99", damageBonus: -99.4,
    category: "exotic", weaponKind: "melee", cost: { amount: "12", unit: "gp" }, weight: "3.5", baseAc: 18, creator: "DM", id: "chosen-id", source: "srd", junk: { deep: [1] } }, ANN);
  assert.equal(w.name.length, 80);
  assert.ok(w.name.startsWith("bGreat/b x"));
  assert.equal(w.text.length, 6000);
  assert.deepEqual([w.damage, w.damageType.length, w.attackBonus, w.damageBonus, w.weaponKind, w.weight], ["2d6+1", 20, 10, -10, "melee", 3.5]);
  assert.deepEqual(w.range, [20, 60]);
  assert.deepEqual(w.cost, { amount: 12, unit: "gp" });
  assert.equal(w.properties.length, 10);
  assert.deepEqual(w.properties.slice(0, 3), ["heavy", "7", "p".repeat(30)]);
  assert.deepEqual(["versatile", "category", "baseAc", "junk", "source"].filter(k => k in w), [], "unusable and unknown values are dropped");
  assert.equal(w.creator, "Ann", "the creator is the sender, whatever the entry says");
  assert.notEqual(w.id, "chosen-id");
  const a = Rules.customAdd(list, { kind: "armor", name: "Bark Vest", baseAc: 99, dex: "full", strength: -4, stealthDisadvantage: true, acBonus: 2, cost: { amount: 5, unit: "beans" } }, ANN);
  assert.deepEqual([a.baseAc, a.dex, a.strength, a.stealthDisadvantage, a.acBonus, "cost" in a], [30, "full", 0, true, 2, false]);
  const s = Rules.customAdd(list, { kind: "spell", name: "Spark", level: 12, school: "evocation", ritual: false, concentration: true, classes: "wizard, sorcerer", components: ["V", "S"] }, ANN);
  assert.deepEqual([s.level, s.school, s.ritual, s.concentration, s.classes, s.components], [9, "evocation", false, true, ["wizard", "sorcerer"], ["V", "S"]]);
  const f = Rules.customAdd(list, { kind: "feat", name: "Lantern Bearer", prerequisite: "Wisdom 13", benefits: ["Light never fails you.", "b".repeat(900)] }, ANN);
  assert.deepEqual([f.prerequisite, f.benefits.length, f.benefits[1].length], ["Wisdom 13", 2, 600]);
  const m = Rules.customAdd(list, { kind: "magic-item", name: "Ring of Warding", rarity: "rare", attunement: true, acBonus: 1, saveBonus: 1 }, ANN);
  assert.deepEqual([m.rarity, m.attunement, m.acBonus, m.saveBonus], [["rare"], true, 1, 1]);
  // everything stored fits the catalog
  const all = build({ custom: list });
  assert.equal(all.get("custom:weapon:" + w.id).damage, "2d6+1");
  assert.equal(all.list("spell").length, N.spell + 2);

  // one name per kind among custom entries, whatever the capitals; the same name in another kind or source is fine
  assert.throws(() => Rules.customAdd(list, { kind: "spell", name: "SPARK" }, BEN), /already exists/);
  Rules.customAdd(list, { kind: "ability", name: "Spark" }, BEN);
  Rules.customAdd(list, { kind: "weapon", name: "Longsword" }, BEN);
  assert.throws(() => Rules.customEdit(list, "custom:ability:" + list.at(-2).id, { name: "My ability" }, BEN), /already exists/);
});

test("custom entries: the list is bounded, per player and in total", () => {
  const list = [];
  for (let i = 0; i < Rules.LIMITS.customPerPlayer; i++) Rules.customAdd(list, { kind: "item", name: "Ann's item " + i }, ANN);
  assert.throws(() => Rules.customAdd(list, { kind: "item", name: "One more" }, ANN), /limit of 100/);
  Rules.customAdd(list, { kind: "item", name: "Ben's item" }, BEN);
  for (let i = list.length; i < Rules.LIMITS.custom; i++) Rules.customAdd(list, { kind: "item", name: "DM item " + i }, DM);
  assert.equal(list.length, 400);
  for (const who of [DM, BEN]) assert.throws(() => Rules.customAdd(list, { kind: "item", name: "Overflow" }, who), /full/);
  // a full list of the largest entries still builds
  const big = list.map((e, i) => ({ ...e, kind: "weapon", name: "W" + i, text: "t".repeat(6000), damage: "1d8", damageType: "slashing", properties: Array(10).fill("p".repeat(30)),
    range: [20, 60], versatile: "1d10", attackBonus: 1, damageBonus: 1, cost: { amount: 1, unit: "gp" }, weight: 1, category: "martial", weaponKind: "melee" }));
  assert.equal(build({ campaign: campaign(), custom: big }).list("weapon").length, N.weapon + 1 + 400);
});

test("custom entries: the DM changes any, a player only their own", () => {
  const list = [];
  const anns = Rules.customAdd(list, { kind: "weapon", name: "Moon Blade", damage: "1d8", damageType: "radiant", text: "old" }, ANN);
  const dms = Rules.customAdd(list, { kind: "feat", name: "Clock-Touched", dmOnly: true }, DM);
  const id = e => `custom:${e.kind}:${e.id}`;
  // the policy itself
  assert.equal(Rules.mayChangeCustom({ op: "add", dm: false, who: "Ben", entry: null }), true);
  for (const op of ["edit", "remove"]) {
    assert.equal(Rules.mayChangeCustom({ op, dm: false, who: "Ben", entry: anns }), false);
    assert.equal(Rules.mayChangeCustom({ op, dm: false, who: "Ann", entry: anns }), true);
    assert.equal(Rules.mayChangeCustom({ op, dm: true, who: "DM", entry: anns }), true);
    assert.equal(Rules.mayChangeCustom({ op, dm: false, who: "Ann", entry: null }), false);
  }
  // another player
  assert.throws(() => Rules.customEdit(list, id(anns), { name: "Ben's Blade" }, BEN), /Only the DM or the person who added/);
  assert.throws(() => Rules.customRemove(list, id(anns), BEN), /Only the DM or the person who added/);
  assert.throws(() => Rules.customRemove(list, id(dms), ANN), /Only the DM/);
  assert.deepEqual(plain(list), plain([anns, dms]), "a refusal changes nothing");
  // the owner: an edit replaces name, text and fields and keeps id, kind and creator
  const edited = Rules.customEdit(list, id(anns), { kind: "armor", name: "Moon Blade +1", damage: "1d8", attackBonus: 1, creator: "Ben", dmOnly: true }, ANN);
  assert.deepEqual(plain(edited), { id: anns.id, kind: "weapon", name: "Moon Blade +1", text: "", damage: "1d8", attackBonus: 1, creator: "Ann" });
  assert.equal(list[0], edited);
  assert.throws(() => Rules.customEdit(list, id(anns), { name: "" }, ANN), /A name is required/);
  assert.equal(list[0].name, "Moon Blade +1");
  // the DM: any entry, and only the DM hides or shows one
  assert.equal(Rules.customEdit(list, id(anns), { name: "Moon Blade +1", dmOnly: true }, DM).dmOnly, true);
  assert.equal(Rules.customEdit(list, id(anns), { name: "Moon Blade +2" }, ANN).dmOnly, true, "a player's edit leaves a hidden entry hidden");
  assert.equal(Rules.customEdit(list, id(anns), { name: "Moon Blade +2" }, DM).creator, "Ann");
  assert.equal("dmOnly" in list[0], false);
  // ids that are not custom entries
  for (const bad of ["srd-5-1:weapon:longsword", "custom:weapon:nope-000000", `custom:feat:${anns.id}`, anns.id, "", undefined, {}])
    for (const fn of [() => Rules.customEdit(list, bad, { name: "X" }, DM), () => Rules.customRemove(list, bad, DM)]) assert.throws(fn, /No such custom entry/, String(bad));
  assert.equal(Rules.customRemove(list, id(anns), ANN).name, "Moon Blade +2");
  assert.equal(Rules.customRemove(list, id(dms), DM).name, "Clock-Touched");
  assert.deepEqual(list, []);
  // someone with no name is "Someone", as elsewhere on the server
  assert.equal(Rules.customAdd(list, { kind: "item", name: "Rope" }, {}).creator, "Someone");
});

test("custom entries read back from a saved state: a round trip changes nothing, damaged entries are left out", () => {
  const list = [];
  Rules.customAdd(list, { kind: "weapon", name: "Moon Blade", damage: "1d8", properties: ["finesse"], range: [20, 60], cost: { amount: 2, unit: "gp" } }, ANN);
  Rules.customAdd(list, { kind: "magic-item", name: "Cursed Locket", text: "Secret.", dmOnly: true, rarity: ["rare"], attunement: true }, DM);
  Rules.customAdd(list, { kind: "background", name: "Lamplighter", text: "You kept the lamps of the old town." }, BEN);
  const loaded = Rules.cleanStored(JSON.parse(JSON.stringify(list)));
  assert.deepEqual(loaded, plain(list));
  assert.deepEqual(plain(build({ custom: loaded }).list("magic-item", { role: "dm", text: true }).filter(e => e.source === "custom")),
    plain(build({ custom: list }).list("magic-item", { role: "dm", text: true }).filter(e => e.source === "custom")));
  for (const none of [undefined, null, "x", {}, 4]) assert.deepEqual(Rules.cleanStored(none), []);
  const damaged = [null, "sword", { kind: "weapon", name: "No id" }, { id: "Bad Id", kind: "weapon", name: "Bad id" }, { id: "ok-1", kind: "vehicle", name: "Cart" },
    { id: "ok-2", kind: "weapon" }, { id: "ok-3", kind: "condition", name: "Spooked" }, plain(list[0]), plain(list[0]), { ...plain(list[0]), id: "other-id" },
    { id: "ok-4", kind: "armor", name: "Bark Vest", baseAc: 400, extra: "x" }];
  assert.deepEqual(Rules.cleanStored(damaged), [plain(list[0]), { id: "ok-4", kind: "armor", name: "Bark Vest", text: "", baseAc: 30, creator: "Someone" }]);
  // the catalog is built from whatever the state holds
  assert.deepEqual(build({ custom: damaged }).list("weapon").filter(e => e.source === "custom").map(e => e.name), ["Moon Blade"]);
  assert.equal(Rules.cleanStored(Array.from({ length: 500 }, (_, i) => ({ id: "e-" + i, kind: "item", name: "Item " + i }))).length, 400);
});

// ----- the server's own code for the catalog, run against a small game -----
function game({ pack = "", saved } = {}) {
  const server = fs.readFileSync(path.join(app, "server.js"), "utf8").replace(/\r/g, "");
  const between = (from, to) => server.slice(server.indexOf(from), server.indexOf(to, server.indexOf(from)));
  const state = { map: "/hall", sheets: [], tokens: [], init: {}, visits: {}, grid: {}, progress: {}, campaign: {}, expedition: null, chat: [], ...saved };
  const sent = [], warnings = [], files = { pack };
  const ctx = vm.createContext({
    state, crypto, path, RulesCatalog: Rules, SRD: SRD_DIR, DATA: "/test", GAME_DIR: "/test", Date,
    fs: { readFileSync: fs.readFileSync, writeFileSync() {} },
    require: p => require(path.resolve(app, p)),
    read: rel => rel === "content/rules-catalog.json" ? files.pack : "",
    console: { warn: m => warnings.push(m), error: m => warnings.push(m) },
    save() { ctx.saves++; }, saves: 0, broadcastState() {}, broadcast: m => sent.push(m), chat() {},
    catalog: () => ({ maps: [{ url: "/hall", name: "Hall" }], monsters: [], doors: [] }),
    validMap: url => url === "/hall", heroUrl: () => "/letter/A-1.svg", putSheetToken() {},
  });
  const source = [between("const num =", "const CONDS ="), between("// ---------- rules catalog", "// ---------- what each screen may see"),
    between("function act(a)", "// ---------- http ----------"), "({ act, rulesCatalogRoute, expire() { rulesCache.at = 0; } })"].join("\n");
  const { act, rulesCatalogRoute, expire } = vm.runInContext(source, ctx);
  const get = (p, query = "") => plain(rulesCatalogRoute(p, new URLSearchParams(query)));
  return { state, sent, warnings, files, expire, get, saves: () => ctx.saves,
    list: (kind, query = "") => get("/api/rules-catalog", "kind=" + kind + (query && "&" + query))[1].options,
    as: (who, a) => act({ ...a, who, role: who === "DM" ? "dm" : "player" }) };
}

test("server: the route lists a kind compactly, gives one entry with its text, and hides DM-only entries without role=dm", () => {
  const g = game({ pack: JSON.stringify(campaign()) });
  assert.deepEqual(g.warnings, []);
  const [status, body] = g.get("/api/rules-catalog", "kind=weapon");
  assert.equal(status, 200);
  assert.equal(body.kind, "weapon");
  assert.equal(body.options.length, N.weapon + 1);
  assert.deepEqual(body.options.find(o => o.id === "srd-5-1:weapon:dagger"), { id: "srd-5-1:weapon:dagger", kind: "weapon", name: "Dagger", source: "srd", category: "simple",
    weaponKind: "melee", damage: "1d4", damageType: "piercing", properties: ["finesse", "light", "thrown"], range: [20, 60], cost: { amount: 2, unit: "gp" }, weight: 1 });
  assert.ok(body.options.every(o => !("text" in o)));
  assert.ok(JSON.stringify(g.list("magic-item")).length * 2 < JSON.stringify(g.list("magic-item", "text=1")).length, "a list stays small without descriptions");
  assert.match(g.list("magic-item", "text=1").find(o => o.id === "campaign:magic-item:candle-of-truth").text, /blue near a lie/);
  // one entry
  assert.deepEqual(g.get("/api/rules-catalog/entry", "id=campaign:weapon:bone-club"), [200, { id: "campaign:weapon:bone-club", kind: "weapon", name: "Bone Club", source: "campaign",
    damage: "1d6", damageType: "bludgeoning", properties: ["light"], text: "A femur, mostly." }]);
  for (const q of ["", "id=", "id=nope", "id=srd-5-1:weapon:no-such-weapon", "id=campaign:ability:essence-surge", "id=campaign:ability:essence-surge&role=player"])
    assert.deepEqual(g.get("/api/rules-catalog/entry", q), [404, { error: { code: "NO_ENTRY", message: "No such entry" } }], q);
  assert.equal(g.get("/api/rules-catalog/entry", "id=campaign:ability:essence-surge&role=dm")[1].dmOnly, true);
  assert.deepEqual(g.list("ability"), []);
  assert.deepEqual(g.list("ability", "role=dm").map(o => o.name), ["Essence Surge"]);
  // no kind: the kinds and their counts; an unknown kind is an error
  const kinds = g.get("/api/rules-catalog")[1].kinds;
  assert.deepEqual(kinds.map(k => k.kind), Rules.KINDS);
  assert.deepEqual(kinds.find(k => k.kind === "weapon"), { kind: "weapon", label: "Weapon", count: N.weapon + 1, custom: true });
  assert.equal(g.get("/api/rules-catalog", "role=dm")[1].kinds.find(k => k.kind === "ability").count, 1);
  assert.deepEqual(g.get("/api/rules-catalog", "kind=monster"), [400, { error: { code: "UNKNOWN_KIND", message: "Unknown kind" } }]);
});

test("server: a malformed campaign pack is warned about once and ignored; a corrected file is picked up", () => {
  const g = game({ pack: '{ "version": 1, "entries": [ { "kind": "weapon" } ] }' });
  assert.equal(g.warnings.length, 1, "reported when the server starts");
  assert.match(g.warnings[0], /^Campaign rules catalog rejected: entry 1: .*content\/rules-catalog\.json is ignored/);
  assert.equal(g.list("weapon").length, N.weapon);
  g.as("Ann", { type: "customAdd", entry: { kind: "weapon", name: "Moon Blade" } });
  g.expire();
  assert.equal(g.list("weapon").length, N.weapon + 1);
  assert.equal(g.warnings.length, 1, "not repeated on every rebuild");
  g.files.pack = JSON.stringify(campaign());
  assert.equal(g.list("weapon").length, N.weapon + 1, "the file is looked at again only after a few seconds");
  g.expire();
  assert.equal(g.list("weapon").length, N.weapon + 2);
  g.files.pack = "";
  g.expire();
  assert.equal(g.list("weapon").length, N.weapon + 1, "a campaign without the file has no pack");
  assert.equal(g.warnings.length, 1);
  g.files.pack = "[]";
  g.expire();
  assert.equal(g.list("weapon").length, N.weapon + 1);
  assert.equal(g.warnings.length, 2);
});

test("server: customAdd, customEdit and customRemove change the lists, tell open screens, and follow the permissions", () => {
  const g = game();
  assert.deepEqual(plain(g.state.customContent), [], "a state saved before this feature gets an empty list");
  g.as("Ann", { type: "customAdd", entry: { kind: "weapon", name: "Moon Blade", damage: "1d8", damageType: "radiant", text: "Glows.", dmOnly: true } });
  assert.deepEqual(plain(g.sent), [{ type: "rulesCatalog", kind: "weapon" }]);
  assert.equal(g.saves(), 1);
  const blade = g.list("weapon").find(o => o.source === "custom");
  assert.deepEqual(blade, { id: blade.id, kind: "weapon", name: "Moon Blade", source: "custom", damage: "1d8", damageType: "radiant", creator: "Ann" });
  assert.match(blade.id, /^custom:weapon:moon-blade-[a-z0-9]{6}$/);
  assert.equal(g.get("/api/rules-catalog/entry", "id=" + blade.id)[1].text, "Glows.");
  // refusals are errors, and nothing is stored, saved or announced
  const refused = [
    ["Ben", { type: "customEdit", id: blade.id, entry: { name: "Ben's Blade" } }, /Only the DM or the person who added/],
    ["Ben", { type: "customRemove", id: blade.id }, /Only the DM or the person who added/],
    ["Ben", { type: "customAdd", entry: { kind: "weapon", name: "moon blade" } }, /already exists/],
    ["Ben", { type: "customAdd", entry: { kind: "condition", name: "Spooked" } }, /Custom entries can be/],
    ["Ben", { type: "customAdd", entry: { kind: "weapon" } }, /A name is required/],
    ["Ben", { type: "customAdd" }, /An entry is required/],
    ["DM", { type: "customEdit", id: "srd-5-1:weapon:longsword", entry: { name: "Shortsword" } }, /No such custom entry/],
    ["DM", { type: "customRemove", id: "srd-5-1:weapon:longsword" }, /No such custom entry/],
    ["DM", { type: "customRemove" }, /No such custom entry/],
  ];
  for (const [who, action, message] of refused) assert.throws(() => g.as(who, action), message, JSON.stringify(action));
  assert.equal(g.state.customContent.length, 1);
  assert.equal(g.sent.length, 1);
  assert.equal(g.saves(), 1);
  assert.equal(g.list("weapon").length, N.weapon + 1);
  // the owner edits; the DM hides it; players no longer see it
  g.as("Ann", { type: "customEdit", id: blade.id, entry: { name: "Moon Blade +1", damage: "1d8+1", attackBonus: 1 } });
  assert.deepEqual(g.list("weapon").find(o => o.id === blade.id), { id: blade.id, kind: "weapon", name: "Moon Blade +1", source: "custom", damage: "1d8+1", attackBonus: 1, creator: "Ann" });
  g.as("DM", { type: "customEdit", id: blade.id, entry: { name: "Moon Blade +1", dmOnly: true } });
  assert.equal(g.list("weapon").length, N.weapon);
  assert.equal(g.list("weapon", "role=dm").find(o => o.id === blade.id).dmOnly, true);
  assert.deepEqual(plain(g.sent.at(-1)), { type: "rulesCatalog", kind: "weapon" });
  assert.ok(g.sent.every(m => Object.keys(m).join() === "type,kind"), "the announcement carries no entry details");
  // every kind people may add goes through the action
  for (const kind of Rules.CUSTOM_KINDS) g.as("Ben", { type: "customAdd", entry: { kind, name: "Ben's " + kind, text: "free text" } });
  for (const kind of Rules.CUSTOM_KINDS) assert.equal(g.list(kind).filter(o => o.source === "custom" && o.creator === "Ben").length, 1, kind);
  // the DM removes anyone's
  g.as("DM", { type: "customRemove", id: blade.id });
  assert.equal(g.list("weapon", "role=dm").filter(o => o.creator === "Ann").length, 0);
  assert.equal(g.sent.length, 3 + Rules.CUSTOM_KINDS.length + 1);
});

test("server: custom entries survive a campaign reset and come back from a saved state", () => {
  const g = game();
  g.as("Ann", { type: "customAdd", entry: { kind: "spell", name: "Spark", level: 0, school: "evocation" } });
  g.as("DM", { type: "customAdd", entry: { kind: "magic-item", name: "Cursed Locket", dmOnly: true, text: "Secret." } });
  const before = plain(g.state.customContent);
  for (const heroes of ["keep", "delete"]) {
    g.as("DM", { type: "campaignReset", heroes });
    assert.deepEqual(plain(g.state.customContent), before, heroes);
    assert.equal(g.list("spell").length, N.spell + 1, heroes);
  }
  // what the state file holds is what the next start reads
  const saved = JSON.parse(JSON.stringify(g.state));
  const again = game({ saved });
  assert.deepEqual(plain(again.state.customContent), before);
  assert.deepEqual(again.list("spell").filter(o => o.source === "custom").map(o => [o.name, o.creator]), [["Spark", "Ann"]]);
  assert.equal(again.list("magic-item").length, N.magic);
  assert.equal(again.list("magic-item", "role=dm").length, N.magic + 1);
  // a state file whose list was damaged by hand still starts
  const odd = game({ saved: { ...saved, customContent: [{ kind: "vehicle", id: "cart-1", name: "Cart" }, before[0], "junk"] } });
  assert.deepEqual(plain(odd.state.customContent), [before[0]]);
  assert.deepEqual(game({ saved: { ...saved, customContent: "none" } }).state.customContent.length, 0);
});

// ----- the real server, started on its own data and content folders -----
// The server takes a free port itself (PORT=0) and says which; a port found free beforehand could be taken by another test
// file before the server opened it. It is given twenty seconds to start, as the suite runs many servers at once.
async function start(dirs) {
  const child = spawn(process.execPath, [path.join(app, "server.js")], { env: { ...process.env, PORT: "0", CONTENT_DIR: dirs.content, DATA_DIR: dirs.data, BOOKS_DIR: path.join(dirs.data, "no-books") } });
  const out = { text: "" };
  child.stdout.on("data", d => { out.text += d; }); child.stderr.on("data", d => { out.text += d; });
  let base;
  for (const end = Date.now() + 20000; Date.now() < end && !/ on :\d+/.test(out.text);) await new Promise(r => setTimeout(r, 50));
  base = "http://127.0.0.1:" + (out.text.match(/ on :(\d+)/) || [])[1];
  const stop = () => new Promise(r => { if (child.exitCode !== null) return r(); child.once("exit", r); child.kill(); });
  if (!/ on :\d+/.test(out.text)) { await stop(); throw new Error("the server did not start: " + out.text); }
  return { out, stop,
    get: async rel => { const r = await fetch(base + rel); return [r.status, await r.json()]; },
    post: async a => { const r = await fetch(base + "/api/action", { method: "POST", headers: await actionHeaders(base, a.role, a.who), body: JSON.stringify(a) }); return [r.status, await r.text()]; } };
}
const until = async check => { for (let i = 0; i < 100; i++) { if (check()) return true; await new Promise(r => setTimeout(r, 50)); } return false; };

test("the running server: starts with a malformed campaign pack, serves the catalog, and keeps custom entries across a restart", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "rules-catalog-")), dirs = { content: path.join(root, "content"), data: path.join(root, "data") };
  fs.mkdirSync(path.join(dirs.content, "content"), { recursive: true });
  fs.mkdirSync(dirs.data);
  const packFile = path.join(dirs.content, "content", "rules-catalog.json"), stateFile = path.join(dirs.data, "state.json");
  fs.writeFileSync(packFile, '{ "version": 1, "entries": [ { "kind": "vehicle", "id": "cart", "name": "Cart" } ] }');
  let server = await start(dirs);
  try {
    assert.match(server.out.text, /Campaign rules catalog rejected: entry 1 \(cart\): Unknown kind: vehicle/);
    assert.equal((await server.get("/api/rules-catalog?kind=weapon"))[1].options.length, N.weapon);
    assert.deepEqual((await server.get("/api/rules-catalog?kind=vehicle")), [400, { error: { code: "UNKNOWN_KIND", message: "Unknown kind" } }]);
    assert.equal((await server.get("/api/rules-catalog/entry?id=srd-5-1:spell:fireball"))[1].level, 3);
    // custom entries through the action route
    assert.deepEqual(await server.post({ type: "customAdd", who: "Ann", entry: { kind: "weapon", name: "Moon Blade", damage: "1d8", text: "Glows." } }), [204, ""]);
    assert.deepEqual(await server.post({ type: "customAdd", who: "DM", role: "dm", entry: { kind: "ability", name: "Essence Surge", dmOnly: true } }), [204, ""]);
    const [, { options }] = await server.get("/api/rules-catalog?kind=weapon");
    const blade = options.find(o => o.source === "custom");
    assert.deepEqual([options.length, blade.name, blade.creator], [N.weapon + 1, "Moon Blade", "Ann"]);
    const refused = await server.post({ type: "customRemove", who: "Ben", id: blade.id });
    assert.equal(refused[0], 400);
    assert.match(refused[1], /Only the DM or the person who added/);
    assert.equal((await server.post({ type: "customAdd", who: "Ben", entry: { kind: "vehicle", name: "Cart" } }))[0], 400);
    assert.deepEqual((await server.get("/api/rules-catalog?kind=ability"))[1].options, []);
    assert.equal((await server.get("/api/rules-catalog?kind=ability&role=dm"))[1].options.length, 1);
    assert.equal((await server.post({ type: "campaignReset", who: "DM", role: "dm" }))[0], 204);
    assert.ok(await until(() => { try { return JSON.parse(fs.readFileSync(stateFile, "utf8")).customContent.length === 2; } catch { return false; } }), "the state file holds the custom entries");
    await server.stop();
    // restart on the same data, with the pack corrected
    fs.writeFileSync(packFile, JSON.stringify(campaign()));
    server = await start(dirs);
    assert.doesNotMatch(server.out.text, /rejected/);
    const weapons = (await server.get("/api/rules-catalog?kind=weapon"))[1].options;
    assert.deepEqual(weapons.filter(o => o.source !== "srd").map(o => [o.source, o.name]), [["campaign", "Bone Club"], ["custom", "Moon Blade"]]);
    assert.equal((await server.get("/api/rules-catalog/entry?id=" + blade.id))[1].text, "Glows.");
    assert.deepEqual((await server.get("/api/rules-catalog?kind=ability&role=dm"))[1].options.map(o => [o.source, o.name]), [["campaign", "Essence Surge"], ["custom", "Essence Surge"]]);
    assert.deepEqual((await server.post({ type: "customRemove", who: "Ann", id: blade.id })), [204, ""]);
    assert.equal((await server.get("/api/rules-catalog?kind=weapon"))[1].options.length, N.weapon + 1);
  } finally {
    await server.stop();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
