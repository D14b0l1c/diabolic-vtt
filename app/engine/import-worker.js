// One file sent to the Workshop, looked at off the main thread (import-staging.js starts it with a memory and time limit).
"use strict";
const { parentPort, workerData } = require("node:worker_threads");
const { inspect } = require("./import-inspect.js");

parentPort.postMessage(inspect(Buffer.from(workerData.bytes)));
