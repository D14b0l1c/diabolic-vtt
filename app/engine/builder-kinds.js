"use strict";
// What the builders' library (engine/builder-library.js) knows of each kind.
//   check({ id, name, dmOnly, data })     { name, data, findings }: as it is kept, data null when it cannot be
//   toCampaign(dirs, copy, { replace, things })   puts a copy in these folders of one campaign: in all of them, or in none when it is refused
//   toGame(copy)                          what a game keeps of it: { id, name, profile, note } for a creature, the entry for anything else
//                                         things: the copy, and what else of the library it cannot do without
//   credited(data, name)                 the data, naming whoever made it when it names nobody. Only for a kind that keeps its credit there
// copy: a record of the library, with the operationId it is added under. A kind without toCampaign or toGame is not added there.
const crypto = require("node:crypto");
const Statblock = require("./monster-statblock.js");
const Creator = require("./campaign-creator.js");
const HomebrewKinds = require("./homebrew-kinds.js");
const Rulesets = require("./rulesets.js");

const Contract = require("./content-contract.js");
const Builder = require("./homebrew-builder.js");

const record = v => v !== null && typeof v === "object" && !Array.isArray(v);

const monster = {
  check({ name, data: given }) {
    const { data, findings } = Statblock.check(record(given) ? { ...given, name } : null);
    if (!data) return { name: "", data: null, findings };
    const { name: called, ...rest } = data;
    return { name: called, data: rest, findings };
  },
  credited: (data, name) => (data.source || data.form ? data : { ...data, source: { name, attribution: "Made by " + name + "." } }),
  toCampaign(dirs, { name, data, own = {} }, { replace = false } = {}) {
    const input = { monsters: [{ role: own.role === "npc" ? "npc" : "monster", data: { ...data, name }, ...(own.notes ? { description: own.notes } : {}) }], replace };
    for (const dir of dirs) Creator.putMonsters(dir, { ...input, check: true });
    return dirs.map(dir => Creator.putMonsters(dir, input)[0].name)[0];
  },
  toGame({ operationId, name, data, own = {} }) {
    const c = HomebrewKinds.creatureOf({ name, data });
    if (!c) throw new Error("This monster cannot be used.");
    return { id: crypto.createHash("sha256").update("builder:" + operationId).digest("hex").slice(0, 32), name: c.name, profile: c.profile, note: [c.note, own.notes ? "## Notes\n\n" + own.notes : ""].filter(Boolean).join("\n\n") };
  }
};

// Items, spells, races, classes and the rest (docs/homebrew-builder.md): one check and one way out for all of them.
const homebrew = kind => ({
  check({ id, name, dmOnly, data }) {
    const { pack, findings } = Contract.checkPack({ format: Contract.FORMAT, schemaVersion: Contract.SCHEMA_VERSION, source: Builder.SOURCE, packVersion: "1", ruleset: Rulesets.DEFAULT, entries: [{ kind, id, name, ...(dmOnly ? { dmOnly: true } : {}), data }] }, { validators: HomebrewKinds.validators });
    const about = findings.filter(f => f.index !== undefined).map(({ severity, code, path, message }) => ({ severity, code, path, message })), e = pack && pack.entries[0];
    return { name: e ? e.name : "", data: e ? e.data : null, findings: about };
  },
  toCampaign(dirs, copy, { replace = false, things = [copy] } = {}) {
    if (Builder.keptWhole(copy) || dirs.some(dir => Creator.hasHomebrew(dir, copy))) {
      for (const dir of dirs) Creator.addHomebrew(dir, things, { replace, check: true });
      return dirs.map(dir => Creator.addHomebrew(dir, things, { replace }).name)[0];
    }
    const option = Builder.forCampaign(copy);
    for (const dir of dirs) Creator.addRule(dir, option, { replace, check: true });
    return dirs.map(dir => Creator.addRule(dir, option, { replace }).entry.name)[0];
  },
  toGame: Builder.entryOf
});

module.exports = { KINDS: Object.freeze({ monster: Object.freeze(monster), ...Object.fromEntries(Builder.KINDS.map(k => [k, Object.freeze(homebrew(k))])) }) };
