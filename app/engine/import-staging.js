"use strict";
// The Workshop's waiting room (docs/workshop.md): files somebody sent, kept apart from every game until they are reviewed. One job is
// one file: <dir>/<id>.json says what is known about it and <dir>/<id>.bin holds its bytes. Nothing here is served to a browser or
// read by a game, and everything here may be deleted at any time without changing one.
//   created -> queued -> checking -> inspected      (the file cannot be used; its findings say why)
//                                 -> needs_mapping  (a table whose columns nobody has explained yet)
//                                 -> ready          (<id>.preview.json says what it would add; its findings, what is wrong)
//                                 -> opened         (several files in one: each of its `parts` becomes an import of its own)
//                                 -> failed         (the look itself did not finish: { code, message, retryable })
// A new mapping or choice of entries sends a job back to the queue as its next revision. One file is checked at a time. A job belongs to
// the game it was made in, and is no job at all in another. mappings.json remembers how each game explained a table, to propose it again.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("./safe-write.js");
const Table = require("./homebrew-csv.js");

const HOUR = 3600e3;
const LIMITS = Object.freeze({ bytes: 10 * 1024 * 1024, roomBytes: 60 * 1024 * 1024, roomsPerGame: 3, rooms: 6, waitingPerGame: 2, waiting: 10, heldPerGame: 20, held: 60, idleMs: 24 * HOUR, maxMs: 7 * 24 * HOUR, checkMs: 20000, checkMb: 256, findings: 100, entries: 100, mappings: 50 });
const ID = /^imp_[a-f0-9]{32}$/;

class ImportError extends Error { constructor(status, code, message, retryAfter) { super(message); this.status = status; this.code = code; if (retryAfter) this.retryAfter = retryAfter; } }
const refuse = (...a) => { throw new ImportError(...a); };
const sha = v => crypto.createHash("sha256").update(v).digest("hex");

// Looks at the bytes in a worker with its own memory and time limit. stop() ends it early.
function inWorker(bytes, { checkMs, checkMb }, options) {
  const { Worker } = require("node:worker_threads"); // only once a file is sent
  let worker, timer;
  const done = new Promise((resolve, reject) => {
    worker = new Worker(path.join(__dirname, "import-worker.js"), { workerData: { bytes, options }, env: {}, resourceLimits: { maxOldGenerationSizeMb: checkMb } });
    timer = setTimeout(() => reject(Object.assign(new Error("too slow"), { code: "CHECK_TOO_SLOW" })), checkMs);
    worker.once("message", resolve); worker.once("error", reject); worker.once("exit", () => reject(new Error("the check ended early")));
  }).finally(() => { clearTimeout(timer); worker.terminate(); });
  return { done, stop: () => worker.terminate() };
}

// current(): { game, generation } of the running game now; generation changes with every change of game. known(): the keys of the content
// that comes with the application. compare(preview, whose): what is installed of that collection and of those it needs (workshop-library.js), or null when
// nothing can be installed here. rooms(ids, bytes): what this server says of the rooms of a ZIP before they are installed (server.js):
// { there: [the ids the game has already], findings: [{ id, ... }], about: { id: more to say of it } }. check: replaced by tests.
function create({ dir, current, known = () => [], compare = async () => null, rooms = () => ({ there: [], findings: [] }), now = Date.now, limits = {}, check = inWorker, warn = () => {} }) {
  const L = { ...LIMITS, ...limits }, jobs = new Map(), queue = [];
  const MAPPINGS = "mappings.json", PARTS = [".json", ".bin", ".preview.json", ".pack.json"];
  let running = null, mappings = [];
  const file = (id, ext) => path.join(dir, id + ext);
  const waiting = j => j.state === "queued" || j.state === "checking";
  const expiresAt = j => Math.min(j.touchedAt + L.idleMs, j.createdAt + L.maxMs);
  function keep(j) { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); SafeWrite.replaceFile(file(j.id, ".json"), JSON.stringify(j), { mode: 0o600 }); jobs.set(j.id, j); return j; }
  function drop(j) {
    jobs.delete(j.id);
    const at = queue.indexOf(j.id); if (at >= 0) queue.splice(at, 1);
    if (running && running.id === j.id) running.stop();
    for (const ext of PARTS) fs.rmSync(file(j.id, ext), { force: true });
  }

  // What a stopped server left behind: a half-written file goes, and a file that was waiting or being checked can be sent again.
  function open() {
    let names = []; try { names = fs.readdirSync(dir); } catch { return; }
    try { const m = JSON.parse(fs.readFileSync(path.join(dir, MAPPINGS), "utf8")); if (Array.isArray(m)) mappings = m.filter(x => x && typeof x.game === "string" && typeof x.fingerprint === "string" && x.mapping && Array.isArray(x.mapping.columns)); } catch {}
    names = names.filter(n => n !== MAPPINGS);
    for (const n of names.filter(n => n.endsWith(".json") && !/\.(preview|pack)\.json$/.test(n))) {
      try {
        const j = JSON.parse(fs.readFileSync(path.join(dir, n), "utf8"));
        if (!ID.test(j.id) || n !== j.id + ".json" || typeof j.game !== "string" || !Number.isFinite(j.createdAt) || !Number.isFinite(j.touchedAt)) throw new Error("not a job");
        jobs.set(j.id, j);
        if (waiting(j)) keep({ ...j, state: "failed", error: { code: "INTERRUPTED", message: "The server stopped before this file was checked. Send it again.", retryable: true } });
      } catch (e) { warn("A Workshop file could not be read and was removed (" + n + "): " + e.message); fs.rmSync(path.join(dir, n), { force: true }); }
    }
    for (const n of names) if (!jobs.has(n.replace(/(\.preview|\.pack)?\.json$|\.bin$/, ""))) fs.rmSync(path.join(dir, n), { force: true, recursive: true });
    sweep();
  }
  function sweep() { for (const j of [...jobs.values()]) if (now() >= expiresAt(j)) drop(j); }

  // A file belongs to a game and to the DM who sent it: another DM (docs/shared-homebrew.md) does not see it. by is not kept for the server's own.
  const by = actor => actor.keeper && actor.keeper !== "dm" ? actor.keeper : undefined, ofActor = (j, actor) => !!j && j.game === actor.gameId && j.by === by(actor);
  // The same answer for a job that is not there, has expired or belongs to another game or another DM.
  function find(actor, id) {
    sweep();
    const j = ID.test(id) ? jobs.get(id) : null;
    return ofActor(j, actor) ? j : refuse(404, "NOT_FOUND", "There is no such import in this game.");
  }
  function view(j) {
    const { id, state, game, fileName, declaredBytes, bytes, digest, family, error, table, parts, mapping, select, preview, installed, from } = j, all = j.findings || [], finished = !waiting(j) && !error;
    return { id, state, game, fileName, declaredBytes, ...(from ? { from } : {}), ...(digest ? { bytes, digest } : {}), createdAt: new Date(j.createdAt).toISOString(), expiresAt: new Date(expiresAt(j)).toISOString(),
      revision: j.revision || 1, ...(mapping ? { mapping } : {}), ...(select ? { select } : {}),
      ...(finished && family ? { family, findingCount: j.findingCount ?? all.length, findings: all.slice(0, L.findings), ...(table ? { table } : {}), ...(parts ? { parts } : {}), ...(preview ? { preview } : {}), ...(installed ? { installed } : {}) } : {}), ...(error ? { error } : {}) };
  }
  const tagOf = j => `"${j.id}.${j.revision || 1}"`; // for If-Match

  // key: the asker's own Idempotency-Key. The same key and request again is answered with the same job.
  // from: the file of an invited creator this is a copy of (workshop-creators.js).
  function start(actor, input, key, from) {
    if (typeof key !== "string" || !/^[\w.:-]{8,100}$/.test(key)) refuse(400, "KEY_REQUIRED", "Send an Idempotency-Key of 8 to 100 letters, digits or . : _ -");
    if (!input || typeof input !== "object" || Array.isArray(input)) refuse(400, "BAD_REQUEST", "The request must be a JSON object.");
    if (!["content", "rooms"].includes(input.purpose)) refuse(400, "BAD_PURPOSE", "purpose must be content, or rooms for a ZIP of rooms.");
    const rooms = input.purpose === "rooms", most = rooms ? L.roomBytes : L.bytes;
    if (!Number.isInteger(input.declaredBytes) || input.declaredBytes < 1) refuse(400, "BAD_REQUEST", "declaredBytes must be the size of the file.");
    if (input.declaredBytes > most) refuse(413, "LIMIT_EXCEEDED", `A ${rooms ? "ZIP of rooms" : "homebrew file"} may be ${Math.floor(most / 1048576)} MB at most.`);
    const fileName = String(input.fileName ?? "").replace(/^.*[\\/]/, "").replace(/[\p{Cc}\p{Cf}<>]/gu, "").trim().slice(0, 120) || "file";
    sweep();
    const request = sha(JSON.stringify([fileName, input.declaredBytes, ...(rooms ? [true] : []), ...(from ? [from] : [])])), mark = sha(JSON.stringify([actor.gameId, actor.role, actor.name, key]));
    const before = [...jobs.values()].find(j => j.key === mark);
    if (before) return before.request === request ? view(before) : refuse(409, "KEY_REUSED", "That Idempotency-Key was used for another file.");
    if ([...jobs.values()].filter(j => j.game === actor.gameId).length >= L.heldPerGame || jobs.size >= L.held) refuse(507, "SPACE_REQUIRED", "Too many files are waiting in the Workshop. Delete one first.");
    const large = [...jobs.values()].filter(j => j.rooms);
    if (rooms && (large.length >= L.rooms || large.filter(j => j.game === actor.gameId).length >= L.roomsPerGame)) refuse(507, "SPACE_REQUIRED", "Too many ZIP files of rooms are waiting in the Workshop. Delete one first.");
    const at = now();
    return view(keep({ id: "imp_" + crypto.randomBytes(16).toString("hex"), state: "created", game: actor.gameId, key: mark, request, fileName, declaredBytes: input.declaredBytes, ...(rooms ? { rooms } : {}), ...(from ? { from } : {}), ...(by(actor) ? { by: by(actor) } : {}), createdAt: at, touchedAt: at }));
  }

  function room(j) {
    const all = [...jobs.values()].filter(waiting);
    if (all.length >= L.waiting || all.filter(x => x.game === j.game).length >= L.waitingPerGame) refuse(429, "QUEUE_FULL", "Other files are still being checked. Try again in a moment.", 5);
  }
  // how large the file of an import may be, asked before it is read
  const limitOf = (actor, id) => { const j = jobs.get(id); return ofActor(j, actor) && j.rooms ? L.roomBytes : L.bytes; };
  // The file's bytes. Sent again after a failed check, the same bytes are checked again; other bytes need an import of their own.
  function receive(actor, id, bytes) {
    const j = find(actor, id), digest = "sha256:" + sha(bytes);
    if (j.digest && j.digest !== digest) refuse(409, "FILE_FIXED", "This import has its file already. Start another import for a changed file.");
    if (j.digest && !(j.error && j.error.retryable)) return view(j);
    if (bytes.length !== j.declaredBytes) refuse(400, "SIZE_MISMATCH", `The file has ${bytes.length} bytes, not the ${j.declaredBytes} that were announced.`);
    room(j);
    SafeWrite.replaceFile(file(id, ".bin"), bytes, { mode: 0o600 });
    const { error, ...rest } = j;
    const out = view(keep({ ...rest, state: "queued", digest, bytes: bytes.length, generation: current().generation, touchedAt: now() }));
    queue.push(id); next();
    return out;
  }

  // One file of a bundle as an import of its own, checked like any other. The same key again is answered with the same import.
  function take(actor, id, n, key) {
    const j = find(actor, id);
    if (j.state !== "opened") refuse(409, "NOT_READY", "This import does not hold several files.");
    const bytes = fs.readFileSync(file(id, ".bin")), part = "sha256:" + sha(bytes) === j.digest ? require("./homebrew-bundle.js").part(bytes, n) : null;
    if (!part) refuse(409, "BAD_PART", "This part cannot be used, or there is none.");
    return copyIn(actor, { purpose: part.rooms ? "rooms" : "content", fileName: part.name }, part.data, key, j.from);
  }
  // A file the server has already, as an import: made and sent in one step, or not at all.
  function copyIn(actor, about, bytes, key, from) {
    const had = new Set(jobs.keys()), made = start(actor, { ...about, declaredBytes: bytes.length }, key, from);
    try { return receive(actor, made.id, bytes); } catch (e) { if (!had.has(made.id)) drop(jobs.get(made.id)); throw e; }
  }

  // How the columns of a table are to be read, and which entries are wanted: the whole of it every time. match: the If-Match header, the
  // revision the asker was looking at.
  function remap(actor, id, input, match) {
    const j = find(actor, id);
    if (typeof match !== "string" || !match) refuse(428, "REVISION_REQUIRED", "Send the import's ETag as If-Match.");
    if (match !== tagOf(j)) refuse(412, "REVISION_CHANGED", "This import was changed meanwhile. Read it again first.");
    if (waiting(j)) refuse(409, "BUSY", "The file is still being checked. Try again in a moment.");
    if (!j.table && !j.preview) refuse(409, "NOTHING_TO_CHOOSE", "This file has nothing to choose from.");
    if (!input || typeof input !== "object" || Array.isArray(input)) refuse(400, "BAD_MAPPING", "The mapping must be a JSON object.");
    const { select = "all", ...rest } = input, choice = select === "all" || select === "valid" || (Array.isArray(select) && select.length > 0 && select.length <= 2000 && select.every(s => typeof s === "string" && s.length <= 100));
    if (!choice) refuse(400, "BAD_MAPPING", 'select must be "all", "valid" or a list of entries such as "item:signal-lens".');
    let mapping = null;
    if (j.table) { try { mapping = Table.checkMapping(rest, j.table.headers); } catch (e) { if (e instanceof Table.MappingError) refuse(400, "BAD_MAPPING", e.message); throw e; } }
    else if (Object.keys(rest).length) refuse(400, "BAD_MAPPING", "This file explains itself: only select can be chosen.");
    room(j);
    const { error, findings, findingCount, preview, installed, ...kept } = j;
    for (const ext of [".preview.json", ".pack.json"]) fs.rmSync(file(id, ext), { force: true });
    const out = keep({ ...kept, state: "queued", mapping, select, revision: (j.revision || 1) + 1, generation: current().generation, touchedAt: now() });
    queue.push(id); next();
    return view(out);
  }
  // Remembered once a table was read with it. It is proposed for the next table with the same columns, never used unasked.
  function remember(j) {
    const { packVersion, ...mapping } = j.mapping, fingerprint = j.table.fingerprint;
    mappings = [{ game: j.game, fingerprint, mapping }, ...mappings.filter(m => m.game !== j.game || m.fingerprint !== fingerprint)].slice(0, L.mappings);
    SafeWrite.replaceFile(path.join(dir, MAPPINGS), JSON.stringify(mappings), { mode: 0o600 });
  }
  function withRemembered(j) {
    const m = j.table && !j.mapping && mappings.find(m => m.game === j.game && m.fingerprint === j.table.fingerprint); if (!m) return j;
    // the same names may be written a little differently: the columns go by their place
    const columns = m.mapping.columns.length === j.table.headers.length ? m.mapping.columns.map((c, i) => ({ column: j.table.headers[i], field: c.field })) : null;
    return columns ? { ...j, table: { ...j.table, proposal: { ...m.mapping, columns, samples: j.table.proposal.samples }, remembered: true } } : j;
  }

  // Part of what a checked file would add, in the order of the file.
  function entries(actor, id, from = 0, limit = L.entries) {
    const j = find(actor, id);
    if (j.state !== "ready") refuse(409, "NOT_READY", "This file has no entries to show yet.");
    const whole = (n, lo) => Number.isInteger(n) && n >= lo;
    if (!whole(from, 0) || !whole(limit, 1)) refuse(400, "BAD_REQUEST", "from and limit must be whole numbers.");
    const all = JSON.parse(fs.readFileSync(file(id, ".preview.json"), "utf8"));
    return { id, revision: j.revision || 1, total: all.length, from, entries: all.slice(from, from + Math.min(limit, L.entries)) };
  }

  // What the DM approves by naming its digest, as it was frozen when it was shown: { pack, digest, against }. installed(...) notes the outcome.
  function plan(actor, id, digest, match) {
    const j = find(actor, id);
    if (typeof match !== "string" || !match) refuse(428, "REVISION_REQUIRED", "Send the import's ETag as If-Match.");
    if (match !== tagOf(j)) refuse(412, "REVISION_CHANGED", "This import was changed meanwhile. Read it again first.");
    if (j.state !== "ready" || !j.preview.usable) refuse(409, "NOT_USABLE", "This file has errors, or its choice is not complete, so there is nothing to install.");
    if (j.preview.against === undefined) refuse(409, "NOT_COMPARED", "This file was not compared with what is installed. Check it again first.");
    if (digest !== j.preview.digest) refuse(409, "PLAN_STALE", "This is not what the import would add. Send the digest of its preview.");
    const pack = JSON.parse(fs.readFileSync(file(id, ".pack.json"), "utf8"));
    if (j.preview.rooms) { const bytes = fs.readFileSync(file(id, ".bin")); return "sha256:" + sha(bytes) === j.digest ? { rooms: pack, bytes, digest } : refuse(409, "PLAN_STALE", "The stored file is not what was checked. Send it again."); }
    return { pack, digest, against: j.preview.against };
  }
  function installed(actor, id, { releaseId, sourceKey, rooms }) { const j = jobs.get(id); if (ofActor(j, actor)) keep({ ...j, installed: { ...(rooms ? { rooms } : { releaseId, sourceKey }), digest: j.preview && j.preview.digest } }); }

  function next() {
    if (running || !queue.length) return;
    const id = queue.shift(), job = { id, stop: () => {} };
    running = job;
    checkOne(job).catch(e => warn("A Workshop file could not be checked: " + e.message)).finally(() => { running = null; next(); });
  }
  async function checkOne(job) {
    const failed = (code, message, retryable) => ({ state: "failed", error: { code, message, retryable } });
    let out, rows, rest, pack;
    try {
      const j = keep({ ...jobs.get(job.id), state: "checking" }), bytes = fs.readFileSync(file(job.id, ".bin"));
      if ("sha256:" + sha(bytes) !== j.digest) throw new Error("the stored file changed");
      const options = { mapping: j.mapping || j.select ? { ...j.mapping, select: j.select } : null, known: known() };
      const look = more => { const work = check(bytes, L, { ...options, ...more }); job.stop = work.stop; return work.done; };
      let done = await look(), against;
      // which collection it is, is known only now: when it is there already, or needs others, it is looked at once more beside them
      if (done.preview && done.preview.source) {
        let beside = null;
        try { beside = await compare(done.preview, j.by); } catch (e) { done.findings = [...done.findings, { severity: "warning", code: "NOT_COMPARED", path: "", message: "What is installed could not be read, so nothing was compared." }]; done.findingCount = (done.findingCount || 0) + 1; }
        if (!jobs.has(job.id)) return;
        if (beside) { against = beside.against; if (beside.installed.length || beside.known.length || (done.preview.dependencies || []).length) done = await look({ installed: beside.installed, matched: beside.matched, known: [...options.known, ...beside.known] }); }
      }
      if (done.preview && done.preview.rooms) { against = null; settleRooms(done, bytes, j.select); }
      const { state = "inspected", family, findings, findingCount, table, parts, preview } = done;
      if (preview) { ({ entries: rows, pack, ...rest } = preview); delete rest.dependencies; if (against !== undefined) rest.against = against; }
      out = { state, family, findings, findingCount: findingCount ?? findings.length, ...(table ? { table } : {}), ...(parts ? { parts } : {}), ...(rest ? { preview: rest } : {}) };
    } catch (e) {
      const heavy = e.code === "CHECK_TOO_SLOW" || e.code === "ERR_WORKER_OUT_OF_MEMORY";
      out = heavy ? failed("CHECK_TOO_LARGE", "The file is too large or too complicated to check here.", false) : failed("CHECK_FAILED", "The file could not be checked. Send it again.", true);
      if (!heavy && jobs.has(job.id)) warn("A Workshop file could not be checked: " + e.message);
    }
    const j = jobs.get(job.id); // gone when it was cancelled meanwhile: then there is nothing to say
    if (!j) return;
    const at = current();
    if (at.game !== j.game || at.generation !== j.generation) out = failed("GAME_CHANGED", "The table changed game while this file was checked. Send it again.", true);
    else if (rows) {
      try { SafeWrite.replaceFile(file(j.id, ".preview.json"), JSON.stringify(rows), { mode: 0o600 }); if (pack) SafeWrite.replaceFile(file(j.id, ".pack.json"), pack, { mode: 0o600 }); }
      catch (e) { warn("A Workshop preview could not be saved: " + e.message); out = failed("CHECK_FAILED", "The file could not be checked. Send it again.", true); }
    }
    const kept = keep(withRemembered({ ...j, ...out }));
    if (kept.state === "ready" && kept.mapping) remember(kept);
  }

  // Whether the game has a room already, and what a picture really is, only the server can say.
  function settleRooms(done, bytes, select) {
    const { preview: p } = done, { there, findings, about = {} } = rooms(p.entries.filter(e => e.status !== "blocked").map(e => e.id), bytes), s = p.summary, errors = [], others = [];
    for (const e of p.entries) {
      const said = e.status === "blocked" ? [] : findings.filter(f => f.id === e.id).map(({ id, ...f }) => ({ path: "", index: e.index, ...f })), was = e.selected ? e.status : "notChosen";
      if (said.some(f => f.severity === "error")) { e.status = "blocked"; if (select === "valid") e.selected = false; } else if (e.status === "new" && there.includes(e.id)) e.status = "unchanged";
      if (about[e.id]) e.about = [about[e.id], e.about].filter(Boolean).join(", ");
      s[was]--; s[e.selected ? e.status : "notChosen"]++;
      for (const f of said) (f.severity === "error" ? errors : others).push(f);
    }
    done.findings = [...errors, ...done.findings, ...others]; done.findingCount += errors.length + others.length;
    done.preview = require("./homebrew-rooms.js").approve(p, done.findings, sha(bytes));
  }

  const get = (actor, id) => view(find(actor, id));
  const cancel = (actor, id) => drop(find(actor, id));
  open();
  const tag = (actor, id) => tagOf(find(actor, id));
  return { start, receive, take, copyIn, limitOf, remap, entries, plan, installed, tag, get, cancel, sweep, idle: () => !running && !queue.length };
}

module.exports = { create, ImportError, LIMITS };
