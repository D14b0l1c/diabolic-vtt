"use strict";
// The SQL of the builders' library: the things people make, what was added to a game or a campaign, and drawn maps
// (migrations/0007-library.sql). Asked for through repositories/library.js.
const { StorageError } = require("../contract.js");
const { assetKey } = require("./content.js");

const now = () => new Date().toISOString();
const json = v => (v === undefined ? null : JSON.stringify(v));
const some = (key, v) => (v === null ? {} : { [key]: JSON.parse(v) });
const older = what => { throw new StorageError("REVISION_CONFLICT", what + " was changed by somebody else since."); };

// ---------- things ----------
const HEAD = "kind, entry_id AS id, name, owner, shared, dm_only AS dmOnly, rev, created_at AS createdAt, updated_at AS updatedAt";
function entry({ dmOnly, owner, shared, data, own, origin, ...r }) {
  return { ...r, ...(owner === null ? {} : { owner }), ...(shared ? { shared: true } : {}), ...(dmOnly ? { dmOnly: true } : {}), ...(data === undefined ? {} : { data: JSON.parse(data), ...some("own", own) }), ...some("origin", origin) };
}
const readEntry = (db, { kind, id }) => { const r = db.prepare("SELECT " + HEAD + ", data, own, origin FROM library_entries WHERE kind = ? AND entry_id = ?").get(kind, id); return r ? entry(r) : null; };
function putEntry(db, { kind, id, name, owner, shared = false, dmOnly = false, data, own, origin, rev }) {
  const at = now(), values = [name, owner ?? null, Number(shared), Number(dmOnly), json(data), json(own), json(origin)];
  const done = rev === 0
    ? db.prepare("INSERT INTO library_entries (name, owner, shared, dm_only, data, own, origin, rev, created_at, updated_at, kind, entry_id) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?) ON CONFLICT DO NOTHING").run(...values, at, at, kind, id)
    : db.prepare("UPDATE library_entries SET name = ?, owner = ?, shared = ?, dm_only = ?, data = ?, own = ?, origin = ?, rev = rev + 1, updated_at = ? WHERE kind = ? AND entry_id = ? AND rev = ?").run(...values, at, kind, id, rev);
  if (!Number(done.changes)) older(JSON.stringify(kind + "/" + id));
  return readEntry(db, { kind, id });
}

// ---------- what was added ----------
const ADDED = "SELECT operation_id AS operationId, kind, entry_id AS id, name, target, target_id AS targetId, copy, waiting, added_at AS addedAt, arrived_at AS arrivedAt FROM library_additions ";
const addition = ({ target, targetId, copy, waiting, arrivedAt, ...r }) => ({ ...r, target: { type: target, id: targetId }, copy: JSON.parse(copy), waiting: waiting === 1, ...(arrivedAt === null ? {} : { arrivedAt }) });
const readAddition = (db, operationId) => { const r = db.prepare(ADDED + "WHERE operation_id = ?").get(operationId); return r ? addition(r) : null; };

// ---------- maps ----------
const PROJECT = "SELECT project_id AS id, game_id AS gameId, name, rev, created_at AS createdAt, updated_at AS updatedAt";
const project = ({ gameId, document, ...r }) => ({ ...r, gameId, ...(document === undefined ? {} : { document: JSON.parse(document) }) });
// One change of a list; all of a list is one transaction. rev is that of the project as it was read, 0 for a new one.
const MAP = {
  project(db, { id, gameId, name, document, rev }) {
    const at = now(), done = rev === 0
      ? db.prepare("INSERT INTO map_projects (project_id, game_id, name, rev, created_at, updated_at, document) VALUES (?, ?, ?, 1, ?, ?, ?) ON CONFLICT DO NOTHING").run(id, gameId ?? null, name, at, at, json(document))
      : db.prepare("UPDATE map_projects SET game_id = ?, name = ?, rev = rev + 1, updated_at = ?, document = ? WHERE project_id = ? AND rev = ?").run(gameId ?? null, name, at, json(document), id, rev);
    if (!Number(done.changes)) older("The map project " + JSON.stringify(id));
  },
  removeProject(db, { id, rev }) {
    if (!Number(db.prepare("DELETE FROM map_projects WHERE project_id = ? AND rev = ?").run(id, rev).changes) && db.prepare("SELECT 1 FROM map_projects WHERE project_id = ?").get(id)) older("The map project " + JSON.stringify(id));
  },
  // A whole drawing. The strokes that are in it go, unless an older drawing that is kept needs them; keep says how many are kept.
  draft(db, { id, boardId, revision, document, keep = 2 }) {
    db.prepare("INSERT INTO map_drafts (project_id, board_id, revision, document) VALUES (?, ?, ?, ?) ON CONFLICT (project_id, board_id, revision) DO UPDATE SET document = excluded.document").run(id, boardId, revision, json(document));
    db.prepare("DELETE FROM map_drafts WHERE project_id = :id AND board_id = :board AND revision NOT IN (SELECT revision FROM map_drafts WHERE project_id = :id AND board_id = :board ORDER BY revision DESC LIMIT :keep)").run({ id, board: boardId, keep });
    db.prepare("DELETE FROM map_edits WHERE project_id = :id AND board_id = :board AND revision <= (SELECT min(revision) FROM map_drafts WHERE project_id = :id AND board_id = :board)").run({ id, board: boardId });
  },
  // One stroke. A revision that is there already is somebody else's.
  edit(db, { id, boardId, revision, edit }) {
    if (!Number(db.prepare("INSERT INTO map_edits (project_id, board_id, revision, edit) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING").run(id, boardId, revision, json(edit)).changes)) older("The drawing " + JSON.stringify(boardId));
  },
  removeBoard(db, { id, boardId }) { for (const t of ["map_edits", "map_drafts"]) db.prepare("DELETE FROM " + t + " WHERE project_id = ? AND board_id = ?").run(id, boardId); },
  release(db, { id, releaseId, document }) { db.prepare("INSERT INTO map_releases (project_id, release_id, created_at, document) VALUES (?, ?, ?, ?)").run(id, releaseId, now(), json(document)); },
  // A picture whose file is in its place already (sqlite/assets.js)
  asset(db, { id, digest, bytes, mime, width, height }) {
    if (!db.prepare("SELECT 1 FROM asset_blobs WHERE digest = ?").get(digest)) // a picture that another project has already
      db.prepare("INSERT INTO asset_blobs (digest, bytes, mime, width, height, relative_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(digest, bytes, mime, width ?? null, height ?? null, assetKey(digest), now());
    db.prepare("INSERT INTO map_assets (project_id, digest) VALUES (?, ?) ON CONFLICT DO NOTHING").run(id, digest);
  }
};

const HANDLERS = {
  "library.list": (db, { kinds, withData = false }) => db.prepare("SELECT " + HEAD + (withData ? ", data, own" : "") + ", origin FROM library_entries WHERE kind IN (SELECT value FROM json_each(?)) ORDER BY name COLLATE NOCASE, kind, entry_id").all(JSON.stringify(kinds)).map(entry),
  "library.get": readEntry,
  "library.put": (db, { records }) => records.map(r => putEntry(db, r)),
  "library.remove": (db, { kind, id, rev }) => {
    if (Number(db.prepare("DELETE FROM library_entries WHERE kind = ? AND entry_id = ? AND rev = ?").run(kind, id, rev).changes)) return true;
    return readEntry(db, { kind, id }) ? older(JSON.stringify(kind + "/" + id)) : false;
  },
  "library.added": (db, { operationId }) => readAddition(db, operationId),
  // Sent twice it is one: the second time answers the first
  "library.add": (db, { operationId, kind, id, name, target, copy, waiting }) => {
    const had = readAddition(db, operationId), text = json(copy);
    if (had) {
      if (had.kind !== kind || had.id !== id || had.target.type !== target.type || had.target.id !== target.id) throw new StorageError("REQUEST_REUSED", "");
      return had;
    }
    db.prepare("INSERT INTO library_additions (operation_id, kind, entry_id, name, target, target_id, copy, waiting, added_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(operationId, kind, id, name, target.type, target.id, text, Number(waiting), now());
    return readAddition(db, operationId);
  },
  "library.waiting": (db, { gameId }) => db.prepare(ADDED + "WHERE target = 'game' AND target_id = ? AND waiting = 1 ORDER BY position").all(gameId).map(addition),
  "library.arrived": (db, { operationId }) => Number(db.prepare("UPDATE library_additions SET waiting = 0, arrived_at = ? WHERE operation_id = ? AND waiting = 1").run(now(), operationId).changes) === 1,
  "map.projects": (db, { gameId, all = false, documents = false }) => db.prepare(PROJECT + (documents ? ", document" : "") + " FROM map_projects WHERE :all OR game_id IS :game ORDER BY name COLLATE NOCASE, project_id").all({ all: Number(all), game: gameId ?? null }).map(project),
  "map.read": (db, { id }) => {
    const p = db.prepare(PROJECT + ", document FROM map_projects WHERE project_id = ?").get(id);
    return p ? { ...project(p),
      drafts: db.prepare("SELECT board_id AS boardId, revision, document FROM map_drafts WHERE project_id = ? ORDER BY board_id, revision").all(id).map(d => ({ ...d, document: JSON.parse(d.document) })),
      edits: db.prepare("SELECT board_id AS boardId, revision, edit FROM map_edits WHERE project_id = ? ORDER BY board_id, revision").all(id).map(e => ({ ...e, edit: JSON.parse(e.edit) })),
      releases: db.prepare("SELECT release_id AS releaseId, created_at AS createdAt FROM map_releases WHERE project_id = ? ORDER BY rowid").all(id).map(r => ({ ...r })),
      assets: db.prepare("SELECT digest, bytes, mime, width, height FROM map_assets JOIN asset_blobs USING (digest) WHERE project_id = ? ORDER BY digest").all(id).map(a => ({ ...a })) } : null;
  },
  "map.release": (db, { id, releaseId }) => { const r = db.prepare("SELECT document FROM map_releases WHERE project_id = ? AND release_id = ?").get(id, releaseId); return r ? JSON.parse(r.document) : null; },
  // Answers the rev of each project that was changed and is still there
  "map.write": (db, { changes }) => {
    for (const { do: what, ...c } of changes) MAP[what](db, c);
    const rev = db.prepare("SELECT rev FROM map_projects WHERE project_id = ?");
    return Object.fromEntries([...new Set(changes.map(c => c.id))].flatMap(id => { const r = rev.get(id); return r ? [[id, r.rev]] : []; }));
  }
};

module.exports = { HANDLERS };
