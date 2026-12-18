// Run from repository root: node --test --test-concurrency=1 app/tests/security/*.test.js
// Phase 7, roles for every gameplay action: route-sweep.test.js asks every /api route; this asks POST /api/action with every
// action type openapi.json describes (which openapi.test.js keeps equal to server.js's act()), on a real protected server, as
// somebody signed out, a signed-in player and the signed-in DM. Signed out is refused 401 for every one; a player is refused
// 403 DM_REQUIRED exactly for the actions marked x-dm-only (DM_ACTIONS in server.js) and never for another; nothing answers
// 500; and every refusal is the one JSON error shape. The bodies are bare ({type} and nothing else), so this is about who may
// ask and how a refusal is told, not about what each action does. The DM goes last: its actions change the throwaway game.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { game } = require("../auth-kit.js");

const spec = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "openapi.json"), "utf8"));
const resolve = ref => ref.split("/").slice(1).reduce((o, k) => o && o[k], spec);
const ACTIONS = spec.components.schemas.Action.oneOf.map(r => resolve(r.$ref)).map(s => ({ type: s.properties.type.const, dm: !!s["x-dm-only"] }));
const shaped = body => !!body && typeof body === "object" && body.error && typeof body.error.code === "string" && /^[A-Z][A-Z0-9_]*$/.test(body.error.code) && typeof body.error.message === "string";

test("protected mode: every action type answers signed out, a player and the DM as its x-dm-only mark says", { timeout: 240000 }, async t => {
  assert.ok(ACTIONS.length > 90, "actions found: " + ACTIONS.length);
  const s = await game(t);
  const dmCookie = await s.dmLogin(), player = await s.player(dmCookie, "Player One");
  const one = await s.screen(player.cookie), dm = await s.screen(dmCookie);
  // a hero of the player's own, so an action about "your hero" has one to find
  assert.equal((await s.act(player.cookie, { type: "sheet", sheet: s.sheet("hero-sweep1", "Sweeper") }, one.id))[0], 204);
  const wrong = [], counts = { refusedDm: 0, playerAllowed: 0 };
  for (const who of ["nobody", "player", "dm"]) for (const { type, dm: dmOnly } of ACTIONS) {
    const [status, body] = who === "nobody" ? await s.act(null, { type }) : who === "player" ? await s.act(player.cookie, { type }, one.id) : await s.act(dmCookie, { type }, dm.id);
    const code = body && body.error && body.error.code;
    if (status >= 500) wrong.push(`${type} as ${who}: ${status}`);
    if (status >= 400 && !shaped(body)) wrong.push(`${type} as ${who}: ${status} is not the JSON error shape: ${JSON.stringify(body).slice(0, 80)}`);
    if (who === "nobody" && !(status === 401 && code === "AUTH_REQUIRED")) wrong.push(`${type} signed out: ${status} ${code}`);
    if (who === "player" && dmOnly && !(status === 403 && code === "DM_REQUIRED")) wrong.push(`${type} (DM only) as a player: ${status} ${code}`);
    if (who === "player" && !dmOnly && (status === 401 || code === "DM_REQUIRED")) wrong.push(`${type} as a player: refused ${status} ${code}`);
    if (who === "dm" && (status === 401 || status === 403)) wrong.push(`${type} as the DM: refused ${status} ${code}`);
    if (who === "player") counts[dmOnly ? "refusedDm" : "playerAllowed"]++;
  }
  assert.deepEqual(wrong, []);
  // the server is still well after all of it
  assert.equal((await s.req("/api/health"))[0], 200);
  t.diagnostic(`swept ${ACTIONS.length} action types x signed out, player, DM; a player is refused ${counts.refusedDm}, may send ${counts.playerAllowed}`);
});
