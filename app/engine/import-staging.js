"use strict";
// The Workshop's waiting room (docs/workshop.md): files somebody sent, kept apart from every game until they are reviewed. One job is
// one file: <dir>/<id>.json says what is known about it and <dir>/<id>.bin holds its bytes. Nothing here is served to a browser or
// read by a game, and everything here may be deleted at any time without changing one.
//   created -> queued -> checking -> inspected      (the file cannot be used; its findings say why)
//                                 -> needs_mapping  (a table whose columns nobody has explained yet)
//                                 -> ready          (<id>.preview.json says what it would add; its findings, what is wrong)
//                                 -> failed         (the look itself did not finish: { code, message, retryable })
// A new mapping or choice of entries sends a job back to the queue as its next revision. One file is checked at a time. A job belongs to
// the game it was made in, and is no job at all in another. mappings.json remembers how each game explained a table, to propose it again.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("./safe-write.js");
const Table = require("./homebrew-csv.js");

const HOUR = 3600e3;
const LIMITS = Object.freeze({ bytes: 10 * 1024 * 1024, waitingPerGame: 2, waiting: 10, heldPerGame: 20, held: 60, idleMs: 24 * HOUR, maxMs: 7 * 24 * HOUR, checkMs: 20000, checkMb: 256, findings: 100, entries: 100, mappings: 50 });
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
// that comes with the application. compare(preview): what is installed of that collection and of those it needs (workshop-library.js), or null when
// nothing can be installed here. check: replaced by tests.
function create({ dir, current, known = () => [], compare = async () => null, now = Date.now, limits = {}, check = inWorker, warn = () => {} }) {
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

  // The same answer for a job that is not there, has expired or belongs to another game.
  function find(actor, id) {
    sweep();
    const j = ID.test(id) ? jobs.get(id) : null;
    return j && j.game === actor.gameId ? j : refuse(404, "NOT_FOUND", "There is no such import in this game.");
  }
  function view(j) {
    const { id, state, game, fileName, declaredBytes, bytes, digest, family, error, table, mapping, select, preview, installed } = j, all = j.findings || [], finished = !waiting(j) && !error;
    return { id, state, game, fileName, declaredBytes, ...(digest ? { bytes, digest } : {}), createdAt: new Date(j.createdAt).toISOString(), expiresAt: new Date(expiresAt(j)).toISOString(),
      revision: j.revision || 1, ...(mapping ? { mapping } : {}), ...(select ? { select } : {}),
      ...(finished && family ? { family, findingCount: j.findingCount ?? all.length, findings: all.slice(0, L.findings), ...(table ? { table } : {}), ...(preview ? { preview } : {}), ...(installed ? { installed } : {}) } : {}), ...(error ? { error } : {}) };
  }
  const tagOf = j => `"${j.id}.${j.revision || 1}"`; // for If-Match

  // key: the asker's own Idempotency-Key. The same key and request again is answered with the same job.
  function start(actor, input, key) {
    if (typeof key !== "string" || !/^[\w.:-]{8,100}$/.test(key)) refuse(400, "KEY_REQUIRED", "Send an Idempotency-Key of 8 to 100 letters, digits or . : _ -");
    if (!input || typeof input !== "object" || Array.isArray(input)) refuse(400, "BAD_REQUEST", "The request must be a JSON object.");
    if (input.purpose !== "content") refuse(400, "BAD_PURPOSE", "purpose must be content.");
    if (!Number.isInteger(input.declaredBytes) || input.declaredBytes < 1) refuse(400, "BAD_REQUEST", "declaredBytes must be the size of the file.");
    if (input.declaredBytes > L.bytes) refuse(413, "LIMIT_EXCEEDED", `A homebrew file may be ${Math.floor(L.bytes / 1048576)} MB at most.`);
    const fileName = String(input.fileName ?? "").replace(/^.*[\\/]/, "").replace(/[\p{Cc}\p{Cf}<>]/gu, "").trim().slice(0, 120) || "file";
    sweep();
    const request = sha(JSON.stringify([fileName, input.declaredBytes])), mark = sha(JSON.stringify([actor.gameId, actor.role, actor.name, key]));
    const before = [...jobs.values()].find(j => j.key === mark);
    if (before) return before.request === request ? view(before) : refuse(409, "KEY_REUSED", "That Idempotency-Key was used for another file.");
    if ([...jobs.values()].filter(j => j.game === actor.gameId).length >= L.heldPerGame || jobs.size >= L.held) refuse(507, "SPACE_REQUIRED", "Too many files are waiting in the Workshop. Delete one first.");
    const at = now();
    return view(keep({ id: "imp_" + crypto.randomBytes(16).toString("hex"), state: "created", game: actor.gameId, key: mark, request, fileName, declaredBytes: input.declaredBytes, createdAt: at, touchedAt: at }));
  }

  function room(j) {
    const all = [...jobs.values()].filter(waiting);
    if (all.length >= L.waiting || all.filter(x => x.game === j.game).length >= L.waitingPerGame) refuse(429, "QUEUE_FULL", "Other files are still being checked. Try again in a moment.", 5);
  }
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
    else if (Object.keys(rest).length) refuse(400, "BAD_MAPPING", "A JSON file explains itself: only select can be chosen.");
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
    return { pack: JSON.parse(fs.readFileSync(file(id, ".pack.json"), "utf8")), digest, against: j.preview.against };
  }
  function installed(actor, id, { releaseId, sourceKey }) { const j = jobs.get(id); if (j && j.game === actor.gameId) keep({ ...j, installed: { releaseId, sourceKey, digest: j.preview && j.preview.digest } }); }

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
        try { beside = await compare(done.preview); } catch (e) { done.findings = [...done.findings, { severity: "warning", code: "NOT_COMPARED", path: "", message: "What is installed could not be read, so nothing was compared." }]; done.findingCount = (done.findingCount || 0) + 1; }
        if (!jobs.has(job.id)) return;
        if (beside) { against = beside.against; if (beside.installed.length || beside.known.length) done = await look({ installed: beside.installed, known: [...options.known, ...beside.known] }); }
      }
      const { state = "inspected", family, findings, findingCount, table, preview } = done;
      if (preview) { ({ entries: rows, pack, ...rest } = preview); delete rest.dependencies; if (against !== undefined) rest.against = against; }
      out = { state, family, findings, findingCount: findingCount ?? findings.length, ...(table ? { table } : {}), ...(rest ? { preview: rest } : {}) };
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

  const get = (actor, id) => view(find(actor, id));
  const cancel = (actor, id) => drop(find(actor, id));
  open();
  const tag = (actor, id) => tagOf(find(actor, id));
  return { start, receive, remap, entries, plan, installed, tag, get, cancel, sweep, idle: () => !running && !queue.length };
}

module.exports = { create, ImportError, LIMITS };
