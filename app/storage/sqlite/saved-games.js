"use strict";
// The SQL behind the operations of contract.js for saved games: games, their documents, room setups, map names, custom entries,
// kept files, backups, the saved heroes, and imports. Asked for through the modules of repositories/.
// An "add" writes rows that are not there yet; the same one twice breaks a rule of the database and changes nothing.
const { StorageError } = require("../contract.js");
const { UNMEASURED, assetKey, rulesetOf, keepRuleset, fileSpelling } = require("./content.js");
const GameRows = require("./game-rows.js");

const now = () => new Date().toISOString();
const plain = r => ({ ...r });
const yes = v => v === 1;

// The row of a stored file, made when it is first needed. The caller has put the file in its place before.
function keepBlob(db, digest, bytes) {
  const blob = db.prepare("SELECT bytes FROM asset_blobs WHERE digest = ?").get(digest);
  if (blob && blob.bytes !== bytes) throw new StorageError("CONSTRAINT", "The file was measured differently before.");
  if (!blob) db.prepare("INSERT INTO asset_blobs (digest, bytes, mime, relative_key, created_at) VALUES (?, ?, ?, ?, ?)").run(digest, bytes, UNMEASURED, assetKey(digest), now());
}

const GAME = "SELECT game_id AS gameId, ruleset_id AS ruleset, layout, rev, epoch, metadata FROM games";
const game = ({ metadata, ...r }) => ({ ...r, ruleset: fileSpelling(r.ruleset), record: metadata });
const HERO = "SELECT hero_id AS heroId, removed, picture_path AS picturePath, saved_at AS savedAt, document AS text FROM hero_library";
const inRun = (db, id) => { if (!db.prepare("SELECT 1 FROM import_runs WHERE run_id = ? AND state = 'running'").get(id)) throw new StorageError("CONSTRAINT", "No such import is running."); };

const HANDLERS = {
  // ---------- games ----------
  "game.add": (db, { gameId, ruleset, layout, record, joinCode = null, dmKeyHash = null }) => {
    db.prepare("INSERT INTO games (game_id, ruleset_id, layout, metadata, join_code, dm_key_hash) VALUES (?, ?, ?, ?, ?, ?)").run(gameId, keepRuleset(db, rulesetOf(ruleset)), layout, record, joinCode, dmKeyHash);
    return { gameId };
  },
  "game.list": db => db.prepare(GAME + " ORDER BY game_id").all().map(game),
  "game.read": (db, { gameId }) => { const r = db.prepare(GAME + " WHERE game_id = ?").get(gameId); return r ? game(r) : null; },
  "game.access": (db, { gameId }) => { const r = db.prepare("SELECT join_code AS joinCode, dm_key_hash AS dmKeyHash FROM games WHERE game_id = ?").get(gameId); return r ? plain(r) : null; },
  "game.active": db => plain(db.prepare("SELECT active_game_id AS gameId, active_note AS note FROM installation").get()),
  "game.activate": (db, { gameId, note = null }) => { db.prepare("UPDATE installation SET active_game_id = ?, active_note = ?").run(gameId, note); return { gameId }; },
  "state.add": (db, { gameId, format, savedAt, text }) => { db.prepare("INSERT INTO snapshots (game_id, format, saved_at, payload) VALUES (?, ?, ?, ?)").run(gameId, format, savedAt, text); GameRows.whole(db, gameId, db.prepare("SELECT epoch, rev FROM games WHERE game_id = ?").get(gameId), text); return { gameId }; },
  "state.read": (db, { gameId }) => { const live = GameRows.readLive(db, gameId); return live && { ...db.prepare("SELECT rev, epoch FROM games WHERE game_id = ?").get(gameId), ...live }; },
  "state.saved": (db, { gameId }) => { const r = db.prepare("SELECT format, saved_at AS savedAt FROM snapshots WHERE game_id = ?").get(gameId); return r ? plain(r) : null; },
  "custom.add": (db, { gameId, entries }) => {
    const put = db.prepare("INSERT INTO custom_entries (game_id, public_id, position, kind, name, body) VALUES (?, ?, ?, ?, ?, ?)");
    for (const e of entries) put.run(gameId, e.key, e.position, e.kind, e.name, e.body);
    GameRows.matchAgain(db, gameId);
    return { added: entries.length };
  },
  "custom.list": (db, { gameId }) => db.prepare("SELECT public_id AS key, position, kind, name, body FROM custom_entries WHERE game_id = ? ORDER BY position").all(gameId).map(plain),

  // ---------- rooms ----------
  "setup.add": (db, { gameId, setups }) => {
    const put = db.prepare("INSERT INTO map_configs (game_id, config_key, map, saved_at, document) VALUES (?, ?, ?, ?, ?)");
    for (const s of setups) put.run(gameId, s.key, s.map ?? null, s.savedAt, s.text);
    return { added: setups.length };
  },
  "setup.list": (db, { gameId }) => db.prepare("SELECT config_key AS key, map, saved_at AS savedAt FROM map_configs WHERE game_id = ? ORDER BY config_key").all(gameId).map(plain),
  "setup.read": (db, { gameId, key }) => { const r = db.prepare("SELECT config_key AS key, map, saved_at AS savedAt, document AS text FROM map_configs WHERE game_id = ? AND config_key = ?").get(gameId, key); return r ? plain(r) : null; },
  "mapname.add": (db, { gameId, names }) => {
    const put = db.prepare("INSERT INTO game_maps (game_id, file_name, position, name) VALUES (?, ?, ?, ?)");
    names.forEach((n, i) => put.run(gameId, n.file, i, n.name));
    return { added: names.length };
  },
  "mapname.list": (db, { gameId }) => db.prepare("SELECT file_name AS file, name FROM game_maps WHERE game_id = ? ORDER BY position").all(gameId).map(plain),

  // ---------- files ----------
  "file.add": (db, { files }) => {
    const put = db.prepare("INSERT INTO kept_files (path, kind, game_id, digest, bytes, modified_at) VALUES (?, ?, ?, ?, ?, ?)");
    for (const f of files) { if (f.digest) keepBlob(db, f.digest, f.bytes); put.run(f.path, f.kind, f.gameId ?? null, f.digest ?? null, f.bytes, f.modifiedAt); }
    return { added: files.length };
  },
  "file.list": (db, { gameId = null, kind = null, after = "", limit = 1000 }) => db.prepare("SELECT path, kind, game_id AS gameId, digest, bytes, modified_at AS modifiedAt FROM kept_files WHERE path > :after"
    + (gameId === null ? "" : " AND game_id = :gameId") + (kind === null ? "" : " AND kind = :kind") + " ORDER BY path LIMIT :limit").all({ after, limit, ...(gameId !== null && { gameId }), ...(kind !== null && { kind }) }).map(plain),
  "backup.add": (db, { gameId, backups }) => {
    const put = db.prepare("INSERT INTO backup_manifests (path, game_id, backup_id, kind, format, made_at, readable) VALUES (?, ?, ?, ?, 1, ?, ?)");
    for (const b of backups) put.run(b.path, gameId, b.id, b.kind, b.madeAt, Number(b.readable));
    return { added: backups.length };
  },
  "backup.list": (db, { gameId }) => db.prepare("SELECT b.backup_id AS id, b.kind, b.made_at AS madeAt, b.readable, b.path, f.bytes, f.digest FROM backup_manifests b JOIN kept_files f USING (path) WHERE b.game_id = ? ORDER BY b.made_at DESC, b.backup_id DESC").all(gameId).map(b => ({ ...b, readable: yes(b.readable) })),

  // ---------- heroes ----------
  "hero.add": (db, { heroId, removed, picturePath = null, savedAt, text, seen }) => {
    db.prepare("INSERT INTO hero_library (hero_id, removed, picture_path, saved_at, document) VALUES (?, ?, ?, ?, ?)").run(heroId, Number(removed), picturePath, savedAt, text);
    const put = db.prepare("INSERT INTO hero_seen (hero_id, game_id, position, hash) VALUES (?, ?, ?, ?)");
    seen.forEach((s, i) => put.run(heroId, s.gameId, i, s.hash));
    GameRows.writeHero(db, heroId, removed, text);
    return { heroId };
  },
  "hero.list": db => db.prepare("SELECT hero_id AS heroId, removed, picture_path AS picturePath, saved_at AS savedAt FROM hero_library ORDER BY hero_id").all().map(h => ({ ...h, removed: yes(h.removed) })),
  "hero.read": (db, { heroId }) => {
    const h = db.prepare(HERO + " WHERE hero_id = ?").get(heroId);
    return h ? { ...h, removed: yes(h.removed), seen: db.prepare("SELECT game_id AS gameId, hash FROM hero_seen WHERE hero_id = ? ORDER BY position").all(heroId).map(plain) } : null;
  },

  // ---------- imports ----------
  "import.begin": (db, { id, source }) => { db.prepare("INSERT INTO import_runs (run_id, source_digest, state, started_at) VALUES (?, ?, 'running', ?)").run(id, source, now()); return { id }; },
  "import.files": (db, { id, files }) => {
    inRun(db, id);
    const put = db.prepare("INSERT INTO import_files (run_id, path, kind, game_id, bytes, digest, modified_at, place, same) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    for (const f of files) put.run(id, f.path, f.kind, f.gameId ?? null, f.bytes, f.digest, f.modifiedAt, f.place, f.same ?? null);
    return { added: files.length };
  },
  "import.issues": (db, { id, issues }) => {
    inRun(db, id);
    const put = db.prepare("INSERT INTO migration_issues (run_id, code, blocking, path, game_id, detail, digest) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const i of issues) { if (i.digest) keepBlob(db, i.digest, i.bytes); put.run(id, i.code, Number(i.blocking), i.path, i.gameId ?? null, i.detail, i.digest ?? null); }
    return { added: issues.length };
  },
  "import.finish": (db, { id }) => { inRun(db, id); db.prepare("UPDATE import_runs SET state = 'verified', finished_at = ? WHERE run_id = ?").run(now(), id); return { id }; },
  "import.read": db => { const r = db.prepare("SELECT run_id AS id, source_digest AS source, state, started_at AS startedAt, finished_at AS finishedAt FROM import_runs ORDER BY started_at DESC, run_id LIMIT 1").get(); return r ? plain(r) : null; },
  "import.fileList": (db, { id, after = "", limit = 1000 }) => db.prepare("SELECT path, kind, game_id AS gameId, bytes, digest, modified_at AS modifiedAt, place, same FROM import_files WHERE run_id = ? AND path > ? ORDER BY path LIMIT ?").all(id, after, limit).map(plain),
  "import.issueList": (db, { id }) => db.prepare("SELECT code, blocking, path, game_id AS gameId, detail, digest, resolved_at AS resolvedAt FROM migration_issues WHERE run_id = ? ORDER BY issue_id").all(id).map(i => ({ ...i, blocking: yes(i.blocking) }))
};

module.exports = { HANDLERS };
