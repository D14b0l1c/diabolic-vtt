-- Every installed collection is in every game by itself (docs/workshop.md). What a DM switched off for a game is kept here, so that it is not
-- switched on again: one row for each such game and collection. A collection that is in the game has no row.
-- Never edit this file once released: a change is a new, higher-numbered file.
CREATE TABLE game_collections_off (
  game_id TEXT NOT NULL CHECK (game_id <> ''),
  source_key TEXT NOT NULL REFERENCES content_sources (source_key),
  PRIMARY KEY (game_id, source_key)
) STRICT, WITHOUT ROWID;
CREATE INDEX game_collections_off_source ON game_collections_off (source_key);
