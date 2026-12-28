"use strict";
// Stands in for docker in installer-launcher.test.js: it answers what distribution/dvtt and dvtt.ps1 ask, runs the installer's
// container as a plain node process on the mounted folders, and writes down every call. Its state is the folder FAKE_DOCKER:
//   image, running    of the tabletop's container (no file: there is none, or it is stopped)
//   sick              the tabletop does not come up while this file exists      calls    one line for each call
//   stop-at           "<n>" or "<n> after": kill the launcher at the nth call, before or after it is carried out
//   wait              hold every container run until this file is gone
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const state = process.env.FAKE_DOCKER, at = f => path.join(state, f), has = f => fs.existsSync(at(f)), read = f => (has(f) ? fs.readFileSync(at(f), "utf8").trim() : "");
const args = process.argv.slice(2), done = (code = 0, text = "") => { if (text) process.stdout.write(text + "\n"); if (stop === "after") die(); process.exit(code); };
const die = () => { process.kill(-Number(read("group")), "SIGKILL"); for (;;); };
fs.appendFileSync(at("calls"), args.join(" ") + "\n");
const [n, when = "before"] = read("stop-at").split(" "), stop = n && Number(n) === fs.readFileSync(at("calls"), "utf8").trim().split("\n").length ? when : "";
if (stop === "before") die();
const node = (cli, env = {}) => { const r = spawnSync(process.execPath, [path.join(__dirname, "..", ...cli[0].split("/")), ...cli.slice(1)], { env: { ...process.env, ...env }, encoding: "utf8" }); process.stdout.write(r.stdout); process.stderr.write(r.stderr); done(r.status); };
const refuse = why => { process.stderr.write("fake docker: " + why + "\n"); process.exit(125); };

if (args[0] === "info") done(0, "[name=seccomp]");
if (args[0] === "pull") done(has("offline") ? 1 : 0);
if (args[0] === "image") done(has("offline") ? 1 : 0, has("offline") ? "" : "sha256:" + "1".repeat(64));
if (args[0] === "inspect") done(0, read("image"));
if (args[0] === "run") {
  while (has("wait")) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  const mounts = {}, flags = [], rest = args.slice(1); let user = "";
  while (rest[0].startsWith("--")) { const f = rest.shift(); flags.push(f); if (["--rm", "--read-only"].includes(f)) continue; const v = rest.shift(); if (f === "--user") user = v; else if (f === "--mount") { const m = Object.fromEntries(v.split(",").map(x => x.split("="))); if (!fs.existsSync(m.source)) refuse("no such folder: " + m.source); mounts[m.target] = m; } else flags.push(v); }
  // what the installer's container must be, and all it may see
  if (Object.keys(mounts).sort().join() !== (mounts["/release"] ? "/install,/release" : "/install")) refuse("mounts " + Object.keys(mounts));
  if (mounts["/release"] && !("readonly" in mounts["/release"])) refuse("the release files can be written");
  if (flags.join(" ") !== "--rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges " + (user ? "--user " : "") + "--mount " + (mounts["/release"] ? "--mount " : "") + "--entrypoint node") refuse("flags " + flags.join(" "));
  rest.shift(); // the image
  node(rest.map(a => (mounts[a] ? mounts[a].source : a)));
}
if (args[0] !== "compose") refuse("unknown: " + args.join(" "));
const c = args.slice(1), env = c[0] === "--env-file" ? c.splice(0, 2)[1] : ".env";
if (c[0] === "version") done(0, "fake");
if (c[0] === "config") { const image = (fs.readFileSync(env, "utf8").match(/^DVTT_IMAGE=(.*)$/m) || [])[1]; if (!image) { process.stderr.write("Set DVTT_IMAGE\n"); done(1); } done(0, image); }
if (c[0] === "ps") done(0, c.includes("-a") ? (has("image") ? "container" : "") : has("running") ? "container" : "");
if (c[0] === "stop") { fs.rmSync(at("running"), { force: true }); done(); }
if (c[0] === "up") { fs.writeFileSync(at("image"), fs.readFileSync(env, "utf8").match(/^DVTT_IMAGE=(.*)$/m)[1]); fs.writeFileSync(at("running"), "1"); done(); }
if (c[0] === "exec") { if (!has("running")) done(1); if (has("sick")) { process.stderr.write("The tabletop is not healthy.\n"); done(3); } node(c.slice(4), { CONTENT_PACKS_DIR: path.resolve("packs") }); }
refuse("unknown: " + args.join(" "));
