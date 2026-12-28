"use strict";
// The way out for a game in tables that does not come back as it was saved (GAME_DAMAGED; docs/engineering/sqlite-foundation.md, "A game
// kept in tables"). Asked for by hand, with tools/import_saved_games.js --put-back, with the server stopped.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("../../engine/safe-write.js");
const { StorageError } = require("../contract.js");
const Direct = require("../sqlite/direct.js");
const Generations = require("../sqlite/generations.js");
const { OWN } = require("../sqlite/play.js");
const Games = require("../repositories/games.js");
const Documents = require("./documents.js");
const Layout = require("./layout.js");

// from: "copy" takes the last whole copy of the game, some minutes old at most when the game was last saved; "rows" takes what the tables
// give now, with whatever is wrong in it. Either is saved whole, as an older copy that takes the place of the game. All that is there now
// is first written to a file beside the game. Without from nothing is changed. Answers { damaged, copiedAt, rev, asItIs, keptAs, from }:
// when the copy was made and the revision it is of (null when there is none), whether the tables still give a game, and where the damaged one is.
function putBack(dataDir, gameId, from, runtime = {}) {
  return Generations.maintain(dataDir, runtime, async (lock, sqlite) => {
    const place = Generations.inspect(dataDir);
    if (place.state !== "ready") throw new StorageError(place.state === "recovery" ? "RECOVERY_NEEDED" : "NOT_INITIALISED", place.reason);
    const storage = Direct.open(dataDir, place.generation, sqlite);
    try {
      const games = Games.create(storage), game = await games.readGame(gameId);
      if (!game) throw new StorageError("NOT_FOUND", "There is no game " + gameId + ".");
      try { await games.readState(gameId); return { damaged: false }; } catch (e) { if (e.code !== "GAME_DAMAGED") throw e; }
      const there = await storage.call("state.pieces", { gameId }), { copy, asItIs } = there;
      const about = { damaged: true, copiedAt: copy?.copiedAt ?? null, rev: copy?.rev ?? null, asItIs: asItIs !== null };
      if (!from) return about;
      const text = from === "copy" ? copy?.text : asItIs;
      if (!text) throw new StorageError("NOT_FOUND", from === "copy" ? "No whole copy of this game is kept." : "The tables do not give a game any more.");
      const file = path.join(path.resolve(dataDir), ...Layout.placesOf(game).at("state.corrupt-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json").split("/"));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      SafeWrite.replaceFile(file, JSON.stringify({ about: "A game in tables that did not come back as it was saved. Written before " + (from === "copy" ? "its last whole copy" : "what its tables gave") + " was put in its place.", gameId, epoch: game.epoch, rev: game.rev, ...there }));
      const id = crypto.randomUUID();
      await storage.call("game.commit", { games: [{ gameId, epoch: game.epoch, rev: game.rev, replaced: true, state: { savedAt: Date.now(), text }, custom: Documents.customEntries(JSON.parse(text).customContent) }],
        receipt: { gameId, principal: OWN, command: "put-back-" + id, digest: "sha256:" + Documents.sha256(id), result: "{}" } });
      await games.readState(gameId);
      return { ...about, keptAs: file, from };
    } finally { storage.close(); }
  });
}

module.exports = { putBack };
