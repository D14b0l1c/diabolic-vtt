-- The campaigns that people make here are collections too (own-campaigns.js). They are made again from the campaign's folder whenever that has
-- changed, so an earlier version that no game uses any more may go, whole. A release of anybody else is never deleted, as before; and one
-- that a game still uses cannot be, because the game's rows point at it.
-- Never edit this file once released: a change is a new, higher-numbered file.
DROP TRIGGER releases_delete;
CREATE TRIGGER releases_delete BEFORE DELETE ON releases WHEN OLD.published_at IS NOT NULL
  AND (SELECT c.principal FROM releases r JOIN content_sources s USING (source_key) JOIN creators c USING (creator_id) WHERE r.release_id = OLD.release_id) IS NOT 'system:campaigns'
BEGIN SELECT RAISE(ABORT, 'a published release is not deleted'); END;
DROP TRIGGER release_dependencies_delete;
CREATE TRIGGER release_dependencies_delete BEFORE DELETE ON release_dependencies WHEN (SELECT published_at FROM releases WHERE release_id = OLD.release_id) IS NOT NULL
  AND (SELECT c.principal FROM releases r JOIN content_sources s USING (source_key) JOIN creators c USING (creator_id) WHERE r.release_id = OLD.release_id) IS NOT 'system:campaigns'
BEGIN SELECT RAISE(ABORT, 'a published release does not change'); END;
DROP TRIGGER definitions_delete;
CREATE TRIGGER definitions_delete BEFORE DELETE ON definitions WHEN (SELECT published_at FROM releases WHERE release_id = OLD.release_id) IS NOT NULL
  AND (SELECT c.principal FROM releases r JOIN content_sources s USING (source_key) JOIN creators c USING (creator_id) WHERE r.release_id = OLD.release_id) IS NOT 'system:campaigns'
BEGIN SELECT RAISE(ABORT, 'a published release does not change'); END;
DROP TRIGGER definition_edges_delete;
CREATE TRIGGER definition_edges_delete BEFORE DELETE ON definition_edges WHEN (SELECT published_at FROM releases WHERE release_id = OLD.release_id) IS NOT NULL
  AND (SELECT c.principal FROM releases r JOIN content_sources s USING (source_key) JOIN creators c USING (creator_id) WHERE r.release_id = OLD.release_id) IS NOT 'system:campaigns'
BEGIN SELECT RAISE(ABORT, 'a published release does not change'); END;
DROP TRIGGER asset_refs_delete;
CREATE TRIGGER asset_refs_delete BEFORE DELETE ON asset_refs WHEN (SELECT published_at FROM releases WHERE release_id = OLD.release_id) IS NOT NULL
  AND (SELECT c.principal FROM releases r JOIN content_sources s USING (source_key) JOIN creators c USING (creator_id) WHERE r.release_id = OLD.release_id) IS NOT 'system:campaigns'
BEGIN SELECT RAISE(ABORT, 'a published release does not change'); END;
