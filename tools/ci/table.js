#!/usr/bin/env node
// A DM's screen on a running server, for tools/ci/database-switch.ps1: looks at what is there, then does something.
//
//   node tools/ci/table.js <http://127.0.0.1:3000> [--has <text>]... [--say <text>] [--picture]
//       --has: the chat has this line once, and every picture that was uploaded opens; --say: writes it in the chat;
//       --picture: uploads a picture and names it in the chat
//
// Exits 0 when everything was so, 1 when not. Node built-ins only.
"use strict";
const http = require("node:http");

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");

// Opens the screen: { connection, close() }
function screen(base) {
  return new Promise((resolve, reject) => {
    const req = http.get(base + "/api/events?role=dm&name=Check", res => {
      let rest = "";
      res.setEncoding("utf8").on("error", () => {}).on("data", d => {
        rest += d;
        for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          if (!rest.startsWith("data: ")) continue;
          const m = JSON.parse(rest.slice(6, i));
          if (m.type === "hello") resolve({ connection: m.you.connection, close: () => req.destroy() });
        }
      });
    });
    req.setTimeout(60000, () => req.destroy(new Error("The server sent no game.")));
    req.on("error", reject);
  });
}

async function main([base, ...rest]) {
  const { connection, close } = await screen(base), headers = { "x-connection": connection };
  const ask = async (path, options = {}) => {
    const r = await fetch(base + path, { signal: AbortSignal.timeout(60000), ...options, headers: { ...headers, ...options.headers } });
    if (!r.ok) throw new Error(path + " was answered " + r.status + ": " + (await r.text()).slice(0, 200));
    return r;
  };
  const say = text => ask("/api/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "chat", text }) });
  const chat = async () => (await (await ask("/api/v1/game/state")).json()).chat.map(c => c.text || "");
  try {
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === "--has") {
        const text = rest[++i], lines = await chat(), n = lines.filter(l => l === text).length;
        if (n !== 1) throw new Error(JSON.stringify(text) + " is in the chat " + n + " times.");
        const pictures = lines.filter(l => l.startsWith("Picture: ")).map(l => l.slice(9));
        for (const p of pictures) if (!Buffer.from(await (await ask(p)).arrayBuffer()).equals(PNG)) throw new Error(p + " is another picture.");
        console.log("there: " + text + " (" + pictures.length + " pictures open)");
      } else if (rest[i] === "--say") { await say(rest[++i]); console.log("said: " + rest[i]); }
      else if (rest[i] === "--picture") {
        const { url } = await (await ask("/api/upload", { method: "POST", headers: { "Content-Type": "image/png", "x-name": "check.png" }, body: PNG })).json();
        await say("Picture: " + url); console.log("uploaded: " + url);
      } else throw new Error("unknown argument: " + rest[i]);
    }
  } finally { close(); }
}

main(process.argv.slice(2)).catch(e => { console.error("FAIL " + e.message); process.exitCode = 1; });
