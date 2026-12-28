"use strict";
// Map projects and the drafts of their boards (docs/map-drafts.md): who may open one, one edit after another, undo and redo, and
// what a repeated or an out-of-date request gets. Storage is behind `store` (engine/map-draft-files.js). server.js finds out who
// asks. A draft is never seen by players and never touches the game.
const crypto = require("node:crypto");
const SceneModel = require("./scene-model.js");
const SceneCommands = require("./scene-commands.js");

const LIMITS = Object.freeze({ projects: 100, boards: 100, undo: 100, undoBytes: 4 * 1024 * 1024, receipts: 256, edits: 64, editBytes: 1024 * 1024, open: 8, leaseMs: 60000 });
const OPERATION = /^[A-Za-z0-9_-]{1,64}$/, FORMAT = "diabolic-vtt-map-draft";

class DraftError extends Error {
  constructor(status, code, message, details) { super(message); this.name = "DraftError"; this.status = status; this.code = code; this.details = details; }
}
const refuse = (status, code, message, details) => { throw new DraftError(status, code, message, details); };

const isRecord = o => !!o && typeof o === "object" && !Array.isArray(o);
// the same request written with its fields in another order is the same request
const sorted = v => Array.isArray(v) ? v.map(sorted) : isRecord(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
const fingerprint = v => crypto.createHash("sha256").update(JSON.stringify(sorted(v))).digest("hex");
function fields(input, required, optional = []) {
  if (!isRecord(input)) refuse(400, "BAD_REQUEST", "The request must be an object.");
  for (const k of Object.keys(input)) if (!required.includes(k) && !optional.includes(k)) refuse(400, "BAD_REQUEST", "Unknown field: " + k.slice(0, 40) + ".");
  for (const k of required) if (!Object.prototype.hasOwnProperty.call(input, k)) refuse(400, "BAD_REQUEST", "The request has no " + k + ".");
  if (typeof input.operationId !== "string" || !OPERATION.test(input.operationId)) refuse(400, "BAD_REQUEST", "operationId is 1 to 64 letters, digits, hyphens or underscores, new for each change.");
}
function nameOf(v) {
  const name = typeof v === "string" ? v.trim() : "";
  if (!name || name.length > 80 || /[\x00-\x1f\x7f<>]/.test(name)) refuse(400, "BAD_NAME", "A name is 1 to 80 characters on one line, without < or >.");
  return name;
}
const sceneRefusal = e => new DraftError(e.code === "BAD_COMMAND" ? 400 : e.code === "TOO_LARGE" || e.code === "TOO_MANY" ? 413 : 422, e.code, e.message, { ids: e.ids });
function drawn(make) { try { return make(); } catch (e) { if (e instanceof SceneModel.SceneError) throw sceneRefusal(e); throw e; } }

// ----- one draft: what it is, and what one saved edit makes of it. Reading the edits back after a restart takes the same steps. -----
const newDraft = scene => ({ revision: 0, scene, undo: [], redo: [], receipts: [] });
function within(stack) { // the oldest go first; the newest is always kept
  let bytes = 0, from = stack.length;
  while (from > 0 && stack.length - from < LIMITS.undo) { bytes += JSON.stringify(stack[from - 1]).length; if (bytes > LIMITS.undoBytes && from < stack.length) break; from--; }
  return from ? stack.slice(from) : stack;
}
// edit: { revision, operationId, request, kind: "edit" | "undo" | "redo", commands (an edit's own) }
function step(draft, edit) {
  const { kind } = edit, stack = kind === "edit" ? null : draft[kind];
  if (stack && !stack.length) refuse(409, "NOTHING_TO_" + kind.toUpperCase(), "There is nothing to " + kind + ".");
  const commands = stack ? stack[stack.length - 1] : edit.commands;
  const { scene, inverse, changedIds } = SceneCommands.apply(draft.scene, commands);
  const next = { revision: edit.revision, scene, receipts: [...draft.receipts, { operationId: edit.operationId, request: edit.request, revision: edit.revision, changedIds }].slice(-LIMITS.receipts),
    undo: kind === "undo" ? draft.undo.slice(0, -1) : within([...draft.undo, inverse]),
    redo: kind === "undo" ? within([...draft.redo, inverse]) : kind === "redo" ? draft.redo.slice(0, -1) : [] };
  return { next, commands, changedIds };
}

// alive(holder): is the screen that was editing still there. now: the clock.
function create({ store, now = Date.now, alive = () => true, warn = () => {} }) {
  const open = new Map();   // project/board -> { draft, base: the copy its edits follow, edits, bytes }; the longest unused goes first
  const leases = new Map(); // project/board -> { holder, name, until }
  const newId = prefix => prefix + "-" + crypto.randomBytes(8).toString("hex");
  const saving = write => {
    try { return write(); }
    catch (e) {
      if (e instanceof DraftError) throw e;
      warn("A map draft could not be saved: " + e.message);
      const full = ["ENOSPC", "EDQUOT"].includes(e.code);
      throw new DraftError(full ? 507 : 500, full ? "STORAGE_FULL" : "SAVE_FAILED", full ? "The server's disk is full. Nothing was changed." : "The server could not save that. Nothing was changed.");
    }
  };

  // Another game's project is not there at all: whether it exists is not told.
  function projectOf(gameId, id) {
    const project = store.project(id);
    if (!project || project.gameId !== gameId) refuse(404, "NO_PROJECT", "There is no such map project in this game.");
    return project;
  }
  function boardOf(project, id) { return project.boards.find(b => b.id === id) || refuse(404, "NO_BOARD", "There is no such board in this project."); }
  const shown = p => ({ id: p.id, name: p.name, revision: p.revision, createdAt: p.createdAt, boards: p.boards.map(b => ({ id: b.id, name: b.name })) });

  // ----- reading a draft back -----
  function copyOf(draft) { return { format: FORMAT, version: 1, ...draft }; }
  function load(projectId, boardId) {
    const damaged = why => { warn("The draft of the board " + boardId + " in the map project " + projectId + " is damaged: " + why); refuse(500, "DRAFT_DAMAGED", "This board's draft is damaged and was left as it is. The server's log says why."); };
    const kept = store.revisions(projectId, boardId);
    let draft = null, skipped = 0;
    for (const revision of kept) {
      try {
        const c = store.readCopy(projectId, boardId, revision);
        if (c.format !== FORMAT || c.version !== 1 || c.revision !== revision || ![c.undo, c.redo, c.receipts].every(Array.isArray)) throw new Error("not a draft this version reads");
        draft = { revision, scene: SceneModel.validateScene(c.scene), undo: c.undo, redo: c.redo, receipts: c.receipts }; break;
      } catch (e) { skipped++; warn("Copy " + revision + " of the board " + boardId + " could not be read, so an older one is used: " + e.message); }
    }
    if (!draft) damaged("no copy of it can be read");
    let base, edits, bytes;
    for (;;) { // after an older copy: its edits, and then those of the newer one
      base = draft.revision; let lines;
      try { lines = store.readEdits(projectId, boardId, base); } catch (e) { damaged(e.message); }
      edits = lines.length; bytes = 0;
      for (const line of lines) {
        if (!line || line.revision !== draft.revision + 1) damaged("edit " + (draft.revision + 1) + " is missing");
        try { draft = step(draft, line).next; } catch (e) { damaged("edit " + line.revision + ": " + e.message); }
        bytes += JSON.stringify(line).length;
      }
      if (!skipped || draft.revision === base) break;
    }
    if (draft.revision < kept[0]) damaged("the edits up to " + kept[0] + " are missing");
    const entry = { draft, base, edits, bytes };
    if (skipped) copy(projectId, boardId, entry);
    return entry;
  }
  function opened(projectId, boardId) {
    const key = projectId + "/" + boardId, entry = open.get(key) || load(projectId, boardId);
    open.delete(key); open.set(key, entry);
    while (open.size > LIMITS.open) open.delete(open.keys().next().value);
    return entry;
  }
  // A new whole copy, so that a restart reads few edits. The edits are safe already, so a failure is only logged.
  function copy(projectId, boardId, entry) {
    try { store.saveCopy(projectId, boardId, copyOf(entry.draft)); Object.assign(entry, { base: entry.draft.revision, edits: 0, bytes: 0 }); }
    catch (e) { warn("A copy of a map draft could not be written: " + e.message); }
  }

  // ----- one screen edits a board at a time -----
  function leaseOf(key) {
    const l = leases.get(key);
    if (l && (l.until <= now() || !alive(l.holder))) { leases.delete(key); return null; }
    return l || null;
  }

  return Object.freeze({
    projects: gameId => store.projects().filter(p => p.gameId === gameId).map(shown),

    createProject(gameId, input) {
      fields(input, ["operationId", "name"]);
      const name = nameOf(input.name), all = store.projects(), before = all.find(p => p.gameId === gameId && p.operationId === input.operationId);
      if (before) return before.name === name ? shown(before) : refuse(409, "OPERATION_REUSED", "That operationId was used for another change.");
      if (all.length >= LIMITS.projects) refuse(507, "TOO_MANY_PROJECTS", "This server keeps at most " + LIMITS.projects + " map projects.");
      const project = { version: 1, id: newId("map"), gameId, name, revision: 0, createdAt: new Date(now()).toISOString(), operationId: input.operationId, boards: [] };
      saving(() => store.saveProject(project));
      return shown(project);
    },

    // An empty tactical board. The draft is written first: a crash in between leaves a folder nobody is told about.
    createBoard(gameId, projectId, input) {
      const project = projectOf(gameId, projectId);
      fields(input, ["operationId", "name", "grid"], ["frame", "ambient"]);
      const name = nameOf(input.name), request = fingerprint(input), before = project.boards.find(b => b.operationId === input.operationId);
      if (before && before.request !== request) refuse(409, "OPERATION_REUSED", "That operationId was used for another change.");
      if (before) return { id: before.id, name: before.name, projectRevision: project.revision, revision: 0 };
      if (project.boards.length >= LIMITS.boards) refuse(507, "TOO_MANY_BOARDS", "A map project holds at most " + LIMITS.boards + " boards.");
      if (isRecord(input.grid) && "squareSizePx" in input.grid) refuse(422, "BAD_GRID", "A new board is drawn from nothing: give columns, rows, feetPerSquare and pixelsPerSquare.");
      const id = newId("board");
      const scene = drawn(() => SceneModel.validateScene({ schemaVersion: SceneModel.SCHEMA_VERSION, boardId: id, role: "tactical", grid: input.grid,
        frame: input.frame === undefined ? { datumId: "ground", originElevationFt: 0, axisSign: 1 } : input.frame, ambient: input.ambient === undefined ? "bright" : input.ambient,
        packRefs: [], layers: [{ id: "structure", order: 20, locked: false }], entities: [] }));
      saving(() => {
        store.saveCopy(project.id, id, copyOf(newDraft(scene)));
        store.saveProject({ ...project, revision: project.revision + 1, boards: [...project.boards, { id, name, operationId: input.operationId, request }] });
      });
      return { id, name, projectRevision: project.revision + 1, revision: 0 };
    },

    draft(gameId, projectId, boardId, holder) {
      const project = projectOf(gameId, projectId), board = boardOf(project, boardId), { draft } = opened(project.id, board.id), lease = leaseOf(project.id + "/" + board.id);
      return { projectId: project.id, boardId: board.id, name: board.name, revision: draft.revision, scene: draft.scene, canUndo: !!draft.undo.length, canRedo: !!draft.redo.length,
        editing: lease ? { here: lease.holder === holder, name: lease.name } : null };
    },

    // One batch: { operationId, expectedRevision, boardId, commands, takeOver }. commands is a list for engine/scene-commands.js, or
    // [{ type: "undo" }] or [{ type: "redo" }] alone. who: { holder: the screen, name }.
    run(gameId, projectId, who, input) {
      const project = projectOf(gameId, projectId);
      fields(input, ["operationId", "expectedRevision", "boardId", "commands"], ["takeOver"]);
      const board = boardOf(project, input.boardId), key = project.id + "/" + board.id;
      const { operationId, expectedRevision, commands, takeOver = false } = input;
      if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || !Array.isArray(commands) || typeof takeOver !== "boolean") refuse(400, "BAD_REQUEST", "expectedRevision is a whole number, commands a list and takeOver true or false.");
      const entry = opened(project.id, board.id), { draft } = entry, request = fingerprint({ expectedRevision, commands });
      // An answer that was lost on the way: the same request again gets the same answer, and is not done twice. One too old to be
      // remembered is out of date by its revision.
      const done = draft.receipts.find(r => r.operationId === operationId);
      if (done && done.request !== request) refuse(409, "OPERATION_REUSED", "That operationId was used for another change.");
      if (done) return { operationId, revision: done.revision, changedIds: done.changedIds, repeated: true, published: false };
      const lease = leaseOf(key);
      if (lease && lease.holder !== who.holder && !takeOver) refuse(409, "DRAFT_IN_USE", "This board is being edited on another screen" + (lease.name ? " (" + lease.name + ")" : "") + ".", { revision: draft.revision });
      if (expectedRevision !== draft.revision) refuse(409, "STALE_REVISION", "This board was changed in the meantime. Load it again before you go on.", { revision: draft.revision });

      const alone = commands.length === 1 && isRecord(commands[0]) && Object.keys(commands[0]).length === 1 && ["undo", "redo"].includes(commands[0].type) ? commands[0].type : null;
      const edit = { revision: draft.revision + 1, operationId, request, kind: alone || "edit", ...(alone ? {} : { commands }) };
      const result = drawn(() => { const r = step(draft, edit); SceneModel.sceneText(r.next.scene); return r; });
      try { saving(() => store.appendEdit(project.id, board.id, entry.base, edit)); }
      catch (e) { open.delete(key); throw e; } // what the disk holds is read again
      entry.draft = result.next; entry.edits++; entry.bytes += JSON.stringify(edit).length;
      leases.set(key, { holder: who.holder, name: who.name || "", until: now() + LIMITS.leaseMs });
      if (entry.edits >= LIMITS.edits || entry.bytes >= LIMITS.editBytes) copy(project.id, board.id, entry);
      return { operationId, revision: edit.revision, changedIds: result.changedIds, ...(alone ? { commands: result.commands } : {}), published: false };
    },
  });
}

module.exports = { LIMITS, DraftError, create };
