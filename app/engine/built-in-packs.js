"use strict";
// The collections that come with the application, as content packs (docs/engineering/content-contract.md): the System Reference
// Document 5.1, and the monsters of the two campaigns. The parsed files go in, a pack comes out, with every entry under the key it
// has today. Pure: app/storage/built-in.js reads the files. The server uses it when the Workshop's database opens.
const Contract = require("./content-contract.js");
const CreatureProfiles = require("./creature-profiles.js");
const Rulesets = require("./rulesets.js");

// The credit of LICENSE-SRD.md, word for word: it goes wherever the material goes.
const SRD_CREDIT = 'This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. '
  + "The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.";
// The terms of LICENSE-CONTENT, for the monsters of a campaign
const original = title => ({ id: "CC-BY-NC-4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/legalcode", redistribution: "with-attribution",
  attribution: `${title} monsters, copyright (c) the Diabolic VTT author, under the Creative Commons Attribution-NonCommercial 4.0 International License: not for commercial use.\n\nNames of spells, conditions and damage types: ${SRD_CREDIT}` });

// version: the label of what the files say now. It is written here by hand, and raised by hand when the files change and are to be
// published again. Until then a database that has the label with other contents refuses them (VERSION_REUSED).
// inCampaign: its files lie in the folder of the campaign of the same id, so it is there only with that campaign.
// SRD: the edition of the document, a hyphen, and the number of this extraction of it. A campaign's monsters: MAJOR.MINOR.PATCH.
const COLLECTIONS = Object.freeze({
  "srd-5-1": { version: "5.1-1", name: "System Reference Document 5.1", author: "Wizards of the Coast LLC", entries: srdEntries,
    license: { id: "CC-BY-4.0", url: "https://creativecommons.org/licenses/by/4.0/legalcode", redistribution: "with-attribution",
      attribution: SRD_CREDIT + "\n\nChanges: extracted from the document and reformatted as data. These changes are not endorsed by Wizards of the Coast LLC." } },
  "winter-wonderland": { version: "1.0.0", inCampaign: true, name: "Winter Wonderland", author: "Diabolic VTT", entries: monsterEntries("levels"), license: original("Winter Wonderland") },
  "halloween-haunted-mansion": { version: "1.0.0", name: "Halloween Haunted Mansion", author: "Diabolic VTT", entries: monsterEntries("formula"), license: original("Halloween Haunted Mansion") }
});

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
  return Object.entries(SRD_FILES).flatMap(([f, [kind, mark]]) => files[f].map(({ id, name, ...row }) => {
    if (kind === "weapon") { const { kind: weaponKind, ...rest } = row; row = { weaponKind, ...rest }; }
    return { kind, id, name, data: { ...row, ...mark } };
  }));
}
// files: { "<file name without .json>": profile }. The file's name gives the id, and the profile is carried as it is.
function monsterEntries(form) {
  const idOf = file => file.toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return files => Object.entries(files).map(([file, profile]) => ({ kind: "monster", id: idOf(file), name: profile?.name, dmOnly: true, data: { form, profile } }));
}

// The pack of one collection. It is not checked yet: Contract.checkPack(pack, { builtIn: true, validators }) says whether it is in order.
function build(id, files) {
  if (!Object.hasOwn(COLLECTIONS, id)) throw new RangeError("Not a collection that comes with the application");
  const { version, name, author, license, entries } = COLLECTIONS[id];
  return { format: Contract.FORMAT, schemaVersion: Contract.SCHEMA_VERSION, source: { id, name, author, sharing: "shared" }, packVersion: version, ruleset: Rulesets.DEFAULT, license, entries: entries(files) };
}

// A campaign's profile must be one the tabletop would play.
const validators = Object.freeze({
  monster({ data }) {
    let why = "It is not a creature profile.";
    return data.form !== "levels" || CreatureProfiles.check(data.profile, m => { why = String(m).replace(/^.* was left out: /, "The tabletop would not play this profile: "); }) ? [] : [{ severity: "error", code: "BAD_VALUE", path: "/data/profile", message: why }];
  }
});
// What an SRD entry names: the contents of an equipment pack, and the weapon or armor a magic item is made from. A published
// release does not change, so they are read when it is published.
const key = (kind, id) => Contract.formatKey({ namespace: Rulesets.get(Rulesets.DEFAULT).coreNamespace, kind, id });
const references = Object.freeze({
  item: ({ data }) => (data.contents || []).map((c, i) => ({ ref: key("item", c.id), relation: "contains", path: `/data/contents/${i}/id` })),
  "magic-item": ({ data }) => (data.baseItem?.ids || []).map((id, i) => ({ ref: key(data.baseItem.kind === "weapon" ? "weapon" : "armor", id), relation: "base-item", path: `/data/baseItem/ids/${i}` }))
});

module.exports = { COLLECTIONS, SRD_CREDIT, build, validators, references };
