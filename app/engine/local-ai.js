"use strict";
// Optional local AI: a DM-only link to an Ollama service on the same network (docker compose profile local-ai).
// Off unless OLLAMA_URL is set. Every call has a timeout and runs asynchronously, so an absent, slow or failing
// Ollama never holds up the game. This increment sends only what the DM types into the test box: no game state,
// no hidden content and no secrets go to the model, and nothing here is broadcast to players.
// Ollama API used: GET /api/version, GET /api/tags, POST /api/generate (stream:false), POST /api/pull (streamed).

const MODEL = /^[a-zA-Z0-9._:/-]{1,100}$/;
const PROMPT_LIMIT = 2000;
const ANSWER_BYTES = 1e6;   // the most of an Ollama answer that is read
const TEXT_LIMIT = 20000;   // the most generated text handed back to the page

const validModel = m => typeof m === "string" && MODEL.test(m);
const positive = (v, fallback) => Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : fallback;

// OLLAMA_URL: "" or unset is off; anything else must be an http(s) address
function baseUrl(raw) {
  const text = String(raw || "").trim();
  if (!text) return { url: "", error: "" };
  try {
    const u = new URL(text);
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("protocol");
    return { url: u.origin + u.pathname.replace(/\/+$/, ""), error: "" };
  } catch { return { url: "", error: "OLLAMA_URL is not a valid http address." }; }
}

class AiError extends Error { constructor(code, message) { super(message); this.code = code; } }

function create(options = {}) {
  const env = options.env || {};
  const { url, error: configError } = baseUrl(env.OLLAMA_URL);
  const statusMs = positive(env.OLLAMA_STATUS_TIMEOUT_MS, 3000);
  const generateMs = positive(env.OLLAMA_GENERATE_TIMEOUT_MS, 120000);
  const pullIdleMs = positive(env.OLLAMA_PULL_IDLE_TIMEOUT_MS, 120000);
  const doFetch = options.fetch || globalThis.fetch;
  let pull = null;      // the newest download: {model, state: running|done|failed, status, completed, total, error, code}
  let testing = false;  // one test prompt at a time, so a slow model is not queued up behind itself

  const enabled = () => !!url;
  function off() {
    return configError ? new AiError("config", configError)
      : new AiError("off", "Local AI is not configured. Set OLLAMA_URL for the tabletop service.");
  }
  function failure(e, ms) {
    if (e instanceof AiError) return e;
    const name = e && (e.name || "");
    if (name === "TimeoutError" || name === "AbortError") return new AiError("timeout", `Ollama did not answer within ${Math.round(ms / 1000)} seconds.`);
    return new AiError("unreachable", "Ollama could not be reached at " + url + ".");
  }
  // reads at most ANSWER_BYTES of an answer
  async function text(res) {
    if (!res.body || !res.body.getReader) return String(await res.text()).slice(0, ANSWER_BYTES);
    const reader = res.body.getReader(), parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > ANSWER_BYTES) { try { await reader.cancel(); } catch {} throw new AiError("too-large", "Ollama's answer was too large."); }
      parts.push(Buffer.from(value));
    }
    return Buffer.concat(parts).toString("utf8");
  }
  async function call(path, init, ms) {
    try {
      const res = await doFetch(url + path, { ...init, signal: AbortSignal.timeout(ms) });
      const body = await text(res);
      let json = null;
      try { json = JSON.parse(body); } catch {}
      if (!res.ok) {
        const message = json && typeof json.error === "string" ? json.error : "Ollama answered " + res.status + ".";
        throw new AiError(res.status === 404 && /not found/i.test(message) ? "model-missing" : "ollama-error", message);
      }
      if (!json || typeof json !== "object") throw new AiError("ollama-error", "Ollama's answer could not be read.");
      return json;
    } catch (e) { throw failure(e, ms); }
  }
  const pullView = () => pull ? { ...pull } : null;

  async function status() {
    const out = { enabled: enabled(), reachable: false, version: "", models: [], error: "", code: "", pull: pullView() };
    if (!enabled()) { const e = off(); out.error = e.message; out.code = e.code; return out; }
    try {
      const [v, tags] = await Promise.all([call("/api/version", {}, statusMs), call("/api/tags", {}, statusMs)]);
      out.reachable = true;
      out.version = typeof v.version === "string" ? v.version.slice(0, 40) : "";
      out.models = (Array.isArray(tags.models) ? tags.models : []).filter(m => m && typeof m.name === "string").slice(0, 200)
        .map(m => ({ name: m.name.slice(0, 100), size: Number(m.size) || 0, modified: typeof m.modified_at === "string" ? m.modified_at : "" }));
    } catch (e) { out.error = e.message; out.code = e.code || "unreachable"; }
    return out;
  }

  // {model, prompt} -> {ok, text, ms} or {ok:false, code, error}
  async function test(input) {
    const model = input && input.model, prompt = input && input.prompt;
    if (!validModel(model)) return { status: 400, body: { ok: false, code: "bad-model", error: "That model name is not valid." } };
    if (typeof prompt !== "string" || !prompt.trim() || prompt.length > PROMPT_LIMIT)
      return { status: 400, body: { ok: false, code: "bad-prompt", error: `Type a prompt of 1 to ${PROMPT_LIMIT} characters.` } };
    if (!enabled()) { const e = off(); return { status: 200, body: { ok: false, code: e.code, error: e.message } }; }
    if (testing) return { status: 409, body: { ok: false, code: "busy", error: "A test prompt is already running." } };
    testing = true;
    const start = Date.now();
    try {
      const r = await call("/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model, prompt, stream: false }) }, generateMs);
      const answer = typeof r.response === "string" ? r.response : "";
      return { status: 200, body: { ok: true, text: answer.slice(0, TEXT_LIMIT), ms: Date.now() - start } };
    } catch (e) {
      return { status: 200, body: { ok: false, code: e.code, error: e.message, ms: Date.now() - start } };
    } finally { testing = false; }
  }

  // Starts a download and answers at once; progress is read from status().pull.
  function startPull(input) {
    const model = input && input.model;
    if (!validModel(model)) return { status: 400, body: { ok: false, code: "bad-model", error: "That model name is not valid." } };
    if (!enabled()) { const e = off(); return { status: 200, body: { ok: false, code: e.code, error: e.message } }; }
    if (pull && pull.state === "running") return { status: 409, body: { ok: false, code: "busy", error: "A download is already running: " + pull.model + ".", pull: pullView() } };
    const mine = pull = { model, state: "running", status: "starting", completed: 0, total: 0, error: "", code: "" };
    runPull(mine).catch(e => { const f = failure(e, pullIdleMs); Object.assign(mine, { state: "failed", error: f.message, code: f.code }); });
    return { status: 202, body: { ok: true, started: true, pull: pullView() } };
  }
  async function runPull(p) {
    const abort = new AbortController();
    let timer;
    const idle = () => { clearTimeout(timer); timer = setTimeout(() => abort.abort(new DOMException("idle", "TimeoutError")), pullIdleMs); };
    idle();
    try {
      const res = await doFetch(url + "/api/pull", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: p.model, stream: true }), signal: abort.signal });
      if (!res.ok) {
        let message = "Ollama answered " + res.status + ".";
        try { const j = JSON.parse(await text(res)); if (typeof j.error === "string") message = j.error; } catch {}
        throw new AiError(/not found|manifest|pull model/i.test(message) ? "model-missing" : "ollama-error", message);
      }
      const reader = res.body.getReader(), decoder = new TextDecoder();
      let rest = "";
      const line = s => {
        if (!s.trim()) return;
        let j; try { j = JSON.parse(s); } catch { return; }
        if (typeof j.error === "string") throw new AiError(/not found|manifest|file does not exist/i.test(j.error) ? "model-missing" : "ollama-error", j.error.slice(0, 300));
        if (typeof j.status === "string") p.status = j.status.slice(0, 120);
        if (Number(j.total) > 0) { p.total = Number(j.total); p.completed = Number(j.completed) || 0; }
        if (j.status === "success") p.state = "done";
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        idle();
        rest += decoder.decode(value, { stream: true });
        if (rest.length > ANSWER_BYTES) throw new AiError("too-large", "Ollama's answer was too large.");
        const lines = rest.split("\n"); rest = lines.pop();
        for (const s of lines) line(s);
      }
      line(rest);
      if (p.state !== "done") throw new AiError("ollama-error", "The download ended before it finished.");
    } finally { clearTimeout(timer); }
  }

  return { enabled, status, test, startPull, url: () => url };
}

module.exports = { create, validModel, baseUrl, MODEL, PROMPT_LIMIT };
