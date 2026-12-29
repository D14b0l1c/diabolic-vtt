// Run from repository root: node --test app/tests/license-notices.test.js
// The licence notices: the files exist at the repository root, the image copies them to /app/licenses from the named
// build context "licenses" (compose additional_contexts, --build-context in CI and release) while the main context stays
// ./app, the root .dockerignore lets only those files into that context, and ASSET-LICENSES.md counts every tracked asset.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.join(__dirname, "..", "..");
const read = rel => fs.readFileSync(path.join(root, rel), "utf8").replace(/\r/g, "");
const NOTICES = ["LICENSE", "LICENSE-CONTENT", "LICENSE-SRD.md", "THIRD-PARTY-NOTICES.md", "ASSET-LICENSES.md"];
const ASSET = /\.(png|jpe?g|webp|gif|svg|avif|bmp|ico|pdf|ttf|otf|woff2?|mp3|ogg|wav|mp4|webm|glb|gltf)$/i;

let tracked = null;
try {
  tracked = execFileSync("git", ["ls-files", "-z", "--", "app", "assets", "campaigns"], { cwd: root, encoding: "utf8" })
    .split("\0").filter(Boolean);
} catch { tracked = null; }

test("the licence notices exist at the repository root", () => {
  for (const f of NOTICES) assert.ok(fs.existsSync(path.join(root, f)), f);
  assert.match(read("LICENSE-CONTENT"), /^License identifier: CC-BY-NC-4\.0$/m);
  assert.match(read("LICENSE-SRD.md"), /^License identifier: CC-BY-4\.0\.$/m);
});

test("the Halloween monsters beside the software are content, not software, wherever a notice says so", () => {
  const dir = path.join(root, "app", "monster-profiles");
  assert.deepEqual(fs.readdirSync(dir).filter(f => !f.endsWith(".json")), ["LICENSE.md"], "the folder holds the profiles and its own notice");
  assert.match(read("app/monster-profiles/LICENSE.md"), /^License identifier: CC-BY-NC-4\.0$/m);
  assert.match(read("LICENSE-CONTENT"), /app\/ without app\/monster-profiles\//);
  for (const f of ["THIRD-PARTY-NOTICES.md", "CONTRIBUTING.md", "docs/tabletop-reference.md", "campaigns/halloween-haunted-mansion/README.md"])
    assert.ok(read(f).split("\n").some(l => l.includes("app/monster-profiles/") && l.includes("CC BY-NC 4.0")), f);
});

test("the image copies every notice to /app/licenses from the named context, keeping ./app as the build context", () => {
  const docker = read("app/Dockerfile");
  const copy = docker.match(/^COPY --from=licenses (.+) \.\/licenses\/$/m);
  assert.ok(copy, "app/Dockerfile copies the notices from the \"licenses\" context into ./licenses/");
  assert.deepEqual(copy[1].split(/\s+/).sort(), [...NOTICES].sort());
  assert.match(docker, /^COPY package\.json version\.js server\.js openapi\.json \.\/$/m, "the app files still come from ./app");

  const compose = read("docker-compose.yml");
  const service = compose.slice(compose.indexOf("\n  diabolic-vtt:"), compose.indexOf("\nvolumes:"));
  assert.match(service, /^ {4}build:\n {6}context: \.\/app\n/m, "the build context stays ./app");
  assert.match(service, /^ {6}additional_contexts:\n(?: {8}#.*\n)* {8}licenses: \.$/m, "compose names the repository root as the licenses context");
});

test("CI and release builds pass the licenses context", { skip: !fs.existsSync(path.join(root, ".github", "workflows")) && "no workflows" }, () => {
  for (const f of ["ci.yml", "release.yml"]) {
    const builds = read(path.join(".github", "workflows", f)).split("\n").filter(l => /\bdocker build\b/.test(l));
    assert.ok(builds.length > 0, f + " builds the image");
    for (const l of builds) assert.match(l, / --build-context licenses=\. .*\bapp$/, f + ": " + l.trim());
  }
  assert.match(read("CONTRIBUTING.md"), /docker build [^`]*--build-context licenses=\. [^`]* app`/, "the documented local build passes it too");
});

test("the root .dockerignore lets in only the licence notices", () => {
  const rules = read(".dockerignore").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"));
  assert.equal(rules[0], "*", "everything else at the root stays out of the licenses context");
  assert.deepEqual(rules.slice(1).sort(), NOTICES.map(f => "!" + f).sort());
  assert.ok(!fs.existsSync(path.join(root, "app", ".dockerignore")), "nothing hides files the Dockerfile copies from ./app");
});

test("ASSET-LICENSES.md counts every tracked asset by folder", { skip: !tracked && "not a git checkout" }, () => {
  const register = read("ASSET-LICENSES.md");
  const listed = new Map();
  for (const m of register.matchAll(/^\| `([^`]+)\/` \| (\d+) \|/gm)) {
    assert.ok(!listed.has(m[1]), m[1] + " is listed once");
    listed.set(m[1], Number(m[2]));
  }
  const actual = new Map();
  for (const f of tracked.filter(f => ASSET.test(f))) {
    const dir = path.posix.dirname(f);
    actual.set(dir, (actual.get(dir) || 0) + 1);
  }
  assert.deepEqual(Object.fromEntries([...listed].sort()), Object.fromEntries([...actual].sort()),
    "a row per folder with its file count: update ASSET-LICENSES.md when assets are added, moved or removed");
  const total = [...actual.values()].reduce((a, b) => a + b, 0);
  assert.match(register, new RegExp("^Total: " + total + " files\\.$", "m"));
});

test("the notices name no local paths", () => {
  for (const f of NOTICES) {
    const text = read(f);
    assert.doesNotMatch(text, /[A-Za-z]:\\|\/Users\/|\/home\/|\\Users\\/, f + " names a local path");
  }
});

test("the page shows the SRD 5.1 attribution of LICENSE-SRD.md by the Find box, with its links", () => {
  const statement = read("LICENSE-SRD.md").split("\n").find(l => l.startsWith("This work includes material"));
  const credit = read("app/client/index.html").match(/<details id="srdCredit">([\s\S]*?)<\/details>/);
  assert.ok(credit, "a fold-out, closed by default, for both roles");
  const text = credit[1].match(/<p>(This work includes[\s\S]*?)<\/p>/)[1].replace(/<[^>]+>/g, "");
  assert.equal(text, statement);
  const links = [...credit[1].matchAll(/<a href="([^"]+)" target="_blank" rel="noopener noreferrer">/g)].map(m => m[1]);
  assert.deepEqual(links, ["https://dnd.wizards.com/resources/systems-reference-document",
    "https://creativecommons.org/licenses/by/4.0/legalcode", "/srd/SRD_CC_v5.1.pdf", "https://www.dndbeyond.com/srd"]);
});
