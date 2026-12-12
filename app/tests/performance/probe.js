"use strict";
// Loaded into a test server (node --require) by assurance-kit.js. Not a test file itself. When the test asks over the IPC
// channel, it collects garbage (the server runs with --expose-gc) and answers with process.memoryUsage(). It does nothing else,
// and nothing without a test asking: server.js is not changed.
//
// The test clock: only when the test starts the server with VTT_TEST_CLOCK=1, Date.now is replaced, before server.js loads,
// by the real clock plus an offset the test moves forward over the channel ({ type: "clock", advance: ms }). Time-window
// limits (the DM passphrase guess limit) can then be tested without waiting out their window. Nothing else is changed.
if (typeof process.send === "function" && require.main !== module) {
  let offset = 0;
  if (process.env.VTT_TEST_CLOCK === "1") {
    const realNow = Date.now.bind(Date);
    Date.now = () => realNow() + offset;
  }
  process.on("message", m => {
    if (m && m.type === "clock" && process.env.VTT_TEST_CLOCK === "1") {
      if (Number.isFinite(m.advance) && m.advance > 0) offset += m.advance;
      process.send({ type: "clock", offset });
      return;
    }
    if (!m || m.type !== "memory") return;
    if (typeof global.gc === "function") { global.gc(); global.gc(); }
    process.send({ type: "memory", usage: process.memoryUsage() });
  });
  // the channel must not keep a server running that would otherwise stop
  if (process.channel && typeof process.channel.unref === "function") process.channel.unref();
}
