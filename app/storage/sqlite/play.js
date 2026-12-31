"use strict";
// The SQL behind playing from the database: one commit for everything a turn changed, and the receipt that says it was made. Asked for
// through storage/play.js.
const { StorageError } = require("../contract.js");
const { rulesetOf, keepRuleset } = require("./content.js");
const GameRows = require("./game-rows.js");
const { give } = require("./shipped.js");

// Who a receipt belongs to that no browser asked for by an id. Only the newest is kept: it settles one commit whose answer was lost.
const OWN = "system:commit";
// How long the receipt of a passing command is kept. Any other stays as long as its game.
const COMMAND_HOURS = 24, SWEEP_MS = 600000;
// Whose the row is that says up to which revision receipts were thrown away. Without it a missing receipt would look like a new command.
const FORGOTTEN = "system:forgotten";
// The tables with rows of one game, those that point at another one first.
const OF_A_GAME = [...GameRows.NAMES.toReversed(), "game_rows", "receipts", "game_bindings", "game_releases", "game_collections_off", "custom_entries", "game_rest", "whole_copies", "snapshots", "map_configs", "game_maps", "backup_manifests", "kept_files", "games"];
const now = () => new Date().toISOString();
const receiptOf = (db, { gameId, epoch, principal, command }) => {
  const r = db.prepare("SELECT epoch, committed_rev AS rev, request_digest AS digest, result_ref AS result FROM receipts WHERE game_id = ? AND epoch = ? AND principal = ? AND command_id = ?").get(gameId, epoch, principal, command);
  return r ? { ...r } : null;
};

const forgottenOf = (db, gameId, epoch) => db.prepare("SELECT committed_rev AS rev FROM receipts WHERE game_id = ? AND epoch = ? AND principal = ? AND command_id = ?").get(gameId, epoch, FORGOTTEN, FORGOTTEN)?.rev ?? 0;
// Throws the receipts of passing commands away that are too old, now and then, in the transaction of a commit. A command says what
// revision its sender had last been told when it was named (server.js); its receipt has a later one. So when all that is gone is not
// later than "forgotten", a command from before that cannot be told from a new one and is refused, and any later one is surely new.
const swept = new WeakMap();
function sweep(db, gameId, epoch, at = Date.now()) {
  const when = swept.get(db) ?? new Map(); swept.set(db, when);
  if (Math.abs(at - (when.get(gameId) ?? -Infinity)) < SWEEP_MS) return;
  when.set(gameId, at);
  const old = "game_id = ? AND result_code = 'passing' AND created_at < ?", before = new Date(at - COMMAND_HOURS * 3600000).toISOString();
  const last = db.prepare("SELECT max(committed_rev) AS rev FROM receipts WHERE " + old + " AND epoch = ?").get(gameId, before, epoch).rev;
  db.prepare("DELETE FROM receipts WHERE " + old).run(gameId, before);
  if (last === null || last <= forgottenOf(db, gameId, epoch)) return;
  db.prepare("DELETE FROM receipts WHERE game_id = ? AND principal = ?").run(gameId, FORGOTTEN);
  db.prepare("INSERT INTO receipts (game_id, epoch, principal, command_id, request_digest, committed_rev, result_code, result_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, 'forgotten', '', ?)")
    .run(gameId, epoch, FORGOTTEN, FORGOTTEN, "sha256:" + "0".repeat(64), last, now());
}

// The parts of one game that changed. Its row says first whether it is still the game the change was made on.
function putGame(db, g) {
  const { gameId, epoch, rev, create, copyOf, replaced = false } = g;
  if (create) db.prepare("INSERT INTO games (game_id, ruleset_id, layout, metadata) VALUES (?, ?, ?, '{}')").run(gameId, keepRuleset(db, rulesetOf(create.ruleset)), create.layout);
  if (create && copyOf) {
    db.prepare("INSERT INTO game_releases (game_id, release_id, source_key, ruleset_id) SELECT ?, release_id, source_key, ruleset_id FROM game_releases WHERE game_id = ?").run(gameId, copyOf);
    db.prepare("INSERT INTO game_bindings (game_id, public_id, release_id, kind) SELECT ?, public_id, release_id, kind FROM game_bindings WHERE game_id = ?").run(gameId, copyOf);
    db.prepare("INSERT INTO game_collections_off (game_id, source_key) SELECT ?, source_key FROM game_collections_off WHERE game_id = ?").run(gameId, copyOf);
  }
  if (create?.shipped && !copyOf) give(db, gameId, create.shipped); // a copy uses the versions of the game it was made from
  const next = db.prepare("UPDATE games SET rev = rev + 1, epoch = epoch + ? WHERE game_id = ? AND epoch = ? AND rev = ? RETURNING epoch, rev").get(Number(replaced), gameId, epoch, rev);
  if (!next) throw new StorageError("REVISION_CONFLICT", gameId + " is not at " + epoch + "." + rev + " any more.");
  if (g.record) db.prepare("UPDATE games SET metadata = ?, join_code = ?, dm_key_hash = ? WHERE game_id = ?").run(g.record.record, g.record.joinCode ?? null, g.record.dmKeyHash ?? null, gameId);
  const kept = GameRows.save(db, gameId, { before: { epoch, rev }, after: next, state: g.state }); // whole or in tables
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
    GameRows.matchAgain(db, gameId);
  }
  return { gameId, ...next, ...(!kept.sound && g.state && { rowsFailed: true }), ...(kept.whole && { whole: kept.whole }), ...(kept.anew && { anew: kept.anew }) };
}
// A game and everything of it. What it left in the saved heroes stays, and so do the lists of the import and its stored files.
function removeGame(db, { gameId, epoch, rev }) {
  if (!db.prepare("SELECT 1 FROM games WHERE game_id = ? AND epoch = ? AND rev = ?").get(gameId, epoch, rev)) throw new StorageError("REVISION_CONFLICT", gameId + " is not at " + epoch + "." + rev + " any more.");
  for (const table of OF_A_GAME) db.prepare("DELETE FROM " + table + " WHERE game_id = ?").run(gameId);
}
// A picture that was not among the imported files stands only in its folder, so it has no row to point at.
function putHero(db, { heroId, removed, picturePath, savedAt, text, seen }) {
  const picture = picturePath !== undefined && db.prepare("SELECT 1 FROM kept_files WHERE path = ?").get(picturePath) ? picturePath : null;
  db.prepare("INSERT INTO hero_library (hero_id, removed, picture_path, saved_at, document) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hero_id) DO UPDATE SET removed = excluded.removed, picture_path = excluded.picture_path, saved_at = excluded.saved_at, document = excluded.document")
    .run(heroId, Number(removed), picture, savedAt, text);
  db.prepare("DELETE FROM hero_seen WHERE hero_id = ?").run(heroId);
  const put = db.prepare("INSERT INTO hero_seen (hero_id, game_id, position, hash) VALUES (?, ?, ?, ?)");
  seen.forEach((s, i) => put.run(heroId, s.gameId, i, s.hash));
  GameRows.writeHero(db, heroId, removed, text);
}

const HANDLERS = {
  "hero.put": (db, hero) => { putHero(db, hero); return { heroId: hero.heroId }; },
  "game.commit": (db, { games, removed = [], active, heroes = [], receipt }) => {
    const made = games.map(g => putGame(db, g)), own = made.find(g => g.gameId === receipt.gameId);
    if (!own) throw new StorageError("INVALID_ARGUMENT", "game.commit: the receipt is of a game that is not in it.");
    if (active) db.prepare("UPDATE installation SET active_game_id = ?, active_note = ?").run(active.gameId, active.note);
    for (const h of heroes) putHero(db, h);
    for (const g of removed) removeGame(db, g); // after the note of which game runs
    if (receipt.principal === OWN) db.prepare("DELETE FROM receipts WHERE game_id = ? AND principal = ?").run(receipt.gameId, OWN);
    sweep(db, receipt.gameId, own.epoch);
    db.prepare("INSERT INTO receipts (game_id, epoch, principal, command_id, request_digest, committed_rev, result_code, result_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(receipt.gameId, own.epoch, receipt.principal, receipt.command, receipt.digest, own.rev, receipt.passing ? "passing" : "committed", receipt.result, now());
    return { games: made };
  },
  "receipt.read": receiptOf,
  "command.look": (db, c) => ({ receipt: receiptOf(db, c), forgotten: forgottenOf(db, c.gameId, c.epoch) })
};

module.exports = { HANDLERS, OWN, OF_A_GAME, COMMAND_HOURS, SWEEP_MS };
