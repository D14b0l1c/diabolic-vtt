"use strict";
// Where map projects and their drafts are kept when the builders keep their things in the server's database (docs/map-library.md, "Where
// the maps are kept"). It answers the same calls as engine/map-draft-files.js, at once: from what it holds in memory. What they change is
// written to the database right after, everything since the last time as one transaction, and nobody is answered before that is done
// (saved()). When it cannot be written nothing of it stays: memory is read again from the database, and whoever waits is told.
//
// In memory: every project's own document, and the drawings of those that somebody holds (hold) or used last. A drawing that is not there
// is never guessed: NotHere, and the request is refused as "try again".
//
//   maps     the calls of storage/repositories/library.js: projects, read, write
//   files    pictures by digest, in storage/sqlite/assets.js: pathOf, keep, flush
//   reopen() opens a database again whose worker stopped
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const os = require("node:os");

const KEPT = 2, HELD = 12, AT_ONCE = 900; // drawings in the database for each room; projects whose drawings stay in memory; changes in one transaction
const isRecord = o => !!o && typeof o === "object" && !Array.isArray(o);

class NotHere extends Error { constructor(id) { super(id ? "The drawings of " + id + " are not in memory." : "The saved maps have not been read."); this.name = "NotHere"; this.code = "NOT_HERE"; } }

// the pictures that a project names anywhere: its own, those of rooms put in a game, and those of rooms that wait for one
function picturesOf(project) {
  const all = new Map(), take = p => { if (isRecord(p) && typeof p.digest === "string" && typeof p.mime === "string") all.set(p.digest, p); };
  (project.assets || []).forEach(take); (project.releases || []).forEach(r => take(r.picture)); if (project.waits) Object.values(project.waits.pictures).forEach(take);
  return all;
}

function create({ maps, files, reopen = async () => {}, forget = () => {}, warn = () => {}, now = () => new Date() }) {
  const rows = new Map();    // project id -> { rev: of its row, project, at: when it was last changed }
  const drawings = new Map(); // project id -> { boards: Map board -> { copies: Map revision -> copy, edits }, releases: Set, holds }; the longest unused goes first
  const loading = new Map();
  let waiting = [], gates = [], last = null, broken = null, tick = 0, read = false;
  const there = () => { if (!read) throw new NotHere(); return rows; }; // nothing is said to be missing before it was looked for

  const boardsOf = id => { const d = drawings.get(id); if (!d) throw new NotHere(id); return d; };
  const boardOf = (id, board) => { const d = boardsOf(id); if (!d.boards.has(board)) d.boards.set(board, { copies: new Map(), edits: [] }); return d.boards.get(board); };
  const fresh = () => ({ boards: new Map(), releases: new Set(), holds: 0, used: ++tick });
  const revisions = b => [...b.copies.keys()].sort((x, y) => y - x);
  function change(c) {
    if (broken) throw Object.assign(new Error("The last change could not be saved, and what is saved is being read again."), { code: "NOT_HERE" });
    waiting.push(c); if (!last) begin();
  }
  function begin() { last = Promise.resolve().then(write); last.catch(() => {}); } // whoever asked is told through saved()
  const touched = (id, at = now().toISOString()) => { const r = rows.get(id); if (r) r.at = at; return at; };

  // ----- writing -----
  // A picture or a drawing can come before the project it belongs to: the project's row has to be there first.
  function inOrder(changes) {
    const early = new Map(), out = [], seen = new Set(), there = new Set();
    for (const c of changes) if (!seen.has(c.id)) { seen.add(c.id); if (c.there) there.add(c.id); } // before the first of these changes
    for (const { there: _, ...c } of changes) {
      if (c.do === "project") { out.push(c, ...(early.get(c.id) || [])); early.delete(c.id); there.add(c.id); }
      else if (there.has(c.id)) { out.push(c); if (c.do === "removeProject") there.delete(c.id); }
      else early.set(c.id, [...(early.get(c.id) || []), c]);
    }
    return out; // what is left over belongs to a project that was never finished: a request that was refused halfway
  }
  // One project is never split over two transactions.
  function inParts(list) {
    if (list.length <= AT_ONCE) return [list];
    const parts = [[]], of = new Map(); for (const c of list) of.set(c.id, [...(of.get(c.id) || []), c]);
    for (const all of of.values()) { if (parts.at(-1).length && parts.at(-1).length + all.length > AT_ONCE) parts.push([]); parts.at(-1).push(...all); }
    return parts;
  }
  async function write() {
    try { await writeAll(); } finally { last = null; if (waiting.length) begin(); }
  }
  async function writeAll() {
    while (waiting.length) {
      const batch = waiting, wait = gates; waiting = []; gates = [];
      try {
        for (const g of wait) if (await g === false) throw Object.assign(new Error("The game that it belongs to could not be saved."), { code: "GAME_NOT_SAVED" });
        const list = inOrder(batch); if (!list.length) continue;
        files.flush();
        for (const part of inParts(list)) await maps.write(part);
      } catch (e) {
        warn("Maps could not be saved, and are as they were before: " + e.message);
        broken = readAgain(); await broken;
        throw e;
      }
    }
    makeRoom();
  }
  function makeRoom() {
    if (last && waiting.length) return; // what is still to be written may be one of a project's that is not there yet
    while (drawings.size > HELD) { // the least used that nobody holds
      const [id] = [...drawings].filter(([, d]) => !d.holds).sort((a, b) => a[1].used - b[1].used)[0] || []; if (id === undefined) break; drawings.delete(id);
    }
  }
  // After a failure the database is right. It is asked until it answers; until then nothing is changed here.
  async function readAgain() {
    waiting = []; gates = [];
    const held = [...drawings].filter(([, d]) => d.holds).map(([id, d]) => [id, d.holds]);
    for (let ms = 100; ; ms = Math.min(ms * 2, 5000)) {
      try {
        await reopen(); await readAll(); forget(); drawings.clear();
        for (const [id, holds] of held) if (rows.has(id)) (await load(id)).holds = holds;
        broken = null; return;
      } catch (e) { warn("The saved maps could not be read again: " + e.message); await new Promise(r => setTimeout(r, ms).unref()); }
    }
  }
  const atOf = (r, edits) => edits.reduce((at, { edit }) => (edit.at > at ? edit.at : at), r.updatedAt);
  async function readAll() {
    const all = await maps.projects({ all: true }), found = new Map();
    for (const { id } of all) { const r = await maps.read(id); if (r) found.set(id, { rev: r.rev, project: r.document, at: atOf(r, r.edits) }); }
    rows.clear(); for (const [id, r] of found) rows.set(id, r); read = true;
  }
  async function load(id) {
    if (drawings.has(id)) return drawings.get(id);
    if (!loading.has(id)) loading.set(id, (async () => {
      const r = await maps.read(id), d = fresh();
      if (r) {
        const at = b => { if (!d.boards.has(b)) d.boards.set(b, { copies: new Map(), edits: [] }); return d.boards.get(b); };
        for (const x of r.drafts) at(x.boardId).copies.set(x.revision, x.document);
        for (const x of r.edits) { const { at: _, ...edit } = x.edit; at(x.boardId).edits.push(edit); }
        for (const x of r.releases) d.releases.add(x.releaseId);
      }
      if (!drawings.has(id)) drawings.set(id, d);
      return drawings.get(id);
    })().finally(() => loading.delete(id)));
    return loading.get(id);
  }

  function saveAsset(digest, bytes) {
    if (fs.existsSync(files.pathOf(digest))) return;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-picture-")), file = path.join(dir, "picture");
    try { fs.writeFileSync(file, bytes, { mode: 0o600 }); files.keep(file, { digest, bytes: bytes.length }); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  const store = Object.freeze({
    projects: () => [...there().keys()].sort().map(id => rows.get(id).project),
    project: id => (there().has(id) ? rows.get(id).project : null),
    changedAt: id => (rows.has(id) ? rows.get(id).at : null),
    saveProject(project) {
      const { id } = project, row = rows.get(id), before = row ? picturesOf(row.project) : new Map(), document = JSON.parse(JSON.stringify(project)); // as it will be read
      if (!row && !drawings.has(id)) drawings.set(id, fresh());
      change({ do: "project", id, ...(project.gameId.startsWith("@") ? {} : { gameId: project.gameId }), name: project.name, document, rev: row ? row.rev : 0, there: !!row });
      rows.set(id, { rev: row ? row.rev + 1 : 1, project: document, at: now().toISOString() });
      for (const [digest, p] of picturesOf(project)) if (!before.has(digest)) {
        let bytes; try { bytes = fs.statSync(files.pathOf(digest)).size; } catch { continue; } // its file is gone: whoever wants the picture is told so
        change({ do: "asset", id, digest, bytes, mime: p.mime, width: p.width, height: p.height, there: !!row });
      }
    },
    removeProject(id, kept = false) {
      const row = rows.get(id); if (!row) return;
      change({ do: "removeProject", id, rev: row.rev, there: true }); rows.delete(id);
      const d = drawings.get(id); if (d) drawings.set(id, { ...fresh(), holds: d.holds });
      if (kept) store.saveProject(row.project);
    },
    removeBoard(id, board) { change({ do: "removeBoard", id, boardId: board, there: rows.has(id) }); const d = drawings.get(id); if (d) d.boards.delete(board); touched(id); },
    saveRelease(id, releaseId, text) { const d = boardsOf(id); if (d.releases.has(releaseId)) return; change({ do: "release", id, releaseId, document: JSON.parse(text), there: rows.has(id) }); d.releases.add(releaseId); },
    saveAsset,
    readAsset(digest) { try { return fs.readFileSync(files.pathOf(digest)); } catch (e) { if (e.code === "ENOENT") return null; throw e; } },
    revisions: (id, board) => revisions(boardOf(id, board)),
    readCopy(id, board, revision) { const c = boardOf(id, board).copies.get(revision); if (!c) throw new Error("There is no copy of that revision."); return c; },
    saveCopy(id, board, copy) {
      if (!rows.has(id) && !drawings.has(id)) drawings.set(id, fresh()); // a new one, whose project comes after it
      const b = boardOf(id, board), document = JSON.parse(JSON.stringify(copy));
      change({ do: "draft", id, boardId: board, revision: copy.revision, document, keep: KEPT, there: rows.has(id) });
      b.copies.set(copy.revision, document); for (const old of revisions(b).slice(KEPT)) b.copies.delete(old);
      const first = Math.min(...b.copies.keys()); b.edits = b.edits.filter(e => e.revision > first); touched(id);
    },
    // every edit after that copy, also those after the next one
    readEdits: (id, board, revision) => boardOf(id, board).edits.filter(e => e.revision > revision),
    appendEdit(id, board, revision, edit) {
      const b = boardOf(id, board), kept = JSON.parse(JSON.stringify(edit)), at = touched(id); // the same time here and in the database
      change({ do: "edit", id, boardId: board, revision: edit.revision, edit: { ...kept, at }, there: true }); b.edits.push(kept);
    }
  });

  return {
    store, NotHere,
    start: readAll,
    // Reads the drawings of these projects and keeps them in memory until the answer is called.
    async hold(ids) {
      if (broken) await broken;
      const got = [];
      for (const id of new Set(ids)) if (rows.has(id)) { const d = await load(id); d.holds++; d.used = ++tick; got.push(id); }
      return () => { for (const id of got.splice(0)) { const d = drawings.get(id); if (d && d.holds) d.holds--; } makeRoom(); };
    },
    ofGame: gameId => [...rows.values()].filter(r => r.project.gameId === gameId).map(r => r.project.id),
    // a promise: everything changed so far is in the database. It fails when that is not so.
    saved: () => last || Promise.resolve(),
    busy: () => !!last,
    // What act changes is written only when this promise says so (true): the game it goes with is saved first.
    after(promise, act) { const before = waiting.length; try { return act(); } finally { if (waiting.length > before) gates.push(promise); } },
    async close() { try { await last; } catch {} }
  };
}

// The store of a running server. The database is opened, and the drawings kept as files are brought over, when it starts; until that is
// done, and when it cannot be done, no map is there (NotHere) and nothing is written to the files instead: ready() tells why.
//   open()  a promise of the storage     root  the folder of the files
function serve({ dataDir, root, open, forget, warn }) {
  const Library = require("../storage/repositories/library.js"), pictures = require("../storage/sqlite/assets.js").create(dataDir);
  let storage = null, library = null, opening = null, failed = 0, closed = false;
  const call = name => (...a) => library.maps[name](...a), db = create({ maps: { projects: call("projects"), read: call("read"), write: call("write") }, files: pictures, reopen: () => storage.reopen(), forget, warn });
  async function begin() {
    storage ??= await open(); library ??= Library.create(storage);
    const came = await require("./map-draft-carry.js").carry({ root, library, pictures, warn }); if (came) console.log(came + (came === 1 ? " map project was" : " map projects were") + " brought from files into the database. The files are as they were.");
    await db.start();
  }
  // asked again after a while when it failed: a full disk may have room again
  function ready() {
    if (failed && Date.now() - failed > 3000) { opening = null; failed = 0; }
    return opening ??= begin().catch(e => { failed = Date.now(); warn("The database of the maps cannot be used: " + e.message); throw new NotHere(); });
  }
  ready().catch(() => {});
  return {
    ...db, ready,
    async hold(ids) { await ready(); return db.hold(typeof ids === "function" ? ids() : ids); },
    // The answer is sent when what was changed for it is saved. refuse(error) answers instead when it was not.
    answerAfter(res, refuse) {
      const { writeHead, end } = res; let head = null;
      res.writeHead = (...a) => { head = a; return res; };
      Object.defineProperty(res, "headersSent", { configurable: true, get: () => !!head || Reflect.get(Object.getPrototypeOf(res), "headersSent", res) });
      res.end = (...a) => {
        const send = () => { if (res.destroyed) return; delete res.headersSent; Object.assign(res, { writeHead, end }); if (head) res.writeHead(...head); res.end(...a); };
        if (!db.busy()) { send(); return res; }
        db.saved().then(send, e => { if (head && head[0] >= 400) return send(); if (res.destroyed) return; delete res.headersSent; Object.assign(res, { writeHead, end }); refuse(e); });
        return res;
      };
    },
    async close() { if (closed) return; closed = true; try { await opening; } catch {} await db.close(); if (storage) await storage.close(); }
  };
}

module.exports = { create, serve, picturesOf, NotHere };
