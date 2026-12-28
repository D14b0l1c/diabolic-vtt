-- The characters and creatures of a game, where they stand, their fights, gear, spells, uses and effects, and the same for the saved heroes.
-- Never edit this file once released: a change is a new, higher-numbered file.
-- For now these rows are a copy. The live game in snapshots, and the hero's document in hero_library, own all of it; the rows are written
-- in the same transaction and nothing is played from them. app/storage/game-rows.js says how a game becomes rows and rows a game.
--
-- "rest" is JSON: what the game has of the same thing and no column has, in the game's own order. null in it stands for a value that a
-- column has. A value that does not fit its column stays in rest as it was written, and the column is empty.

-- Whether the rows of a game are those of its live game. format is the version of game-rows.js that made them. rev and epoch are those of
-- the game they were made from: when either differs from the one in games, the rows are not to be used. problem is a code, never contents.
CREATE TABLE game_rows (
  game_id TEXT PRIMARY KEY REFERENCES games,
  format INTEGER NOT NULL CHECK (format >= 1),
  epoch INTEGER NOT NULL CHECK (epoch >= 1),
  rev INTEGER NOT NULL CHECK (rev >= 0),
  state TEXT NOT NULL CHECK (state IN ('ready', 'failed')),
  problem TEXT,
  CHECK ((state = 'failed') = (problem IS NOT NULL))
) STRICT, WITHOUT ROWID;

-- Somebody in the game: a sheet, or a token that has no sheet. A hero, a companion and an NPC have a name of their own and a race. A monster
-- has a race only (its kind); what its token is called stands in label. A game made earlier may lack a name, a race or even a role: that is
-- empty here and never made up, and the check names it. race_from says where the race was read. written_id is the homebrew creature it was
-- put down from; the three columns behind it are the exact entry of a published collection, when the game uses one with that key.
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
  definition_kind TEXT CHECK (definition_kind = 'monster'),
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

CREATE TABLE actor_scores (
  game_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  ability TEXT NOT NULL CHECK (ability IN ('str', 'dex', 'con', 'int', 'wis', 'cha')),
  score INTEGER,
  save_proficient INTEGER CHECK (save_proficient IN (0, 1)),
  PRIMARY KEY (game_id, actor_id, ability),
  FOREIGN KEY (game_id, actor_id) REFERENCES actors
) STRICT, WITHOUT ROWID;

-- proficiency: 0 none, 1 proficient, 2 expertise
CREATE TABLE actor_skills (
  game_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  skill TEXT NOT NULL,
  position INTEGER NOT NULL,
  proficiency INTEGER NOT NULL,
  PRIMARY KEY (game_id, actor_id, skill),
  FOREIGN KEY (game_id, actor_id) REFERENCES actors
) STRICT, WITHOUT ROWID;

-- The classes of an actor in their order; a monster may have them too. listed: the sheet has a list of classes. Otherwise they were read from
-- the sheet's class text by the rule the server has for it, and when that cannot read it, class_id is empty and written has the text.
CREATE TABLE actor_classes (
  game_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  listed INTEGER NOT NULL CHECK (listed IN (0, 1)),
  class_id TEXT,
  level INTEGER,
  subclass_id TEXT,
  written TEXT,
  PRIMARY KEY (game_id, actor_id, position),
  FOREIGN KEY (game_id, actor_id) REFERENCES actors,
  CHECK ((class_id IS NULL) = (written IS NOT NULL))
) STRICT, WITHOUT ROWID;

-- Every token. label, hp, hp_max and ac are the token's own beside those of its sheet; of a token without a sheet they are in actors.
-- Only hidden = 0 may be shown to a player: hidden is empty when the game does not say.
CREATE TABLE placements (
  game_id TEXT NOT NULL REFERENCES game_rows,
  token_id TEXT NOT NULL CHECK (token_id <> ''),
  position INTEGER NOT NULL,
  actor_id TEXT NOT NULL,
  kind TEXT,
  map TEXT,
  x REAL,
  y REAL,
  size REAL,
  elevation INTEGER,
  ground_level INTEGER,
  hidden INTEGER CHECK (hidden IN (0, 1)),
  owner TEXT,
  picture TEXT,
  label TEXT,
  hp INTEGER,
  hp_max INTEGER,
  ac INTEGER,
  rest TEXT NOT NULL CHECK (json_valid(rest)),
  PRIMARY KEY (game_id, token_id),
  FOREIGN KEY (game_id, actor_id) REFERENCES actors
) STRICT;
CREATE INDEX placements_actor ON placements (game_id, actor_id);
CREATE INDEX placements_map ON placements (game_id, map);

-- A fight, one for each map. turn is the position of the participant whose turn it is.
CREATE TABLE encounters (
  game_id TEXT NOT NULL REFERENCES game_rows,
  map TEXT NOT NULL CHECK (map <> ''),
  position INTEGER NOT NULL,
  number INTEGER,
  round INTEGER,
  turn INTEGER,
  waiting INTEGER CHECK (waiting IN (0, 1)),
  rest TEXT NOT NULL CHECK (json_valid(rest)),
  PRIMARY KEY (game_id, map)
) STRICT;
-- token_written is the token as the fight names it; token_id and actor_id are empty when it is no longer on a map.
CREATE TABLE participants (
  game_id TEXT NOT NULL,
  map TEXT NOT NULL,
  participant_id TEXT NOT NULL CHECK (participant_id <> ''),
  position INTEGER NOT NULL,
  token_written TEXT,
  token_id TEXT,
  actor_id TEXT,
  name TEXT,
  initiative REAL,
  modifier REAL,
  die INTEGER,
  is_hero INTEGER CHECK (is_hero IN (0, 1)),
  hidden INTEGER CHECK (hidden IN (0, 1)),
  pending INTEGER CHECK (pending IN (0, 1)),
  rest TEXT NOT NULL CHECK (json_valid(rest)),
  PRIMARY KEY (game_id, map, participant_id),
  FOREIGN KEY (game_id, map) REFERENCES encounters,
  FOREIGN KEY (game_id, token_id) REFERENCES placements,
  FOREIGN KEY (game_id, actor_id) REFERENCES actors,
  CHECK ((token_id IS NULL) = (actor_id IS NULL))
) STRICT;
CREATE INDEX participants_token ON participants (game_id, token_id);
CREATE INDEX participants_actor ON participants (game_id, actor_id);

-- Coins. copper is what they are worth in copper pieces; coins has each kind as it is held. set-aside: the DM has not shown them yet.
CREATE TABLE purses (
  game_id TEXT NOT NULL REFERENCES game_rows,
  purse_id TEXT NOT NULL,
  place TEXT NOT NULL CHECK (place IN ('actor', 'party', 'set-aside')),
  actor_id TEXT,
  copper INTEGER NOT NULL CHECK (copper >= 0),
  coins TEXT NOT NULL CHECK (json_valid(coins)),
  PRIMARY KEY (game_id, purse_id),
  FOREIGN KEY (game_id, actor_id) REFERENCES actors,
  CHECK ((place = 'actor') = (actor_id IS NOT NULL))
) STRICT, WITHOUT ROWID;
CREATE INDEX purses_actor ON purses (game_id, actor_id);

-- A thing, in exactly one place. list says where in the game it is written. The game gives most things no id of their own, so item_id is made
-- of the holder and the place in its list. written is free text as somebody typed it, kept whole. resolution: 'pinned' is an exact entry of
-- a published collection; 'custom' an entry added at this table; 'inline' is described in full where it stands; 'unmatched' has an id that no
-- collection of this game has; 'free-text' has no id. A name is never guessed at. An empty quantity is one. charges is what is left; the game
-- does not count that yet, so it is empty. secret: only the DM knows of it.
CREATE TABLE held_items (
  game_id TEXT NOT NULL REFERENCES game_rows,
  item_id TEXT NOT NULL CHECK (item_id <> ''),
  position INTEGER NOT NULL,
  place TEXT NOT NULL CHECK (place IN ('actor', 'party', 'container', 'ground')),
  actor_id TEXT,
  container_id TEXT,
  map TEXT,
  x REAL,
  y REAL,
  list TEXT NOT NULL CHECK (list IN ('equipment', 'carried', 'party', 'ground', 'text', 'notes')),
  name TEXT,
  written TEXT,
  quantity INTEGER CHECK (quantity > 0),
  charges INTEGER CHECK (charges >= 0),
  charges_max INTEGER CHECK (charges_max >= 0),
  equipped INTEGER CHECK (equipped IN (0, 1)),
  attuned INTEGER CHECK (attuned IN (0, 1)),
  secret INTEGER NOT NULL CHECK (secret IN (0, 1)),
  note TEXT,
  written_id TEXT,
  release_id TEXT,
  definition_key TEXT,
  definition_kind TEXT CHECK (definition_kind IN ('weapon', 'armor', 'item', 'magic-item')),
  resolution TEXT NOT NULL CHECK (resolution IN ('pinned', 'custom', 'inline', 'unmatched', 'free-text')),
  rest TEXT CHECK (rest IS NULL OR json_valid(rest)),
  PRIMARY KEY (game_id, item_id),
  FOREIGN KEY (game_id, actor_id) REFERENCES actors,
  FOREIGN KEY (game_id, container_id) REFERENCES held_items (game_id, item_id),
  FOREIGN KEY (release_id, definition_key, definition_kind) REFERENCES definitions (release_id, public_id, kind),
  CHECK ((place = 'actor') = (actor_id IS NOT NULL) AND (place = 'container') = (container_id IS NOT NULL) AND (place = 'ground') = (map IS NOT NULL)),
  CHECK (container_id <> item_id),
  CHECK ((resolution = 'pinned') = (release_id IS NOT NULL)),
  CHECK ((release_id IS NULL) = (definition_key IS NULL) AND (release_id IS NULL) = (definition_kind IS NULL)),
  CHECK (resolution <> 'free-text' OR written_id IS NULL)
) STRICT;
CREATE INDEX held_items_actor ON held_items (game_id, actor_id);
CREATE INDEX held_items_container ON held_items (game_id, container_id) WHERE container_id IS NOT NULL;
CREATE INDEX held_items_definition ON held_items (release_id, definition_key, definition_kind) WHERE release_id IS NOT NULL;

-- status: 'granted' comes with a race, a feat or an item; 'known' is on the sheet and not prepared. 'always' is for spells a path gives: the
-- rules work those out and the game does not write them down yet.
CREATE TABLE actor_spells (
  game_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  list TEXT NOT NULL CHECK (list IN ('build', 'casting', 'text')),
  name TEXT,
  written TEXT,
  class_id TEXT,
  level INTEGER,
  status TEXT CHECK (status IN ('granted', 'known', 'prepared', 'always')),
  written_id TEXT,
  release_id TEXT,
  definition_key TEXT,
  definition_kind TEXT CHECK (definition_kind = 'spell'),
  resolution TEXT NOT NULL CHECK (resolution IN ('pinned', 'custom', 'inline', 'unmatched', 'free-text')),
  rest TEXT CHECK (rest IS NULL OR json_valid(rest)),
  PRIMARY KEY (game_id, actor_id, position),
  FOREIGN KEY (game_id, actor_id) REFERENCES actors,
  FOREIGN KEY (release_id, definition_key, definition_kind) REFERENCES definitions (release_id, public_id, kind),
  CHECK ((status IS NULL) = (list = 'text')),
  CHECK ((resolution = 'pinned') = (release_id IS NOT NULL)),
  CHECK ((release_id IS NULL) = (definition_key IS NULL) AND (release_id IS NULL) = (definition_kind IS NULL)),
  CHECK (resolution <> 'free-text' OR written_id IS NULL)
) STRICT;
CREATE INDEX actor_spells_definition ON actor_spells (release_id, definition_key, definition_kind) WHERE release_id IS NOT NULL;

-- Spell slots, a row for each level, and 'pact' for those of a warlock. counted: on the sheet, or in the game for a sheet filled in by hand.
-- maximum is empty where the class levels do not say it; used is empty when nothing is written down.
CREATE TABLE slot_pools (
  game_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  counted TEXT NOT NULL CHECK (counted IN ('sheet', 'game')),
  pool TEXT NOT NULL CHECK (pool = 'pact' OR pool GLOB 'slot:[1-9]'),
  level INTEGER,
  used INTEGER,
  maximum INTEGER,
  PRIMARY KEY (game_id, actor_id, counted, pool),
  FOREIGN KEY (game_id, actor_id) REFERENCES actors
) STRICT, WITHOUT ROWID;

-- Anything else that runs out. The rules work out the most there can be; the game writes down only what was used.
CREATE TABLE actor_resources (
  game_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  counted TEXT NOT NULL CHECK (counted IN ('sheet', 'game')),
  resource TEXT NOT NULL,
  used INTEGER NOT NULL,
  PRIMARY KEY (game_id, actor_id, counted, resource),
  FOREIGN KEY (game_id, actor_id) REFERENCES actors
) STRICT, WITHOUT ROWID;

-- The rounds that effects are counted in, one count for each map.
CREATE TABLE effect_clocks (
  game_id TEXT NOT NULL REFERENCES game_rows,
  clock_id TEXT NOT NULL CHECK (clock_id <> ''),
  position INTEGER NOT NULL,
  map TEXT,
  clock INTEGER,
  round INTEGER,
  rest TEXT NOT NULL CHECK (json_valid(rest)),
  PRIMARY KEY (game_id, clock_id)
) STRICT;

CREATE TABLE concentrations (
  game_id TEXT NOT NULL REFERENCES game_rows,
  concentration_id TEXT NOT NULL CHECK (concentration_id <> ''),
  position INTEGER NOT NULL,
  creature TEXT NOT NULL,
  actor_id TEXT,
  name TEXT,
  visibility TEXT,
  rest TEXT NOT NULL CHECK (json_valid(rest)),
  PRIMARY KEY (game_id, concentration_id),
  FOREIGN KEY (game_id, actor_id) REFERENCES actors
) STRICT;
CREATE INDEX concentrations_actor ON concentrations (game_id, actor_id);

-- An effect that is on somebody. target and source are as the game writes them; the actors are empty for one that is gone, and for the DM.
-- The rounds left are expires_at less the clock it counts on; an effect without expires_at ends in another way (duration). secret: 1 is
-- known to the DM only.
CREATE TABLE active_effects (
  game_id TEXT NOT NULL REFERENCES game_rows,
  effect_id TEXT NOT NULL CHECK (effect_id <> ''),
  position INTEGER NOT NULL,
  target TEXT,
  target_actor TEXT,
  source TEXT,
  source_actor TEXT,
  name TEXT,
  definition_id TEXT,
  stacking TEXT,
  duration TEXT,
  clock_id TEXT,
  applied_at INTEGER,
  expires_at INTEGER,
  uses_left INTEGER,
  turn_of TEXT,
  concentration_id TEXT,
  secret INTEGER NOT NULL CHECK (secret IN (0, 1)),
  rest TEXT NOT NULL CHECK (json_valid(rest)),
  PRIMARY KEY (game_id, effect_id),
  FOREIGN KEY (game_id, target_actor) REFERENCES actors (game_id, actor_id),
  FOREIGN KEY (game_id, source_actor) REFERENCES actors (game_id, actor_id),
  FOREIGN KEY (game_id, concentration_id) REFERENCES concentrations
) STRICT;
CREATE INDEX active_effects_target ON active_effects (game_id, target_actor);
CREATE INDEX active_effects_source ON active_effects (game_id, source_actor);
CREATE INDEX active_effects_concentration ON active_effects (game_id, concentration_id);

-- A condition on a token, or, with an empty token_id, what the sheet's box for conditions says, as it was typed. The game does not write down
-- who caused a condition or how long it lasts: one that does have a source and an end is an effect.
CREATE TABLE actor_conditions (
  game_id TEXT NOT NULL,
  condition_id TEXT NOT NULL CHECK (condition_id <> ''),
  position INTEGER NOT NULL,
  actor_id TEXT NOT NULL,
  token_id TEXT,
  condition TEXT,
  level INTEGER,
  written TEXT,
  PRIMARY KEY (game_id, condition_id),
  FOREIGN KEY (game_id, actor_id) REFERENCES actors,
  FOREIGN KEY (game_id, token_id) REFERENCES placements,
  CHECK ((condition IS NULL) = (written IS NOT NULL)),
  CHECK ((token_id IS NULL) = (written IS NOT NULL))
) STRICT;
CREATE INDEX actor_conditions_actor ON actor_conditions (game_id, actor_id);
CREATE INDEX actor_conditions_token ON actor_conditions (game_id, token_id);

-- The saved heroes of the server, in the same way. digest is that of the document the rows were made from. A saved hero is rested and has
-- nothing of the party, so there are no uses, effects or coins. A removed hero has no rows.
CREATE TABLE hero_sheets (
  hero_id TEXT PRIMARY KEY REFERENCES hero_library,
  format INTEGER NOT NULL CHECK (format >= 1),
  digest TEXT NOT NULL CHECK (length(digest) = 71),
  player TEXT,
  name TEXT CHECK (name <> ''),
  race TEXT CHECK (race <> ''),
  class_text TEXT,
  level INTEGER,
  hp_max INTEGER,
  ac INTEGER,
  speed INTEGER,
  xp INTEGER,
  spell_ability TEXT,
  rest TEXT NOT NULL CHECK (json_valid(rest))
) STRICT;
CREATE TABLE hero_scores (
  hero_id TEXT NOT NULL REFERENCES hero_sheets,
  ability TEXT NOT NULL CHECK (ability IN ('str', 'dex', 'con', 'int', 'wis', 'cha')),
  score INTEGER,
  save_proficient INTEGER CHECK (save_proficient IN (0, 1)),
  PRIMARY KEY (hero_id, ability)
) STRICT, WITHOUT ROWID;
CREATE TABLE hero_skills (
  hero_id TEXT NOT NULL REFERENCES hero_sheets,
  skill TEXT NOT NULL,
  position INTEGER NOT NULL,
  proficiency INTEGER NOT NULL,
  PRIMARY KEY (hero_id, skill)
) STRICT, WITHOUT ROWID;
CREATE TABLE hero_classes (
  hero_id TEXT NOT NULL REFERENCES hero_sheets,
  position INTEGER NOT NULL,
  listed INTEGER NOT NULL CHECK (listed IN (0, 1)),
  class_id TEXT,
  level INTEGER,
  subclass_id TEXT,
  written TEXT,
  PRIMARY KEY (hero_id, position),
  CHECK ((class_id IS NULL) = (written IS NOT NULL))
) STRICT, WITHOUT ROWID;
-- A saved hero belongs to no game, so nothing says which release an id means: written_id is as the sheet has it, and is not matched here.
CREATE TABLE hero_items (
  hero_id TEXT NOT NULL REFERENCES hero_sheets,
  item_id TEXT NOT NULL CHECK (item_id <> ''),
  position INTEGER NOT NULL,
  list TEXT NOT NULL CHECK (list IN ('equipment', 'carried', 'text', 'notes')),
  name TEXT,
  written TEXT,
  quantity INTEGER CHECK (quantity > 0),
  charges_max INTEGER CHECK (charges_max >= 0),
  equipped INTEGER CHECK (equipped IN (0, 1)),
  attuned INTEGER CHECK (attuned IN (0, 1)),
  note TEXT,
  written_id TEXT,
  rest TEXT CHECK (rest IS NULL OR json_valid(rest)),
  PRIMARY KEY (hero_id, item_id)
) STRICT;
CREATE TABLE hero_spells (
  hero_id TEXT NOT NULL REFERENCES hero_sheets,
  position INTEGER NOT NULL,
  list TEXT NOT NULL CHECK (list IN ('build', 'casting', 'text')),
  name TEXT,
  written TEXT,
  class_id TEXT,
  level INTEGER,
  status TEXT CHECK (status IN ('granted', 'known', 'prepared', 'always')),
  written_id TEXT,
  rest TEXT CHECK (rest IS NULL OR json_valid(rest)),
  PRIMARY KEY (hero_id, position)
) STRICT;
