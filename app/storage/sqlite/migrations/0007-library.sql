-- The library of the builders: what people make with them, saved and changed there without a game. A game or a campaign gets a copy, so
-- nothing here points at one, and deleting either leaves the other alone.
-- Never edit this file once released: a change is a new, higher-numbered file.

-- One thing: a monster, an item, a spell, and so on. data is what the thing says, as its kind writes it (docs/import-formats.md). own has what
-- only its maker sees. rev goes up with each save, and a save says which one it was made on.
CREATE TABLE library_entries (
  kind TEXT NOT NULL CHECK (kind <> ''),
  entry_id TEXT NOT NULL CHECK (entry_id <> '' AND length(entry_id) <= 64 AND entry_id NOT GLOB '*[^a-z0-9-]*'),
  name TEXT NOT NULL CHECK (name <> ''),
  owner TEXT CHECK (owner <> ''),
  dm_only INTEGER NOT NULL DEFAULT 0 CHECK (dm_only IN (0, 1)),
  data TEXT NOT NULL CHECK (json_valid(data)),
  own TEXT CHECK (json_valid(own) AND json_type(own) = 'object'),
  origin TEXT CHECK (json_valid(origin) AND json_type(origin) = 'object'),
  rev INTEGER NOT NULL CHECK (rev >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (kind, entry_id)
) STRICT;
CREATE INDEX library_entries_name ON library_entries (kind, name COLLATE NOCASE, entry_id);

-- What was added to a game or a campaign, under the name that was given to that, so that it is done once. copy is the thing as it was then.
-- It waits for a game that is not open, until that is opened. The thing and the game may be gone since, so neither is a reference.
CREATE TABLE library_additions (
  position INTEGER PRIMARY KEY,
  operation_id TEXT NOT NULL UNIQUE CHECK (operation_id <> ''),
  kind TEXT NOT NULL,
  entry_id TEXT NOT NULL,
  name TEXT NOT NULL,
  target TEXT NOT NULL CHECK (target IN ('game', 'campaign')),
  target_id TEXT NOT NULL CHECK (target_id <> ''),
  copy TEXT NOT NULL CHECK (json_valid(copy)),
  waiting INTEGER NOT NULL CHECK (waiting IN (0, 1)),
  added_at TEXT NOT NULL,
  arrived_at TEXT,
  CHECK (target = 'game' OR waiting = 0)
) STRICT;
CREATE INDEX library_additions_waiting ON library_additions (target_id, position) WHERE waiting = 1;

-- Drawn maps. A project of the library has no game; game_id is no reference, because the game may still be in files.
-- document has the rooms and what goes with them; the drawings of its rooms are apart, because they are large and change more often.
CREATE TABLE map_projects (
  project_id TEXT PRIMARY KEY CHECK (project_id <> ''),
  game_id TEXT CHECK (game_id <> ''),
  name TEXT NOT NULL,
  rev INTEGER NOT NULL CHECK (rev >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  document TEXT NOT NULL CHECK (json_valid(document) AND json_type(document) = 'object')
) STRICT;
CREATE INDEX map_projects_game ON map_projects (game_id, name COLLATE NOCASE);

-- Whole drawings of a room, of which the program keeps the newest ones.
CREATE TABLE map_drafts (
  project_id TEXT NOT NULL REFERENCES map_projects ON DELETE CASCADE,
  board_id TEXT NOT NULL CHECK (board_id <> ''),
  revision INTEGER NOT NULL CHECK (revision >= 0),
  document TEXT NOT NULL CHECK (json_valid(document)),
  PRIMARY KEY (project_id, board_id, revision)
) STRICT;

-- One stroke each. A drawing is a whole one and the strokes with a higher revision.
CREATE TABLE map_edits (
  project_id TEXT NOT NULL REFERENCES map_projects ON DELETE CASCADE,
  board_id TEXT NOT NULL CHECK (board_id <> ''),
  revision INTEGER NOT NULL CHECK (revision >= 1),
  edit TEXT NOT NULL CHECK (json_valid(edit)),
  PRIMARY KEY (project_id, board_id, revision)
) STRICT, WITHOUT ROWID;

-- What was finished and handed out. It never changes, and goes with its project.
CREATE TABLE map_releases (
  project_id TEXT NOT NULL REFERENCES map_projects ON DELETE CASCADE,
  release_id TEXT NOT NULL CHECK (release_id <> ''),
  created_at TEXT NOT NULL,
  document TEXT NOT NULL CHECK (json_valid(document)),
  PRIMARY KEY (project_id, release_id)
) STRICT;
CREATE TRIGGER map_releases_stay BEFORE UPDATE ON map_releases BEGIN SELECT RAISE(ABORT, 'a finished map does not change'); END;

-- The pictures that a project draws with. The files are kept by their digest, as all others.
CREATE TABLE map_assets (
  project_id TEXT NOT NULL REFERENCES map_projects ON DELETE CASCADE,
  digest TEXT NOT NULL REFERENCES asset_blobs,
  PRIMARY KEY (project_id, digest)
) STRICT, WITHOUT ROWID;
CREATE INDEX map_assets_digest ON map_assets (digest);
