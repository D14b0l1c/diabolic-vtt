"use strict";
// The thread that reads the folders of the campaigns made here (own-campaigns.js), so that nobody waits for it. jobs: [{ dir, id, title, base, mark }];
// mark is that of the last time: a folder that has it is not read again. have: the digests the database has, whose packs are not sent back.
const { parentPort, workerData: { jobs, have } } = require("node:worker_threads");
const { markOf, make } = require("./own-campaigns-pack.js");
const known = new Set(have);
parentPort.postMessage(jobs.map(({ mark, ...job }) => {
  try {
    const now = markOf(job.dir) + " " + (job.title ?? "");
    if (now === mark) return { mark, same: true };
    const { pack, ...made } = make(job);
    return { mark: now, ...made, pack: known.has(made.digest) ? null : pack };
  } catch (e) { return { mark: "", digest: null, entries: 0, left: [e.message], pack: null }; }
}));
