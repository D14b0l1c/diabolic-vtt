// One file sent to the Workshop, looked at off the main thread (import-staging.js starts it with a memory and time limit).
"use strict";
const { parentPort, workerData } = require("node:worker_threads");
const { look } = require("./import-check.js");

parentPort.postMessage(look(Buffer.from(workerData.bytes), workerData.options));
