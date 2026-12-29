"use strict";
// The thread that reads the application's own collections from their files (shipped.js), so that nobody waits for it. have: the digests of
// those the database has; of the others the whole pack is answered.
const { parentPort, workerData: { have, campaigns } } = require("node:worker_threads");
parentPort.postMessage(require("./built-in.js").load(campaigns ? { campaigns } : {}).map(({ pack, ...c }) => ({ ...c, there: !!pack, pack: have.includes(c.digest) ? null : pack })));
