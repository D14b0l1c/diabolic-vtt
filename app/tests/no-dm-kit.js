// A table with no DM screen, for tests of what the game does only then. The other kits send a DM's action through a DM
// screen that stays connected; here the screen is opened for the one action and closed again, so between the test's own
// presses there is no DM at the table at all.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");

// One action as the DM: [status, text]. The screen is gone again when this answers.
function asDM(base, a, who = "Test DM") {
  return new Promise((resolve, reject) => {
    let rest = "", sent = false;
    const req = http.get(base + "/api/events?role=dm&name=" + encodeURIComponent(who), res => {
      res.setEncoding("utf8");
      res.on("error", () => {});
      res.on("data", async chunk => {
        rest += chunk;
        for (let i; !sent && (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
          const m = JSON.parse(line.slice(6)); if (m.type !== "hello") continue;
          sent = true;
          try {
            const r = await fetch(base + "/api/action", { method: "POST", headers: { "x-connection": m.you.connection }, body: JSON.stringify({ who, role: "dm", ...a }) }), text = await r.text();
            req.destroy(); setTimeout(() => resolve([r.status, text]), 40);
          } catch (e) { req.destroy(); reject(e); }
        }
      });
    });
    req.on("error", e => { if (!sent) reject(e); });
  });
}
// The same, and it must have been taken.
async function dmOnce(base, a) { const [status, text] = await asDM(base, a); assert.ok(status === 200 || status === 204, a.type + ": " + status + " " + text); }
// What the server holds now: the file is taken away and an action that changes nothing is sent, so it is written again.
async function savedNow(base, file) {
  fs.rmSync(file, { force: true });
  await dmOnce(base, { type: "move", id: "no-such-token", x: 0.5, y: 0.5 });
  for (const end = Date.now() + 30000; ;) { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { if (Date.now() > end) throw e; } await new Promise(r => setTimeout(r, 15)); }
}
module.exports = { asDM, dmOnce, savedNow };
