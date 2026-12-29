"use strict";
// The SQL of the campaigns that people make here (storage/own-campaigns.js): each game points at the version made from its own copy of its
// campaign, and versions that nothing needs any more go. Their releases are published like any other (content.js).
const { matchAgain } = require("./game-rows.js");
const Details = require("./details.js");

const OURS = " FROM releases r JOIN content_sources s USING (source_key) JOIN creators c USING (creator_id) WHERE c.principal = 'system:campaigns' AND r.published_at IS NOT NULL";
// a detail table before the one it points at, and last what they all belong to
const PARTS = ["release_details", ...[...Details.TABLES].reverse(), "definition_edges", "definitions", "asset_refs", "release_dependencies", "releases"];

const HANDLERS = {
  // { releases: [{ releaseId, digest }], games: [{ gameId, releaseId }] }: what is there of them
  "campaign.kept": db => ({
    releases: db.prepare("SELECT r.release_id AS releaseId, r.digest, s.source_id AS sourceId" + OURS + " ORDER BY 1").all().map(r => ({ ...r })),
    games: db.prepare("SELECT g.game_id AS gameId, g.release_id AS releaseId FROM game_releases g WHERE g.release_id IN (SELECT r.release_id" + OURS + ") ORDER BY 1").all().map(r => ({ ...r }))
  }),
  // games: every game with the release of its own copy, or without one; keep: releases that stay although no game uses them (the library's).
  // Answers { games: how many point at something else now, gone: how many releases went }.
  "campaign.keep": (db, { games, keep }) => {
    const ours = new Map(db.prepare("SELECT r.release_id AS id, r.source_key AS source, r.ruleset_id AS ruleset" + OURS).all().map(r => [r.id, r])), ruleset = db.prepare("SELECT ruleset_id AS id FROM games WHERE game_id = ?");
    const has = db.prepare("SELECT g.release_id AS id FROM game_releases g WHERE g.game_id = ? AND g.release_id IN (SELECT r.release_id" + OURS + ")");
    let changed = 0;
    for (const { gameId, releaseId } of games) {
      const game = ruleset.get(gameId); if (!game) continue; // it was deleted meanwhile
      const next = ours.get(releaseId), wanted = next?.ruleset === game.id ? next : null, now = has.all(gameId).map(r => r.id);
      if (now.length === (wanted ? 1 : 0) && (!wanted || now[0] === wanted.id)) continue;
      for (const id of now) for (const table of ["game_bindings", "game_releases"]) db.prepare(`DELETE FROM ${table} WHERE game_id = ? AND release_id = ?`).run(gameId, id);
      if (wanted) {
        db.prepare("INSERT INTO game_releases (game_id, release_id, source_key, ruleset_id) VALUES (?, ?, ?, ?)").run(gameId, wanted.id, wanted.source, wanted.ruleset);
        db.prepare("INSERT INTO game_bindings (game_id, public_id, release_id, kind) SELECT ?, public_id, release_id, kind FROM definitions WHERE release_id = ? ON CONFLICT DO NOTHING").run(gameId, wanted.id); // a key that homebrew has already stays the homebrew's
      }
      matchAgain(db, gameId); changed++;
    }
    const stays = new Set(keep), used = db.prepare("SELECT 1 FROM game_releases WHERE release_id = ? LIMIT 1"); let gone = 0;
    for (const id of ours.keys()) if (!stays.has(id) && !used.get(id)) { for (const table of PARTS) db.prepare(`DELETE FROM ${table} WHERE release_id = ?`).run(id); gone++; }
    if (gone) db.prepare("DELETE FROM content_sources WHERE creator_id IN (SELECT creator_id FROM creators WHERE principal = 'system:campaigns') AND NOT EXISTS (SELECT 1 FROM releases r WHERE r.source_key = content_sources.source_key)").run();
    return { games: changed, gone };
  }
};

module.exports = { HANDLERS };
