// Shared by the protected-mode tests: a server of its own started with AUTH_MODE=protected on a temp data folder, sign-in
// helpers that keep the session cookie, and screens that stay connected with it. Not a test file itself.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { server, fetchTimed: fetch, START_GAME_MS } = require("./server-test-kit.js");

const PASS = "lantern and key";
const MAP = "/content/Lairs/images/00%20Start%20map.png";
function picture(width, height) {
  const b = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20);
  return b;
}
async function until(what, check) {
  let last;
  for (let i = 0; i < 400; i++) { try { const v = await check(); if (v) return v; } catch (e) { last = e; } await new Promise(r => setTimeout(r, 15)); }
  assert.fail("did not happen: " + what + (last ? " (" + last.message + ")" : ""));
}

// mode: "protected" (the default here) or "trusted"; env: more environment; campaign: a campaign folder whose copy is the
// content, on top of the small pack below.
async function game(t, { mode = "protected", env = {}, campaign } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-auth-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data);
  if (campaign) fs.cpSync(campaign, content, { recursive: true });
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  fs.mkdirSync(path.join(content, "DM Secrets"), { recursive: true });
  fs.mkdirSync(path.join(content, "Player Guide"), { recursive: true });
  fs.writeFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), picture(1000, 1000));
  fs.writeFileSync(path.join(content, "DM Secrets", "Plot.md"), "# The secret\nThe butler did it.\n");
  fs.writeFileSync(path.join(content, "Player Guide", "Start.md"), "# Welcome\n");
  fs.writeFileSync(path.join(content, "Lairs", "Crypt.md"), "# The crypt\nThe ghoul hides behind the altar.\n");
  const s = server(t, { root, data, content, books: path.join(data, "no-books"), env: mode === "protected" ? { AUTH_MODE: "protected", DM_PASSPHRASE: PASS, ...env } : { AUTH_MODE: "", ...env } });
  Object.assign(s, { root, data, content, authFile: path.join(data, "auth.json"), stateFile: path.join(data, "state.json") });

  // a request with a session cookie (or none): [status, parsed JSON or text, response]
  // Starting a game copies its whole campaign pack: that request is given START_GAME_MS, as the other kits give it.
  s.req = async (p, { cookie, method = "GET", body, headers = {}, timeoutMs = method === "POST" && p === "/api/games" ? START_GAME_MS : undefined } = {}) => {
    const r = await fetch(s.base + p, { ...(timeoutMs ? { timeoutMs } : {}), method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
    const text = await r.text();
    let out = text; try { out = JSON.parse(text); } catch {}
    return [r.status, out, r];
  };
  // sign in: { status, body, cookie } with the cookie as a browser would send it back
  s.login = async (role, secret, name) => {
    const [status, body, r] = await s.req("/api/auth/login", { method: "POST", body: { role, secret, ...(name ? { name } : {}) } });
    const set = r.headers.get("set-cookie") || "";
    return { status, body, setCookie: set, cookie: set ? set.split(";")[0] : null };
  };
  s.dmLogin = async () => { const l = await s.login("dm", PASS); assert.equal(l.status, 200, JSON.stringify(l.body)); return l.cookie; };
  // the DM makes a player's join code and the player signs in with it
  s.player = async (dmCookie, name) => {
    const [status, made] = await s.req("/api/auth/players", { cookie: dmCookie, method: "POST", body: { action: "add", name } });
    assert.equal(status, 200, JSON.stringify(made));
    const l = await s.login("player", made.code, name);
    assert.equal(l.status, 200, JSON.stringify(l.body));
    return { cookie: l.cookie, code: made.code };
  };
  // an action as the page sends it: the cookie, and the screen's connection when there is one
  s.act = async (cookie, a, connection) => {
    const [status, body] = await s.req("/api/action", { cookie, method: "POST", body: a, headers: connection ? { "x-connection": connection } : {} });
    return [status, body];
  };
  // a screen that stays connected with a session cookie; query: what the page puts in the address. Resolves at its hello.
  s.screen = (cookie, query = "") => new Promise((resolve, reject) => {
    const c = { messages: [], ended: false, raw: "" };
    let rest = "", settled = false;
    const finish = (e, v) => { if (settled) return; settled = true; clearTimeout(timer); if (e) { req.destroy(); reject(e); } else resolve(v); };
    const req = http.get(s.base + "/api/events?" + query, { headers: cookie ? { Cookie: cookie } : {} }, res => {
      c.status = res.statusCode; c.res = res;
      res.setEncoding("utf8");
      res.on("error", e => finish(e));
      res.on("end", () => { c.ended = true; finish(Error("The event stream ended before hello.")); });
      res.on("close", () => { c.ended = true; finish(Error("The event stream closed before hello.")); });
      res.on("data", chunk => {
        rest += chunk; c.raw += chunk;
        for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
          const m = JSON.parse(line.slice(6)); c.messages.push(m);
          if (m.type === "hello") { c.hello = m; c.id = m.you.connection; finish(null, c); }
        }
      });
    });
    const timer = setTimeout(() => finish(Error("Event stream handshake timed out.")), 20000);
    req.on("error", e => finish(e));
    s.streams.push(req);
    c.state = () => (c.messages.filter(m => m.type === "state" || m.type === "hello").at(-1) || {}).state;
    c.last = type => c.messages.filter(m => m.type === type).at(-1);
  });
  // the first answer of /api/events without opening a screen: status and body
  s.refusedStream = async (cookie, query = "") => {
    const r = await fetch(s.base + "/api/events?" + query, { headers: cookie ? { Cookie: cookie } : {} });
    return [r.status, r.headers.get("content-type"), await r.text()];
  };
  s.users = c => (c.messages.filter(m => m.type === "presence").at(-1) || { users: [] }).users;
  s.sheet = (id, name, extra) => ({ id, name, cls: "Fighter", level: 3, hp: 20, hpMax: 20, ac: 14, ...extra });
  await s.start();
  return s;
}
module.exports = { PASS, MAP, until, game };
