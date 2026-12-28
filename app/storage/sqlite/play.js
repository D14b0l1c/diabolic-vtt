"use strict";
// The SQL behind playing from the database: one commit for everything a turn changed, and the receipt that says it was made. Asked for
// through storage/play.js.
const { StorageError } = require("../contract.js");
const { rulesetOf, keepRuleset } = require("./content.js");

// Who a receipt belongs to that no browser asked for by an id. Only the newest is kept: it settles one commit whose answer was lost.
const OWN = "system:commit";
const now = () => new Date().toISOString();
const receiptOf = (db, { gameId, epoch, principal, command }) => {
  const r = db.prepare("SELECT epoch, committed_rev AS rev, request_digest AS digest, result_ref AS result FROM receipts WHERE game_id = ? AND epoch = ? AND principal = ? AND command_id = ?").get(gameId, epoch, principal, command);
  return r ? { ...r } : null;
};

// The parts of one game that changed. Its row says first whether it is still the game the change was made on.
function putGame(db, g) {
  const { gameId, epoch, rev, create, replaced = false } = g;
  if (create) db.prepare("INSERT INTO games (game_id, ruleset_id, layout, metadata) VALUES (?, ?, ?, '{}')").run(gameId, keepRuleset(db, rulesetOf(create.ruleset)), create.layout);
  const next = db.prepare("UPDATE games SET rev = rev + 1, epoch = epoch + ? WHERE game_id = ? AND epoch = ? AND rev = ? RETURNING epoch, rev").get(Number(replaced), gameId, epoch, rev);
  if (!next) throw new StorageError("REVISION_CONFLICT", gameId + " is not at " + epoch + "." + rev + " any more.");
  if (g.record) db.prepare("UPDATE games SET metadata = ?, join_code = ?, dm_key_hash = ? WHERE game_id = ?").run(g.record.record, g.record.joinCode ?? null, g.record.dmKeyHash ?? null, gameId);
  if (g.state) db.prepare("INSERT INTO snapshots (game_id, format, saved_at, payload) VALUES (?, 1, ?, ?) ON CONFLICT (game_id) DO UPDATE SET format = 1, saved_at = excluded.saved_at, payload = excluded.payload").run(gameId, g.state.savedAt, g.state.text);
  for (const s of g.setups || []) {
    if (s.text === undefined) db.prepare("DELETE FROM map_configs WHERE game_id = ? AND config_key = ?").run(gameId, s.key);
    else db.prepare("INSERT INTO map_configs (game_id, config_key, map, saved_at, document) VALUES (?, ?, ?, ?, ?) ON CONFLICT (game_id, config_key) DO UPDATE SET map = excluded.map, saved_at = excluded.saved_at, document = excluded.document").run(gameId, s.key, s.map ?? null, s.savedAt, s.text);
  }
  if (g.names) {
    db.prepare("DELETE FROM game_maps WHERE game_id = ?").run(gameId);
    const put = db.prepare("INSERT INTO game_maps (game_id, file_name, position, name) VALUES (?, ?, ?, ?)");
    g.names.forEach((n, i) => put.run(gameId, n.file, i, n.name));
  }
  if (g.custom) {
    db.prepare("DELETE FROM custom_entries WHERE game_id = ?").run(gameId);
    const put = db.prepare("INSERT INTO custom_entries (game_id, public_id, position, kind, name, body) VALUES (?, ?, ?, ?, ?, ?)");
    for (const e of g.custom) put.run(gameId, e.key, e.position, e.kind, e.name, e.body);
  }
  return { gameId, ...next };
}
// A picture that was not among the imported files stands only in its folder, so it has no row to point at.
function putHero(db, { heroId, removed, picturePath, savedAt, text, seen }) {
  const picture = picturePath !== undefined && db.prepare("SELECT 1 FROM kept_files WHERE path = ?").get(picturePath) ? picturePath : null;
  db.prepare("INSERT INTO hero_library (hero_id, removed, picture_path, saved_at, document) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hero_id) DO UPDATE SET removed = excluded.removed, picture_path = excluded.picture_path, saved_at = excluded.saved_at, document = excluded.document")
    .run(heroId, Number(removed), picture, savedAt, text);
  db.prepare("DELETE FROM hero_seen WHERE hero_id = ?").run(heroId);
  const put = db.prepare("INSERT INTO hero_seen (hero_id, game_id, position, hash) VALUES (?, ?, ?, ?)");
  seen.forEach((s, i) => put.run(heroId, s.gameId, i, s.hash));
}

const HANDLERS = {
  "game.commit": (db, { games, active, heroes = [], receipt }) => {
    const made = games.map(g => putGame(db, g)), own = made.find(g => g.gameId === receipt.gameId);
    if (!own) throw new StorageError("INVALID_ARGUMENT", "game.commit: the receipt is of a game that is not in it.");
    if (active) db.prepare("UPDATE installation SET active_game_id = ?, active_note = ?").run(active.gameId, active.note);
    for (const h of heroes) putHero(db, h);
    if (receipt.principal === OWN) db.prepare("DELETE FROM receipts WHERE game_id = ? AND principal = ?").run(receipt.gameId, OWN);
    db.prepare("INSERT INTO receipts (game_id, epoch, principal, command_id, request_digest, committed_rev, result_code, result_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, 'committed', ?, ?)")
      .run(receipt.gameId, own.epoch, receipt.principal, receipt.command, receipt.digest, own.rev, receipt.result, now());
    return { games: made };
  },
  "receipt.read": receiptOf
};

module.exports = { HANDLERS, OWN };
