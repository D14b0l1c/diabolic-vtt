"use strict";
// Loaded before a whole server (node --require): the thread that moves the games (storage/switch/work.js) waits SWITCH_SLOW ms at each
// step. Not a test file; the program itself has no such switch.
const { isMainThread, parentPort } = require("node:worker_threads");
if (!isMainThread && parentPort) {
  const post = parentPort.postMessage;
  parentPort.postMessage = function (m) { post.call(this, m); if (m?.step) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.env.SWITCH_SLOW || 0)); };
}
