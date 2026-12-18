// Run from repository root: node --test --test-concurrency=1 app/tests/security/*.test.js
// Phase 12, roles: every /api route the server has, asked on a real protected server by somebody signed out, by a signed-in
// player and by the signed-in DM, with GET and with POST. The answer must be what engine/authorization.js says the route
// needs: signed out is refused 401 for anything not public, a player is refused 403 for a DM route, and neither refusal ever
// reaches somebody who may ask. The routes are read from server.js itself (as authorization-matrix.test.js does), so a route
// added later is swept as well. The DM goes last, since a DM's POST may change the game (it is a throwaway server).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Authz = require("../../engine/authorization.js");
const { game } = require("../auth-kit.js");

// the routes as authorization-matrix.test.js finds them, each made into an address that can be asked for
function routes() {
  const src = fs.readFileSync(path.join(__dirname, "../../server.js"), "utf8"), out = new Set();
  for (const m of src.matchAll(/"(\/api\/[^"\s]*)"/g)) out.add(m[1]);
  for (const m of src.matchAll(/\/\^((?:\\\/[\w-]+)+(?:\\\/)?)/g)) { const p = m[1].replace(/\\\//g, "/"); if (p.startsWith("/api/")) out.add(p); }
  for (const p of ["/api/", "/api/v1/", "/api/auth/"]) out.delete(p);
  // a prefix is asked with something after it; the event stream is swept on its own below (it stays open)
  return [...out].filter(p => p !== "/api/events").map(p => (p.endsWith("/") ? p + "sweep-probe" : p)).sort();
}
const need = p => Authz.requirement("GET", Authz.routePath(p));

test("protected mode: every /api route answers signed out, a player and the DM as the table says, for GET and POST", { timeout: 180000 }, async t => {
  const s = await game(t);
  const dmCookie = await s.dmLogin(), player = await s.player(dmCookie, "Player One");
  const list = routes();
  assert.ok(list.length >= 60, "routes found: " + list.length);
  const wrong = [], seen = { public: 0, player: 0, dm: 0 };
  const ask = async (p, cookie, method) => {
    const [status, body] = await s.req(p, { cookie, method, ...(method === "POST" ? { body: {} } : {}) });
    return { status, code: body && typeof body === "object" ? body.code || (body.error && body.error.code) : "",
      shaped: !!body && typeof body === "object" && !!body.error && typeof body.error.code === "string" && typeof body.error.message === "string" };
  };
  for (const who of ["nobody", "player", "dm"]) {
    for (const p of list) {
      // the sign-in routes are public by design: signing out or in as the DM here would end the sessions this sweep uses
      if (p === "/api/auth/logout" || p === "/api/auth/login") continue;
      for (const method of ["GET", "POST"]) {
        const n = need(p), r = await ask(p, who === "nobody" ? null : who === "player" ? player.cookie : dmCookie, method);
        if (who === "nobody" && method === "GET") seen[n]++;
        const refusedSignIn = r.status === 401 && r.code === "AUTH_REQUIRED", refusedDM = r.status === 403 && r.code === "DM_REQUIRED";
        if (who === "nobody" && n !== "public" && !refusedSignIn) wrong.push(`${method} ${p} signed out: ${r.status} ${r.code}, wanted 401 AUTH_REQUIRED`);
        if (who === "nobody" && n === "public" && r.status === 401) wrong.push(`${method} ${p} is public but refused 401`);
        if (who === "player" && n === "dm" && !refusedDM) wrong.push(`${method} ${p} as a player: ${r.status} ${r.code}, wanted 403 DM_REQUIRED`);
        if (who === "player" && n !== "dm" && (r.status === 401 || refusedDM)) wrong.push(`${method} ${p} as a player: refused ${r.status} ${r.code}`);
        if (who === "dm" && r.status === 401) wrong.push(`${method} ${p} as the DM: refused 401 ${r.code}`);
        if (r.status >= 500) wrong.push(`${method} ${p} as ${who}: ${r.status}`);
        // Phase 7: every refusal is the one JSON error shape {"error":{"code","message"}}
        if (r.status >= 400 && !r.shaped) wrong.push(`${method} ${p} as ${who}: ${r.status} is not the JSON error shape`);
      }
    }
  }
  assert.deepEqual(wrong, []);
  // the event stream: signed out is refused, a player and the DM are let in
  assert.equal((await s.refusedStream(null))[0], 401);
  const one = await s.screen(player.cookie), dm = await s.screen(dmCookie);
  assert.equal(one.hello.you.dm, false);
  assert.equal(dm.hello.you.dm, true);
  t.diagnostic("swept " + list.length + " routes x GET, POST x signed out, player, DM; needs: " + JSON.stringify(seen));
});

// The assistants of the roadmap (a DM assistant and a player assistant) are not built yet. What exists is the DM's optional
// local assistant panel (/api/local-ai/...). Its scope today: the DM only, in both modes; nobody else can reach it.
test("the DM's assistant routes are the DM's only, in protected mode and on a trusted table", { timeout: 60000 }, async t => {
  const s = await game(t);
  const dmCookie = await s.dmLogin(), player = await s.player(dmCookie, "Player One");
  for (const [p, method] of [["/api/local-ai/status", "GET"], ["/api/local-ai/test", "POST"], ["/api/local-ai/pull", "POST"]]) {
    assert.equal((await s.req(p, { method, body: method === "POST" ? {} : undefined }))[0], 401, p + " signed out");
    assert.equal((await s.req(p, { cookie: player.cookie, method, body: method === "POST" ? {} : undefined }))[0], 403, p + " a player");
    assert.notEqual((await s.req(p, { cookie: dmCookie, method, body: method === "POST" ? {} : undefined }))[0], 403, p + " the DM");
  }
  const trusted = await game(t, { mode: "trusted" });
  for (const [p, method] of [["/api/local-ai/status", "GET"], ["/api/local-ai/test", "POST"], ["/api/local-ai/pull", "POST"]]) {
    const [status] = await trusted.req(p, { method, body: method === "POST" ? {} : undefined, headers: { "X-Role": "dm", "X-Name": "Test DM" } });
    assert.equal(status, 403, p + ": claiming to be the DM without the DM's connection is not enough");
  }
});
