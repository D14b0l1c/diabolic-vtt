"use strict";
// Loaded into a test server (node --require) by assurance-kit.js. Not a test file itself. When the test asks over the IPC
// channel, it collects garbage (the server runs with --expose-gc) and answers with process.memoryUsage(). It does nothing else,
// and nothing without a test asking: server.js is not changed.
if (typeof process.send === "function" && require.main !== module) {
  process.on("message", m => {
    if (!m || m.type !== "memory") return;
    if (typeof global.gc === "function") { global.gc(); global.gc(); }
    process.send({ type: "memory", usage: process.memoryUsage() });
  });
  // the channel must not keep a server running that would otherwise stop
  if (process.channel && typeof process.channel.unref === "function") process.channel.unref();
}
