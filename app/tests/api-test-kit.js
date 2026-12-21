"use strict";
// A running server on its own content and data folders, for the /api/health, /api/version and /api/v1/game tests.
// f.screen(role, name, query) keeps an event stream open and collects every message; f.dmHeaders(name) are the headers of a
// connected DM screen; f.action posts to /api/action exactly as the page does.
const fs = require("node:fs");
const os = require("node:os");
const http = require("node:http");
const path = require("node:path");
const assert = require("node:assert/strict");
const { server, fetchTimed, actionHeaders } = require("./server-test-kit.js");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");

async function until(what, check) {
  for (let i = 0; i < 600; i++) { const v = await check(); if (v) return v; await new Promise(r => setTimeout(r, 15)); }
  assert.fail("did not happen: " + what);
}

async function apiFixture(t, { env = {}, rooms = ["00 Start"], setup } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-api-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data);
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  for (const r of rooms) fs.writeFileSync(path.join(content, "Lairs", "images", r + " map.png"), png);
  if (setup) setup(content); // files a test lays in the pack before the server reads it
  const s = server(t, { root, data, content });
  if (Object.keys(env).length) {
    const start = s.start, saved = { ...process.env };
    s.start = async () => { Object.assign(process.env, env); try { await start(); } finally { for (const k of Object.keys(env)) if (k in saved) process.env[k] = saved[k]; else delete process.env[k]; } };
  }
  await s.start();
  const f = { s, root, data, content, get base() { return s.base; }, stateFile: path.join(data, "state.json"), backups: path.join(data, "backups") };
  f.get = (p, headers = {}) => fetchTimed(s.base + p, { headers });
  f.post = (p, body, headers = {}) => fetchTimed(s.base + p, { method: "POST", headers, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  f.action = async (a, who = "Test DM", role = "dm") => {
    const r = await f.post("/api/action", { who, role, ...a }, await actionHeaders(s.base, role, who)); // from a DM screen's connection, as the page sends it
    assert.ok(r.status === 204 || r.status === 200, a.type + ": " + r.status + " " + await r.text());
  };
  f.dmHeaders = (name = "Test DM") => ({ "x-role": "dm", "x-name": name });
  f.screen = (role, name, query = "") => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + query, (res, done) => {
    const sc = { messages: [], name, res };
    let rest = "";
    res.setEncoding("utf8");
    res.on("data", chunk => {
      rest += chunk;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
        const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue;
        sc.messages.push(m);
        if (m.type === "hello") { sc.hello = m; sc.id = m.you.connection; done(sc); }
      }
    });
    sc.last = type => sc.messages.filter(m => m.type === type).at(-1);
  });
  return f;
}

module.exports = { apiFixture, until, http };
