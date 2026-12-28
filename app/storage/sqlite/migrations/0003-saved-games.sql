-- Saved games, their room setups and files, the saved heroes, and what an import of today's files found.
-- Never edit this file once released: a change is a new, higher-numbered file.
-- A live game is one JSON document. Text columns that hold a whole file keep its text exactly as it was, sign for sign.

-- rev goes up with every change of the game; epoch goes up when an older copy is put in its place. metadata is the game's record
-- without its two secrets, which have columns of their own so that nobody hands them out with the rest; '{}' is a game that has no
-- record yet. layout says where today's files of the game stand: at the root of the data folder, or in a folder of their own.
CREATE TABLE games (
  game_id TEXT PRIMARY KEY CHECK (game_id <> ''),
  ruleset_id TEXT NOT NULL REFERENCES rulesets,
  layout TEXT NOT NULL CHECK (layout IN ('root', 'folder')),
  rev INTEGER NOT NULL DEFAULT 0 CHECK (rev >= 0),
  epoch INTEGER NOT NULL DEFAULT 1 CHECK (epoch >= 1),
  metadata TEXT NOT NULL CHECK (json_valid(metadata) AND json_type(metadata) = 'object'
    AND json_extract(metadata, '$.joinCode') IS NULL AND json_extract(metadata, '$.dmKeyHash') IS NULL),
  join_code TEXT,
  dm_key_hash TEXT,
  UNIQUE (game_id, ruleset_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX games_ruleset ON games (ruleset_id);
CREATE UNIQUE INDEX games_root ON games (layout) WHERE layout = 'root';
CREATE TRIGGER games_update BEFORE UPDATE ON games
WHEN NEW.game_id <> OLD.game_id OR NEW.rev < OLD.rev OR NEW.epoch < OLD.epoch
BEGIN SELECT RAISE(ABORT, 'a game keeps its id, and its numbers only go up'); END;

-- Which game runs, and the note that said so, as it was written. Both are empty when it was never said.
ALTER TABLE installation ADD COLUMN active_game_id TEXT REFERENCES games;
ALTER TABLE installation ADD COLUMN active_note TEXT CHECK (active_note IS NULL OR (json_valid(active_note) AND json_type(active_note) = 'object'));

-- The live game, one document for each game. format 1 is what the server writes to state.json; a document of any earlier version is
-- also format 1, because the server brings it up to date when it opens it.
CREATE TABLE snapshots (
  game_id TEXT PRIMARY KEY REFERENCES games,
  format INTEGER NOT NULL CHECK (format >= 1),
  saved_at INTEGER NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_type(payload) = 'object')
) STRICT;

-- The DM's own room setups. config_key is made from the address of the room's picture; map is that address when the setup names it.
CREATE TABLE map_configs (
  game_id TEXT NOT NULL REFERENCES games,
  config_key TEXT NOT NULL CHECK (length(config_key) = 64 AND config_key NOT GLOB '*[^0-9a-f]*'),
  map TEXT,
  saved_at INTEGER NOT NULL,
  document TEXT NOT NULL CHECK (json_valid(document) AND json_type(document) = 'object'),
  PRIMARY KEY (game_id, config_key)
) STRICT;

-- The names given to uploaded maps. The picture itself is a row of kept_files, and may be gone.
CREATE TABLE game_maps (
  game_id TEXT NOT NULL REFERENCES games,
  file_name TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  name TEXT NOT NULL,
  PRIMARY KEY (game_id, file_name)
) STRICT, WITHOUT ROWID;

-- The rules entries people added at the table, one row for each, so that they can be looked up. The live game still owns them: these
-- rows are made from its document and are never more than a copy.
CREATE TABLE custom_entries (
  game_id TEXT NOT NULL REFERENCES snapshots,
  public_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  kind TEXT NOT NULL CHECK (kind <> ''),
  name TEXT NOT NULL,
  body TEXT NOT NULL CHECK (json_valid(body) AND json_type(body) = 'object'),
  PRIMARY KEY (game_id, public_id),
  CHECK (public_id GLOB 'custom:?*:?*' AND instr(public_id, ':' || kind || ':') > 1)
) STRICT;

-- Files that stay files: pictures, a game's copy of its campaign, the library, backups, sign-in records. path is where the file
-- stands in the data folder. An empty file has no digest. To reach a file takes a row here; its digest alone gives nothing.
CREATE TABLE kept_files (
  path TEXT PRIMARY KEY CHECK (path <> '' AND path NOT GLOB '/*' AND instr('/' || path || '/', '/../') = 0 AND instr('/' || path || '/', '/./') = 0 AND instr(path, '//') = 0),
  kind TEXT NOT NULL CHECK (kind <> ''),
  game_id TEXT REFERENCES games,
  digest TEXT REFERENCES asset_blobs,
  bytes INTEGER NOT NULL CHECK (bytes >= 0),
  modified_at INTEGER NOT NULL,
  CHECK ((digest IS NULL) = (bytes = 0))
) STRICT, WITHOUT ROWID;
CREATE INDEX kept_files_game ON kept_files (game_id, kind, path);
CREATE INDEX kept_files_digest ON kept_files (digest);

-- The copies of games made before there was a database. They are listed and never played from here.
CREATE TABLE backup_manifests (
  path TEXT PRIMARY KEY REFERENCES kept_files,
  game_id TEXT NOT NULL REFERENCES games,
  backup_id TEXT NOT NULL CHECK (backup_id <> ''),
  kind TEXT NOT NULL CHECK (kind IN ('manual', 'before-restore', 'before-reset')),
  format INTEGER NOT NULL CHECK (format >= 1),
  made_at INTEGER NOT NULL,
  readable INTEGER NOT NULL CHECK (readable IN (0, 1)),
  UNIQUE (game_id, backup_id)
) STRICT, WITHOUT ROWID;

-- The heroes of the whole server. document is the hero's file with an empty "seen". A removed hero stays, so that an old game does
-- not bring it back.
CREATE TABLE hero_library (
  hero_id TEXT PRIMARY KEY,
  removed INTEGER NOT NULL CHECK (removed IN (0, 1)),
  picture_path TEXT REFERENCES kept_files,
  saved_at INTEGER NOT NULL,
  document TEXT NOT NULL CHECK (json_valid(document) AND json_type(document) = 'object')
) STRICT;
CREATE INDEX hero_library_picture ON hero_library (picture_path);
-- What each game last held of a hero. A game that was deleted leaves its row here, so game_id is no reference.
CREATE TABLE hero_seen (
  hero_id TEXT NOT NULL REFERENCES hero_library,
  game_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  hash TEXT NOT NULL,
  PRIMARY KEY (hero_id, game_id)
) STRICT, WITHOUT ROWID;

-- An import of a data folder. source_digest is made from the list of its files, so the same files have the same one.
CREATE TABLE import_runs (
  run_id TEXT PRIMARY KEY,
  source_digest TEXT NOT NULL CHECK (length(source_digest) = 71),
  state TEXT NOT NULL CHECK (state IN ('running', 'verified')),
  started_at TEXT NOT NULL,
  finished_at TEXT,
  CHECK ((state = 'running') = (finished_at IS NULL))
) STRICT, WITHOUT ROWID;

-- Every file that was there, and what became of it: rows, a kept file, or left where it was. same says how the rows give it back.
CREATE TABLE import_files (
  run_id TEXT NOT NULL REFERENCES import_runs,
  path TEXT NOT NULL,
  kind TEXT NOT NULL,
  game_id TEXT,
  bytes INTEGER NOT NULL CHECK (bytes >= 0),
  digest TEXT NOT NULL CHECK (length(digest) = 71),
  modified_at INTEGER NOT NULL,
  place TEXT NOT NULL CHECK (place IN ('rows', 'file', 'left-out')),
  same TEXT CHECK (same IN ('bytes', 'json')),
  PRIMARY KEY (run_id, path)
) STRICT, WITHOUT ROWID;

-- What an import could not read, or wants a person to know. digest is the original, whole. A blocking one that is not resolved keeps
-- the database from being put in use. detail has no contents of a file, no key and no code.
CREATE TABLE migration_issues (
  issue_id INTEGER PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES import_runs,
  code TEXT NOT NULL CHECK (code <> ''),
  blocking INTEGER NOT NULL CHECK (blocking IN (0, 1)),
  path TEXT NOT NULL,
  game_id TEXT,
  detail TEXT NOT NULL,
  digest TEXT REFERENCES asset_blobs,
  resolved_at TEXT
) STRICT;
CREATE INDEX migration_issues_run ON migration_issues (run_id);
CREATE INDEX migration_issues_digest ON migration_issues (digest);
CREATE INDEX migration_issues_open ON migration_issues (blocking) WHERE resolved_at IS NULL;

-- A file that an import took over has not been looked into: application/octet-stream and no size of a picture. It may be measured
-- once. Nothing else of a stored file changes.
DROP TRIGGER asset_blobs_update;
CREATE TRIGGER asset_blobs_update BEFORE UPDATE OF digest, bytes, mime, width, height ON asset_blobs
WHEN NEW.digest <> OLD.digest OR NEW.bytes <> OLD.bytes OR OLD.mime <> 'application/octet-stream' OR OLD.width IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'a stored file does not change'); END;

-- The games are here now, so what a game uses and its receipts point at them. SQLite adds no reference to a table that is there: each
-- is made again, the one that is pointed at last to go. A row of a game that does not exist stops this step, and it is undone.
CREATE TABLE game_releases_next (
  game_id TEXT NOT NULL,
  release_id TEXT NOT NULL,
  source_key TEXT NOT NULL,
  ruleset_id TEXT NOT NULL,
  PRIMARY KEY (game_id, release_id),
  UNIQUE (game_id, source_key),
  FOREIGN KEY (game_id, ruleset_id) REFERENCES games (game_id, ruleset_id),
  FOREIGN KEY (release_id, source_key, ruleset_id) REFERENCES releases (release_id, source_key, ruleset_id)
) STRICT, WITHOUT ROWID;
INSERT INTO game_releases_next (game_id, release_id, source_key, ruleset_id) SELECT game_id, release_id, source_key, ruleset_id FROM game_releases;
CREATE TABLE game_bindings_next (
  game_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  release_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  PRIMARY KEY (game_id, public_id),
  UNIQUE (game_id, public_id, kind),
  FOREIGN KEY (game_id, release_id) REFERENCES game_releases_next (game_id, release_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;
INSERT INTO game_bindings_next (game_id, public_id, release_id, kind) SELECT game_id, public_id, release_id, kind FROM game_bindings;
DROP TABLE game_bindings;
DROP TABLE game_releases;
ALTER TABLE game_releases_next RENAME TO game_releases;
ALTER TABLE game_bindings_next RENAME TO game_bindings;
CREATE INDEX release_usage ON game_releases (release_id, game_id);
CREATE INDEX binding_source ON game_bindings (release_id, public_id, kind);
CREATE INDEX binding_game_release ON game_bindings (game_id, release_id);
CREATE TRIGGER game_releases_insert BEFORE INSERT ON game_releases
WHEN (SELECT published_at FROM releases WHERE release_id = NEW.release_id) IS NULL
BEGIN SELECT RAISE(ABORT, 'a game uses published releases'); END;
CREATE TRIGGER game_releases_update BEFORE UPDATE ON game_releases
BEGIN SELECT RAISE(ABORT, 'take the release out and put the other one in'); END;

CREATE TABLE receipts_next (
  receipt_id INTEGER PRIMARY KEY,
  game_id TEXT REFERENCES games,
  epoch INTEGER CHECK (epoch >= 1),
  principal TEXT NOT NULL CHECK (principal <> ''),
  command_id TEXT NOT NULL CHECK (command_id <> ''),
  request_digest TEXT NOT NULL CHECK (length(request_digest) = 71),
  committed_rev INTEGER CHECK (committed_rev >= 0),
  result_code TEXT NOT NULL,
  result_ref TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK ((game_id IS NULL) = (epoch IS NULL)),
  CHECK (committed_rev IS NULL OR game_id IS NOT NULL)
) STRICT;
INSERT INTO receipts_next (receipt_id, game_id, epoch, principal, command_id, request_digest, committed_rev, result_code, result_ref, created_at)
  SELECT receipt_id, game_id, epoch, principal, command_id, request_digest, committed_rev, result_code, result_ref, created_at FROM receipts;
DROP TABLE receipts;
ALTER TABLE receipts_next RENAME TO receipts;
CREATE UNIQUE INDEX receipts_command ON receipts (ifnull(game_id, ''), ifnull(epoch, 0), principal, command_id);
CREATE UNIQUE INDEX receipts_revision ON receipts (game_id, epoch, committed_rev) WHERE committed_rev IS NOT NULL;
CREATE INDEX receipts_game ON receipts (game_id);
CREATE TRIGGER receipts_update BEFORE UPDATE ON receipts
BEGIN SELECT RAISE(ABORT, 'a receipt does not change'); END;
-- A reference cannot say that a receipt belongs to the game as it is now: the older ones of an earlier epoch stay.
CREATE TRIGGER receipts_insert BEFORE INSERT ON receipts
WHEN NEW.game_id IS NOT NULL AND EXISTS (SELECT 1 FROM games WHERE game_id = NEW.game_id AND (epoch <> NEW.epoch OR rev < NEW.committed_rev))
BEGIN SELECT RAISE(ABORT, 'a receipt is of the game as it is now'); END;
