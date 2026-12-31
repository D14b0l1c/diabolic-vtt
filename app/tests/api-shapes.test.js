// Run from repository root: node --test app/tests/api-shapes.test.js
// What the server answers is what app/openapi.json says: no field it does not name, none of another type, none it requires left
// out. And every query parameter server.js reads is named there. app/tests/on-database/run.js runs this file with the games in the
// database too, where the answers are to be the same, and /api/health has its database part.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { apiFixture, until } = require("./api-test-kit.js");

const app = path.join(__dirname, "..");
const spec = require("../openapi.json");

const resolve = s => { while (s && s.$ref) s = s.$ref.slice(2).split("/").reduce((o, k) => o[k], spec); return s; };
function differences(schema, value, at, out = []) {
  const s = resolve(schema);
  if (!s || s.oneOf || s.anyOf || s.allOf) return out;
  const kind = value === null ? "null" : Array.isArray(value) ? "array" : typeof value, types = [].concat(s.type || []);
  if (types.length && !types.includes(kind) && !(types.includes("integer") && Number.isInteger(value))) out.push(at + " is " + kind + ", documented " + types.join(" or "));
  if (kind === "array" && s.items) value.forEach((v, i) => differences(s.items, v, at + "[" + i + "]", out));
  if (kind === "object" && s.properties) {
    for (const k of s.required || []) if (!(k in value)) out.push(at + "." + k + " is missing");
    for (const k of Object.keys(value)) if (s.properties[k]) differences(s.properties[k], value[k], at + "." + k, out); else if (!s.additionalProperties) out.push(at + "." + k + " is not documented");
  }
  return out;
}

test("every query parameter server.js reads is named in openapi.json", () => {
  const server = fs.readFileSync(path.join(app, "server.js"), "utf8");
  const read = [...new Set([...server.matchAll(/(?:searchParams|\bquery)\.(?:get|getAll|has)\("([\w-]+)"\)/g)].map(m => m[1]))];
  assert.ok(read.length > 15 && read.includes("role"), read.join(" "));
  const named = new Set(Object.values(spec.paths).flatMap(item => Object.values(item).flatMap(op => (op.parameters || []).filter(p => p.in === "query").map(p => p.name))));
  assert.deepEqual(read.filter(n => !named.has(n)), []);
});

test("every method of a route in docs/api.md's tables is in openapi.json", () => {
  const doc = fs.readFileSync(path.join(app, "..", "docs", "api.md"), "utf8");
  const plain = p => p.replace(/\?.*$/, "").replace(/\{[^}]*\}(?:-\{[^}]*\})?/g, "{}").replace(/^\/api\/builder\/map(?=\/|$)/, "/api/map-projects");
  const described = new Set(Object.entries(spec.paths).flatMap(([p, item]) => Object.keys(item).map(m => m.toUpperCase() + " " + plain(p))));
  const listed = [...doc.matchAll(/^\| ((?:GET|POST|PUT|DELETE)(?:, (?:GET|POST|PUT|DELETE))*) \| (.*?) \|/gm)]
    .flatMap(r => [...r[2].matchAll(/`(\/api\/[^`]*)`/g)].flatMap(x => r[1].split(", ").map(m => m + " " + plain(x[1]))));
  assert.ok(listed.length > 150, String(listed.length));
  assert.deepEqual(listed.filter(k => !described.has(k)), []);
});

test("the answers have the fields openapi.json names, and no others", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1", WORKSHOP: "1", WORKSHOP_STORE: "1" } });
  const dm = await f.screen("dm", "Test DM"), head = { "x-connection": dm.id };
  const problems = [];
  async function answer(method, route, url, body, headers = {}, status = 200) {
    const r = await (method === "GET" ? f.get(url, { ...head, ...headers }) : fetch(f.base + url, { method, headers: { ...head, ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));
    const text = await r.text();
    assert.equal(r.status, status, method + " " + url + ": " + text.slice(0, 300));
    const out = JSON.parse(text), schema = spec.paths[route][method.toLowerCase()].responses[status].content["application/json"].schema;
    problems.push(...differences(schema, out, method + " " + url + " $"));
    return { out, headers: r.headers };
  }

  const health = (await answer("GET", "/api/health", "/api/health")).out;
  assert.equal(health.ready, true, "ready, with the games in files and in the database");
  const running = (await answer("GET", "/api/games/running", "/api/games/running")).out;
  const code = (await (await f.get("/api/games", head)).json()).games.find(g => g.id === running.id).joinCode;
  await answer("GET", "/api/join", "/api/join?code=" + code);
  await answer("POST", "/api/join", "/api/join", { code });
  await answer("GET", "/api/homebrew-pictures", "/api/homebrew-pictures?post=none");
  await answer("GET", "/api/catalog", "/api/catalog");
  await answer("GET", "/api/scaling", "/api/scaling");
  await answer("GET", "/api/improvised", "/api/improvised");
  await answer("GET", "/api/games", "/api/games");
  await answer("GET", "/api/library/campaigns", "/api/library/campaigns");
  await answer("POST", "/api/library/campaigns", "/api/library/campaigns", { title: "Shapes", description: "x", ruleset: "5e-2014", visionAtStart: true }, {}, 201);

  await answer("POST", "/api/builder/{kind}", "/api/builder/spell", { name: "Test Spark", data: { level: 0, school: "evocation", text: "A spark." } }, {}, 201);
  await answer("GET", "/api/builder", "/api/builder");
  const whole = (await answer("GET", "/api/builder/{kind}", "/api/builder/spell?data=1")).out;
  assert.ok(whole.things[0].data, "?data=1 has each thing's data");
  await answer("GET", "/api/saved-heroes", "/api/saved-heroes");

  // a homebrew collection, brought in, installed, used by the game and read back
  const pack = fs.readFileSync(path.join(app, "..", "docs", "homebrew-samples", "lamp-keepers.json"), "utf8");
  const job = (await answer("POST", "/api/v1/workshop/imports", "/api/v1/workshop/imports", { purpose: "content", fileName: "lamp-keepers.json", declaredBytes: Buffer.byteLength(pack) }, { "idempotency-key": "shapes-import" }, 201)).out;
  const at = "/api/v1/workshop/imports/" + job.id;
  await answer("PUT", "/api/v1/workshop/imports/{id}/file", at + "/file", pack, {}, 202);
  await until("the file was looked at", async () => ["ready", "failed", "needs_mapping"].includes((await (await f.get(at, head)).json()).state));
  const seen = await answer("GET", "/api/v1/workshop/imports/{id}", at);
  await answer("POST", "/api/v1/workshop/imports/{id}/install", at + "/install", { digest: seen.out.preview.digest }, { "if-match": seen.headers.get("etag"), "idempotency-key": "shapes-install" }, 201);
  const sources = (await answer("GET", "/api/v1/workshop/sources", "/api/v1/workshop/sources")).out.sources;
  const uses = "/api/v1/workshop/games/main/sources", before = await answer("GET", "/api/v1/workshop/games/{game}/sources", uses);
  await answer("PUT", "/api/v1/workshop/games/{game}/sources", uses, { releases: [sources[0].releases[0].releaseId] }, { "if-match": before.headers.get("etag"), "idempotency-key": "shapes-use" });
  const after = (await answer("GET", "/api/v1/workshop/games/{game}/sources", uses)).out;
  assert.ok(after.entries > 0 && after.releases.length === 1);
  assert.equal((await answer("GET", "/api/v1/workshop/sources", "/api/v1/workshop/sources")).out.sources[0].inGame, after.releases[0].releaseId, "the release the game uses");
  const own = (await answer("GET", "/api/rules-catalog", "/api/rules-catalog?own=1&role=dm")).out;
  assert.ok(own.options.some(o => o.id.startsWith(sources[0].namespace + ":")), "the entries of the version the game uses");
  const catalog = (await answer("GET", "/api/catalog", "/api/catalog")).out;
  assert.ok(catalog.homebrew.length > 0, "its monsters");

  assert.deepEqual(problems, []);
});
