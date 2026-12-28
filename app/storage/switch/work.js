"use strict";
// The thread that moves the games, so that the server's own thread can answer meanwhile (at-start.js). It says what it does and ends.
const { parentPort, workerData } = require("node:worker_threads");
const { packError } = require("../contract.js");

const { what, dataDir } = workerData, tell = m => parentPort.postMessage(m);
const hooks = { say: text => tell({ say: text }), at: step => tell({ step }) };
(what === "back" ? require("./to-files.js").toFiles(dataDir, hooks) : require("./to-database.js").toDatabase(dataDir, hooks))
  .then(done => tell({ done }), e => tell({ failed: { ...packError(e), step: e.step || "", need: e.need || 0 } }));
