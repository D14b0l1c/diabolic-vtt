// Run from repository root: node --test app/tests/release-metadata.test.js
// The release metadata: app/package.json describes the app and has no third-party dependencies, no code requires a package
// that is not part of Node.js, CHANGELOG.md keeps released and unreleased changes apart, and the versioning, dependency and
// upgrade documents exist and are linked. docs/versioning.md and docs/dependency-policy.md are the rules being checked.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { isBuiltin } = require("node:module"); // isBuiltin knows the prefix-only modules (node:test) on every supported Node

const root = path.join(__dirname, "..", "..");
const read = rel => fs.readFileSync(path.join(root, rel), "utf8").replace(/\r/g, "");
const pkg = JSON.parse(read("app/package.json"));
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

test("app/package.json describes the app", () => {
  assert.equal(pkg.name, "diabolic-vtt");
  assert.match(pkg.version, SEMVER);
  assert.ok(!pkg.version.includes("+"), "build metadata belongs to the image, not to package.json");
  assert.equal(pkg.private, true, "never published to a registry");
  assert.equal(pkg.license, "MIT");
  assert.match(read("LICENSE"), /^MIT License\n/, "package.json's licence is the one in LICENSE");
  assert.equal(pkg.main, "server.js");
  assert.ok(fs.existsSync(path.join(root, "app", pkg.main)));
  assert.deepEqual(pkg.engines, { node: "^22 || ^24 || ^26" });
  assert.equal(pkg.scripts.start, "node server.js");
  assert.match(pkg.scripts.test, /node --test "app\/tests\/\*\.test\.js"/);
});

test("the image base is an exact Node 26 LTS Alpine tag pinned to its digest, inside engines", () => {
  const from = read("app/Dockerfile").match(/^FROM (\S+)$/gm);
  assert.equal(from.length, 1, "one stage");
  const m = from[0].match(/^FROM node:(\d+)\.(\d+)\.(\d+)-alpine(\d+\.\d+)@sha256:([0-9a-f]{64})$/);
  assert.ok(m, from[0] + " names an exact Node version and Alpine release and pins the index digest");
  assert.equal(m[1], "26", "the image runs Node 26 LTS");
  assert.ok(pkg.engines.node.split("||").map(s => s.trim()).includes("^" + m[1]), "the image's Node line is in engines");
});

test("app/package.json has no dependencies of any kind", () => {
  for (const k of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "bundleDependencies", "bundledDependencies"])
    assert.equal(pkg[k], undefined, k + " in app/package.json: a new dependency needs the review in docs/dependency-policy.md");
  // with no dependencies there is nothing to lock or install
  for (const f of ["app/package-lock.json", "app/npm-shrinkwrap.json", "app/yarn.lock", "app/pnpm-lock.yaml", "package.json"])
    assert.ok(!fs.existsSync(path.join(root, f)), f + " exists");
  assert.ok(!fs.existsSync(path.join(root, "app", "node_modules")), "app/node_modules exists");
});

test("no app code requires anything but Node.js itself and its own files", () => {
  const found = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== "node_modules") walk(p); continue; }
      if (!/\.(c|m)?js$/.test(e.name)) continue;
      const text = fs.readFileSync(p, "utf8");
      for (const m of text.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)|^\s*import\s[^;]*?\bfrom\s*["']([^"']+)["']/gm)) {
        const id = m[1] || m[2];
        if (!id.startsWith(".") && !id.startsWith("/") && !isBuiltin(id)) found.push(path.relative(root, p) + ": " + id);
      }
    }
  })(path.join(root, "app"));
  assert.deepEqual(found, [], "third-party modules required");
});

test("CHANGELOG.md keeps unreleased and released changes apart", () => {
  const log = read("CHANGELOG.md");
  assert.match(log, /^# Changelog\n/);
  assert.match(log, /keepachangelog\.com/);
  assert.match(log, /semver\.org/);
  const heads = [...log.matchAll(/^## \[([^\]]+)\](.*)$/gm)].map(m => ({ name: m[1], rest: m[2].trim() }));
  assert.equal(heads[0] && heads[0].name, "Unreleased", "[Unreleased] comes first");
  assert.equal(heads.filter(h => h.name === "Unreleased").length, 1);
  const versions = heads.slice(1);
  assert.ok(versions.length >= 2, "has version sections");
  for (const h of versions) {
    assert.match(h.name, SEMVER, h.name);
    assert.ok(/^- \d{4}-\d{2}-\d{2}$/.test(h.rest) || h.rest === "- unreleased draft", h.name + ": a release date or \"unreleased draft\", not " + h.rest);
  }
  // newest first, each version once
  const key = v => v.split(/[-+]/)[0].split(".").map(Number);
  for (let i = 1; i < versions.length; i++) {
    const a = key(versions[i - 1].name), b = key(versions[i].name);
    assert.ok(a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2]))), versions[i - 1].name + " before " + versions[i].name);
  }
  // only the version being built may be an undated draft, and it is the newest
  const drafts = versions.filter(h => h.rest === "- unreleased draft");
  assert.ok(drafts.length <= 1);
  const core = pkg.version.split(/[-+]/)[0];
  if (pkg.version.includes("-")) {
    assert.deepEqual(drafts.map(h => h.name), [core], "a -dev version has the draft section of the release it leads to");
    assert.equal(versions[0].name, core);
  } else {
    assert.ok(versions.some(h => h.name === pkg.version && /^- \d{4}-\d{2}-\d{2}$/.test(h.rest)), "the released version " + pkg.version + " has a dated section");
    assert.equal(drafts.length, 0, "no draft section is left in a release");
  }
  // every section has a link reference at the bottom
  for (const h of heads) assert.match(log, new RegExp("^\\[" + h.name.replace(/\./g, "\\.") + "\\]: https://", "m"), h.name + " has a link");
  // the draft names what is not finished
  assert.match(log, /### Known limitations/);
});

test("the versioning, dependency and upgrade documents exist and are linked", () => {
  const versioning = read("docs/versioning.md");
  for (const s of ["Semantic Versioning 2.0.0", "app/package.json", "/api/v1/", "info.version", "campaign manifest", "Saved game",
    "campaign/<name>/vX.Y.Z", "org.opencontainers.image.revision", "-dev", "v0.1.0", "git tag -a"])
    assert.ok(versioning.includes(s), "docs/versioning.md mentions " + s);
  const policy = read("docs/dependency-policy.md");
  for (const s of ["Zero runtime dependencies", "licence", "lockfile", "production image", "## Register"])
    assert.ok(policy.includes(s), "docs/dependency-policy.md mentions " + s);
  assert.match(read("docs/upgrade-guide.md"), /^# Upgrade guide\n[\s\S]*## General steps[\s\S]*## 0\.4\.0 to 0\.5\.0/);
  const contributing = read("CONTRIBUTING.md");
  assert.match(contributing, /^## Releases$/m);
  assert.match(contributing, /tools\/release-version\.py check/);
  assert.match(contributing, /docs\/dependency-policy\.md/);
  const readme = read("README.md");
  assert.match(readme, /\(CHANGELOG\.md\)/);
  assert.match(readme, /\(docs\/tabletop-reference\.md\)/);
  const reference = read("docs/tabletop-reference.md");
  for (const f of ["versioning.md", "upgrade-guide.md", "dependency-policy.md"]) {
    assert.ok(reference.includes("(../docs/" + f + ")"), "Tabletop reference links " + f);
  }
});
