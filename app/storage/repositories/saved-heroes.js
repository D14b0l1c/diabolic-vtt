"use strict";
// The saved heroes of the whole server (docs/engineering/sqlite-foundation.md). They belong to no game and to no campaign, and are never
// part of what is exported of one. Loaded by the server only when it plays from the database (storage/play.js)
// or keeps what the builders make in one (storage/heroes-beside.js).
const { given } = require("./common.js");

function create(storage) {
  const ask = (op, args) => storage.call(op, given(args));

  // text: the hero as JSON with an empty "seen"; seen: [{ gameId, hash }], what each game last held of it, also a game that is gone;
  // picturePath: its picture among the kept files. A removed hero is kept: it says that an old game does not bring it back.
  const addHero = ({ heroId, removed = false, picturePath, savedAt, text, seen = [] }) => ask("hero.add", { heroId, removed, picturePath, savedAt, text, seen });
  const putHero = ({ heroId, removed = false, picturePath, savedAt, text, seen = [] }) => ask("hero.put", { heroId, removed, picturePath, savedAt, text, seen }); // the same, in the place of the one that is there
  const listHeroes = () => ask("hero.list", {}); // [{ heroId, removed, picturePath, savedAt }]
  const readHero = heroId => ask("hero.read", { heroId }); // with text and seen, or null

  return Object.freeze({ addHero, putHero, listHeroes, readHero });
}

module.exports = { create };
