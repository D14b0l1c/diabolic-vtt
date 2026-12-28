-- Rulesets, creators, collections and their releases, campaigns, what a game uses, and receipts for repeated requests.
-- Never edit this file once released: a change is a new, higher-numbered file.
-- A collection is a row here and never a table. None of them belongs to a campaign or needs one.
-- WITHOUT ROWID: the key is the row's only address. Only the tables with large texts keep the hidden row number, because looking a
-- key up in the other sort reads the whole row.

-- The rows are written from engine/rulesets.js when they are first needed; no ruleset id is written here.
CREATE TABLE rulesets (
  ruleset_id TEXT PRIMARY KEY CHECK (length(ruleset_id) BETWEEN 1 AND 80),
  label TEXT NOT NULL,
  core_namespace TEXT NOT NULL
) STRICT, WITHOUT ROWID;

-- Whose work it is, and who on this server looks after it. principal is the server's own name for that person, never one from
-- a file. One person may keep the work of several creators, so that two of them with the same collection id stay apart.
CREATE TABLE creators (
  creator_id TEXT PRIMARY KEY,
  principal TEXT NOT NULL CHECK (principal <> ''),
  name TEXT NOT NULL CHECK (name <> ''),
  url TEXT,
  created_at TEXT NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX creators_principal ON creators (principal);

-- A collection. source_key is made by the server; source_id is what its files call it, and only a claim.
-- name, url, uid and sharing are those of its newest release.
CREATE TABLE content_sources (
  source_key TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES creators,
  ruleset_id TEXT NOT NULL REFERENCES rulesets,
  source_id TEXT NOT NULL CHECK (source_id <> ''),
  namespace TEXT NOT NULL CHECK (namespace <> ''),
  source_type TEXT NOT NULL CHECK (source_type IN ('built-in', 'homebrew')),
  uid TEXT,
  name TEXT NOT NULL,
  url TEXT,
  sharing TEXT NOT NULL CHECK (sharing IN ('private', 'shared')),
  created_at TEXT NOT NULL,
  UNIQUE (creator_id, source_id, ruleset_id),
  UNIQUE (source_key, ruleset_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX content_sources_ruleset ON content_sources (ruleset_id, source_id);
CREATE UNIQUE INDEX content_sources_uid ON content_sources (creator_id, uid, ruleset_id) WHERE uid IS NOT NULL;
CREATE UNIQUE INDEX content_sources_built_in ON content_sources (source_id, ruleset_id) WHERE source_type = 'built-in';

-- license_id is made from the four values, so the same terms are one row, and a row never changes.
CREATE TABLE content_licenses (
  license_id TEXT PRIMARY KEY,
  label TEXT,
  url TEXT,
  attribution TEXT,
  redistribution TEXT NOT NULL CHECK (redistribution IN ('allowed', 'with-attribution', 'not-allowed', 'unknown'))
) STRICT, WITHOUT ROWID;

-- One version of a collection. pack is the canonical JSON of the whole normal pack, so that an export has the same digest.
-- A release is filled while published_at is empty; setting it is the last step, and after it nothing of the release can change.
CREATE TABLE releases (
  release_id TEXT PRIMARY KEY CHECK (length(release_id) = 36 AND release_id GLOB 'rel_*' AND substr(release_id, 5) NOT GLOB '*[^0-9a-f]*'),
  source_key TEXT NOT NULL,
  ruleset_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  version_label TEXT NOT NULL CHECK (version_label <> ''),
  digest TEXT NOT NULL CHECK (length(digest) = 71 AND digest GLOB 'sha256:*' AND substr(digest, 8) NOT GLOB '*[^0-9a-f]*'),
  format INTEGER NOT NULL CHECK (format >= 1),
  license_id TEXT NOT NULL REFERENCES content_licenses,
  published_at TEXT,
  pack TEXT NOT NULL CHECK (json_valid(pack) AND json_type(pack) = 'object'),
  UNIQUE (source_key, digest),
  UNIQUE (source_key, version_label),
  UNIQUE (source_key, revision),
  UNIQUE (release_id, ruleset_id),
  UNIQUE (release_id, source_key, ruleset_id),
  FOREIGN KEY (source_key, ruleset_id) REFERENCES content_sources (source_key, ruleset_id)
) STRICT;
CREATE INDEX releases_license ON releases (license_id);

-- What a release says it needs, and the release that was matched. Only something optional may be without one. The shared
-- ruleset_id keeps both sides on the same ruleset.
CREATE TABLE release_dependencies (
  release_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  ruleset_id TEXT NOT NULL,
  versions TEXT NOT NULL CHECK (json_valid(versions) AND json_type(versions) = 'array'),
  required INTEGER NOT NULL CHECK (required IN (0, 1)),
  matched_release_id TEXT,
  PRIMARY KEY (release_id, source_id),
  CHECK (required = 0 OR matched_release_id IS NOT NULL),
  CHECK (matched_release_id IS NULL OR matched_release_id <> release_id),
  FOREIGN KEY (release_id, ruleset_id) REFERENCES releases (release_id, ruleset_id),
  FOREIGN KEY (matched_release_id, ruleset_id) REFERENCES releases (release_id, ruleset_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX release_dependencies_matched ON release_dependencies (matched_release_id);

-- public_id is the key: <namespace>:<kind>:<id>. The same key may be in many releases; only both together name a definition.
CREATE TABLE definitions (
  release_id TEXT NOT NULL REFERENCES releases,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind <> ''),
  name TEXT NOT NULL,
  dm_only INTEGER NOT NULL CHECK (dm_only IN (0, 1)),
  format INTEGER NOT NULL CHECK (format >= 1),
  body TEXT NOT NULL CHECK (json_valid(body) AND json_type(body) = 'object'),
  PRIMARY KEY (release_id, public_id),
  UNIQUE (release_id, public_id, kind),
  CHECK (public_id GLOB '?*:?*:?*' AND instr(public_id, ':' || kind || ':') > 1)
) STRICT;
CREATE INDEX definition_list ON definitions (release_id, kind, name COLLATE NOCASE, public_id);

-- A reference from one definition to another, both pinned. position keeps their order inside the definition.
CREATE TABLE definition_edges (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  relation TEXT NOT NULL CHECK (relation <> ''),
  to_release_id TEXT NOT NULL,
  to_public_id TEXT NOT NULL,
  to_kind TEXT NOT NULL,
  PRIMARY KEY (release_id, public_id, position),
  FOREIGN KEY (release_id, public_id) REFERENCES definitions (release_id, public_id),
  FOREIGN KEY (to_release_id, to_public_id, to_kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;
CREATE INDEX definition_edges_to ON definition_edges (to_release_id, to_public_id, to_kind);

-- A stored file, once for each digest. Nobody may reach one through this table: that takes a row of asset_refs.
CREATE TABLE asset_blobs (
  digest TEXT PRIMARY KEY CHECK (length(digest) = 71 AND digest GLOB 'sha256:*' AND substr(digest, 8) NOT GLOB '*[^0-9a-f]*'),
  bytes INTEGER NOT NULL CHECK (bytes >= 1),
  mime TEXT NOT NULL CHECK (mime <> ''),
  width INTEGER CHECK (width >= 1),
  height INTEGER CHECK (height >= 1),
  relative_key TEXT NOT NULL UNIQUE CHECK (relative_key <> '' AND relative_key NOT GLOB '/*' AND instr(relative_key, '..') = 0 AND instr(relative_key, char(92)) = 0 AND instr(relative_key, ':') = 0),
  created_at TEXT NOT NULL,
  CHECK ((width IS NULL) = (height IS NULL))
) STRICT, WITHOUT ROWID;

-- Who may reach a file. Without a release: the creator who handed it in. With one: whoever may see that release.
CREATE TABLE asset_refs (
  ref_id TEXT PRIMARY KEY,
  digest TEXT NOT NULL REFERENCES asset_blobs,
  creator_id TEXT NOT NULL REFERENCES creators,
  release_id TEXT REFERENCES releases,
  license_id TEXT REFERENCES content_licenses,
  CHECK (ref_id = ifnull(release_id, creator_id) || '/' || digest),
  CHECK ((release_id IS NULL) = (license_id IS NULL))
) STRICT, WITHOUT ROWID;
CREATE INDEX asset_refs_digest ON asset_refs (digest);
CREATE INDEX asset_refs_creator ON asset_refs (creator_id);
CREATE INDEX asset_refs_release ON asset_refs (release_id);
CREATE INDEX asset_refs_license ON asset_refs (license_id);

-- A campaign refers to collections and owns none. campaign_id is what its files call it; campaign_key is made by the server.
CREATE TABLE campaigns (
  campaign_key TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES creators,
  campaign_id TEXT NOT NULL CHECK (campaign_id <> ''),
  ruleset_id TEXT NOT NULL REFERENCES rulesets,
  title TEXT NOT NULL CHECK (title <> ''),
  created_at TEXT NOT NULL,
  UNIQUE (creator_id, campaign_id),
  UNIQUE (campaign_key, ruleset_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX campaigns_ruleset ON campaigns (ruleset_id);

CREATE TABLE campaign_sources (
  campaign_key TEXT NOT NULL,
  source_key TEXT NOT NULL,
  ruleset_id TEXT NOT NULL,
  required INTEGER NOT NULL CHECK (required IN (0, 1)),
  release_id TEXT,
  PRIMARY KEY (campaign_key, source_key),
  FOREIGN KEY (campaign_key, ruleset_id) REFERENCES campaigns (campaign_key, ruleset_id),
  FOREIGN KEY (source_key, ruleset_id) REFERENCES content_sources (source_key, ruleset_id),
  FOREIGN KEY (release_id, source_key, ruleset_id) REFERENCES releases (release_id, source_key, ruleset_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX campaign_sources_source ON campaign_sources (source_key);
CREATE INDEX campaign_sources_release ON campaign_sources (release_id);

-- The releases a game uses, one of each collection. The games are still files, so game_id points at no table yet.
CREATE TABLE game_releases (
  game_id TEXT NOT NULL CHECK (game_id <> ''),
  release_id TEXT NOT NULL,
  source_key TEXT NOT NULL,
  ruleset_id TEXT NOT NULL,
  PRIMARY KEY (game_id, release_id),
  UNIQUE (game_id, source_key),
  FOREIGN KEY (release_id, source_key, ruleset_id) REFERENCES releases (release_id, source_key, ruleset_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX release_usage ON game_releases (release_id, game_id);

-- What a key means in a game: exactly one definition of one of its releases.
CREATE TABLE game_bindings (
  game_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  release_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  PRIMARY KEY (game_id, public_id),
  UNIQUE (game_id, public_id, kind),
  FOREIGN KEY (game_id, release_id) REFERENCES game_releases (game_id, release_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;
CREATE INDEX binding_source ON game_bindings (release_id, public_id, kind);
CREATE INDEX binding_game_release ON game_bindings (game_id, release_id);

-- What came of a request that carried an id of its own, so that the same request sent again is answered and not done twice.
-- A request about a game is known within that game and epoch; one about the library has neither. result_ref names what was
-- made; no answer is kept here. committed_rev is for the game's own changes, once games are in the database.
CREATE TABLE receipts (
  receipt_id INTEGER PRIMARY KEY,
  game_id TEXT,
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
CREATE UNIQUE INDEX receipts_command ON receipts (ifnull(game_id, ''), ifnull(epoch, 0), principal, command_id);
CREATE UNIQUE INDEX receipts_revision ON receipts (game_id, epoch, committed_rev) WHERE committed_rev IS NOT NULL;

-- A published release does not change, whoever asks. The insert rules also stop INSERT OR REPLACE, which removes the old row
-- without calling a delete rule; it can also strike by the hidden row number.
CREATE TRIGGER releases_insert BEFORE INSERT ON releases
WHEN NEW.published_at IS NOT NULL OR EXISTS (SELECT 1 FROM releases WHERE release_id = NEW.release_id OR rowid = NEW.rowid)
  OR EXISTS (SELECT 1 FROM releases WHERE source_key = NEW.source_key AND (digest = NEW.digest OR version_label = NEW.version_label OR revision = NEW.revision))
BEGIN SELECT RAISE(ABORT, 'a release is new, and published last'); END;
CREATE TRIGGER releases_update BEFORE UPDATE ON releases
WHEN OLD.published_at IS NOT NULL OR NEW.rowid <> OLD.rowid OR NEW.release_id IS NOT OLD.release_id OR NEW.source_key IS NOT OLD.source_key OR NEW.ruleset_id IS NOT OLD.ruleset_id
  OR NEW.revision IS NOT OLD.revision OR NEW.version_label IS NOT OLD.version_label OR NEW.digest IS NOT OLD.digest
BEGIN SELECT RAISE(ABORT, 'a release does not change'); END;
CREATE TRIGGER releases_delete BEFORE DELETE ON releases WHEN OLD.published_at IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'a published release is not deleted'); END;

CREATE TRIGGER release_dependencies_insert BEFORE INSERT ON release_dependencies
WHEN (SELECT published_at FROM releases WHERE release_id = NEW.release_id) IS NOT NULL
  OR (NEW.matched_release_id IS NOT NULL AND (SELECT published_at FROM releases WHERE release_id = NEW.matched_release_id) IS NULL)
BEGIN SELECT RAISE(ABORT, 'a published release does not change, and only a published one can be matched'); END;
CREATE TRIGGER release_dependencies_update BEFORE UPDATE ON release_dependencies
BEGIN SELECT RAISE(ABORT, 'a dependency does not change'); END;
CREATE TRIGGER release_dependencies_delete BEFORE DELETE ON release_dependencies
WHEN (SELECT published_at FROM releases WHERE release_id = OLD.release_id) IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'a published release does not change'); END;

CREATE TRIGGER definitions_insert BEFORE INSERT ON definitions
WHEN (SELECT published_at FROM releases WHERE release_id = NEW.release_id) IS NOT NULL OR EXISTS (SELECT 1 FROM definitions WHERE rowid = NEW.rowid)
BEGIN SELECT RAISE(ABORT, 'a published release does not change'); END;
CREATE TRIGGER definitions_update BEFORE UPDATE ON definitions
BEGIN SELECT RAISE(ABORT, 'a definition does not change'); END;
CREATE TRIGGER definitions_delete BEFORE DELETE ON definitions
WHEN (SELECT published_at FROM releases WHERE release_id = OLD.release_id) IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'a published release does not change'); END;

-- also: an edge leads to the same release or to one that was matched as a dependency
CREATE TRIGGER definition_edges_insert BEFORE INSERT ON definition_edges
WHEN (SELECT published_at FROM releases WHERE release_id = NEW.release_id) IS NOT NULL
  OR (NEW.to_release_id <> NEW.release_id AND NOT EXISTS (SELECT 1 FROM release_dependencies WHERE release_id = NEW.release_id AND matched_release_id = NEW.to_release_id))
BEGIN SELECT RAISE(ABORT, 'a published release does not change, and an edge stays within its dependencies'); END;
CREATE TRIGGER definition_edges_update BEFORE UPDATE ON definition_edges
BEGIN SELECT RAISE(ABORT, 'an edge does not change'); END;
CREATE TRIGGER definition_edges_delete BEFORE DELETE ON definition_edges
WHEN (SELECT published_at FROM releases WHERE release_id = OLD.release_id) IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'a published release does not change'); END;

CREATE TRIGGER asset_refs_insert BEFORE INSERT ON asset_refs
WHEN (SELECT published_at FROM releases WHERE release_id = NEW.release_id) IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'a published release does not change'); END;
CREATE TRIGGER asset_refs_update BEFORE UPDATE ON asset_refs
BEGIN SELECT RAISE(ABORT, 'an asset reference does not change'); END;
CREATE TRIGGER asset_refs_delete BEFORE DELETE ON asset_refs
WHEN (SELECT published_at FROM releases WHERE release_id = OLD.release_id) IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'a published release does not change'); END;

-- what a published release rests on: its terms, the record of its files and the identity of its collection
CREATE TRIGGER content_licenses_insert BEFORE INSERT ON content_licenses WHEN EXISTS (SELECT 1 FROM content_licenses WHERE license_id = NEW.license_id)
BEGIN SELECT RAISE(ABORT, 'these terms are there already'); END;
CREATE TRIGGER content_licenses_update BEFORE UPDATE ON content_licenses
BEGIN SELECT RAISE(ABORT, 'terms do not change'); END;
CREATE TRIGGER asset_blobs_insert BEFORE INSERT ON asset_blobs WHEN EXISTS (SELECT 1 FROM asset_blobs WHERE digest = NEW.digest OR relative_key = NEW.relative_key)
BEGIN SELECT RAISE(ABORT, 'this file is there already'); END;
CREATE TRIGGER asset_blobs_update BEFORE UPDATE OF digest, bytes, mime, width, height ON asset_blobs
BEGIN SELECT RAISE(ABORT, 'a stored file does not change'); END;
CREATE TRIGGER content_sources_insert BEFORE INSERT ON content_sources WHEN EXISTS (SELECT 1 FROM content_sources WHERE source_key = NEW.source_key)
BEGIN SELECT RAISE(ABORT, 'this collection is there already'); END;
CREATE TRIGGER content_sources_update BEFORE UPDATE OF source_key, creator_id, ruleset_id, source_id, namespace, source_type ON content_sources
BEGIN SELECT RAISE(ABORT, 'the identity of a collection does not change'); END;

CREATE TRIGGER game_releases_insert BEFORE INSERT ON game_releases
WHEN (SELECT published_at FROM releases WHERE release_id = NEW.release_id) IS NULL
  OR EXISTS (SELECT 1 FROM game_releases WHERE game_id = NEW.game_id AND ruleset_id <> NEW.ruleset_id)
BEGIN SELECT RAISE(ABORT, 'a game uses published releases of one ruleset'); END;
CREATE TRIGGER game_releases_update BEFORE UPDATE ON game_releases
BEGIN SELECT RAISE(ABORT, 'take the release out and put the other one in'); END;
CREATE TRIGGER receipts_update BEFORE UPDATE ON receipts
BEGIN SELECT RAISE(ABORT, 'a receipt does not change'); END;
