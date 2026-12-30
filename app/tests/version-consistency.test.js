// Run from repository root: node --test app/tests/version-consistency.test.js
// One version: app/package.json. GET /api/version reports it, the Compose file's image tag, build argument and label repeat it,
// the Dockerfile copies package.json, refuses a build told another version and labels the image with the version and commit,
// and tools/release-version.py check agrees. A build may mark itself (APP_VERSION with +metadata, APP_BUILD); a contradicting
// APP_VERSION never changes the reported version. docs/versioning.md is the policy.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { apiFixture } = require("./api-test-kit.js");
const { resolveVersion, SEMVER } = require("../version.js");

const root = path.join(__dirname, "..", ".."), app = path.join(root, "app");
const read = rel => fs.readFileSync(path.join(root, rel), "utf8").replace(/\r/g, "");
const VERSION = JSON.parse(read("app/package.json")).version;
const compose = read("docker-compose.yml"), docker = read("app/Dockerfile");

test("package.json holds a SemVer version without build metadata", () => {
  assert.match(VERSION, SEMVER);
  assert.ok(!VERSION.includes("+"));
});

test("the Compose image tag, build argument and label of every game service are package.json's version", () => {
  // one service for the whole application (every shipped campaign in it), with no profile: `docker compose up` starts it
  const GAMES = [["diabolic-vtt", null, "30000", null]];
  const each = GAMES.map(() => VERSION);
  assert.deepEqual([...compose.matchAll(/^\s*image:\s*["']?diabolic-vtt:([^\s"']+)/gm)].map(m => m[1]), each, "image tag");
  assert.deepEqual([...compose.matchAll(/^\s*diabolic\.version:\s*"([^"]+)"/gm)].map(m => m[1]), each, "diabolic.version label");
  assert.deepEqual([...compose.matchAll(/\bAPP_VERSION:\s*"([^"]+)"/g)].map(m => m[1]), each, "APP_VERSION build argument");
  const starts = GAMES.map(([name]) => compose.indexOf("\n  " + name + ":"));
  assert.ok(!/30001|30002|diabolic-halloween|diabolic-winter|profiles: \["(halloween|winter)"\]/.test(compose), "the per-campaign containers, ports and profiles are gone");
  assert.deepEqual([...compose.matchAll(/^\s*profiles:\s*(\[.*\])/gm)].map(m => m[1]), ['["local-ai"]'], "the only profile left is the optional local AI");
  const ports = GAMES.map(g => g[2]), names = GAMES.map(g => g[0]);
  assert.equal(new Set(ports).size, ports.length, "every service has a port of its own"); assert.equal(new Set(names).size, names.length, "and a container of its own");
  assert.deepEqual([...compose.matchAll(/^\s*container_name:\s*(\S+)/gm)].map(m => m[1]), names);
  GAMES.forEach(([name, profile, port, pack], i) => {
    assert.ok(starts[i] > 0, name + " is a service");
    const service = compose.slice(starts[i], starts[i + 1] > starts[i] ? starts[i + 1] : compose.indexOf("\n  ollama:"));
    assert.ok(service.length > 100, "found the " + name + " service");
    assert.match(service, /\bGIT_COMMIT:\s*"\$\{DVTT_GIT_COMMIT:-\}"/, name + ": the commit is passed when the environment names it");
    if (profile) assert.ok(service.includes(`profiles: ["${profile}"]`), name + ": its own profile");
    else assert.ok(!service.includes("profiles:"), name + ": the default service has no profile, so `docker compose up` starts it");
    assert.ok(service.includes(`container_name: ${name}`), name + ": its own container");
    assert.ok(service.includes(`ports: ["${port}:3000"]`), name + ": its own port");
    if (pack) {
      assert.ok(service.includes(`- ./campaigns/${pack}:/content:ro`), name + ": its campaign pack, read only");
      assert.ok(fs.existsSync(path.join(__dirname, "..", "..", "campaigns", pack)), "campaigns/" + pack + " exists");
    } else { // the default service mounts every shipped pack under /packs
      assert.ok(service.includes("CONTENT_PACKS_DIR: /packs"), name + ": a folder of packs");
      for (const [dir, slug] of [["campaigns/halloween-haunted-mansion", "halloween-haunted-mansion"], ["campaigns/winter-wonderland", "winter-wonderland"], ["VTT Engine/Starter Campaign", "starter-campaign"]]) {
        assert.ok(service.includes(`- ./${dir}:/packs/${slug}:ro`), name + ": " + dir + " read only");
        assert.ok(fs.existsSync(path.join(__dirname, "..", "..", ...dir.split("/"))), dir + " exists");
      }
    }
    assert.ok(service.includes(`- ${name}-data:/data`), name + ": its own data volume");
    assert.match(compose, new RegExp("^  " + name + "-data:\\n(?:    #.*\\n)*    name: \\$\\{DVTT_DATA_VOLUME:-" + name + "-data\\}$", "m"), name + ": the volume is named, so a rebuilt container finds its game, unless a restored one is chosen");
    // no other hand-kept number for the app
    assert.deepEqual([...service.matchAll(/\b\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\b/g)].map(m => m[0]).filter(v => v !== VERSION), [], "another version in the " + name + " service");
  });
});

test("the Dockerfile copies package.json, checks the version it is told and labels the image", () => {
  assert.match(docker, /^COPY package\.json version\.js server\.js openapi\.json \.\/$/m);
  assert.match(docker, /^ARG APP_VERSION=$/m, "no version of its own: package.json is the version");
  assert.match(docker, /^ARG GIT_COMMIT=$/m);
  assert.match(docker, /^RUN APP_BUILD="\$GIT_COMMIT" node -e "require\('\.\/version\.js'\)\.checkBuild\(\)"$/m);
  assert.match(docker, /org\.opencontainers\.image\.version="\$APP_VERSION"/);
  assert.match(docker, /org\.opencontainers\.image\.revision="\$GIT_COMMIT"/);
  assert.match(docker, /org\.opencontainers\.image\.licenses="MIT AND CC-BY-4\.0 AND CC-BY-NC-4\.0"/);
  assert.match(docker, /^ENV .*\bAPP_VERSION=\$APP_VERSION APP_BUILD=\$GIT_COMMIT\b/m);
  // the check comes before the image is finished: after the COPY lines, before CMD
  assert.ok(docker.indexOf("checkBuild") > docker.indexOf("COPY catalogs") && docker.indexOf("checkBuild") < docker.indexOf("CMD "));
});

test("the image build's version check passes package.json's version and stops on another", () => {
  const run = env => spawnSync(process.execPath, ["-e", "require('./version.js').checkBuild()"],
    { cwd: app, env: { ...process.env, APP_VERSION: "", APP_BUILD: "", ...env }, encoding: "utf8" });
  for (const env of [{}, { APP_VERSION: VERSION }, { APP_VERSION: VERSION + "+abc1234" }, { APP_VERSION: VERSION, APP_BUILD: "0123abc" }]) {
    const r = run(env);
    assert.equal(r.status, 0, JSON.stringify(env) + ": " + r.stderr);
    assert.match(r.stdout, new RegExp("Diabolic VTT " + VERSION.replace(/\./g, "\\.")));
  }
  for (const env of [{ APP_VERSION: "0.4.0" }, { APP_VERSION: "dev" }, { APP_VERSION: VERSION + "x" }, { APP_VERSION: "9.9.9+" + VERSION }, { APP_BUILD: "not a commit!" }]) {
    const r = run(env);
    assert.equal(r.status, 1, JSON.stringify(env) + " should stop the build");
    assert.match(r.stderr, /^Refusing to build: /);
  }
});

test("resolveVersion: package.json wins, a matching build marks itself", () => {
  assert.deepEqual(resolveVersion({ packageVersion: "0.5.0-dev" }), { version: "0.5.0-dev", build: null, problem: null });
  assert.deepEqual(resolveVersion({ packageVersion: "0.5.0-dev", appVersion: " 0.5.0-dev " }), { version: "0.5.0-dev", build: null, problem: null });
  assert.deepEqual(resolveVersion({ packageVersion: "0.5.0", appVersion: "0.5.0+20261210.abc1234" }), { version: "0.5.0", build: "20261210.abc1234", problem: null });
  assert.deepEqual(resolveVersion({ packageVersion: "0.5.0", appVersion: "0.5.0+meta", appBuild: "abc1234" }), { version: "0.5.0", build: "abc1234", problem: null });
  const wrong = resolveVersion({ packageVersion: "0.5.0", appVersion: "0.4.0", appBuild: "abc1234" });
  assert.equal(wrong.version, "0.5.0");
  assert.equal(wrong.build, "abc1234");
  assert.match(wrong.problem, /APP_VERSION "0\.4\.0" is not this app's version 0\.5\.0/);
  assert.match(resolveVersion({ packageVersion: "1.0.0", appBuild: "a b" }).problem, /APP_BUILD/);
  assert.equal(resolveVersion({ packageVersion: "1.0.0", appBuild: "x".repeat(65) }).build, null);
  for (const bad of [undefined, "", "1.0", "v1.0.0", "1.0.0+meta"]) assert.throws(() => resolveVersion({ packageVersion: bad }), TypeError);
});

test("GET /api/version reports package.json's version, run from source", async t => {
  const f = await apiFixture(t, { env: { APP_VERSION: "", APP_BUILD: "" } });
  const v = await (await f.get("/api/version")).json();
  assert.equal(v.version, VERSION);
  assert.equal(v.build, null);
  assert.equal(v.api, "1");
  assert.match(f.s.output, new RegExp("Diabolic VTT " + VERSION.replace(/\./g, "\\.")), "the start line names the version");
});

test("GET /api/version: an image build names its commit; a contradicting APP_VERSION is reported, not believed", async t => {
  const built = await apiFixture(t, { env: { APP_VERSION: VERSION, APP_BUILD: "5d6a09a" } });
  assert.deepEqual(await (await built.get("/api/version")).json().then(v => [v.version, v.build]), [VERSION, "5d6a09a"]);
  const meta = await apiFixture(t, { env: { APP_VERSION: VERSION + "+5d6a09a", APP_BUILD: "" } });
  assert.deepEqual(await (await meta.get("/api/version")).json().then(v => [v.version, v.build]), [VERSION, "5d6a09a"]);
  const wrong = await apiFixture(t, { env: { APP_VERSION: "0.4.0", APP_BUILD: "" } });
  const v = await (await wrong.get("/api/version")).json();
  assert.equal(v.version, VERSION, "never the contradicting value");
  assert.match(wrong.s.output, /Version check: APP_VERSION "0\.4\.0" is not this app's version/);
});

test("tools/release-version.py prints the version and its check agrees", t => {
  const py = ["python3", "python"].find(c => spawnSync(c, ["--version"], { encoding: "utf8" }).status === 0);
  if (!py) return t.skip("no Python on this machine");
  const script = path.join(root, "tools", "release-version.py");
  const printed = spawnSync(py, ["-I", script], { encoding: "utf8" });
  assert.equal(printed.status, 0, printed.stderr);
  assert.equal(printed.stdout.trim(), VERSION);
  const check = spawnSync(py, ["-I", script, "check"], { encoding: "utf8" });
  assert.equal(check.status, 0, check.stdout + check.stderr);
  assert.match(check.stdout, /agree/);
});
