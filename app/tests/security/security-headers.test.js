// Run from repository root: node --test --test-concurrency=1 app/tests/security/*.test.js
// Security headers: every answer, pages and API alike, carries a Content-Security-Policy that runs only the app's own scripts
// and styles, may not be framed by another site, is never sniffed into another type and sends no address to another site as
// a referrer. The client is checked to work under that policy: no inline script or event handler in the pages, no style
// attribute built by the client, every inline style block allowed by its hash, and every script and style sheet served with
// its real type (nosniff would block it otherwise).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { assuranceServer, mapUrl, PNG } = require("../performance/assurance-kit.js");

const CLIENT = path.join(__dirname, "..", "..", "client");
const PAGES = ["index.html", "characters.html", "maps.html", "api-docs.html", "send-homebrew.html", "homebrew.html"];
const ADDRESS = { "index.html": "/", "characters.html": "/characters.html", "maps.html": "/maps.html", "api-docs.html": "/api/docs" };
const directives = csp => Object.fromEntries(csp.split(";").map(d => d.trim().split(/\s+/)).filter(d => d[0]).map(([k, ...v]) => [k, v]));

function assertHeaders(headers, what) {
  const get = k => typeof headers.get === "function" ? headers.get(k) : headers[k.toLowerCase()];
  const csp = get("content-security-policy");
  assert.ok(csp, what + ": a Content-Security-Policy");
  const d = directives(csp);
  assert.deepEqual(d["default-src"], ["'self'"], what);
  assert.deepEqual(d["script-src"], ["'self'"], what + ": scripts are the app's own files only");
  assert.equal(d["style-src"][0], "'self'", what);
  for (const v of d["style-src"].slice(1)) assert.match(v, /^'sha256-[A-Za-z0-9+/]+=*'$/, what + ": an inline style only by its hash");
  for (const [k, v] of Object.entries(d)) for (const bad of ["'unsafe-inline'", "'unsafe-eval'", "*", "http:", "https:"]) assert.ok(!v.includes(bad), what + ": " + k + " allows " + bad);
  assert.deepEqual(d["img-src"], ["'self'", "data:", "blob:"], what);
  assert.deepEqual(d["connect-src"], ["'self'"], what);
  assert.deepEqual(d["object-src"], ["'none'"], what);
  assert.deepEqual(d["base-uri"], ["'none'"], what);
  assert.deepEqual(d["frame-ancestors"], ["'none'"], what + ": no other site may frame it");
  assert.equal(get("x-frame-options"), "DENY", what);
  assert.equal(get("x-content-type-options"), "nosniff", what);
  assert.equal(get("referrer-policy"), "same-origin", what);
  return d;
}

test("security headers: every kind of answer carries them, pages, API, files, errors and the event stream", { timeout: 60000 }, async t => {
  const s = await assuranceServer(t);
  const dm = await s.screen("dm", "Test DM");
  const answers = {
    "the page": ["/"], "the API docs page": ["/api/docs"], "a script": ["/app.js"], "the style sheet": ["/style.css"], "an engine script": ["/engine/bundle.js"],
    "health": ["/api/health"], "the catalog": ["/api/catalog"], "the OpenAPI file": ["/api/openapi.json"], "a campaign picture": [mapUrl("00 Start")],
    "a lettered token": ["/letter/A-120.svg"], "a missing file": ["/no-such-file.js"], "a missing upload": ["/uploads/none.png"], "a refused address": ["/%E0%A4%A"],
    "a refused action": ["/api/action", { method: "POST", body: "{" }], "a DM-only answer refused": ["/api/v1/game/state"],
    "the game state": ["/api/v1/game/state", { headers: { "x-connection": dm.id } }],
    "a 413": ["/api/action", { method: "POST", body: "x".repeat(1e5 + 1) }],
  };
  const statuses = {};
  for (const [what, [p, options]] of Object.entries(answers)) {
    const r = await s.raw(p, options);
    statuses[what] = r.status;
    assertHeaders(r.headers, what + " (" + r.status + ")");
  }
  assert.equal(statuses["the page"], 200); assert.equal(statuses["a missing file"], 404); assert.equal(statuses["a refused address"], 400); assert.equal(statuses["a 413"], 413);
  // the event stream: its headers come before its first message
  const stream = await fetch(s.base + "/api/events?role=player&name=Header%20Check");
  assertHeaders(stream.headers, "the event stream");
  assert.match(stream.headers.get("content-type"), /text\/event-stream/);
  await stream.body.cancel();
  // a picture a screen uploaded is sent back with the same headers
  const up = await fetch(s.base + "/api/upload", { method: "POST", headers: { "Content-Type": "image/png", "X-Name": "Head" }, body: PNG });
  assert.equal(up.status, 200);
  const pic = await fetch(s.base + (await up.json()).url);
  assert.equal(pic.status, 200); assert.match(pic.headers.get("content-type"), /^image\//);
  assertHeaders(pic.headers, "an uploaded picture");
  t.diagnostic("baseline security-headers " + JSON.stringify(statuses));
});

test("security headers: the client works under the policy (no inline script, no handler attributes, no style attributes)", async () => {
  for (const name of PAGES) {
    const html = fs.readFileSync(path.join(CLIENT, name), "utf8");
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      assert.match(m[1], /\bsrc="\/?[\w./-]+"/, name + ": every script is a file of the app: " + m[0].slice(0, 80));
      assert.equal(m[2].trim(), "", name + ": no inline script");
    }
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i, name + ": no inline event handler attribute");
    assert.doesNotMatch(html, /\sstyle\s*=/i, name + ": no style attribute");
    assert.doesNotMatch(html, /javascript:/i, name + ": no javascript: address");
    assert.doesNotMatch(html, /<(link|script|img)\b[^>]*(src|href)="(https?:)?\/\//i, name + ": nothing loaded from another site");
  }
  for (const f of fs.readdirSync(CLIENT).filter(f => f.endsWith(".js"))) {
    const js = fs.readFileSync(path.join(CLIENT, f), "utf8");
    const found = re => (js.match(re) || [""])[0];
    assert.equal(found(/<[a-z][^<>]*\sstyle=(\\?["']|\$\{)/i), "", f + ": no style attribute in built HTML (set element.style or a class instead)");
    assert.equal(found(/setAttribute\(\s*["']style["']/), "", f + ": no style attribute set");
    assert.equal(found(/\bnew Function\s*\(|\beval\s*\(|set(Timeout|Interval)\(\s*["'`]/), "", f + ": no code from text");
    assert.equal(found(/<[a-z][^<>]*\son[a-z]+=\\?["']/i), "", f + ": no inline event handler attribute in built HTML");
  }
});

test("security headers: every inline style block of a page is allowed by its hash, and pages load their files with real types", { timeout: 60000 }, async t => {
  const s = await assuranceServer(t);
  for (const name of PAGES) {
    const r = await s.raw(ADDRESS[name]);
    assert.equal(r.status, 200, name);
    const d = assertHeaders(r.headers, name);
    for (const m of r.body.matchAll(/<style>([\s\S]*?)<\/style>/g)) {
      const hash = "'sha256-" + crypto.createHash("sha256").update(m[1], "utf8").digest("base64") + "'";
      assert.ok(d["style-src"].includes(hash), name + ": its inline style block is allowed by hash " + hash);
    }
    // what the page loads is served from here, with the type the browser needs under nosniff
    const scripts = [...r.body.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]), sheets = [...r.body.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map(m => m[1]);
    for (const src of scripts) {
      const f = await s.raw(src.startsWith("/") ? src : "/" + src);
      assert.equal(f.status, 200, src); assert.match(f.headers["content-type"], /^text\/javascript/, src);
    }
    for (const href of sheets) {
      const f = await s.raw(href.startsWith("/") ? href : "/" + href);
      assert.equal(f.status, 200, href); assert.match(f.headers["content-type"], /^text\/css/, href);
    }
    t.diagnostic(name + " loads " + scripts.length + " scripts and " + sheets.length + " style sheets");
  }
});
