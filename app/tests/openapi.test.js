// Run from repository root: node --test app/tests/openapi.test.js
// app/openapi.json is the hand-written OpenAPI 3.1 description of the HTTP API. It may not drift from server.js, either way:
// every path in it is a route route() answers, and every route and action type that api-doc.test.js finds in server.js is in
// it (POST /api/action's body is a oneOf with a discriminator on type, one schema per action). The server hands it out at
// /api/openapi.json (and /api/v1/openapi.json), and /api/docs is a plain page that shows it without asking any other site.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { apiFixture } = require("./api-test-kit.js");

const app = path.join(__dirname, "..");
const server = fs.readFileSync(path.join(app, "server.js"), "utf8").replace(/\r/g, "");
const specText = fs.readFileSync(path.join(app, "openapi.json"), "utf8");
const spec = JSON.parse(specText);
const METHODS = ["get", "post", "put", "patch", "delete", "head", "options"];

// What server.js answers, found the way api-doc.test.js finds it.
const body = start => { const i = server.indexOf(start); assert.ok(i >= 0, "server.js has " + start); return server.slice(i, server.indexOf("\n}\n", i)); };
const routeBody = body("\nfunction route("), actBody = body("\nfunction act(a");
const exact = [...new Set([...server.matchAll(/\bp\s*===\s*"(\/[^"]*)"/g)].map(m => m[1]))];
const prefixes = [...routeBody.matchAll(/\bp\.startsWith\("(\/[^"]*)"\)/g)].map(m => m[1]);
const patterns = [...server.matchAll(/\bp\.match\(\/\^((?:\\\/[\w-]+)+)\\\//g)].map(m => m[1].replace(/\\\//g, "/") + "/");
const actions = actBody.split("\n").filter(l => /^ {4}case "/.test(l)).flatMap(l => [...l.matchAll(/\bcase "(\w+)"/g)].map(m => m[1]));
const ALIAS = "/api/v1/"; // route()'s versioned names: not routes of their own

const resolve = ref => ref.split("/").slice(1).reduce((o, k) => (o === undefined ? o : o[k.replace(/~1/g, "/").replace(/~0/g, "~")]), spec);

test("the file is OpenAPI 3.1 and every reference in it resolves", () => {
  assert.equal(spec.openapi, "3.1.0");
  assert.ok(spec.info && spec.info.title && spec.info.version);
  const bad = [];
  (function walk(v, at) {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, at + "/" + i));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) {
      if (k === "$ref" && (typeof x !== "string" || !x.startsWith("#/") || resolve(x) === undefined)) bad.push(at + ": " + x);
      else walk(x, at + "/" + k);
    }
  })(spec, "#");
  assert.deepEqual(bad, [], "unresolved references");
  for (const m of Object.values(spec.components.schemas.Action.discriminator.mapping)) assert.ok(resolve(m), m);
});

test("the extraction found the routes and actions", () => {
  assert.ok(exact.includes("/api/action") && exact.includes("/api/openapi.json") && exact.length > 20, exact.join(" "));
  assert.ok(prefixes.includes(ALIAS) && prefixes.length >= 5, prefixes.join(" "));
  assert.ok(patterns.length >= 2, patterns.join(" "));
  assert.ok(actions.length > 60 && actions.includes("move"), String(actions.length));
});

test("every route server.js answers is in openapi.json", () => {
  const paths = Object.keys(spec.paths);
  assert.deepEqual(exact.filter(r => !spec.paths[r]), [], "exact routes missing from openapi.json");
  // a prefix or pattern is described by at least one path under it with a {placeholder} or a fixed name
  assert.deepEqual(prefixes.filter(p => p !== ALIAS && !paths.some(x => x.startsWith(p) && x.length > p.length)), [], "prefixes missing from openapi.json");
  assert.deepEqual(patterns.filter(p => !paths.some(x => x.startsWith(p + "{") || (x.startsWith(p) && x.slice(p.length).includes("{")))), [], "patterns missing from openapi.json");
  // the versioned names are described once, in the introduction, not as paths of their own
  assert.match(spec.info.description, /\/api\/v1\/<path>/);
  // where server.js names the method of an exact route, openapi.json has that method
  const methods = [...server.matchAll(/\bp\s*===\s*"(\/[^"]*)"\s*&&\s*req\.method\s*===\s*"(\w+)"/g)];
  assert.ok(methods.length > 10);
  assert.deepEqual(methods.filter(([, r, m]) => !spec.paths[r] || !spec.paths[r][m.toLowerCase()]).map(([, r, m]) => m + " " + r), [], "methods missing");
});

test("every path in openapi.json is a route server.js answers", () => {
  const unknown = Object.keys(spec.paths).filter(x => {
    if (!x.includes("{")) return !exact.includes(x);
    const head = x.slice(0, x.indexOf("{"));
    return !prefixes.some(p => p !== ALIAS && head.startsWith(p)) && !patterns.some(p => head.startsWith(p));
  });
  assert.deepEqual(unknown, [], "paths in openapi.json that server.js does not answer");
  assert.ok(!Object.keys(spec.paths).some(x => x.startsWith(ALIAS) && !x.startsWith("/api/v1/game/") && !x.startsWith("/api/v1/workshop/")), "aliases are not listed as paths");
});

test("every operation says its auth and answers, and DM routes answer 403", () => {
  const schemes = Object.keys(spec.components.securitySchemes);
  assert.deepEqual(schemes, ["dmConnection", "sessionCookie", "bearerSession", "creatorKey"]);
  // an invited creator's key opens the Workshop's inbox and is accepted nowhere else
  for (const [p, item] of Object.entries(spec.paths)) for (const m of METHODS) if (item[m]) assert.equal(item[m].security.some(r => r.creatorKey), p.startsWith("/api/v1/workshop/inbox"), m + " " + p);
  // protected mode's session: the cookie the sign-in sets, or the same session as a Bearer token
  assert.deepEqual([spec.components.securitySchemes.sessionCookie.in, spec.components.securitySchemes.sessionCookie.name], ["cookie", "dvtt_session"]);
  assert.equal(spec.components.securitySchemes.bearerSession.scheme, "bearer");
  assert.equal(spec.components.securitySchemes.dmConnection.name, "x-connection");
  assert.equal(spec.components.securitySchemes.dmConnection.in, "header");
  for (const [p, item] of Object.entries(spec.paths)) for (const m of METHODS) {
    const op = item[m];
    if (!op) continue;
    const at = m.toUpperCase() + " " + p;
    assert.ok(Array.isArray(op.security), at + ": security");
    for (const r of op.security) for (const k of Object.keys(r)) assert.ok(schemes.includes(k), at + ": " + k);
    assert.ok(op.responses && Object.keys(op.responses).length, at + ": responses");
    const dmOnly = op.security.length && op.security.every(r => Object.keys(r).includes("dmConnection"));
    if (dmOnly) assert.ok(op.responses["403"], at + ": DM-only routes refuse others with 403");
    for (const param of (op.parameters || []).filter(x => x.in === "path")) assert.ok(p.includes("{" + param.name + "}"), at + ": " + param.name);
    for (const name of [...p.matchAll(/\{(\w+)\}/g)].map(x => x[1])) assert.ok((op.parameters || []).some(x => x.in === "path" && x.name === name), at + ": {" + name + "} is described");
  }
  const err = spec.components.schemas.Error;
  assert.deepEqual(err.required, ["error"]);
  assert.deepEqual(err.properties.error.required, ["code", "message"]);
  const action = spec.paths["/api/action"].post;
  for (const s of ["400", "403"]) assert.ok(JSON.stringify(action.responses[s]).includes("#/components/schemas/Error"), "/api/action " + s + " is the JSON error");
  assert.equal(spec.paths["/api/v1/game/state"].get.responses["403"].$ref, "#/components/responses/DmRequired");
});

test("POST /api/action is one operation: a oneOf on type with every action type of act(), and no other", () => {
  const op = spec.paths["/api/action"].post;
  assert.equal(op.requestBody.content["application/json"].schema.$ref, "#/components/schemas/Action");
  const a = spec.components.schemas.Action;
  assert.equal(a.discriminator.propertyName, "type");
  const types = a.oneOf.map(r => {
    const s = resolve(r.$ref);
    assert.ok(s.required.includes("type"), r.$ref + " requires type");
    return s.properties.type.const;
  });
  assert.equal(new Set(types).size, types.length, "each action type once");
  assert.deepEqual(actions.filter(t => !types.includes(t)), [], "action types missing from openapi.json");
  assert.deepEqual(types.filter(t => !actions.includes(t)), [], "openapi.json lists action types act() does not have");
  assert.deepEqual(Object.keys(a.discriminator.mapping).sort(), [...types].sort());
  for (const [t, ref] of Object.entries(a.discriminator.mapping)) assert.equal(resolve(ref).properties.type.const, t);
});

test("the server hands out openapi.json and the docs page, under both names", async t => {
  const f = await apiFixture(t);
  for (const p of ["/api/openapi.json", "/api/v1/openapi.json"]) {
    const r = await f.get(p);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get("content-type"), /application\/json/);
    assert.equal(await r.text(), specText, p + " is the file");
  }
  for (const p of ["/api/docs", "/api/v1/docs"]) {
    const r = await f.get(p);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get("content-type"), /text\/html/);
    const html = await r.text();
    assert.match(html, /<script src="\/api-docs\.js"><\/script>/);
  }
  const js = await f.get("/api-docs.js");
  assert.equal(js.status, 200);
  assert.match(js.headers.get("content-type"), /javascript/);
});

test("the docs page asks no other site and shows every route and action", async () => {
  const html = fs.readFileSync(path.join(app, "client", "api-docs.html"), "utf8"), js = fs.readFileSync(path.join(app, "client", "api-docs.js"), "utf8");
  for (const [name, text] of [["api-docs.html", html], ["api-docs.js", js]]) {
    assert.ok(!/(https?:)?\/\/[\w.-]+\.\w+/i.test(text.replace(/\/\/ .*$/gm, "")), name + " names no other site");
    assert.ok(!/<link\b|@import|<iframe/i.test(text), name + " loads nothing else");
  }
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(js), "the page sets the file's text as text");
  assert.match(js, /fetch\("\/api\/openapi\.json"/);

  // run the page's script on a small stand-in for the browser's document
  const rendered = await renderDocsPage(js);
  const text = rendered.text();
  assert.equal(rendered.errors.length, 0, rendered.errors.join("\n"));
  for (const [p, item] of Object.entries(spec.paths)) for (const m of METHODS) if (item[m]) assert.ok(rendered.ops.has(m.toUpperCase() + " " + p), "the page shows " + m + " " + p);
  for (const t of actions) assert.ok(rendered.actions.has(t), "the page shows the action " + t);
  assert.match(text, /DM connection/);
  rendered.type("pinadd");
  assert.equal(rendered.visibleActions().join(), "pinAdd");
  rendered.type("");
  assert.equal(rendered.visibleActions().length, actions.length);
});

function renderDocsPage(js) {
  class Node { constructor() { this.children = []; this.parent = null; } append(...kids) { for (const k of kids) { if (k instanceof Fragment) { for (const c of k.children.splice(0)) this.append(c); continue; } const n = k instanceof Node ? k : new TextNode(String(k)); n.parent = this; this.children.push(n); } } text() { return this.children.map(c => c.text()).join(""); } all() { return this.children.flatMap(c => [c, ...c.all()]); } }
  class TextNode extends Node { constructor(t) { super(); this.t = t; } text() { return this.t; } all() { return []; } }
  class Fragment extends Node {}
  class Element extends Node {
    constructor(tag) { super(); this.tag = tag; this.attrs = {}; this.listeners = {}; this.value = ""; const el = this; this.classList = { toggle(c, on) { const s = new Set((el.attrs.class || "").split(/\s+/).filter(Boolean)); if (on) s.add(c); else s.delete(c); el.attrs.class = [...s].join(" "); }, contains: c => (el.attrs.class || "").split(/\s+/).includes(c) }; }
    setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    set textContent(v) { this.children = [new TextNode(String(v))]; } get textContent() { return this.text(); }
    addEventListener(type, fn) { this.listeners[type] = fn; }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(sel) { return this.all().filter(e => e instanceof Element && matches(e, sel)); }
  }
  const matches = (e, sel) => {
    if (sel === "[data-search]") return e.getAttribute("data-search") !== null;
    if (sel === "section.group") return e.tag === "section" && e.classList.contains("group");
    if (sel === ".op:not(.hidden)") return e.classList.contains("op") && !e.classList.contains("hidden");
    throw Error("the stand-in does not know the selector " + sel);
  };
  const root = new Element("main"), ids = {};
  for (const id of ["status", "intro", "filter", "routes", "actions"]) { ids[id] = new Element(id === "filter" ? "input" : "div"); root.append(ids[id]); }
  const document = { title: "", getElementById: id => ids[id] || null, createElement: t => new Element(t), createDocumentFragment: () => new Fragment(), querySelectorAll: s => root.querySelectorAll(s) };
  const errors = [], console = { error: (...a) => errors.push(a.join(" ")), warn: (...a) => errors.push(a.join(" ")), log() {} };
  const fetch = url => { if (url !== "/api/openapi.json") errors.push("fetched " + url); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(specText)) }); };
  try { vm.runInNewContext(js, { document, Node, fetch, console }); } catch (e) { errors.push("the script threw: " + e.stack); }
  // the script's promise chain settles in microtasks, before the next timer
  return new Promise(r => setTimeout(r, 0)).then(() => {
    if (/could not be read/.test(ids.status.text())) errors.push(ids.status.text());
    return {
      errors,
      text: () => root.text(),
      ops: new Set(root.all().filter(e => e instanceof Element && e.tag === "summary").map(s => s.children[0].text() + " " + s.children[1].text())),
      actions: new Set(root.all().filter(e => e instanceof Element && e.classList.contains("act")).map(r => r.children[0].text())),
      type(v) { ids.filter.value = v; ids.filter.listeners.input(); },
      visibleActions() { return root.all().filter(e => e instanceof Element && e.classList.contains("act") && !e.classList.contains("hidden")).map(r => r.children[0].text()); },
    };
  });
}

test("info.version is the description's SemVer revision with the API generation as its major, not the app version", () => {
  assert.match(spec.info.version, /^1\.\d+\.\d+$/, "major 1: it describes /api/v1/");
  assert.notEqual(spec.info.version, require("../package.json").version);
  assert.match(spec.info.description, /`info\.version` is the revision of this description/);
  const v = spec.paths["/api/version"].get.responses["200"].content["application/json"].schema;
  assert.deepEqual(v.required, ["app", "version", "build", "api", "node", "campaign"]);
  assert.deepEqual(v.properties.build.type, ["string", "null"]);
  assert.equal(v.properties.api.const, "1");
});
