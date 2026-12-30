"use strict";
// What was brought into this database from files, what became of each file, and what could not be read
// (docs/engineering/sqlite-foundation.md). Loaded by the server only when it plays from the database (storage/play.js).
const { given, inParts, pages } = require("./common.js");

function create(storage) {
  const ask = (op, args) => storage.call(op, given(args));

  const begin = ({ id, source }) => ask("import.begin", { id, source });
  // files: [{ path, kind, gameId, bytes, digest, modifiedAt, place, same }]
  const addFiles = (id, files) => inParts(files.map(f => given({ path: f.path, kind: f.kind, gameId: f.gameId, bytes: f.bytes, digest: f.digest, modifiedAt: f.modifiedAt, place: f.place, same: f.same })), 1000, part => ask("import.files", { id, files: part }));
  // issues: [{ code, blocking, path, gameId, detail, digest, bytes }]; digest and bytes: the original, kept whole
  const addIssues = (id, issues) => inParts(issues.map(given), 1000, part => ask("import.issues", { id, issues: part }));
  // Says that everything was read back. A database whose import did not get here is not put in use.
  const finish = id => ask("import.finish", { id });

  const readRun = () => ask("import.read", {}); // { id, source, state, startedAt, finishedAt }, or null
  const listFiles = id => pages(page => ask("import.fileList", { id, ...page }));
  const listIssues = id => ask("import.issueList", { id });

  return Object.freeze({ begin, addFiles, addIssues, finish, readRun, listFiles, listIssues });
}

module.exports = { create };
