"use strict";
// What the builders' library (engine/builder-library.js) knows of each kind.
//   check({ id, name, dmOnly, data })     { name, data, findings }: as it is kept, data null when it cannot be
//   toCampaign(dirs, copy, { replace })   puts a copy in these folders of one campaign: in all of them, or in none when it is refused
//   toGame(copy)                          what a game keeps of it: { id, name, profile, note } for a creature
// copy: a record of the library, with the operationId it is added under. A kind without toCampaign or toGame is not added there.
const crypto = require("node:crypto");
const Statblock = require("./monster-statblock.js");
const Creator = require("./campaign-creator.js");
const HomebrewKinds = require("./homebrew-kinds.js");

const record = v => v !== null && typeof v === "object" && !Array.isArray(v);

const monster = {
  check({ name, data: given }) {
    const { data, findings } = Statblock.check(record(given) ? { ...given, name } : null);
    if (!data) return { name: "", data: null, findings };
    const { name: called, ...rest } = data;
    return { name: called, data: rest, findings };
  },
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

module.exports = { KINDS: Object.freeze({ monster: Object.freeze(monster) }) };
