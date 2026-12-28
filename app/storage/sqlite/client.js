"use strict";
// The database as the rest of the program sees it: open(), then call(operation, values), health() and close(). It takes the
// lock on the data folder, starts the worker that owns the connection, and keeps the queue. The server loads
// this only when it plays from the database (storage/play.js; docs/engineering/sqlite-foundation.md).
const fs = require("node:fs");
const path = require("node:path");
const { Worker } = require("node:worker_threads");
const { performance } = require("node:perf_hooks");
const { StorageError, checkRequest, unpackError } = require("../contract.js");
const { loadSqlite } = require("./connection.js");
const Generations = require("./generations.js");
const Lock = require("./lock.js");
const { probe: probeRuntime } = require("./probe.js");

const QUEUE_LIMIT = 256;
// after one of these the disk or the file cannot be trusted with another change
const STOPS_WRITES = ["STORAGE_FULL", "STORAGE_IO", "DATABASE_DAMAGED", "COMMIT_UNCERTAIN", "LOCK_LOST"];

// Opens the database in use. One that needs an upgrade step is refused, unless upgrade is given: then a copy is upgraded and put in
// use, and upgradedFrom names the one from before, which stays (Generations.upgrade). migrate upgrades it in its place, with no copy.
// workerFile, load and probe are for tests.
async function open(dataDir, { migrate = false, upgrade = false, queueLimit = QUEUE_LIMIT, workerFile = path.join(__dirname, "worker.js"), load = loadSqlite, probe = probeRuntime } = {}) {
  const ready = () => {
    const place = Generations.inspect(dataDir);
    if (place.state === "uninitialised") throw new StorageError("NOT_INITIALISED");
    if (place.state === "recovery") throw new StorageError("RECOVERY_NEEDED", place.reason + (place.generations.length ? " Complete copies: " + place.generations.join(", ") + "." : ""));
    return place;
  };
  ready(); // before the lock makes any file
  const runtime = await probe({ load, dir: path.join(dataDir, "db") });
  if (!runtime.ok) throw new StorageError(runtime.code || "RUNTIME_UNSUPPORTED", runtime.reason);
  const lock = Lock.acquire(dataDir, { sqlite: load() }); // held by this thread, so that it outlives a worker that crashes
  try {
    const made = upgrade ? await Generations.upgrade(lock, dataDir, load()) : null;
    const storage = new Storage({ lock, place: ready(), file: "", queueLimit, workerFile }, dataDir);
    storage.upgradedFrom = made ? made.from : "";
    await storage.start(migrate);
    return storage;
  } catch (e) { lock.release(); throw e; }
}

class Storage {
  #set; #worker = null; #state = "opening"; #info = {}; #queue = []; #inFlight = null; #nextId = 1; #closing = null; #reopening = null; #drained = [];
  #lastCommitAt = null; #lastError = null; #restarts = 0;

  constructor(settings, dataDir) { this.#set = { ...settings, file: Generations.databaseFile(dataDir, settings.place.generation) }; }

  // Starts a worker. For open() and reopen().
  start(migrate) {
    const { file, place, workerFile } = this.#set;
    this.#state = "opening";
    return new Promise((resolve, reject) => {
      const worker = this.#worker = new Worker(workerFile, { workerData: { file, installation: place.installation, generation: place.generation, migrate } });
      let refusal = null, opened = false;
      worker.on("message", m => {
        if (m.ready) { opened = true; this.#info = m.ready; this.#state = "open"; resolve(); }
        else if (m.refused) refusal = unpackError(m.refused);
        else if (m.closed) this.#state = "closed", m.error && this.#note(unpackError(m.error));
        else this.#answer(m);
      });
      worker.on("error", e => this.#note(new StorageError("WORKER_CRASHED", String(e?.message || e).slice(0, 200))));
      worker.on("exit", () => {
        if (this.#worker !== worker) return;
        this.#worker = null;
        if (!opened) {
          const e = refusal || new StorageError("WORKER_CRASHED", this.#lastError?.detail || "It stopped while it was opening.");
          this.#note(e);
          this.#state = "crashed";
          return reject(e);
        }
        if (this.#state !== "closed") this.#crashed();
        this.#idle();
      });
    });
  }

  // Asks for one operation of contract.js. A failure is a StorageError; its outcome says whether a change may have been saved.
  // Nothing is ever sent twice.
  async call(op, args = {}) {
    const { kind } = checkRequest(op, args);
    if (this.#state === "crashed") throw new StorageError("WORKER_CRASHED", "Open it again first.");
    if (this.#closing || this.#reopening || this.#state === "closed" || this.#state === "opening") throw new StorageError("NOT_OPEN");
    if (this.#queue.length + (this.#inFlight ? 1 : 0) >= this.#set.queueLimit) throw new StorageError("QUEUE_FULL");
    const copy = structuredClone(args); // what is asked for now, whatever the caller does with its object while this waits
    return new Promise((resolve, reject) => {
      this.#queue.push({ id: this.#nextId++, op, args: copy, kind, since: performance.now(), resolve, reject });
      this.#pump();
    });
  }

  // One request at a time is with the worker. So after a crash only that one can be in doubt.
  #pump() {
    while (!this.#inFlight && this.#queue.length && this.#worker) {
      const r = this.#queue.shift();
      if (r.kind === "write") {
        if (this.#state === "blocked") { r.reject(new StorageError("WRITES_BLOCKED")); continue; }
        try { this.#set.lock.check(); } catch (e) { this.#note(e); r.reject(e); continue; }
      }
      this.#inFlight = r;
      this.#worker.postMessage({ id: r.id, op: r.op, args: r.args });
    }
    this.#idle();
  }

  #answer(m) {
    const r = this.#inFlight;
    if (!r || r.id !== m.id) return;
    this.#inFlight = null;
    if (m.error) { const e = unpackError(m.error); this.#note(e); r.reject(e); }
    else { if (m.committed) this.#lastCommitAt = new Date().toISOString(); r.resolve(m.result); }
    this.#pump();
  }

  // Remembers a failure for health(): its code, never the values of the request.
  #note(e) {
    this.#lastError = { code: e.code, detail: e.detail, at: new Date().toISOString() };
    if (STOPS_WRITES.includes(e.code) && this.#state === "open") this.#state = "blocked";
  }

  #crashed() {
    this.#state = "crashed";
    if (this.#lastError?.code !== "WORKER_CRASHED") this.#note(new StorageError("WORKER_CRASHED"));
    const r = this.#inFlight, waiting = this.#queue;
    this.#inFlight = null; this.#queue = [];
    if (r) r.reject(r.kind === "write" ? new StorageError("COMMIT_UNCERTAIN", "The database worker stopped before it answered.") : new StorageError("WORKER_CRASHED"));
    for (const w of waiting) w.reject(new StorageError("WORKER_CRASHED", "The request had not been started."));
  }

  // After a crash, or when writes are blocked: a new worker on the same database, under the same lock. Requests that failed
  // are not repeated; whoever sent an uncertain one looks at what is saved first.
  async reopen() {
    if (this.#closing || this.#reopening || !["crashed", "blocked"].includes(this.#state)) throw new StorageError("NOT_OPEN", "Only a database that has stopped is opened again.");
    this.#reopening = (async () => {
      await this.#stopWorker();
      this.#set.lock.check();
      this.#restarts++;
      await this.start(false);
    })();
    try { await this.#reopening; } finally { this.#reopening = null; }
  }

  // The worker, if there is one, answers what is waiting, closes the database and ends.
  async #stopWorker() {
    if (this.#inFlight || this.#queue.length) await new Promise(done => this.#drained.push(done));
    const worker = this.#worker;
    if (worker) await new Promise(done => { worker.once("exit", done); worker.postMessage({ close: true }); });
  }

  #idle() { if (!this.#inFlight && !this.#queue.length) for (const done of this.#drained.splice(0)) done(); }

  // Finishes what is waiting, closes the database and only then gives up the lock. Safe to call twice.
  close() {
    return this.#closing ??= (async () => {
      await this.#reopening?.catch(() => {});
      await this.#stopWorker();
      this.#state = "closed";
      this.#set.lock.release();
    })();
  }

  // How the database is doing, from this side, so it answers also while the worker is busy or gone.
  // state: opening, open, blocked (it reads but does not save), crashed or closed.
  health() {
    const oldest = this.#inFlight || this.#queue[0];
    let walBytes = 0;
    try { walBytes = fs.statSync(this.#set.file + "-wal").size; } catch {}
    return {
      state: this.#state, generation: this.#set.place.generation, schemaVersion: this.#info.schemaVersion ?? null, applied: this.#info.applied ?? [], writerEpoch: this.#info.writerEpoch ?? null,
      queueDepth: this.#queue.length + (this.#inFlight ? 1 : 0), queueLimit: this.#set.queueLimit, oldestAgeMs: oldest ? Math.round(performance.now() - oldest.since) : 0,
      lastCommitAt: this.#lastCommitAt, walBytes, lastError: this.#lastError && { ...this.#lastError }, restarts: this.#restarts,
      storageVerified: this.#set.lock.verified, previousOwner: this.#set.lock.previous
    };
  }
}

module.exports = { QUEUE_LIMIT, open };
