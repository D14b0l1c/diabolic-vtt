"use strict";
// What the rest of the program may ask of the database, and what it is told when that fails (docs/engineering/sqlite-foundation.md).
// Plain data only: no SQL, no files, nothing from node:sqlite. Both sides of the worker check a request against this list.

const { TABLES } = require("./game-rows.js");

// code: what it means, in words an owner can act on
const CODES = {
  RUNTIME_UNSUPPORTED: "This Node.js cannot run the database safely.",
  FILESYSTEM_UNSUPPORTED: "The data folder is on storage that cannot hold the database safely, such as a network share.",
  INSTALLATION_LOCKED: "Another running server has this data folder open.",
  LOCK_UNUSABLE: "The lock on the data folder could not be taken.",
  LOCK_LOST: "Another server has taken over this data folder, so this one no longer writes to it.",
  NOT_INITIALISED: "This data folder has no database yet, and one is made only when it is asked for.",
  ALREADY_INITIALISED: "This data folder already has a database.",
  PRIOR_DATA: "This data folder already holds saved games.",
  RECOVERY_NEEDED: "The database cannot be opened until someone has chosen what to do. Nothing was changed.",
  GENERATION_INVALID: "This copy of the database is incomplete, or is not the one it says it is.",
  SCHEMA_TOO_NEW: "The database was made by a newer version of the program.",
  SCHEMA_OUTDATED: "The database must be upgraded before it is opened.",
  SCHEMA_INCONSISTENT: "The record of upgrades in the database does not match this program.",
  MIGRATION_INVALID: "An upgrade step of this program is missing or was changed.",
  MIGRATION_FAILED: "An upgrade step failed and was undone.",
  CONNECTION_UNSAFE: "The database did not accept a setting that keeps saves safe.",
  DATABASE_DAMAGED: "The database file is damaged or is not a database.",
  DATABASE_BUSY: "The database was in use for too long.",
  STORAGE_FULL: "There is no room left to save.",
  STORAGE_IO: "The disk refused to read or write.",
  CONSTRAINT: "The change breaks a rule of the database.",
  NOT_FOUND: "There is no such record, or it belongs to someone else.",
  REVISION_CONFLICT: "The saved game is not the one this change was made on, so the change was not saved.",
  NOT_IMPORTED: "This database was not made from saved games, so there is nothing to play in it.",
  GAME_CHANGED: "An older copy was put in the place of this game since. Look at it again first.",
  SOURCE_CHANGED: "The files changed while they were being read, so nothing was taken over.",
  BACKUP_FAILED: "The backup of the data folder could not be made, so nothing was moved.",
  SWITCH_INTERRUPTED: "The server was stopped again and again while it moved the games into the database.",
  IMPORT_BLOCKED: "Something that was brought into this database could not be read, or does not fit together. Until that is solved it is not put in use.",
  REQUEST_REUSED: "This request id was already used for something else.",
  UNKNOWN_OPERATION: "There is no such database operation.",
  INVALID_ARGUMENT: "The database operation was asked for with a wrong value.",
  QUEUE_FULL: "Too many database requests are waiting.",
  WRITES_BLOCKED: "Saving is stopped after an earlier failure, until the database is opened again.",
  COMMIT_UNCERTAIN: "It is not known whether the change was saved. Look at what is saved before trying again.",
  WORKER_CRASHED: "The database worker stopped.",
  NOT_OPEN: "The database is not open.",
  ROWS_OUTDATED: "The rows of this game's characters are not those of the saved game. They are made again when the game is opened.",
  GAME_DAMAGED: "A saved game does not come back from its tables as it was saved, so it is not opened. Nothing was changed.",
  INTERNAL: "The database failed in an unexpected way."
};

// outcome: "not-applied" (nothing was changed) or "uncertain" (a change may have been saved: never send it again unseen).
class StorageError extends Error {
  constructor(code, detail = "", { outcome = code === "COMMIT_UNCERTAIN" ? "uncertain" : "not-applied", cause } = {}) {
    super(CODES[code] + (detail ? " " + detail : ""), cause ? { cause } : undefined);
    this.name = "StorageError";
    this.code = code;
    this.detail = detail;
    this.outcome = outcome;
  }
}
// the shape an error has in a message from the worker
const packError = e => e instanceof StorageError ? { code: e.code, detail: e.detail, outcome: e.outcome } : { code: "INTERNAL", detail: String(e && e.message || e).slice(0, 300), outcome: "not-applied" };
const unpackError = p => new StorageError(CODES[p.code] ? p.code : "INTERNAL", p.detail, { outcome: p.outcome });

const text = (max, pattern) => v => typeof v === "string" && v.length > 0 && v.length <= max && (!pattern || pattern.test(v));
const oneOf = (...list) => v => list.includes(v);
const whole = (min, max) => v => Number.isSafeInteger(v) && v >= min && v <= max;
const optional = check => Object.assign(v => v === undefined || check(v), { optional: true });

const list = (max, check) => v => Array.isArray(v) && v.length <= max && Array.from(v).every(check);
// an object with these values and no others
const record = args => v => v !== null && typeof v === "object" && !Array.isArray(v) && Object.keys(v).every(k => Object.hasOwn(args, k)) && Object.entries(args).every(([k, check]) => check(v[k]));

const JOB_ID = text(80, /^[A-Za-z0-9][A-Za-z0-9._-]*$/), CODE = text(64, /^[A-Z][A-Z0-9_]*$/);
// Content. PRINCIPAL is the server's own name for whoever asks, after it has made sure of them. SLUG is an id as files write it.
const LINE = max => text(max, /^[^\u0000-\u001f\u007f]*$/), PRINCIPAL = LINE(200), SLUG = text(80, /^[a-z0-9][a-z0-9-]*$/), KEY = text(200, /^[a-z0-9-]+:[a-z-]+:[a-z0-9-]+$/), URL = LINE(500);
const made = prefix => text(40, new RegExp("^" + prefix + "_[0-9a-f]{32}$")), RELEASE = made("rel"), CREATOR = made("cre"), SOURCE = made("src"), CAMPAIGN = made("cam");
const DIGEST = text(71, /^sha256:[0-9a-f]{64}$/), flag = oneOf(true, false), RULESET = text(80);
// Who is reading: a person, and the game they are in if the server let them into it. Neither sees only what comes with the program.
const READER = { principal: optional(PRINCIPAL), gameId: optional(SLUG), shared: optional(flag) }; // shared: a DM of this server asks, who may see what others share
// what a list of one kind is narrowed to; which names a kind has is in sqlite/details.js
const FILTER = v => v !== null && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length <= 10 && Object.values(v).every(x => typeof x === "boolean" || (typeof x === "string" && x.trim() !== "" && x.length <= 120) || (Number.isSafeInteger(x) && x >= 0));
const REQUEST = { principal: PRINCIPAL, request: optional(JOB_ID) };
// Saved games. Whole files are text of any kind; a path is where a file stands in today's data folder.
const FILE_TEXT = text(500000000), WORD = v => typeof v === "string" && v.length <= 1000, HEX = text(64, /^[0-9a-f]{64}$/), INDEX = whole(0, 1000000000), MOMENT = whole(-8640000000000000, 8640000000000000);
const PATH = v => typeof v === "string" && v.length > 0 && v.length <= 8000 && !v.includes("\u0000") && v.split("/").every(p => p !== "" && p !== "." && p !== "..");
const FILE = { path: PATH, kind: SLUG, gameId: optional(SLUG), bytes: whole(0, Number.MAX_SAFE_INTEGER), modifiedAt: MOMENT };

const COUNT = whole(1, Number.MAX_SAFE_INTEGER), ANY = v => typeof v === "string";
const CUSTOM = { key: text(200), position: INDEX, kind: SLUG, name: WORD, body: FILE_TEXT };
const HERO = { heroId: ANY, removed: flag, picturePath: optional(PATH), savedAt: MOMENT, text: FILE_TEXT, seen: list(1000000, record({ gameId: ANY, hash: ANY })) };

// Characters, fights and gear as rows (storage/game-rows.js). reader says for whom the answer is; there is no default, so that a player is
// never given the DM's by a slip. player: the name the server knows the player by.
const FOR = { gameId: SLUG, reader: oneOf("dm", "player"), player: optional(text(1000)) }, NAME = text(8000);
const COLUMN = v => v === null || typeof v === "string" || (typeof v === "number" && Number.isFinite(v)), CHANGED = v => Array.isArray(v) && v.length === 2 && Object.hasOwn(TABLES, v[0]) && Array.isArray(v[1]) && v[1].every(COLUMN);
// A game kept in tables: what changed in the part of it that has no rows. A name is JSON text.
const REST = record({ frame: text(100000000), put: list(1000000, v => Array.isArray(v) && v.length === 2 && text(100000000)(v[0]) && text(500000000)(v[1])), drop: list(1000000, text(100000000)) });
const ROWS = record({ put: list(1000000, v => CHANGED(v) && v[1].length === TABLES[v[0]].cols.length), drop: list(1000000, v => CHANGED(v) && v[1].length === TABLES[v[0]].key) });

// The builders' library. Values are what the builder's own check let through; here only their size and shape are looked at.
const ENTRY_ID = text(64, /^[a-z0-9-]+$/), OPERATION_ID = text(100, /^[\w.:-]+$/), MAP_ID = text(200, /^[A-Za-z0-9][\w.-]*$/), REV = whole(0, Number.MAX_SAFE_INTEGER);
const object = max => v => v !== null && typeof v === "object" && !Array.isArray(v) && JSON.stringify(v).length <= max;
const ORIGIN = object(20000); // { source, author, url, license, redistribution, attribution }
const MAP_CHANGE = (() => {
  const board = { id: MAP_ID, boardId: MAP_ID }, all = {
    project: { id: MAP_ID, gameId: optional(SLUG), name: LINE(200), document: object(8000000), rev: REV }, removeProject: { id: MAP_ID, rev: COUNT },
    draft: { ...board, revision: REV, document: object(16000000), keep: optional(whole(1, 10)) }, edit: { ...board, revision: COUNT, edit: object(8000000) }, removeBoard: board,
    release: { id: MAP_ID, releaseId: MAP_ID, document: object(64000000) }, asset: { id: MAP_ID, digest: DIGEST, bytes: COUNT, mime: LINE(120), width: optional(whole(1, 65535)), height: optional(whole(1, 65535)) }
  };
  return v => v !== null && typeof v === "object" && typeof v.do === "string" && Object.hasOwn(all, v.do) && record({ do: ANY, ...all[v.do] })(v);
})();

// kind: "read" changes nothing; "write" is one transaction, kept whole or not at all; "care" looks after the file itself.
// A later part of the program adds its operation here and its SQL in sqlite/operations.js, sqlite/content.js, sqlite/saved-games.js or sqlite/play.js.
const OPERATIONS = {
  "installation.read": { kind: "read", args: {} },
  "job.start": { kind: "write", args: { id: JOB_ID, job: text(64, /^[a-z][a-z0-9-]*$/) } },
  "job.finish": { kind: "write", args: { id: JOB_ID, outcome: oneOf("done", "failed"), reason: optional(CODE) } },
  "job.list": { kind: "read", args: { state: optional(oneOf("running", "done", "failed")), limit: optional(whole(1, 100)) } },
  "database.check": { kind: "read", args: {} },
  "database.checkpoint": { kind: "care", args: {} },
  // Content: asked for through repositories/content.js, which checks a pack first.
  "creator.add": { kind: "write", args: { ...REQUEST, name: LINE(120), url: optional(URL) } },
  "creator.list": { kind: "read", args: { principal: PRINCIPAL } },
  "asset.record": { kind: "write", args: { ...REQUEST, creatorId: CREATOR, digest: DIGEST, bytes: whole(1, Number.MAX_SAFE_INTEGER), mime: LINE(120), width: optional(whole(1, 65535)), height: optional(whole(1, 65535)) } },
  "release.publish": { kind: "write", args: { ...REQUEST, creatorId: CREATOR, builtIn: flag, pack: text(64000000), choose: list(2000, record({ source: SLUG, releaseId: RELEASE })),
    edges: list(20000, record({ from: KEY, relation: SLUG, to: KEY, path: optional(text(1000)) })) } },
  "release.read": { kind: "read", args: { ...READER, releaseId: RELEASE } },
  "release.export": { kind: "read", args: { principal: PRINCIPAL, releaseId: RELEASE, playedIn: optional(SLUG) } },
  "source.share": { kind: "write", args: { principal: PRINCIPAL, sourceKey: SOURCE, shared: flag } },
  "collection.list": { kind: "read", args: { ...READER, ruleset: RULESET, limit: optional(whole(1, 200)), offset: optional(whole(0, 1000000)) } },
  "definition.read": { kind: "read", args: { ...READER, releaseId: RELEASE, key: KEY } },
  // role: whom the answer is for. Without "dm" it is a player, who is not told of what only the DM may see.
  "definition.find": { kind: "read", args: { gameId: SLUG, role: optional(oneOf("dm", "player")), kind: SLUG, text: optional(LINE(120)), filters: optional(FILTER), limit: optional(whole(1, 1000)), offset: optional(whole(0, 1000000)) } },
  "content.check": { kind: "read", args: {} },
  "game.use": { kind: "write", args: { ...REQUEST, takeOut: optional(flag), shared: optional(flag), from: optional(SLUG), gameId: SLUG, epoch: whole(1, Number.MAX_SAFE_INTEGER), releases: list(200, RELEASE), choose: list(20000, record({ key: KEY, releaseId: RELEASE })) } },
  "game.content": { kind: "read", args: { gameId: SLUG } },
  // what a game uses of the application's own collections, beside what a person gave it (sqlite/shipped.js)
  "game.shipped": { kind: "read", args: {} },
  // the campaigns made here: which release each game has now, and which others stay (sqlite/own-campaigns.js)
  "campaign.kept": { kind: "read", args: {} },
  "campaign.keep": { kind: "write", args: { games: list(20000, record({ gameId: SLUG, releaseId: optional(RELEASE) })), keep: list(20000, RELEASE) } },
  "game.ship": { kind: "write", args: { gameId: SLUG, releases: list(10, RELEASE) } },
  "campaign.set": { kind: "write", args: { ...REQUEST, creatorId: CREATOR, campaignId: SLUG, title: LINE(120), ruleset: RULESET, collections: list(200, record({ sourceKey: SOURCE, releaseId: optional(RELEASE), required: flag })) } },
  "campaign.read": { kind: "read", args: { principal: PRINCIPAL, campaignKey: CAMPAIGN } },
  // Saved games, heroes and files: asked for through the other modules of repositories/. An "add" is refused for what is there already.
  "game.add": { kind: "write", args: { gameId: SLUG, ruleset: RULESET, layout: oneOf("root", "folder"), record: text(1000000), joinCode: optional(WORD), dmKeyHash: optional(WORD) } },
  "game.list": { kind: "read", args: {} },
  "game.read": { kind: "read", args: { gameId: SLUG } },
  "game.access": { kind: "read", args: { gameId: SLUG } },
  "game.active": { kind: "read", args: {} },
  "game.activate": { kind: "write", args: { gameId: SLUG, note: optional(text(1000000)) } },
  "state.add": { kind: "write", args: { gameId: SLUG, format: whole(1, 1), savedAt: MOMENT, text: FILE_TEXT } },
  "state.read": { kind: "read", args: { gameId: SLUG } },
  "state.saved": { kind: "read", args: { gameId: SLUG } },
  "state.toTables": { kind: "write", args: { gameId: SLUG } },
  "state.pieces": { kind: "read", args: { gameId: SLUG } },
  "state.prove": { kind: "read", args: { gameId: SLUG, epoch: COUNT, rev: whole(0, Number.MAX_SAFE_INTEGER), text: FILE_TEXT } },
  "state.keepWhole": { kind: "write", args: { gameId: SLUG, epoch: COUNT, rev: whole(0, Number.MAX_SAFE_INTEGER), text: FILE_TEXT } },
  "custom.add": { kind: "write", args: { gameId: SLUG, entries: list(1000, record(CUSTOM)) } },
  "custom.list": { kind: "read", args: { gameId: SLUG } },
  "setup.add": { kind: "write", args: { gameId: SLUG, setups: list(1000, record({ key: HEX, map: optional(text(100000)), savedAt: MOMENT, text: FILE_TEXT })) } },
  "setup.list": { kind: "read", args: { gameId: SLUG } },
  "setup.read": { kind: "read", args: { gameId: SLUG, key: HEX } },
  "mapname.add": { kind: "write", args: { gameId: SLUG, names: list(100000, record({ file: v => typeof v === "string", name: v => typeof v === "string" })) } },
  "mapname.list": { kind: "read", args: { gameId: SLUG } },
  "file.add": { kind: "write", args: { files: list(1000, record({ ...FILE, digest: optional(DIGEST) })) } },
  "file.list": { kind: "read", args: { gameId: optional(SLUG), kind: optional(SLUG), after: optional(PATH), limit: optional(whole(1, 1000)) } },
  "backup.add": { kind: "write", args: { gameId: SLUG, backups: list(1000, record({ path: PATH, id: text(80), kind: oneOf("manual", "before-restore", "before-reset"), madeAt: MOMENT, readable: flag })) } },
  "backup.list": { kind: "read", args: { gameId: SLUG } },
  "hero.add": { kind: "write", args: HERO },
  "hero.put": { kind: "write", args: HERO }, // the one kind of these that replaces
  "hero.list": { kind: "read", args: {} },
  "hero.read": { kind: "read", args: { heroId: v => typeof v === "string" } },
  // The running game: asked for through play.js. One commit is everything that one turn changed, with its receipt. Of each game: what
  // it was made on (epoch, rev), and only the parts that changed. A setup without a text is taken away. copyOf: a new game uses the collections that this one uses. rows: what the new live game changes in its rows, if that was worked out; else they are all made again. tables: the game is to be kept in tables; rest: what changes in the part without rows. removed: games that are deleted. passing: the receipt is kept for a time only.
  "game.commit": { kind: "write", args: {
    games: v => v.length > 0 && list(20, record({ gameId: SLUG, epoch: COUNT, rev: whole(0, Number.MAX_SAFE_INTEGER), replaced: optional(flag), create: optional(record({ ruleset: RULESET, layout: oneOf("root", "folder"), shipped: optional(list(10, RELEASE)) })), copyOf: optional(SLUG),
      record: optional(record({ record: text(1000000), joinCode: optional(WORD), dmKeyHash: optional(WORD) })), state: optional(record({ savedAt: MOMENT, text: FILE_TEXT, rows: optional(ROWS), tables: optional(flag), rest: optional(REST) })),
      setups: optional(list(100000, record({ key: HEX, map: optional(text(100000)), savedAt: MOMENT, text: optional(FILE_TEXT) }))), names: optional(list(100000, record({ file: ANY, name: ANY }))),
      custom: optional(list(100000, record(CUSTOM))) }))(v),
    removed: optional(list(20, record({ gameId: SLUG, epoch: COUNT, rev: whole(0, Number.MAX_SAFE_INTEGER) }))),
    active: optional(record({ gameId: SLUG, note: text(1000000) })), heroes: optional(list(1000, record(HERO))),
    receipt: record({ gameId: SLUG, principal: PRINCIPAL, command: JOB_ID, digest: DIGEST, result: text(1000000), passing: optional(flag) }) } },
  "receipt.read": { kind: "read", args: { gameId: SLUG, epoch: COUNT, principal: PRINCIPAL, command: JOB_ID } },
  // the same, with the revision up to which receipts of this game were thrown away: { receipt, forgotten }
  "command.look": { kind: "read", args: { gameId: SLUG, epoch: COUNT, principal: PRINCIPAL, command: JOB_ID } },
  // The game in rows: asked for through repositories/actors.js. Of a game that is kept whole they are a copy.
  "rows.check": { kind: "read", args: { gameId: SLUG } },
  "rows.checkHeroes": { kind: "read", args: {} },
  "rows.wanted": { kind: "read", args: { gameId: optional(SLUG) } },
  "rows.rebuild": { kind: "write", args: { gameId: SLUG } },
  "rows.rebuildHeroes": { kind: "write", args: {} },
  "actor.list": { kind: "read", args: { ...FOR, role: optional(oneOf("hero", "monster", "npc", "companion")) } },
  "actor.read": { kind: "read", args: { ...FOR, actorId: NAME } },
  "holding.list": { kind: "read", args: { ...FOR, actorId: optional(NAME) } },
  "fight.read": { kind: "read", args: { ...FOR, map: optional(NAME) } },
  "holding.magic": { kind: "read", args: { ...FOR } },
  "fight.blocks": { kind: "read", args: { gameId: SLUG, map: optional(NAME) } },
  // The builders' library: asked for through repositories/library.js
  "library.list": { kind: "read", args: { kinds: list(100, SLUG), withData: optional(flag) } },
  "library.get": { kind: "read", args: { kind: SLUG, id: ENTRY_ID } },
  "library.put": { kind: "write", args: { records: list(1000, record({ kind: SLUG, id: ENTRY_ID, name: LINE(200), owner: optional(LINE(200)), shared: optional(flag), dmOnly: optional(flag), data: object(524288), own: optional(object(100000)), origin: optional(ORIGIN), rev: REV })) } },
  "library.remove": { kind: "write", args: { kind: SLUG, id: ENTRY_ID, rev: COUNT } },
  "library.added": { kind: "read", args: { operationId: OPERATION_ID } },
  "library.add": { kind: "write", args: { operationId: OPERATION_ID, kind: SLUG, id: ENTRY_ID, name: LINE(200), target: record({ type: oneOf("game", "campaign"), id: SLUG }), copy: object(1000000), waiting: flag } },
  "library.waiting": { kind: "read", args: { gameId: SLUG } },
  "library.arrived": { kind: "write", args: { operationId: OPERATION_ID } },
  "map.projects": { kind: "read", args: { gameId: optional(SLUG), all: optional(flag), documents: optional(flag) } },
  "map.read": { kind: "read", args: { id: MAP_ID } },
  "map.release": { kind: "read", args: { id: MAP_ID, releaseId: MAP_ID } },
  "map.write": { kind: "write", args: { changes: list(1000, MAP_CHANGE) } },
  "import.begin": { kind: "write", args: { id: JOB_ID, source: DIGEST } },
  "import.files": { kind: "write", args: { id: JOB_ID, files: list(1000, record({ ...FILE, digest: DIGEST, place: oneOf("rows", "file", "left-out"), same: optional(oneOf("bytes", "json")) })) } },
  "import.issues": { kind: "write", args: { id: JOB_ID, issues: list(1000, record({ code: CODE, blocking: flag, path: v => typeof v === "string", gameId: optional(SLUG), detail: text(1000), digest: optional(DIGEST), bytes: optional(whole(1, Number.MAX_SAFE_INTEGER)) })) } },
  "import.finish": { kind: "write", args: { id: JOB_ID } },
  "import.read": { kind: "read", args: {} },
  "import.fileList": { kind: "read", args: { id: JOB_ID, after: optional(text(8000)), limit: optional(whole(1, 1000)) } },
  "import.issueList": { kind: "read", args: { id: JOB_ID } }
};

// Refuses a request that is not on the list, has a value it should not have or lacks one it needs. Gives the operation.
function checkRequest(op, args) {
  const known = typeof op === "string" && Object.hasOwn(OPERATIONS, op) ? OPERATIONS[op] : null;
  if (!known) throw new StorageError("UNKNOWN_OPERATION", JSON.stringify(String(op).slice(0, 60)));
  if (args === null || typeof args !== "object" || Array.isArray(args)) throw new StorageError("INVALID_ARGUMENT", op + " takes an object.");
  for (const k of Object.keys(args)) if (!Object.hasOwn(known.args, k)) throw new StorageError("INVALID_ARGUMENT", op + " has no " + JSON.stringify(k.slice(0, 60)) + ".");
  for (const [k, check] of Object.entries(known.args)) if (!check(args[k])) throw new StorageError("INVALID_ARGUMENT", op + ": " + k + ".");
  return known;
}

module.exports = { CODES, OPERATIONS, StorageError, checkRequest, packError, unpackError };
