// Run from repository root: node --test app/tests/api-doc.test.js
// docs/api.md is the contract of the HTTP API. This keeps it honest: every route server.js answers, every message type its
// event stream sends and every action type act() takes must be in the doc, and the doc's action table may not list a type
// act() no longer has. A new route or action is documented in the branch that adds it.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const server = fs.readFileSync(path.join(root, "app", "server.js"), "utf8").replace(/\r/g, "");
const doc = fs.readFileSync(path.join(root, "docs", "api.md"), "utf8").replace(/\r/g, "");
const section = (from, to) => {
  const i = doc.indexOf(from), j = to ? doc.indexOf(to, i + 1) : doc.length;
  assert.ok(i >= 0 && j > i, "docs/api.md has the section " + from);
  return doc.slice(i, j);
};
const routeBody = (() => {
  const i = server.indexOf("\nfunction route(");
  assert.ok(i >= 0, "server.js has route()");
  return server.slice(i, server.indexOf("\n}\n", i));
})();
const actBody = (() => {
  const i = server.indexOf("\nfunction act(a");
  assert.ok(i >= 0, "server.js has act()");
  return server.slice(i, server.indexOf("\n}\n", i));
})();
const missing = (names, text) => names.filter(n => !text.includes("`" + n + "`"));

test("every exact route of route() is in docs/api.md", () => {
  const routes = [...new Set([...server.matchAll(/\bp\s*===\s*"(\/[^"]*)"/g)].map(m => m[1]))];
  assert.ok(routes.includes("/api/action") && routes.includes("/api/events") && routes.length > 20, "found the routes: " + routes.join(" "));
  const text = section("## Routes", "## Event stream");
  assert.deepEqual(missing(routes, text), [], "routes missing from docs/api.md");
});

test("every route route() answers by prefix or pattern is in docs/api.md", () => {
  const text = section("## Routes", "## Event stream");
  const prefixes = [...routeBody.matchAll(/\bp\.startsWith\("(\/[^"]*)"\)/g)].map(m => m[1]);
  assert.ok(prefixes.length >= 5, "found the prefixes");
  // a prefix is documented as itself followed by "..." or by a {placeholder}
  assert.deepEqual(prefixes.filter(p => !text.includes("`" + p + "...`") && !text.includes("`" + p + "{")), [], "prefixes missing from docs/api.md");
  const patterns = [...server.matchAll(/\bp\.match\(\/\^((?:\\\/[\w-]+)+)\\\//g)].map(m => m[1].replace(/\\\//g, "/") + "/");
  assert.ok(patterns.length >= 2, "found the patterns");
  assert.deepEqual(patterns.filter(p => !text.includes("`" + p + "{")), [], "patterned routes missing from docs/api.md");
});

test("every message type the event stream sends is in docs/api.md", () => {
  const types = [...new Set([...server.matchAll(/\b(?:send\(\s*c\s*,|broadcast\()\s*\{\s*type\s*:\s*"(\w+)"/g)].map(m => m[1]))];
  for (const t of ["hello", "state", "chat", "ping", "presence"]) assert.ok(types.includes(t), "found " + t);
  assert.deepEqual(missing(types, section("## Event stream", "## Actions")), [], "message types missing from docs/api.md");
});

test("every action type of act() is in docs/api.md's action table, and the table lists no other", () => {
  // the switch's own case lines (four spaces in; a nested switch is deeper), several labels to a line included
  const types = actBody.split("\n").filter(l => /^ {4}case "/.test(l)).flatMap(l => [...l.matchAll(/\bcase "(\w+)"/g)].map(m => m[1]));
  assert.ok(types.length > 60 && types.includes("campaignReset") && types.includes("move"), "found the action types: " + types.length);
  const text = section("## Actions");
  const rows = [...text.matchAll(/^\| `(\w+)` \|/gm)].map(m => m[1]);
  assert.deepEqual(types.filter(t => !rows.includes(t)), [], "action types missing from docs/api.md");
  assert.deepEqual(rows.filter(t => !types.includes(t)), [], "docs/api.md lists action types act() does not have");
  assert.equal(new Set(rows).size, rows.length, "each action type once");
});

test("the doc names the body caps the routes enforce", () => {
  const text = section("## Routes", "## Event stream");
  for (const cap of ["1e5 bytes", "20 MB", "5 MB", "4096 bytes", "16384 bytes", "10 MB"]) assert.ok(text.includes(cap), cap);
});
