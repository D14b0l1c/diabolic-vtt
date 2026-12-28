"use strict";
// Loaded before the server by a recovery drill (NODE_OPTIONS=--require): the process dies, with no chance to tidy up, at the n-th
// time it changes a file, counted while the file named by KILL_AT_WRITE is there and holds n. A file it is just writing is left half
// written. See map-recovery.test.js.
const fs = require("node:fs"), path = require("node:path");
const order = process.env.KILL_AT_WRITE, read = fs.readFileSync, whole = fs.writeFileSync; let left = null;
if (order && /(server|on-database.start)\.js$/.test(process.argv[1] || "")) {
  const die = () => { process.kill(process.pid, "SIGKILL"); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000); };
  const last = () => { let n; try { n = Number(read(order, "utf8")); } catch { left = null; return false; } if (left === null) left = n; return --left === 0; };
  for (const name of ["renameSync", "copyFileSync", "linkSync", "unlinkSync", "rmSync", "rmdirSync", "mkdirSync", "appendFileSync", "writeSync", "writeFileSync"]) {
    const real = fs[name];
    fs[name] = function (...a) {
      if (!last()) return real.apply(fs, a);
      if (name === "writeFileSync" || name === "appendFileSync") { const b = Buffer.from(a[1]); if (name === "writeFileSync") whole(a[0], b.subarray(0, b.length >> 1), a[2]); else fs.openSync && real.call(fs, a[0], b.subarray(0, b.length >> 1), a[2]); }
      if (process.env.KILL_LOG) whole(path.join(process.env.KILL_LOG), name + " " + (typeof a[0] === "string" ? a[0] : "open file") + "\n", { flag: "a" });
      die();
    };
  }
}
