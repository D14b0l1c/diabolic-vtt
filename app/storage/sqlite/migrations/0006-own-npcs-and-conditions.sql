-- What a condition of one's own does, and which entry of a collection a condition or an NPC in a game is.
-- Never edit this file once released: a change is a new, higher-numbered file.

-- Beside condition_details: what the condition changes, a row for each, in the words of the fixed list in app/engine/homebrew-fields.js (DOES).
-- A condition without a row is a label.
CREATE TABLE condition_effects (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  does TEXT NOT NULL CHECK (does <> ''),
  PRIMARY KEY (release_id, public_id, position),
  FOREIGN KEY (release_id, public_id) REFERENCES condition_details (release_id, public_id)
) STRICT, WITHOUT ROWID;
CREATE TRIGGER condition_effects_insert BEFORE INSERT ON condition_effects WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER condition_effects_update BEFORE UPDATE ON condition_effects
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER condition_effects_delete BEFORE DELETE ON condition_effects WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;

-- The rows of the games are a copy of the live games (0005). A check of a table cannot be changed, so all of them are taken away, the two
-- tables are made again, and the program writes the rows anew when it opens the game: a game without a line in game_rows has none yet.
DELETE FROM actor_conditions;
DELETE FROM active_effects;
DELETE FROM concentrations;
DELETE FROM effect_clocks;
DELETE FROM actor_resources;
DELETE FROM slot_pools;
DELETE FROM actor_spells;
DELETE FROM held_items;
DELETE FROM purses;
DELETE FROM participants;
DELETE FROM encounters;
DELETE FROM placements;
DELETE FROM actor_classes;
DELETE FROM actor_skills;
DELETE FROM actor_scores;
UPDATE actors SET companion_of = NULL;
DELETE FROM actors;
DELETE FROM game_rows;

DROP TABLE actor_conditions;
DROP TABLE actors;

-- As in 0005, and written_id may be an NPC of a collection too: its whole key.
CREATE TABLE actors (
  game_id TEXT NOT NULL REFERENCES game_rows,
  actor_id TEXT NOT NULL CHECK (actor_id <> ''),
  position INTEGER NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('sheet', 'token')),
  role TEXT CHECK (role IN ('hero', 'monster', 'npc', 'companion')),
  name TEXT CHECK (name <> ''),
  label TEXT CHECK (label <> ''),
  race TEXT CHECK (race <> ''),
  race_from TEXT CHECK (race_from IN ('sheet', 'form', 'name')),
  class_text TEXT,
  level INTEGER,
  hp INTEGER,
  hp_max INTEGER,
  temp_hp INTEGER,
  ac INTEGER,
  speed INTEGER,
  xp INTEGER,
  inspiration INTEGER CHECK (inspiration IN (0, 1)),
  death_successes INTEGER,
  death_failures INTEGER,
  spell_ability TEXT,
  picture TEXT,
  room TEXT,
  owner TEXT,
  companion_of TEXT,
  revision INTEGER,
  counted_in_game TEXT CHECK (counted_in_game IS NULL OR json_valid(counted_in_game)),
  written_id TEXT,
  release_id TEXT,
  definition_key TEXT,
  definition_kind TEXT CHECK (definition_kind IN ('monster', 'npc')),
  resolution TEXT CHECK (resolution IN ('pinned', 'custom', 'unmatched')),
  rest TEXT CHECK (rest IS NULL OR json_valid(rest)),
  PRIMARY KEY (game_id, actor_id),
  FOREIGN KEY (game_id, companion_of) REFERENCES actors (game_id, actor_id),
  FOREIGN KEY (release_id, definition_key, definition_kind) REFERENCES definitions (release_id, public_id, kind),
  CHECK (role <> 'monster' OR name IS NULL),
  CHECK (role = 'monster' OR label IS NULL),
  CHECK ((race IS NULL) = (race_from IS NULL)),
  CHECK (companion_of IS NULL OR role = 'companion'),
  CHECK ((resolution IS NOT NULL AND resolution = 'pinned') = (release_id IS NOT NULL)),
  CHECK ((release_id IS NULL) = (definition_key IS NULL) AND (release_id IS NULL) = (definition_kind IS NULL))
) STRICT;
CREATE INDEX actors_role ON actors (game_id, role);
CREATE INDEX actors_companion ON actors (game_id, companion_of) WHERE companion_of IS NOT NULL;
CREATE INDEX actors_definition ON actors (release_id, definition_key, definition_kind) WHERE release_id IS NOT NULL;

-- As in 0005. A condition of a collection has its whole key in condition and in written_id; the three columns behind it are the exact entry of
-- the published collection, when the game uses one with that key. A condition of the rules has none of them.
CREATE TABLE actor_conditions (
  game_id TEXT NOT NULL,
  condition_id TEXT NOT NULL CHECK (condition_id <> ''),
  position INTEGER NOT NULL,
  actor_id TEXT NOT NULL,
  token_id TEXT,
  condition TEXT,
  level INTEGER,
  written TEXT,
  written_id TEXT,
  release_id TEXT,
  definition_key TEXT,
  definition_kind TEXT CHECK (definition_kind = 'condition'),
  resolution TEXT CHECK (resolution IN ('pinned', 'unmatched')),
  PRIMARY KEY (game_id, condition_id),
  FOREIGN KEY (game_id, actor_id) REFERENCES actors,
  FOREIGN KEY (game_id, token_id) REFERENCES placements,
  FOREIGN KEY (release_id, definition_key, definition_kind) REFERENCES definitions (release_id, public_id, kind),
  CHECK ((condition IS NULL) = (written IS NOT NULL)),
  CHECK ((token_id IS NULL) = (written IS NOT NULL)),
  CHECK (written_id IS NULL OR condition IS NOT NULL),
  CHECK ((written_id IS NULL) = (resolution IS NULL)),
  CHECK ((resolution IS NOT NULL AND resolution = 'pinned') = (release_id IS NOT NULL)),
  CHECK ((release_id IS NULL) = (definition_key IS NULL) AND (release_id IS NULL) = (definition_kind IS NULL))
) STRICT;
CREATE INDEX actor_conditions_actor ON actor_conditions (game_id, actor_id);
CREATE INDEX actor_conditions_token ON actor_conditions (game_id, token_id);
CREATE INDEX actor_conditions_definition ON actor_conditions (release_id, definition_key, definition_kind) WHERE release_id IS NOT NULL;
