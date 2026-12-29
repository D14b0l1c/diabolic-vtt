"use strict";
// The SQL behind what a game uses of the collections that come with the application (storage/shipped.js, docs/engineering/sqlite-foundation.md,
// "In a game"): their releases stand beside the homebrew that a person gave the game, and the rows of the game point at their entries.
const { StorageError } = require("../contract.js");
const { accepts } = require("../../engine/built-in-packs.js");
const { matchAgain } = require("./game-rows.js");

const RELEASE = "SELECT r.release_id AS id, r.source_key AS sourceKey, r.ruleset_id AS ruleset, r.version_label AS version, s.source_id AS sourceId FROM releases r JOIN content_sources s USING (source_key) WHERE s.source_type = 'built-in' AND r.published_at IS NOT NULL AND ";
// Whether every entry of one release is in the other as it was
const holds = (db, older, newer) => !db.prepare(`SELECT 1 FROM definitions o LEFT JOIN definitions n ON n.release_id = ? AND n.public_id = o.public_id
  WHERE o.release_id = ? AND (n.public_id IS NULL OR n.kind <> o.kind OR n.name <> o.name OR n.dm_only <> o.dm_only OR n.body <> o.body) LIMIT 1`).get(newer, older);
// Whether the homebrew of a game that needs this collection accepts that version of it
const suits = (db, gameId, { sourceId, version }) => db.prepare("SELECT d.versions FROM game_releases g JOIN release_dependencies d USING (release_id) JOIN content_sources s ON s.source_key = g.source_key WHERE g.game_id = ? AND s.source_type = 'homebrew' AND d.source_id = ? AND d.required = 1")
  .all(gameId, sourceId).every(d => accepts(sourceId, JSON.parse(d.versions), version));

// Gives a game these releases. A collection it has none of is added. One it has in an earlier version is moved on only when the new version
// is said to hold the earlier one (built-in-packs.js HOLDS) and does, entry by entry, so that nothing the game points at changes; else the
// game stays with what it was begun with. None is taken away. Answers { changed, stays: [{ sourceId, version, newer }] }.
function give(db, gameId, ids) {
  const game = db.prepare("SELECT ruleset_id AS ruleset FROM games WHERE game_id = ?").get(gameId), stays = [];
  if (!game) throw new StorageError("NOT_FOUND", "game");
  let changed = false;
  for (const id of ids) {
    const next = db.prepare(RELEASE + "r.release_id = ?").get(id);
    if (!next) throw new StorageError("NOT_FOUND", "release");
    if (next.ruleset !== game.ruleset) continue;
    const has = db.prepare(RELEASE + "r.source_key = ? AND r.release_id IN (SELECT release_id FROM game_releases WHERE game_id = ?)").get(next.sourceKey, gameId);
    if (has?.id === id) continue;
    if (has) {
      if (accepts(has.sourceId, [next.version], has.version)) continue; // it has a later one, which holds this: an older program is at work
      if (!accepts(has.sourceId, [has.version], next.version) || !suits(db, gameId, next) || !holds(db, has.id, id)) { stays.push({ sourceId: has.sourceId, version: has.version, newer: next.version }); continue; }
      db.prepare("DELETE FROM game_bindings WHERE game_id = ? AND release_id = ?").run(gameId, has.id);
      db.prepare("DELETE FROM game_releases WHERE game_id = ? AND release_id = ?").run(gameId, has.id);
    }
    db.prepare("INSERT INTO game_releases (game_id, release_id, source_key, ruleset_id) VALUES (?, ?, ?, ?)").run(gameId, id, next.sourceKey, next.ruleset);
    db.prepare("INSERT INTO game_bindings (game_id, public_id, release_id, kind) SELECT ?, public_id, release_id, kind FROM definitions WHERE release_id = ?").run(gameId, id);
    changed = true;
  }
  return { changed, stays };
}

const HANDLERS = {
  // What each game has of them: [{ gameId, releases }], every game, also with none
  "game.shipped": db => {
    const of = db.prepare("SELECT release_id AS id FROM game_releases JOIN content_sources USING (source_key) WHERE game_id = ? AND source_type = 'built-in' ORDER BY 1");
    return db.prepare("SELECT game_id AS gameId FROM games ORDER BY game_id").all().map(({ gameId }) => ({ gameId, releases: of.all(gameId).map(r => r.id) }));
  },
  "game.ship": (db, { gameId, releases }) => { const done = give(db, gameId, releases); if (done.changed) matchAgain(db, gameId); return done; }
};

module.exports = { HANDLERS, give };
