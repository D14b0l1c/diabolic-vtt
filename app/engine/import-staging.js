"use strict";
// The Workshop's waiting room (docs/workshop.md): files somebody sent, kept apart from every game until they are reviewed. One job is
// one file: <dir>/<id>.json says what is known about it and <dir>/<id>.bin holds its bytes. Nothing here is served to a browser or
// read by a game, and everything here may be deleted at any time without changing one.
//   created -> queued -> checking -> inspected   (the file was looked at; its findings say whether it can be used)
//                                 -> failed      (the look itself did not finish: { code, message, retryable })
// One file is checked at a time. A job belongs to the game it was made in, and is no job at all in another.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { Worker } = require("node:worker_threads");
const SafeWrite = require("./safe-write.js");

const HOUR = 3600e3;
const LIMITS = Object.freeze({ bytes: 10 * 1024 * 1024, waitingPerGame: 2, waiting: 10, heldPerGame: 20, held: 60, idleMs: 24 * HOUR, maxMs: 7 * 24 * HOUR, checkMs: 20000, checkMb: 256, findings: 100 });
const ID = /^imp_[a-f0-9]{32}$/;

class ImportError extends Error { constructor(status, code, message, retryAfter) { super(message); this.status = status; this.code = code; if (retryAfter) this.retryAfter = retryAfter; } }
const refuse = (...a) => { throw new ImportError(...a); };
const sha = v => crypto.createHash("sha256").update(v).digest("hex");

// Looks at the bytes in a worker with its own memory and time limit. stop() ends it early.
function inWorker(bytes, { checkMs, checkMb }) {
  let worker, timer;
  const done = new Promise((resolve, reject) => {
    worker = new Worker(path.join(__dirname, "import-worker.js"), { workerData: { bytes }, env: {}, resourceLimits: { maxOldGenerationSizeMb: checkMb } });
    timer = setTimeout(() => reject(Object.assign(new Error("too slow"), { code: "CHECK_TOO_SLOW" })), checkMs);
    worker.once("message", resolve); worker.once("error", reject); worker.once("exit", () => reject(new Error("the check ended early")));
  }).finally(() => { clearTimeout(timer); worker.terminate(); });
  return { done, stop: () => worker.terminate() };
}

// current(): { game, generation } of the running game now; generation changes with every change of game. check: replaced by tests.
function create({ dir, current, now = Date.now, limits = {}, check = inWorker, warn = () => {} }) {
  const L = { ...LIMITS, ...limits }, jobs = new Map(), queue = [];
  let running = null;
  const file = (id, ext) => path.join(dir, id + ext);
  const waiting = j => j.state === "queued" || j.state === "checking";
  const expiresAt = j => Math.min(j.touchedAt + L.idleMs, j.createdAt + L.maxMs);
  function keep(j) { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); SafeWrite.replaceFile(file(j.id, ".json"), JSON.stringify(j), { mode: 0o600 }); jobs.set(j.id, j); return j; }
  function drop(j) {
    jobs.delete(j.id);
    const at = queue.indexOf(j.id); if (at >= 0) queue.splice(at, 1);
    if (running && running.id === j.id) running.stop();
    for (const ext of [".json", ".bin"]) fs.rmSync(file(j.id, ext), { force: true });
  }

  // What a stopped server left behind: a half-written file goes, and a file that was waiting or being checked can be sent again.
  function open() {
    let names = []; try { names = fs.readdirSync(dir); } catch { return; }
    for (const n of names.filter(n => n.endsWith(".json"))) {
      try {
        const j = JSON.parse(fs.readFileSync(path.join(dir, n), "utf8"));
        if (!ID.test(j.id) || n !== j.id + ".json" || typeof j.game !== "string" || !Number.isFinite(j.createdAt) || !Number.isFinite(j.touchedAt)) throw new Error("not a job");
        jobs.set(j.id, j);
        if (waiting(j)) keep({ ...j, state: "failed", error: { code: "INTERRUPTED", message: "The server stopped before this file was checked. Send it again.", retryable: true } });
      } catch (e) { warn("A Workshop file could not be read and was removed (" + n + "): " + e.message); fs.rmSync(path.join(dir, n), { force: true }); }
    }
    for (const n of names) if (!jobs.has(n.replace(/\.(json|bin)$/, ""))) fs.rmSync(path.join(dir, n), { force: true, recursive: true });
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
    const { id, state, game, fileName, declaredBytes, bytes, digest, family, error } = j, all = j.findings || [];
    return { id, state, game, fileName, declaredBytes, ...(digest ? { bytes, digest } : {}), createdAt: new Date(j.createdAt).toISOString(), expiresAt: new Date(expiresAt(j)).toISOString(),
      ...(family ? { family, findingCount: all.length, findings: all.slice(0, L.findings) } : {}), ...(error ? { error } : {}) };
  }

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

  // The file's bytes. Sent again after a failed check, the same bytes are checked again; other bytes need an import of their own.
  function receive(actor, id, bytes) {
    const j = find(actor, id), digest = "sha256:" + sha(bytes);
    if (j.digest && j.digest !== digest) refuse(409, "FILE_FIXED", "This import has its file already. Start another import for a changed file.");
    if (j.digest && !(j.error && j.error.retryable)) return view(j);
    if (bytes.length !== j.declaredBytes) refuse(400, "SIZE_MISMATCH", `The file has ${bytes.length} bytes, not the ${j.declaredBytes} that were announced.`);
    const all = [...jobs.values()].filter(waiting);
    if (all.length >= L.waiting || all.filter(x => x.game === j.game).length >= L.waitingPerGame) refuse(429, "QUEUE_FULL", "Other files are still being checked. Try again in a moment.", 5);
    SafeWrite.replaceFile(file(id, ".bin"), bytes, { mode: 0o600 });
    const { error, ...rest } = j;
    const out = view(keep({ ...rest, state: "queued", digest, bytes: bytes.length, generation: current().generation, touchedAt: now() }));
    queue.push(id); next();
    return out;
  }

  function next() {
    if (running || !queue.length) return;
    const id = queue.shift(), job = { id, stop: () => {} };
    running = job;
    checkOne(job).catch(e => warn("A Workshop file could not be checked: " + e.message)).finally(() => { running = null; next(); });
  }
  async function checkOne(job) {
    const failed = (code, message, retryable) => ({ state: "failed", error: { code, message, retryable } });
    let out;
    try {
      const j = keep({ ...jobs.get(job.id), state: "checking" }), bytes = fs.readFileSync(file(job.id, ".bin"));
      if ("sha256:" + sha(bytes) !== j.digest) throw new Error("the stored file changed");
      const work = check(bytes, L); job.stop = work.stop;
      const { family, findings } = await work.done;
      out = { state: "inspected", family, findings };
    } catch (e) {
      const heavy = e.code === "CHECK_TOO_SLOW" || e.code === "ERR_WORKER_OUT_OF_MEMORY";
      out = heavy ? failed("CHECK_TOO_LARGE", "The file is too large or too complicated to check here.", false) : failed("CHECK_FAILED", "The file could not be checked. Send it again.", true);
      if (!heavy && jobs.has(job.id)) warn("A Workshop file could not be checked: " + e.message);
    }
    const j = jobs.get(job.id); // gone when it was cancelled meanwhile: then there is nothing to say
    if (!j) return;
    const at = current();
    if (at.game !== j.game || at.generation !== j.generation) out = failed("GAME_CHANGED", "The table changed game while this file was checked. Send it again.", true);
    keep({ ...j, ...out });
  }

  const get = (actor, id) => view(find(actor, id));
  const cancel = (actor, id) => drop(find(actor, id));
  open();
  return { start, receive, get, cancel, sweep, idle: () => !running && !queue.length };
}

module.exports = { create, ImportError, LIMITS };
