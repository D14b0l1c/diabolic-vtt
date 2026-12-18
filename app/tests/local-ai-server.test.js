// Run from repository root: node --test app/tests/local-ai-server.test.js
// The DM-only local AI routes (/api/local-ai/*) against a real tabletop server and a fake Ollama HTTP server.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const LocalAi = require("../engine/local-ai.js");

const app = path.resolve(__dirname, "..");
const dm = { "X-Role": "dm", "X-Name": "Test DM" };
const timed = (url, o = {}) => fetch(url, { ...o, signal: AbortSignal.timeout(15000) });

// A fake Ollama. mode: "ok" | "hang" (never answers) | "missing" (generate/pull: model not found)
async function fakeOllama(t) {
  const f = { mode: "ok", requests: [], pullGate: null };
  const hung = new Set();
  const srv = http.createServer((req, res) => {
    let b = "";
    req.on("data", d => { b += d; });
    req.on("end", () => {
      f.requests.push({ method: req.method, url: req.url, body: b });
      if (f.mode === "hang") { hung.add(res); return; }
      const json = (status, v) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(v)); };
      if (req.url === "/api/version") return json(200, { version: "0.9.1" });
      if (req.url === "/api/tags") return json(200, { models: [{ name: "qwen3:8b", size: 5200000000, modified_at: "2026-12-01T10:00:00Z", digest: "x" }] });
      if (req.url === "/api/generate") {
        const q = JSON.parse(b);
        if (f.mode === "missing") return json(404, { error: `model '${q.model}' not found` });
        return json(200, { model: q.model, response: "Echo: " + q.prompt, done: true });
      }
      if (req.url === "/api/pull") {
        if (f.mode === "missing") { res.writeHead(200, { "Content-Type": "application/x-ndjson" }); return res.end(JSON.stringify({ error: "pull model manifest: file does not exist" }) + "\n"); }
        res.writeHead(200, { "Content-Type": "application/x-ndjson" });
        res.write(JSON.stringify({ status: "pulling manifest" }) + "\n");
        res.write(JSON.stringify({ status: "pulling abc", total: 1000, completed: 250 }) + "\n");
        const finish = () => { res.write(JSON.stringify({ status: "verifying sha256 digest" }) + "\n"); res.end(JSON.stringify({ status: "success" }) + "\n"); };
        if (f.pullGate) f.pullGate.push(finish); else finish();
        return;
      }
      json(404, { error: "not found" });
    });
  });
  srv.listen(0, "127.0.0.1");
  await once(srv, "listening");
  f.url = "http://127.0.0.1:" + srv.address().port;
  t.after(() => { for (const r of hung) r.destroy(); srv.closeAllConnections(); srv.close(); });
  return f;
}

async function vtt(t, env = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-local-ai-"));
  const data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(content, { recursive: true });
  const base = { OLLAMA_URL: "", OLLAMA_STATUS_TIMEOUT_MS: "", OLLAMA_GENERATE_TIMEOUT_MS: "", OLLAMA_PULL_IDLE_TIMEOUT_MS: "" };
  const child = spawn(process.execPath, [path.join(app, "server.js")], {
    env: { ...process.env, ...base, PORT: "0", DATA_DIR: data, CONTENT_DIR: content, BOOKS_DIR: path.join(root, "books"), ...env },
    stdio: ["ignore", "pipe", "pipe"]
  });
  const streams = [];
  t.after(async () => {
    for (const s of streams) s.destroy();
    if (child.exitCode === null && child.signalCode === null) { const done = once(child, "exit"); child.kill(); await done; }
    fs.rmSync(root, { recursive: true, force: true });
  });
  let output = "", origin;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Server startup timeout: " + output)), 15000);
    child.stderr.on("data", b => { output += b; });
    child.stdout.on("data", b => { output += b; const m = output.match(/ on :(\d+) \(content /); if (m) { clearTimeout(timer); origin = "http://127.0.0.1:" + m[1]; resolve(); } });
    child.once("exit", () => { clearTimeout(timer); reject(Error("Server exited: " + output)); });
  });
  const connect = (role, name) => new Promise((resolve, reject) => {
    const req = http.get(origin + `/api/events?role=${role}&name=${encodeURIComponent(name)}`, res => {
      let text = "";
      res.on("data", b => { text += b; if (text.includes('"type":"hello"')) resolve(); });
      res.on("error", reject);
    });
    req.on("error", reject); streams.push(req);
  });
  const get = (headers = dm) => timed(origin + "/api/local-ai/status", { headers });
  const post = (route, payload, headers = dm) => timed(origin + "/api/local-ai/" + route, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  return { origin, connect, get, post };
}

test("model names are validated by one pattern", () => {
  for (const ok of ["qwen3:8b", "llama3.2", "library/mistral:7b-instruct", "a", "x".repeat(100)]) assert.equal(LocalAi.validModel(ok), true, ok);
  for (const bad of ["", "x".repeat(101), "qwen3 8b", "a;rm", "a\nb", "a?b=c", null, 5, {}])assert.equal(LocalAi.validModel(bad), false, String(bad));
  assert.equal(LocalAi.baseUrl("http://ollama:11434/").url, "http://ollama:11434");
  assert.equal(LocalAi.baseUrl("").url, "");
  assert.ok(LocalAi.baseUrl("ftp://x").error);
});

test("feature off: status says so, test and pull explain, nothing is called", async t => {
  const s = await vtt(t);
  await s.connect("dm", "Test DM");
  const st = await (await s.get()).json();
  assert.equal(st.enabled, false); assert.equal(st.reachable, false); assert.equal(st.code, "off");
  assert.deepEqual(st.models, []);
  const r = await (await s.post("test", { model: "qwen3:8b", prompt: "hi" })).json();
  assert.equal(r.ok, false); assert.equal(r.code, "off");
  const p = await (await s.post("pull", { model: "qwen3:8b" })).json();
  assert.equal(p.ok, false); assert.equal(p.code, "off");
  // the game itself still answers
  assert.equal((await timed(s.origin + "/api/catalog")).status, 200);
});

test("only a connected DM may use the routes; players and no role get 403", async t => {
  const o = await fakeOllama(t);
  const s = await vtt(t, { OLLAMA_URL: o.url });
  await s.connect("dm", "Test DM");
  await s.connect("player", "Pat");
  for (const headers of [{}, { "X-Role": "player", "X-Name": "Pat" }, { "X-Role": "dm", "X-Name": "Not Connected" }]) {
    assert.equal((await s.get(headers)).status, 403);
    assert.equal((await s.post("test", { model: "qwen3:8b", prompt: "hi" }, headers)).status, 403);
    assert.equal((await s.post("pull", { model: "qwen3:8b" }, headers)).status, 403);
  }
  assert.equal(o.requests.length, 0, "a refused request never reaches Ollama");
});

test("status reports version and installed models", async t => {
  const o = await fakeOllama(t);
  const s = await vtt(t, { OLLAMA_URL: o.url + "/" });
  await s.connect("dm", "Test DM");
  const st = await (await s.get()).json();
  assert.equal(st.enabled, true); assert.equal(st.reachable, true); assert.equal(st.version, "0.9.1"); assert.equal(st.error, "");
  assert.deepEqual(st.models, [{ name: "qwen3:8b", size: 5200000000, modified: "2026-12-01T10:00:00Z" }]);
});

test("unreachable Ollama is reported quickly and the game keeps answering", async t => {
  const o = await fakeOllama(t); // find a free port, then close it so nothing listens there
  const dead = http.createServer(); dead.listen(0, "127.0.0.1"); await once(dead, "listening");
  const port = dead.address().port; dead.close(); await once(dead, "close");
  const s = await vtt(t, { OLLAMA_URL: "http://127.0.0.1:" + port });
  await s.connect("dm", "Test DM");
  const st = await (await s.get()).json();
  assert.equal(st.enabled, true); assert.equal(st.reachable, false); assert.equal(st.code, "unreachable");
  const r = await (await s.post("test", { model: "qwen3:8b", prompt: "hi" })).json();
  assert.equal(r.ok, false); assert.equal(r.code, "unreachable");
  assert.equal((await timed(s.origin + "/api/catalog")).status, 200);
  assert.equal(o.requests.length, 0);
});

test("a hanging Ollama times out instead of hanging; gameplay is not held up meanwhile", async t => {
  const o = await fakeOllama(t); o.mode = "hang";
  const s = await vtt(t, { OLLAMA_URL: o.url, OLLAMA_STATUS_TIMEOUT_MS: "300", OLLAMA_GENERATE_TIMEOUT_MS: "1500", OLLAMA_PULL_IDLE_TIMEOUT_MS: "300" });
  await s.connect("dm", "Test DM");
  let settled = false;
  const pending = s.post("test", { model: "qwen3:8b", prompt: "hi" }).finally(() => { settled = true; });
  while (!o.requests.some(q => q.url === "/api/generate")) await new Promise(r => setTimeout(r, 20));
  assert.equal((await timed(s.origin + "/api/catalog")).status, 200);
  assert.equal(settled, false, "the game answered while the model was still busy");
  const r = await (await pending).json();
  assert.equal(r.ok, false); assert.equal(r.code, "timeout");
  const start = Date.now();
  const st = await (await s.get()).json();
  assert.equal(st.reachable, false); assert.equal(st.code, "timeout");
  assert.ok(Date.now() - start < 3000);
  const p = await s.post("pull", { model: "qwen3:8b" });
  assert.equal(p.status, 202);
  let pull;
  for (let i = 0; i < 50; i++) { pull = (await (await s.get()).json()).pull; if (pull.state !== "running") break; await new Promise(r => setTimeout(r, 100)); }
  assert.equal(pull.state, "failed"); assert.equal(pull.code, "timeout");
});

test("test prompt returns the model's text and timing; the request carries only the prompt", async t => {
  const o = await fakeOllama(t);
  const s = await vtt(t, { OLLAMA_URL: o.url });
  await s.connect("dm", "Test DM");
  const res = await s.post("test", { model: "qwen3:8b", prompt: "Say hello" });
  assert.equal(res.status, 200);
  const r = await res.json();
  assert.equal(r.ok, true); assert.equal(r.text, "Echo: Say hello"); assert.equal(typeof r.ms, "number");
  const sent = o.requests.find(q => q.url === "/api/generate");
  assert.deepEqual(JSON.parse(sent.body), { model: "qwen3:8b", prompt: "Say hello", stream: false });
  o.mode = "missing";
  const m = await (await s.post("test", { model: "nope:1b", prompt: "hi" })).json();
  assert.equal(m.ok, false); assert.equal(m.code, "model-missing");
});

test("invalid model names and prompts are refused before Ollama is called", async t => {
  const o = await fakeOllama(t);
  const s = await vtt(t, { OLLAMA_URL: o.url });
  await s.connect("dm", "Test DM");
  for (const model of ["", "bad name", "a;b", "x".repeat(101), 7]) {
    const r = await s.post("test", { model, prompt: "hi" });
    assert.equal(r.status, 400); assert.equal((await r.json()).error.code, "BAD_MODEL");
    const p = await s.post("pull", { model });
    assert.equal(p.status, 400); assert.equal((await p.json()).error.code, "BAD_MODEL");
  }
  for (const prompt of ["", "   ", "x".repeat(2001), null]) {
    const r = await s.post("test", { model: "qwen3:8b", prompt });
    assert.equal(r.status, 400); assert.equal((await r.json()).error.code, "BAD_PROMPT");
  }
  assert.equal((await s.post("test", { model: "qwen3:8b", prompt: "x".repeat(2000) })).status, 200);
  const bad = await timed(s.origin + "/api/local-ai/test", { method: "POST", headers: { ...dm, "Content-Type": "application/json" }, body: "{not json" });
  assert.equal(bad.status, 400);
  assert.equal(o.requests.filter(q => q.url === "/api/pull").length, 0);
  assert.equal(o.requests.filter(q => q.url === "/api/generate").length, 1);
});

test("pull starts a download, reports progress through status, and refuses a second one meanwhile", async t => {
  const o = await fakeOllama(t); o.pullGate = [];
  const s = await vtt(t, { OLLAMA_URL: o.url });
  await s.connect("dm", "Test DM");
  const started = await s.post("pull", { model: "qwen3:8b" });
  assert.equal(started.status, 202);
  const b = await started.json();
  assert.equal(b.ok, true); assert.equal(b.pull.model, "qwen3:8b"); assert.equal(b.pull.state, "running");
  let pull;
  for (let i = 0; i < 50; i++) { pull = (await (await s.get()).json()).pull; if (pull.total) break; await new Promise(r => setTimeout(r, 50)); }
  assert.equal(pull.state, "running"); assert.equal(pull.total, 1000); assert.equal(pull.completed, 250);
  const second = await s.post("pull", { model: "llama3.2" });
  assert.equal(second.status, 409); assert.equal((await second.json()).error.code, "BUSY");
  o.pullGate.splice(0).forEach(f => f());
  for (let i = 0; i < 50; i++) { pull = (await (await s.get()).json()).pull; if (pull.state !== "running") break; await new Promise(r => setTimeout(r, 50)); }
  assert.equal(pull.state, "done"); assert.equal(pull.status, "success");
  assert.deepEqual(JSON.parse(o.requests.find(q => q.url === "/api/pull").body), { model: "qwen3:8b", stream: true });
  // a model that does not exist in the library
  o.pullGate = null; o.mode = "missing";
  assert.equal((await s.post("pull", { model: "nope:1b" })).status, 202);
  for (let i = 0; i < 50; i++) { pull = (await (await s.get()).json()).pull; if (pull.state !== "running") break; await new Promise(r => setTimeout(r, 50)); }
  assert.equal(pull.state, "failed"); assert.equal(pull.code, "model-missing");
});

test("compose pins the optional ollama service to a release and digest, off by default, no host port", () => {
  const compose = fs.readFileSync(path.join(app, "..", "docker-compose.yml"), "utf8");
  const m = compose.match(/\n  ollama:\n([\s\S]*?)(?=\n\S|\n  [\w-]+:\n|$)/);
  assert.ok(m, "ollama service found");
  const svc = m[1];
  const image = (svc.match(/^\s+image:\s*(\S+)\s*$/m) || [])[1];
  assert.match(image, /^ollama\/ollama:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/, "exact non-prerelease version plus digest");
  assert.doesNotMatch(image, /latest|-rc/);
  assert.match(svc, /profiles:\s*\["local-ai"\]/);
  assert.match(svc, /OLLAMA_NO_CLOUD:\s*"1"/);
  assert.match(svc, /- diabolic-ollama-models:\/root\/\.ollama/);
  assert.doesNotMatch(svc, /^\s+ports:/m);
  const docs = fs.readFileSync(path.join(app, "..", "docs", "local-ai-walkthrough.md"), "utf8");
  assert.ok(docs.includes(image), "walkthrough names the same pinned image");
  assert.match(compose, /OLLAMA_URL:\s*\$\{OLLAMA_URL:-\}/, "local AI stays off unless OLLAMA_URL is set");
});

// Protected mode (AUTH_MODE=protected): the local AI routes are the DM session's; nobody is 401 and a player 403 before the
// route runs, whatever headers they send.
test("protected: local AI routes need the DM's session", async t => {
  const s = await require("./auth-kit.js").game(t);
  const dmCookie = await s.dmLogin(), brin = await s.player(dmCookie, "Brin");
  for (const [p, method] of [["/api/local-ai/status", "GET"], ["/api/local-ai/test", "POST"], ["/api/local-ai/pull", "POST"]]) {
    const body = method === "POST" ? {} : undefined;
    assert.equal((await s.req(p, { method, body, headers: dm }))[0], 401, p);
    const [status, out] = await s.req(p, { method, body, cookie: brin.cookie, headers: dm });
    assert.deepEqual([status, out.error.code], [403, "DM_REQUIRED"], p);
  }
  const [status] = await s.req("/api/local-ai/status", { cookie: dmCookie });
  assert.notEqual(status, 401); assert.notEqual(status, 403);
});
