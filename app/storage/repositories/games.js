"use strict";
// Games, their live state, which one runs, and the rules entries of a table, as the rest of the program asks for them
// (docs/engineering/sqlite-foundation.md). Every function is one operation of the database and so one transaction. Loaded by the
// server only when it plays from the database (storage/play.js). The caller says which game, after it has let the person into it; nothing here asks who that is.
const { given, inParts } = require("./common.js");

// storage: an open database, from sqlite/client.js or sqlite/direct.js
function create(storage) {
  const ask = (op, args) => storage.call(op, given(args));

  // A game that is not there yet. record: its record as JSON, with null in the place of the two secrets, or "{}" for none.
  const addGame = ({ gameId, ruleset, layout, record = "{}", joinCode, dmKeyHash }) => ask("game.add", { gameId, ruleset, layout, record, joinCode, dmKeyHash });
  // { gameId, ruleset, layout, rev, epoch, record }, or null. The join code and the hash of the DM's key are never in it.
  const readGame = gameId => ask("game.read", { gameId });
  const listGames = () => ask("game.list", {});
  // { joinCode, dmKeyHash } of a game, or null. Only for letting somebody in, and for an export. Never for a log.
  const readAccess = gameId => ask("game.access", { gameId });

  // The live game: one JSON document, kept as the text it is. Answers { rev, epoch, format, savedAt, text }, or null when the game has
  // never been saved. savedAt is in milliseconds.
  const addState = ({ gameId, savedAt, text }) => ask("state.add", { gameId, format: 1, savedAt, text });
  const readState = gameId => ask("state.read", { gameId });

  // Which game runs: { gameId, note }, both null when it was never said. note: the text of games/active.json, if there was one.
  const readActive = () => ask("game.active", {});
  const setActive = ({ gameId, note }) => ask("game.activate", { gameId, note });

  // The rules entries people added, [{ key, position, kind, name, body }]: a copy of those in the live game, which owns them.
  // The same key in two games is two entries.
  const addCustomEntries = (gameId, entries) => inParts(entries, 1000, part => ask("custom.add", { gameId, entries: part }));
  const listCustomEntries = gameId => ask("custom.list", { gameId });

  return Object.freeze({ addGame, readGame, listGames, readAccess, addState, readState, readActive, setActive, addCustomEntries, listCustomEntries });
}

module.exports = { create };
