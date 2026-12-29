"use strict";
// A whole server playing from the database (EXPERIMENTAL_DATABASE=1), on the installation of storage-fixture-kit.js after
// tools/import_saved_games.js took it over. taken(t) gives it, with what can go wrong at a commit (commit-faults.js) at hand.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { build, normalise, HIDDEN } = require("./../storage-fixture-kit.js");
const { server, fetchTimed } = require("../server-test-kit.js");
const { stocked } = require("./storage-kit.js");

const TIME = { timeout: 170000 }, APP = path.join(__dirname, "../.."), TOOL = path.join(APP, "../tools/import_saved_games.js");
const tool = (...args) => execFileSync(process.execPath, [TOOL, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, DATA_DIR: "" } });
const PLAIN = { AUTH_MODE: "", DM_PASSPHRASE: "", ONE_CODE: "", CONTENT_PACKS_DIR: "" };

// The fixture's own helpers, on a server of its own on another data folder. f.all has every message that any screen was sent
async function on(t, f, data, env = {}) {
  await f.s.stop();
  const s = server(t, { root: f.root, data, content: f.content, env: { ...PLAIN, ...env } });
  await s.start(); if (env.EXPERIMENTAL_DATABASE) await stocked(data);
  Object.defineProperty(f.s, "base", { configurable: true, get: () => s.base, set() {} });
  Object.assign(f.s, { connect: s.connect, stop: s.stop, start: s.start }); f.server = s;
}
async function views(f, how) {
  const c = await f.screens(how), out = Object.fromEntries(Object.entries(c).map(([k, x]) => { const v = normalise(x.hello); delete v.game.epoch; delete v.game.at; return [k, v]; }));
  await f.close(...Object.values(c));
  return out;
}
async function taken(t) {
  const f = await build(t);
  f.before = await f.capture();
  await f.s.stop();
  const data = path.join(f.root, "from-database"), fault = path.join(f.root, "fault");
  tool("--source", f.data, "--target", data, "--activate");
  const faults = { NODE_OPTIONS: "--require " + JSON.stringify(path.join(__dirname, "commit-faults.js")), FAULT_FILE: fault };
  f.files = f.data; f.data = data;
  await on(t, f, data, { EXPERIMENTAL_DATABASE: "1", ...faults });
  f.next = what => fs.writeFileSync(fault, what); f.well = () => fs.rmSync(fault, { force: true });
  f.restart = async () => { await f.s.stop(); await f.s.start(); };
  f.health = async () => (await fetchTimed(f.s.base + "/api/health")).json();
  f.send = async (screen, a, headers = {}) => { const r = await fetchTimed(f.s.base + "/api/action", { method: "POST", headers: { "x-connection": screen.id, "Content-Type": "application/json", ...headers }, body: JSON.stringify(a) }), text = await r.text(); return { status: r.status, code: (() => { try { return JSON.parse(text).error.code; } catch { return ""; } })(), text, headers: r.headers }; };
  f.game = screen => f.get("/api/v1/game/state", { "x-connection": screen.id });
  return f;
}
const said = (screen, text) => screen.messages.filter(m => m.type !== "hello" && m.type !== "state" && JSON.stringify(m).includes(text)).length;
const lines = (game, text) => game.chat.filter(c => c.text === text).length;
function nothingHidden(f, { one, two }) {
  for (const [who, screen, words] of [["Player One", one, HIDDEN.forBoth], ["Player Two", two, [...HIDDEN.forBoth, ...HIDDEN.forTwo]]])
    for (const word of words) assert.ok(!JSON.stringify(screen.messages).includes(word), who + " was told: " + word);
}

module.exports = { TIME, APP, PLAIN, tool, on, views, taken, said, lines, nothingHidden };
