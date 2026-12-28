-- Step 8: a game may be kept in tables. Then the rows of 0005-game-rows.sql own what they cover, and what they have no place for stands here.
-- docs/engineering/sqlite-foundation.md, "A game kept in tables".
--
-- snapshots.format says how a game is kept. 1: payload is the whole live game. 2: payload is a small frame { digest, keys, held }: the
-- digest of the whole text, the names of its parts in their order, and which places the rows fill.

-- One part of a live game with what the rows do not hold of it. part is its name as JSON, so that any name can be kept.
CREATE TABLE game_rest (
  game_id TEXT NOT NULL REFERENCES snapshots,
  part TEXT NOT NULL CHECK (json_valid(part) AND json_type(part) = 'text'),
  body TEXT NOT NULL CHECK (json_valid(body)),
  PRIMARY KEY (game_id, part)
) STRICT;

-- The whole text of a game that is kept in tables, as it was some minutes ago at most. Nothing is played from it: it is there for the day the
-- rows and the rest do not fit together any more.
CREATE TABLE whole_copies (
  game_id TEXT PRIMARY KEY REFERENCES snapshots,
  epoch INTEGER NOT NULL CHECK (epoch >= 1),
  rev INTEGER NOT NULL CHECK (rev >= 0),
  copied_at INTEGER NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_type(payload) = 'object')
) STRICT;
