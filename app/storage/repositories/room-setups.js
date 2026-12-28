"use strict";
// The DM's own room setups and the names of uploaded maps, by game (docs/engineering/sqlite-foundation.md). Loaded by the server only when it plays from the database (storage/play.js).
const { given, inParts } = require("./common.js");

function create(storage) {
  const ask = (op, args) => storage.call(op, given(args));

  // setups: [{ key, map, savedAt, text }]. key: the hash of the address of the room's picture, as its file was called; map: that
  // address, when it is known; text: the setup as it is.
  const addSetups = (gameId, setups) => inParts(setups, 100, part => ask("setup.add", { gameId, setups: part }));
  const listSetups = gameId => ask("setup.list", { gameId }); // [{ key, map, savedAt }]
  const readSetup = (gameId, key) => ask("setup.read", { gameId, key }); // with text, or null

  // names: [{ file, name }], in their order. The picture of a name may be gone.
  const addNames = (gameId, names) => ask("mapname.add", { gameId, names });
  const listNames = gameId => ask("mapname.list", { gameId });

  return Object.freeze({ addSetups, listSetups, readSetup, addNames, listNames });
}

module.exports = { create };
