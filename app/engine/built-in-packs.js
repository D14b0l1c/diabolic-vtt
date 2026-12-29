"use strict";
// The collections that come with the application, as content packs (docs/engineering/content-contract.md): the System Reference
// Document 5.1, and what each of the two campaigns has of its own: monsters, people, items, magic items, feats, powers, traps and rules. The parsed files go in, a pack
// comes out, with every entry under the key it has today. Pure: app/storage/built-in.js reads the files. The server uses it when the
// Workshop's database opens.
const Contract = require("./content-contract.js");
const CreatureProfiles = require("./creature-profiles.js");
const Rulesets = require("./rulesets.js");
const Npc = require("./npc.js");
const ContentEffects = require("./content-effects.js");

// The credit of LICENSE-SRD.md, word for word: it goes wherever the material goes.
const SRD_CREDIT = 'This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. '
  + "The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.";
// The terms of LICENSE-CONTENT, for what a campaign has of its own
const original = (what, from) => ({ id: "CC-BY-NC-4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/legalcode", redistribution: "with-attribution",
  attribution: `${what}, copyright (c) the Diabolic VTT author, under the Creative Commons Attribution-NonCommercial 4.0 International License: not for commercial use.\n\n${from}: ${SRD_CREDIT}` });
const campaign = (name, version, form, { alone = "1.0.0", ...more } = {}) => ({ version, ...more, name, author: "Diabolic VTT", entries: monsterEntries(form), license: original(name + " monsters, people, items, magic items, feats, powers, traps and rules", "Names of spells, conditions and damage types, and the numbers of familiars"),
  // the first version had the monsters alone. It is what a campaign folder with none of the other files still gives: alone is its label.
  first: { version: alone, license: original(name + " monsters", "Names of spells, conditions and damage types") } });

// version: the label of what the files say now. It is written here by hand, and raised by hand when the files change and are to be
// published again. Until then a database that has the label with other contents refuses them (VERSION_REUSED).
// inCampaign: its files lie in the folder of the campaign of the same id, so it is there only with that campaign.
// SRD: the edition of the document, a hyphen, and the number of this extraction of it. A campaign: MAJOR.MINOR.PATCH.
// A version that keeps every entry of an earlier one as it was, and only adds to it, is named in HOLDS below. Winter Wonderland's 1.3.0 has other
// numbers for sixteen monsters between levels 7 and 13, so it holds none of the versions before.
const COLLECTIONS = Object.freeze({
  "srd-5-1": { version: "5.1-2", name: "System Reference Document 5.1", author: "Wizards of the Coast LLC", entries: srdEntries,
    license: { id: "CC-BY-4.0", url: "https://creativecommons.org/licenses/by/4.0/legalcode", redistribution: "with-attribution",
      attribution: SRD_CREDIT + "\n\nChanges: extracted from the document and reformatted as data. These changes are not endorsed by Wizards of the Coast LLC." } },
  "winter-wonderland": campaign("Winter Wonderland", "1.3.0", "levels", { inCampaign: true, alone: "1.0.1" }),
  "halloween-haunted-mansion": campaign("Halloween Haunted Mansion", "1.2.0", "formula")
});
// What a homebrew file asked of an earlier version it finds in these: { collection: { version: [the earlier versions it holds whole] } }.
const HOLDS = Object.freeze({ "srd-5-1": { "5.1-2": ["5.1-1"] }, "winter-wonderland": { "1.1.0": ["1.0.0"], "1.2.0": ["1.0.0", "1.1.0"], "1.3.0": ["1.0.1"] }, "halloween-haunted-mansion": { "1.1.0": ["1.0.0"], "1.2.0": ["1.0.0", "1.1.0"] } });
// Whether a release of a collection is one that a dependency accepts. A collection that is not the application's own holds nothing but itself.
const accepts = (source, versions, version) => versions.includes(version) || (Object.hasOwn(HOLDS, source) && HOLDS[source][version] || []).some(v => versions.includes(v));

// The files of app/catalogs/srd-5.1: the kind of their entries, as the rules catalog has it, and the mark by which it tells the
// tables of items apart.
const SRD_FILES = Object.freeze({ weapons: ["weapon"], armor: ["armor"], gear: ["item"], tools: ["item", { tool: true }], packs: ["item", { pack: true }], "mounts-vehicles": ["item", { mountOrVehicle: true }],
  "magic-items": ["magic-item"], spells: ["spell"], feats: ["feat"], conditions: ["condition"], monsters: ["monster"] });

// Beside them: the credit that goes with what is taken out of them, which is no list of entries.
const SRD_BESIDE = Object.freeze(["attribution"]);

// data is the file's own row without its id and name, which the entry has. A weapon's "kind" is called weaponKind, as in the rules catalog.
function srdEntries(files) {
  for (const f of Object.keys(SRD_FILES)) if (!Array.isArray(files[f])) throw new TypeError(`The file ${f}.json is missing or is not a list.`);
  for (const f of Object.keys(files)) if (!Object.hasOwn(SRD_FILES, f) && !SRD_BESIDE.includes(f)) throw new TypeError(`Nothing says what kind of entries ${f}.json holds.`);
  return [...ruleEntries(files), ...Object.entries(SRD_FILES).flatMap(([f, [kind, mark]]) => files[f].map(({ id, name, ...row }) => {
    if (kind === "weapon") { const { kind: weaponKind, ...rest } = row; row = { weaponKind, ...rest }; }
    return { kind, id, name, data: { ...row, ...mark } };
  }))];
}
// Races, classes, their paths and the background are modules of the engine and not files. Here they have the fields of
// import-formats.js, with what these cannot say beside them. Weapons and tools go by the names of the tables.
const SPELLED = { "artificers-lore": "Artificer's Lore", "heavy-armor-speed": "Speed in Heavy Armor", "high-elf-cantrip": "Cantrip" };
const named = id => SPELLED[id] || id.split("-").map(w => w[0].toUpperCase() + w.slice(1)).join(" ");
function ruleEntries(files) {
  const Races = require("./races-2014.js"), Classes = require("./classes-2014.js"), Paths = require("./subclasses-2014.js"), Spells = require("./spellcasting-2014.js"), Backgrounds = require("./backgrounds-2014.js");
  const called = (file, id) => files[file].find(x => x.id === id)?.name ?? named(id), given = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length)));
  const race = ({ name, subraces, bonuses, traits, weapons, tools, ...rest }) => given({ ...rest, abilityBonus: bonuses, traits: traits?.map(named), weapons: weapons?.map(w => called("weapons", w)), tools: tools?.map(t => called("tools", t)) });
  const races = Object.entries(Races.raceData()).flatMap(([id, r]) => [{ kind: "race", id, name: r.name, data: race(r) }, ...Object.entries(r.subraces || {}).map(([sub, s]) => ({ kind: "subrace", id: sub, name: s.name, data: { subraceOf: id, ...race(s) } }))]);
  const paths = Paths.createCatalog(), classes = Classes.listClasses().flatMap(({ id, name, averageHp, casting, spellAbility, asiLevels, ...c }) => {
    const features = Classes.classProgress(id, 20).progression.flatMap(p => p.features.map(f => ({ level: p.level, name: f })));
    const mode = spellAbility && (Spells.knownLimits(id, 20).mode === "known" ? "known" : "prepared");
    return [{ kind: "class", id, name, data: given({ ...c, improvementLevels: asiLevels, featuresByLevel: features, casting: spellAbility ? { type: casting, ability: spellAbility, mode } : null }) },
      ...paths.list(id).map(p => ({ kind: "subclass", id: p.id, name: p.name, data: { subclassOf: id, featuresByLevel: Object.entries(p.features).flatMap(([level, list]) => list.map(f => ({ level: Number(level), name: f }))) } }))];
  });
  const backgrounds = Backgrounds.createBackgroundCatalog().list().map(({ id, name, feature, ...b }) => ({ kind: "background", id, name, data: { ...b, feature: feature.name } }));
  return [...races, ...classes, ...backgrounds];
}
// files: { "<file name without .json>": profile }. The file's name gives the id, and the profile is carried as it is.
const idOf = name => name.toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function monsterEntries(form) {
  return files => Object.entries(files).map(([file, profile]) => ({ kind: "monster", id: idOf(file), name: profile?.name, dmOnly: true, data: { form, profile } }));
}

// What a campaign has beside its monsters. own: { "<file name without .json>": what is in it }, of the campaign's content folder:
//   collection      entries written for this, from what the notes clearly say: { version, entries: [{ kind, id, name, dmOnly, data }] }
//   rules-catalog   the campaign's own rules options (docs/rules-catalog.md)
//   game-start      the sheets of the people a new game starts with
//   map-things, room-materials   what lies on the maps, and the card of each thing
//   lore-boosts     the feat that mastering a book gives
// An entry is for the DM only when players would learn from it what they have not found yet: a person's sheet, a feat still in its book, and a
// thing that is not lying in the open and that no quest names.
// An entry whose kind was wrong in an earlier version stays as it was, for the games and the files that name it. The entry of the right
// kind has its id and names it in "replaces": the lists have only that one.
const CAMPAIGN_FILES = Object.freeze(["collection", "rules-catalog", "game-start", "map-things", "room-materials", "lore-boosts"]);
const hidden = v => v ? { dmOnly: true } : {};
function campaignEntries(own) {
  const written = own.collection?.entries || [], named = (...kinds) => new Set(written.filter(e => kinds.includes(e.kind) && !e.data.replaces).map(e => e.name));
  const npcs = named("npc"), objects = named("item", "magic-item", "weapon", "armor"), learned = named("feat");
  const rules = (own["rules-catalog"]?.entries || []).map(({ kind, id, name, dmOnly, ...data }) => ({ kind, id, name, ...hidden(dmOnly), data }));
  const people = (own["game-start"]?.sheets || []).filter(s => s.role === "npc" && !npcs.has(s.name)).map(s => ({ kind: "npc", id: idOf(s.name), name: s.name, dmOnly: true, data: Npc.fromSheet(s) }));
  const things = own["map-things"], cards = own["room-materials"]?.itemCards || {}, placed = Object.values(things?.maps || {}).flat().filter(t => t.item), quests = new Set((things?.quests || []).flatMap(q => q.counts || []));
  const items = [...new Set([...Object.keys(cards), ...placed.map(t => t.item)])].filter(n => !objects.has(n) && !rules.some(r => r.name === n))
    .map(n => ({ kind: "item", id: idOf(n), name: n, ...hidden(!quests.has(n) && !placed.some(t => t.item === n && !t.hidden)), data: cards[n]?.text ? { text: cards[n].text } : {} }));
  const feats = (own["lore-boosts"]?.books || []).filter(b => b.stages.some(s => s.stage === "mastered") && !learned.has(b.boost))
    .map(b => ({ kind: "feat", id: idOf(b.boost), name: b.boost, dmOnly: true, data: { text: b.stages.map(s => `${s.name}. ${s.words}`).join("\n\n"), book: b.book, ...(b.study && { study: b.study }), stages: b.stages } }));
  return [...written, ...rules, ...people, ...items, ...feats];
}

// The pack of one collection. own: the campaign's other files, as above; without them it is the version with the monsters alone. It is not checked yet: Contract.checkPack(pack, { builtIn: true, validators }) says whether it is in order.
function build(id, files, own = null) {
  if (!Object.hasOwn(COLLECTIONS, id)) throw new RangeError("Not a collection that comes with the application");
  const { name, author, entries, first } = COLLECTIONS[id], { version, license } = first && !own ? first : COLLECTIONS[id];
  return { format: Contract.FORMAT, schemaVersion: Contract.SCHEMA_VERSION, source: { id, name, author, sharing: "shared" }, packVersion: version, ruleset: Rulesets.DEFAULT, license, entries: [...entries(files), ...(own ? campaignEntries(own) : [])] };
}

// What any entry does must be in order, whatever its kind is, and a campaign's profile must be one the tabletop would play.
// (A condition has its effects in words, under the same name.)
const effects = ({ kind, data }) => ContentEffects.check(kind === "condition" ? { ...data, effects: null } : data).map(f => ({ severity: "error", code: "BAD_VALUE", ...f }));
const OWN = {
  npc: Npc.validate,
  monster({ data }) {
    let why = "It is not a creature profile.";
    return data.form !== "levels" || CreatureProfiles.check(data.profile, m => { why = String(m).replace(/^.* was left out: /, "The tabletop would not play this profile: "); }) ? [] : [{ severity: "error", code: "BAD_VALUE", path: "/data/profile", message: why }];
  }
};
const ofEach = make => Object.freeze(Object.fromEntries(Contract.KINDS.map(kind => [kind, make(kind)])));
const validators = ofEach(kind => entry => [...effects(entry), ...(OWN[kind]?.(entry) ?? [])]);
// What an entry names: the contents of an equipment pack, the weapon or armor a magic item is made from, and for any kind the entries it
// belongs to or stands for. A published release does not change, so they are read when it is published.
const key = (kind, id) => Contract.formatKey({ namespace: Rulesets.get(Rulesets.DEFAULT).coreNamespace, kind, id });
const whole = (kind, id) => (Contract.parseKey(id) ? id : key(kind, id)); // an entry made here names another by its whole key, a file of the free rules by its id
const NAMES = {
  npc: Npc.references,
  subrace: ({ data }) => [{ ref: key("race", data.subraceOf), relation: "race", path: "/data/subraceOf" }],
  subclass: ({ data }) => [{ ref: key("class", data.subclassOf), relation: "class", path: "/data/subclassOf" }],
  item: ({ data }) => (data.contents || []).map((c, i) => ({ ref: whole("item", c.id), relation: "contains", path: `/data/contents/${i}/id` })),
  "magic-item": ({ data }) => (data.baseItem?.ids || []).map((id, i) => ({ ref: whole(data.baseItem.kind === "weapon" ? "weapon" : "armor", id), relation: "base-item", path: `/data/baseItem/ids/${i}` }))
};
const references = ofEach(kind => entry => [...(NAMES[kind]?.(entry) ?? []), ...ContentEffects.links(entry.data)]);

module.exports = { COLLECTIONS, CAMPAIGN_FILES, SRD_CREDIT, HOLDS, accepts, idOf, campaignEntries, build, validators, references };
