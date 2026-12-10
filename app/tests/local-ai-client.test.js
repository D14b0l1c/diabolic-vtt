// Run from repository root: node --test app/tests/local-ai-client.test.js
// The DM's Local AI walkthrough (client/local-ai.js): the controller against a stand-in server, then the page block in a stand-in page.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const UI = require("../client/local-ai.js");

const app = path.join(__dirname, ".."), read = f => fs.readFileSync(path.join(app, f), "utf8").replace(/\r/g, "");
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };
const OK = { enabled: true, reachable: true, version: "0.9.1", models: [{ name: "qwen3:8b", size: 5.2e9, modified: "2026-12-01T10:00:00Z" }], error: "", code: "", pull: null };

// A stand-in server: answers are set per route; every request is written down.
function harness({ dm = true } = {}) {
  const h = { dm, requests: [], timers: [], renders: 0, answers: { status: OK, pull: { ok: true, started: true }, test: { ok: true, text: "Creak.", ms: 1234 } }, codes: {} };
  h.c = UI.controller({
    isDM: () => h.dm, headers: () => ({ "X-Role": h.dm ? "dm" : "player", "X-Name": "Test DM" }), render: () => { h.renders++; }, soon: (fn, ms) => h.timers.push({ fn, ms }),
    fetch: async (url, o = {}) => {
      h.requests.push({ url, method: o.method || "GET", headers: o.headers, body: o.body ? JSON.parse(o.body) : undefined });
      const key = url.split("/").pop(), v = h.answers[key];
      if (v instanceof Error) throw v;
      return { status: h.codes[key] || 200, json: async () => JSON.parse(JSON.stringify(v)) };
    }
  });
  return h;
}

test("help, sizes and model names", () => {
  for (const code of ["off", "config", "unreachable", "timeout", "model-missing", "busy", "bad-model", "bad-prompt", "forbidden", "ollama-error"]) assert.ok(UI.help(code).length > 20, code);
  assert.match(UI.help("off"), /OLLAMA_URL=http:\/\/ollama:11434/);
  assert.match(UI.help("model-missing"), /step 3/);
  assert.match(UI.help("anything else"), /went wrong/);
  assert.equal(UI.size(5.2e9), "5.2 GB"); assert.equal(UI.size(274e6), "274 MB"); assert.equal(UI.size(0), "");
  assert.equal(UI.validModel("qwen3:8b"), true); assert.equal(UI.validModel("bad name"), false); assert.equal(UI.validModel("x".repeat(101)), false);
  assert.match(UI.COMPOSE_COMMAND, /--profile local-ai/);
  assert.equal(UI.DEFAULT_MODEL, "qwen3:8b");
});

test("a connected Ollama ticks steps 1, 2 and 4, and step 3 for an installed model", async () => {
  const h = harness();
  assert.deepEqual(h.c.steps("qwen3:8b").map(s => s.done), [false, false, false, false, false]);
  await h.c.check();
  assert.deepEqual(h.requests.map(r => [r.method, r.url, r.headers["X-Role"]]), [["GET", "/api/local-ai/status", "dm"]]);
  const steps = h.c.steps("qwen3:8b");
  assert.deepEqual(steps.map(s => s.done), [true, true, true, true, false]);
  assert.ok(steps.every(s => !s.failure));
  assert.equal(h.c.steps("llama3.2").find(s => s.n === 3).done, false);
});

test("not configured, unreachable and timeout each fail the right step with plain help", async () => {
  const h = harness();
  h.answers.status = { enabled: false, reachable: false, version: "", models: [], error: "Local AI is not configured.", code: "off", pull: null };
  await h.c.check();
  let s = h.c.steps(UI.DEFAULT_MODEL);
  assert.equal(s[0].failure.code, "off"); assert.equal(s[1].failure, null); assert.equal(s[0].done, false);
  for (const code of ["unreachable", "timeout"]) {
    h.answers.status = { enabled: true, reachable: false, version: "", models: [], error: "x", code, pull: null };
    await h.c.check();
    s = h.c.steps(UI.DEFAULT_MODEL);
    assert.equal(s[0].failure, null); assert.equal(s[1].failure.code, code); assert.equal(s[3].done, false);
  }
  h.answers.status = new Error("offline");
  await h.c.check();
  assert.equal(h.c.steps("")[1].failure.code, "server");
});

test("pull checks the name, starts the download and watches progress until it ends", async () => {
  const h = harness();
  h.answers.status = { ...OK, models: [] };
  await h.c.pull("bad name");
  assert.equal(h.requests.length, 0);
  assert.equal(h.c.steps("bad name")[2].failure.code, "bad-model");
  h.answers.status = { ...OK, models: [], pull: { model: "llama3.2", state: "running", status: "pulling abc", completed: 250, total: 1000 } };
  await h.c.pull(" llama3.2 ");
  assert.deepEqual(h.requests.map(r => [r.method, r.url]), [["POST", "/api/local-ai/pull"], ["GET", "/api/local-ai/status"]]);
  assert.deepEqual(h.requests[0].body, { model: "llama3.2" });
  assert.equal(h.requests[0].headers["Content-Type"], "application/json");
  assert.equal(h.c.progress(), "Downloading llama3.2: pulling abc (25%)");
  assert.equal(h.timers.length, 1); assert.equal(h.timers[0].ms, UI.POLL_MS);
  h.answers.status = { ...OK, models: [{ name: "llama3.2", size: 2e9 }], pull: { model: "llama3.2", state: "done", status: "success", completed: 1000, total: 1000 } };
  h.timers.shift().fn(); await settle();
  assert.equal(h.timers.length, 0, "no more polling once the download ended");
  assert.equal(h.c.steps("llama3.2")[2].done, true);
  assert.equal(h.c.progress(), "llama3.2 is downloaded.");
  // a failed download shows on step 3
  h.answers.status = { ...OK, pull: { model: "nope", state: "failed", code: "model-missing", error: "file does not exist" } };
  await h.c.check();
  assert.equal(h.c.steps("nope")[2].failure.code, "model-missing");
  // the server refusing a second download
  h.answers.pull = { ok: false, code: "busy", error: "A download is already running" };
  h.answers.status = OK;
  await h.c.pull("qwen3:8b");
  assert.equal(h.c.steps("qwen3:8b")[2].failure.code, "busy");
});

test("test prompt shows the text and time; a missing model points to step 3", async () => {
  const h = harness();
  await h.c.test("qwen3:8b", "");
  await h.c.test("qwen3:8b", "x".repeat(2001));
  assert.equal(h.requests.length, 0);
  assert.equal(h.c.steps("")[4].failure.code, "bad-prompt");
  await h.c.test("qwen3:8b", "Say hello");
  assert.deepEqual(h.requests.at(-1).body, { model: "qwen3:8b", prompt: "Say hello" });
  assert.deepEqual(h.c.result, { ok: true, text: "Creak.", ms: 1234 });
  assert.equal(h.c.steps("qwen3:8b")[4].done, true);
  h.answers.test = { ok: false, code: "model-missing", error: "model 'x' not found" };
  await h.c.test("x", "hi");
  const s = h.c.steps("x")[4];
  assert.equal(s.done, false); assert.equal(s.failure.code, "model-missing");
  assert.match(UI.help(s.failure.code), /step 3/);
});

test("a player's screen asks nothing; a 403 shows as forbidden", async () => {
  const h = harness({ dm: false });
  await h.c.check(); await h.c.pull("qwen3:8b"); await h.c.test("qwen3:8b", "hi");
  assert.equal(h.requests.length, 0);
  const d = harness();
  d.codes.status = 403; d.answers.status = { ok: false, code: "forbidden", error: "DM connection required" };
  await d.c.check();
  assert.equal(d.c.steps("")[1].failure.code, "forbidden");
});

test("index.html adds one small DM-only block, no new tab, and loads the module after app.js", () => {
  const html = read("client/index.html");
  assert.match(html, /<details id="localAi" class="dm-only"><summary>Local AI \(optional\)<\/summary><div id="localAiBody"><\/div><\/details>/);
  assert.equal(/data-tab="local/.test(html), false);
  const at = s => { const i = html.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at('<script src="app.js">') < at('<script src="local-ai.js">'));
  const party = html.slice(at('<div class="tab" data-tab="party">'), at('<div class="tab dm-only" data-tab="map">'));
  assert.ok(party.includes('id="localAi"'), "the block sits in the DM's area of the party tab");
});

// ---------- the page block, in a stand-in page ----------
class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.listeners = {}; this.style = {}; this.attrs = {}; this.hidden = false; this.disabled = false; this._text = ""; this.className = ""; this.value = ""; this.open = false; }
  append(...kids) { for (const k of kids) this.children.push(typeof k === "string" ? { text: k } : k); }
  set textContent(v) { this._text = String(v); this.children = []; } get textContent() { return this._text + this.children.map(c => c.text !== undefined ? c.text : c.textContent).join(""); }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  fire(type) { for (const fn of this.listeners[type] || []) fn(); }
  all() { return [this, ...this.children.filter(c => c instanceof El).flatMap(c => c.all())]; }
}
function page({ role = "dm" } = {}) {
  const box = new El("details"), body = new El("div"), requests = [];
  const ctx = vm.createContext({
    console, setTimeout: () => 0, navigator: {}, globalThis: null,
    document: { getElementById: id => ({ localAi: box, localAiBody: body })[id] || null, createElement: tag => new El(tag) },
    me: { role, name: "Test DM" }, connection: "test-connection", isDM: () => role === "dm",
    fetch: async (url, o = {}) => { requests.push({ url, o }); return { status: 200, json: async () => OK }; },
  });
  ctx.globalThis = ctx;
  vm.runInContext(read("client/local-ai.js"), ctx);
  return { box, body, requests, ctx };
}

test("the page builds the steps only when the DM opens the block, then checks the connection", async () => {
  const p = page();
  assert.equal(p.body.children.length, 0);
  assert.equal(p.requests.length, 0, "nothing is asked before the block is opened");
  p.box.open = true; p.box.fire("toggle"); await settle();
  assert.deepEqual(p.requests.map(r => r.url), ["/api/local-ai/status"]);
  assert.equal(p.requests[0].o.headers["X-Role"], "dm");
  const text = p.body.textContent;
  for (const s of ["1. Start the Ollama service", "2. Check the connection", "3. Download a model", "4. Installed models", "5. Test a prompt", UI.COMPOSE_COMMAND, UI.ENV_LINE, "Connected to Ollama 0.9.1.", "qwen3:8b (5.2 GB)"]) assert.ok(text.includes(s), s);
  const marks = p.body.all().filter(e => e.className.startsWith("af-mark")).map(e => e.textContent);
  assert.deepEqual(marks, ["✔", "✔", "✔", "✔", "○"]);
  assert.ok(p.body.all().some(e => e.tagName === "INPUT" && e.value === UI.DEFAULT_MODEL));
});

test("a player's page never builds the block or asks the server", async () => {
  const p = page({ role: "player" });
  p.box.open = true; p.box.fire("toggle"); await settle();
  assert.equal(p.requests.length, 0); assert.equal(p.body.children.length, 0);
});
