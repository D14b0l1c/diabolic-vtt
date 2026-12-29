"use strict";
// The characters and creatures of a game, who holds what, and who is in a fight, read from the rows (docs/engineering/sqlite-foundation.md,
// "The game in rows"). They are a copy of the live game: nothing is played from them, and the server has no route for them yet. A read is
// refused (ROWS_OUTDATED) while the rows are not those of the saved game.
//
// Whoever asks takes one of two sides: dm() has everything, and dmOnly on whatever no player may know; player(name) is told only what the
// table may know, and everything of the heroes and companions that are that player's. There is no reading without a side. What
// fog, walls and stealth hide from a hero is not known here: a route for players still has to ask the server's own sight.
const { given } = require("./common.js");

function create(storage) {
  const side = who => {
    const ask = (op, gameId, args = {}) => storage.call(op, given({ gameId, ...who, ...args }));
    return Object.freeze({
      // [{ actorId, role, shownAs, places, ... }]. role: "hero", "monster", "npc" or "companion"; all without it
      listActors: (gameId, role) => ask("actor.list", gameId, { role }),
      // one of them with its scores, skills, classes, purse, items, spells, slots, resources, conditions and effects; null when it is not
      // there or not for this side
      readActor: (gameId, actorId) => ask("actor.read", gameId, { actorId }),
      // { items, purses }, of one actor or of everybody, the party and the ground. resolution says whether an item is an exact entry
      listHoldings: (gameId, actorId) => ask("holding.list", gameId, { actorId }),
      // [{ map, round, waiting, now, order }]: now is the id in order of whose turn it is
      listFights: (gameId, map) => ask("fight.read", gameId, { map }),
      // [{ itemId, place, actorId, holder, name, quantity, equipped, attuned, definition, collection, entry, details, rarities, data }]: the magic items that
      // somebody or the party holds, as far as they are entries of what the game uses, and what each does
      listMagicItems: gameId => ask("holding.magic", gameId)
    });
  };
  return Object.freeze({
    // For the DM only: [{ map, id, actorId, name, definition, collection, entry, data }], whoever in a fight has a stat block that the game knows,
    // in the order of the fight; data is the block
    listStatBlocks: (gameId, map) => storage.call("fight.blocks", given({ gameId, map })),
    dm: () => side({ reader: "dm" }), player: name => side({ reader: "player", player: name }),
    // { state, problem, wrong, notes }: whether the rows of a game are its live game, and what a person may want to put right (game-rows.js)
    check: gameId => storage.call("rows.check", { gameId }),
    checkHeroes: () => storage.call("rows.checkHeroes"), // [{ heroId, state }] of the saved heroes whose rows are not their document
    // makes them again where they are missing, older or made by another version: { made, state }
    rebuild: gameId => storage.call("rows.rebuild", { gameId }), rebuildHeroes: () => storage.call("rows.rebuildHeroes")
  });
}

module.exports = { create };
