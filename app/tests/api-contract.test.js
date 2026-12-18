// Run from repository root: node --test app/tests/api-contract.test.js
// Phase 7: the API's contract in one place. Three lists must agree: the routes server.js answers, the paths of app/openapi.json
// and the rows of engine/authorization.js ROUTES (who may ask, in protected mode); and two more: the DM-only actions of
// server.js (DM_ACTIONS) and the actions openapi.json marks x-dm-only. Every refusal of an /api route is the one JSON error
// shape {"error":{"code","message"}}, every /api answer says API-Version: 1, and the answers of a running server match the
// schemas openapi.json gives them. openapi.test.js checks server.js and openapi.json against each other both ways.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Authz = require("../engine/authorization.js");
const { apiFixture } = require("./api-test-kit.js");
const { fetchTimed: fetch } = require("./server-test-kit.js");

const app = path.join(__dirname, "..");
const server = fs.readFileSync(path.join(app, "server.js"), "utf8").replace(/\r/g, "");
const spec = JSON.parse(fs.readFileSync(path.join(app, "openapi.json"), "utf8"));
const METHODS = ["get", "post", "put", "patch", "delete"];
const ops = Object.entries(spec.paths).flatMap(([p, item]) => METHODS.filter(m => item[m]).map(m => ({ p, m, op: item[m] })));
const sample = p => p.replace(/\{\w+\}/g, "x1");
const resolve = ref => ref.split("/").slice(1).reduce((o, k) => o && o[k], spec);
const schemaOf = name => resolve("#/components/schemas/" + name);

// a small JSON Schema check, enough for the schemas openapi.json uses: $ref, allOf, oneOf, type, const, enum, properties,
// required, items. Answers the list of what does not match.
function check(schema, v, at = "$", out = []) {
  if (!schema || typeof schema !== "object") return out;
  if (schema.$ref) return check(resolve(schema.$ref), v, at, out);
  for (const s of schema.allOf || []) check(s, v, at, out);
  if (schema.oneOf && !schema.oneOf.some(s => !check(s, v, at, []).length)) out.push(at + ": matches none of oneOf");
  const type = v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;
  if (schema.type) { const want = [].concat(schema.type); if (!want.includes(type) && !(type === "integer" && want.includes("number"))) out.push(`${at}: ${type}, wanted ${want.join("|")}`); }
  if ("const" in schema && JSON.stringify(schema.const) !== JSON.stringify(v)) out.push(`${at}: not ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.some(e => JSON.stringify(e) === JSON.stringify(v))) out.push(`${at}: ${JSON.stringify(v)} not in ${schema.enum.join(",")}`);
  if (type === "object") {
    for (const k of schema.required || []) if (!(k in v)) out.push(`${at}: no ${k}`);
    for (const [k, s] of Object.entries(schema.properties || {})) if (k in v) check(s, v[k], at + "." + k, out);
  }
  if (type === "array" && schema.items) v.slice(0, 50).forEach((x, i) => check(schema.items, x, `${at}[${i}]`, out));
  return out;
}

test("the schema check finds what does not match", () => {
  const s = { type: "object", required: ["a"], properties: { a: { type: "string" }, b: { enum: [1, 2] }, c: { type: "array", items: { type: "integer" } } } };
  assert.deepEqual(check(s, { a: "x", b: 2, c: [1, 2] }), []);
  assert.deepEqual(check(s, { b: 3, c: [1, "2"] }), ["$: no a", "$.b: 3 not in 1,2", "$.c[1]: string, wanted integer"]);
  assert.deepEqual(check({ $ref: "#/components/schemas/Error" }, { error: { code: "X", message: "y" } }), []);
  assert.deepEqual(check({ $ref: "#/components/schemas/Error" }, { error: "y" }), ["$.error: string, wanted object"]);
});

test("every operation says what it needs in protected mode, and that is what engine/authorization.js decides", () => {
  const wrong = ops.filter(({ p, m, op }) => op["x-auth-need"] !== Authz.requirement(m.toUpperCase(), Authz.routePath(sample(p)))).map(({ p, m, op }) => `${m} ${p}: ${op["x-auth-need"]}`);
  assert.deepEqual(wrong, []);
  // an operation that needs the DM in protected mode is never one a trusted table lets anybody call without saying so
  for (const { p, m, op } of ops.filter(o => o.op["x-auth-need"] === "dm" && o.p.startsWith("/api/") && !o.p.startsWith("/api/auth/")))
    assert.ok(op.security.some(r => r.dmConnection) || (op.parameters || []).some(x => ["x-dm-key", "x-game-key"].includes(String(x.name).toLowerCase())) || /DM/.test(op.description || "") || /dashboard|library|game/i.test(op.summary || ""), `${m} ${p} says how the DM is known`);
});

test("every /api row of engine/authorization.js ROUTES is described in openapi.json, and every /api path there has its row", () => {
  const paths = Object.keys(spec.paths);
  const rows = Authz.ROUTES.filter(r => (r.path || r.prefix).startsWith("/api/"));
  const undescribed = rows.filter(r => r.path ? !paths.includes(r.path) : !paths.some(x => x.startsWith(r.prefix))).map(r => r.path || r.prefix);
  assert.deepEqual(undescribed, [], "rows of the table openapi.json does not describe");
  // no /api path of openapi.json falls to the table's DM default: each has a row of its own
  const explicit = p => Authz.ROUTES.some(r => (r.path ? r.path === p : p.startsWith(r.prefix)));
  assert.deepEqual(paths.filter(p => p.startsWith("/api/") && !explicit(Authz.routePath(sample(p)))), []);
});

test("the DM-only actions are the same in server.js and openapi.json", () => {
  const m = server.match(/const DM_ACTIONS = new Set\(\[([\s\S]*?)\]\)/);
  assert.ok(m, "server.js has DM_ACTIONS");
  const dm = new Set([...m[1].matchAll(/"(\w+)"/g)].map(x => x[1]));
  for (const x of server.matchAll(/DM_ACTIONS\.add\("(\w+)"\)/g)) dm.add(x[1]);
  const marked = spec.components.schemas.Action.oneOf.map(r => resolve(r.$ref)).filter(s => s["x-dm-only"]).map(s => s.properties.type.const);
  assert.ok(dm.size > 60, String(dm.size));
  assert.deepEqual([...dm].filter(t => !marked.includes(t)).sort(), [], "DM_ACTIONS that openapi.json does not mark x-dm-only");
  assert.deepEqual(marked.filter(t => !dm.has(t)).sort(), [], "actions marked x-dm-only that server.js lets a player send");
  for (const t of ["essenceAdd", "candy", "fifthToll", "campaignEnd"]) assert.ok(dm.has(t), t);
});

test("every refusal openapi.json describes for an /api route is the JSON error shape", () => {
  const plain = [];
  for (const { p, m, op } of ops.filter(o => o.p.startsWith("/api/"))) for (const [status, r0] of Object.entries(op.responses)) {
    if (+status < 400 || (p === "/api/health" && status === "503")) continue; // a health report saying "not well", not a refusal
    const r = r0.$ref ? resolve(r0.$ref) : r0;
    const types = Object.keys(r.content || {});
    if (!types.length || types.some(t => t !== "application/json") || !JSON.stringify(r.content).includes("#/components/schemas/Error")) plain.push(`${m} ${p} ${status}: ${types.join() || "no body"}`);
  }
  assert.deepEqual(plain, []);
  assert.deepEqual(spec.components.schemas.Error.required, ["error"]);
  assert.ok(!spec.components.schemas.PlainError && !spec.components.schemas.LocalAiError, "the older error shapes are gone");
});

test("route() writes no plain-text refusal for an /api route", () => {
  const i = server.indexOf("\nfunction route("), body = server.slice(i, server.indexOf("\n}\n", i));
  const lines = body.split("\n").filter(l => /text\/plain/.test(l));
  assert.deepEqual(lines.map(l => l.trim().slice(0, 80)), [lines.find(l => l.includes("/api/guest-name"))].filter(Boolean).map(l => l.trim().slice(0, 80)), "only the guest name is plain text, and it is an answer");
  for (const name of ["localAiRoute", "rulesCatalogRoute"]) {
    const j = server.indexOf("\nfunction " + name + "(");
    assert.ok(j > 0, name);
    assert.doesNotMatch(server.slice(j, server.indexOf("\n}\n", j)), /\{ ok: false, code: "forbidden"|\{ error: "/, name + " answers the one shape");
  }
});

test("a running server: every /api refusal is the JSON error shape with API-Version, an unknown /api address is 404, a wrong method 405", { timeout: 120000 }, async t => {
  const f = await apiFixture(t);
  const wrong = [];
  for (const { p, m } of ops.filter(o => o.p.startsWith("/api/") && o.p !== "/api/events")) {
    // asked without a DM connection and with an empty body: most are refused; whatever is refused must be the one shape
    const r = await fetch(f.base + sample(p), { method: m.toUpperCase(), ...(m === "get" ? {} : { headers: { "Content-Type": "application/json" }, body: "{}" }) });
    const text = await r.text();
    if (r.headers.get("api-version") !== "1") wrong.push(`${m} ${p}: API-Version ${r.headers.get("api-version")}`);
    if (r.status < 400) continue;
    let e = null; try { e = JSON.parse(text).error; } catch {}
    if (!/^application\/json/.test(r.headers.get("content-type") || "") || !e || typeof e.code !== "string" || !/^[A-Z][A-Z0-9_]*$/.test(e.code) || typeof e.message !== "string")
      wrong.push(`${m} ${p}: ${r.status} ${r.headers.get("content-type")} ${text.slice(0, 80)}`);
    if (r.status >= 500 && p !== "/api/health") wrong.push(`${m} ${p}: ${r.status}`);
  }
  assert.deepEqual(wrong, []);
  const none = await fetch(f.base + "/api/no-such-route");
  assert.deepEqual([none.status, (await none.json()).error.code, none.headers.get("api-version")], [404, "NOT_FOUND", "1"]);
  const v1 = await fetch(f.base + "/api/v1/no-such-route");
  assert.equal(v1.status, 404);
  const method = await fetch(f.base + "/api/cover", { method: "POST", body: "{}" });
  assert.deepEqual([method.status, (await method.json()).error.code, method.headers.get("allow")], [405, "METHOD_NOT_ALLOWED", "GET"]);
  const head = await fetch(f.base + "/api/version", { method: "DELETE" });
  assert.equal(head.status, 200, "a route that takes any method still answers it as before");
  // an address that cannot be read, and a body over a route's cap, are the same shape
  const bad = await fetch(f.base + "/api/%E0%A4%A");
  assert.deepEqual([bad.status, (await bad.json()).error.code], [400, "BAD_ADDRESS"]);
});

test("a running server's answers match the schemas openapi.json gives them", { timeout: 120000 }, async t => {
  const f = await apiFixture(t);
  const dm = await f.screen("dm", "Test DM"), one = await f.screen("player", "Player One");
  const DM = { "x-connection": dm.id };
  await f.action({ type: "sheet", sheet: { id: "hero-aaa001", name: "Ann", cls: "Fighter", level: 1, hp: 10, hpMax: 10, ac: 15 } }, "Player One", "player");
  const asked = [
    ["get", "/api/health", {}], ["get", "/api/version", {}], ["get", "/api/catalog", {}], ["get", "/api/catalog", DM], ["get", "/api/auth/session", {}],
    ["get", "/api/rules-catalog", {}], ["get", "/api/rules-catalog?kind=weapon", {}, "/api/rules-catalog"], ["get", "/api/v1/game/state", DM], ["get", "/api/v1/game/state?view=player&hero=hero-aaa001", DM, "/api/v1/game/state"],
    ["get", "/api/v1/game/backups", DM], ["get", "/api/map-setups/status", DM], ["get", "/api/games/running", {}], ["get", "/api/games", {}],
    ["get", "/api/library/campaigns", {}], ["get", "/api/map-configuration?map=" + encodeURIComponent("/content/Lairs/images/00%20Start%20map.png"), DM, "/api/map-configuration"],
  ];
  const wrong = [];
  for (const [m, address, headers, key = address] of asked) {
    const r = await fetch(f.base + address, { method: m.toUpperCase(), headers });
    const op = spec.paths[key][m], answer = op.responses[String(r.status)];
    if (!answer) { wrong.push(`${m} ${address}: ${r.status} is not described`); continue; }
    const schema = ((answer.$ref ? resolve(answer.$ref) : answer).content || {})["application/json"];
    const body = await r.json();
    if (schema) wrong.push(...check(schema.schema, body).map(x => `${m} ${address}: ${x}`));
  }
  // a POST of each kind: an action's answer, a refused action, a backup made now
  const told = await fetch(f.base + "/api/action", { method: "POST", headers: { ...DM, "Content-Type": "application/json" }, body: JSON.stringify({ type: "levelUp" }) });
  assert.ok([200, 204].includes(told.status), String(told.status));
  const refused = await fetch(f.base + "/api/action", { method: "POST", headers: { "x-connection": one.id }, body: JSON.stringify({ type: "levelUp" }) });
  wrong.push(...check(spec.paths["/api/action"].post.responses["403"].content["application/json"].schema, await refused.json()).map(x => "refused action: " + x));
  const made = await fetch(f.base + "/api/v1/game/backups", { method: "POST", headers: DM });
  assert.equal(made.status, 201);
  wrong.push(...check(spec.paths["/api/v1/game/backups"].post.responses["201"].content["application/json"].schema, await made.json()).map(x => "backup: " + x));
  assert.deepEqual(wrong, []);
});

test("a request that leans on something deprecated is still answered, with Deprecation and a Warning", { timeout: 60000 }, async t => {
  const f = await apiFixture(t);
  const dm = await f.screen("dm", "Test DM");
  const now = await fetch(f.base + "/api/map-setups/status", { headers: { "x-connection": dm.id } });
  assert.deepEqual([now.status, now.headers.get("deprecation")], [200, null]);
  const old = await fetch(f.base + "/api/map-setups/status", { headers: { "x-role": "dm", "x-name": "Test DM" } });
  assert.equal(old.status, 200);
  assert.equal(old.headers.get("deprecation"), "true");
  assert.match(old.headers.get("warning"), /^299 - "Deprecated: x-role and x-name name the DM: send x-connection\."$/);
});

test("campaign import has a check step: the same checks, nothing stored, and the real import after it", { timeout: 120000 }, async t => {
  const f = await apiFixture(t);
  const made = await (await fetch(f.base + "/api/library/campaigns", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "Check Me" }) })).json();
  const z = await fetch(f.base + "/api/library/export?ref=" + encodeURIComponent(made.ref));
  assert.equal(z.status, 200);
  const bytes = Buffer.from(await z.arrayBuffer());
  const refs = async () => (await (await fetch(f.base + "/api/library/campaigns")).json()).map(c => c.ref).sort();
  const before = await refs(), left = () => fs.readdirSync(f.data).filter(n => n.startsWith(".import-check-"));
  const post = (q, body) => fetch(f.base + "/api/library/import" + q, { method: "POST", headers: { "Content-Type": "application/zip" }, body });
  const checked = await post("?step=check", bytes), out = await checked.json();
  assert.equal(checked.status, 200, JSON.stringify(out));
  assert.equal(out.imported, false); assert.equal(out.title, "Check Me"); assert.ok(out.files > 0);
  assert.deepEqual(check(spec.paths["/api/library/import"].post.responses["200"].content["application/json"].schema, out), []);
  assert.deepEqual(await refs(), before, "a check adds nothing to the library");
  assert.deepEqual(left(), [], "the scratch folder is gone");
  const junk = await post("?step=check", Buffer.from("junk junk junk junk junk junk"));
  assert.deepEqual([junk.status, (await junk.json()).error.code], [400, "BAD_PACKAGE"]);
  assert.deepEqual(left(), []);
  const step = await post("?step=maybe", bytes);
  assert.deepEqual([step.status, (await step.json()).error.code], [400, "BAD_STEP"]);
  const real = await post("", bytes);
  assert.equal(real.status, 201);
  assert.equal((await refs()).length, before.length + 1, "the import itself still stores it");
});
