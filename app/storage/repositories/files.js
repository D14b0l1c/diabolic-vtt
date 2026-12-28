"use strict";
// The files that stay files, and the backups among them (docs/engineering/sqlite-foundation.md). The bytes are kept by
// sqlite/assets.js, which must have them before their row is made. Loaded by the server only when it plays from the database (storage/play.js).
const { given, inParts, pages } = require("./common.js");

function create(storage) {
  const ask = (op, args) => storage.call(op, given(args));

  // files: [{ path, kind, gameId, digest, bytes, modifiedAt }]. path: where the file stands in the data folder; digest is left out for
  // an empty file. Whoever may see the game, or for a file without a game the server, says who may have it: the digest does not.
  const addFiles = files => inParts(files.map(f => given({ path: f.path, kind: f.kind, gameId: f.gameId, digest: f.digest, bytes: f.bytes, modifiedAt: f.modifiedAt })), 1000, part => ask("file.add", { files: part }));
  // every kept file, of one game or kind when that is given, in the order of their paths
  const listFiles = ({ gameId, kind } = {}) => pages(page => ask("file.list", { gameId, kind, ...page }));

  // The old copies of a game: [{ path, id, kind, madeAt, readable }], each a kept file. They are listed, and never played from here.
  const addBackups = (gameId, backups) => inParts(backups, 1000, part => ask("backup.add", { gameId, backups: part }));
  const listBackups = gameId => ask("backup.list", { gameId }); // the newest first, with bytes and digest

  return Object.freeze({ addFiles, listFiles, addBackups, listBackups });
}

module.exports = { create };
