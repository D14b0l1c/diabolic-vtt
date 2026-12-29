"use strict";
// The builders' library in the database: what people make without a game (docs/engineering/sqlite-foundation.md, "The builders' library").
// What a thing of each kind may say is checked before it comes here (engine/builder-library.js, the map builder). Every call answers a promise.
const { given } = require("./common.js");

function create(storage) {
  const ask = (op, args = {}) => storage.call(op, given(args));
  // A record: { kind, id, name, owner?, shared?, dmOnly?, data, own?, origin?, rev, createdAt, updatedAt }. A save names the rev that was read, 0 for a
  // new one, and is refused with REVISION_CONFLICT when that is not the one that is there.
  const write = ({ kind, id, name, owner, shared, dmOnly, data, own, origin, rev }) => given({ kind, id, name, owner, shared, dmOnly, data, own, origin, rev });
  return Object.freeze({
    list: ({ kinds, withData }) => ask("library.list", { kinds, withData }), // by name; data and own only when they are asked for
    get: ({ kind, id }) => ask("library.get", { kind, id }), // or null
    put: records => ask("library.put", { records: records.map(write) }), // all of them or none
    remove: ({ kind, id, rev }) => ask("library.remove", { kind, id, rev }), // false when there is none

    // What was added to { type: "game" | "campaign", id }: once for an operationId, whatever is sent again. copy is the thing as it was then.
    added: ({ operationId }) => ask("library.added", { operationId }), // or null
    add: ({ operationId, kind, id, name, target, copy, waiting }) => ask("library.add", { operationId, kind, id, name, target, copy, waiting }),
    waiting: ({ gameId }) => ask("library.waiting", { gameId }), // for a game that was not open, oldest first
    arrived: ({ operationId }) => ask("library.arrived", { operationId }), // false when it did not wait

    // Drawn maps. changes: a list of { do, id, ... } as sqlite/library.js has them, made in one transaction. It answers { <project>: its rev }.
    maps: Object.freeze({
      projects: ({ gameId, all, documents } = {}) => ask("map.projects", { gameId, all, documents }), // without gameId and all: those of the library
      read: id => ask("map.read", { id }), // with its drafts, edits and pictures, and the names of its releases; or null
      release: (id, releaseId) => ask("map.release", { id, releaseId }),
      write: changes => ask("map.write", { changes: changes.map(given) })
    })
  });
}

module.exports = { create };
