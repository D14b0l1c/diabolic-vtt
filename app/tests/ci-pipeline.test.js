// Run from repository root: node --test app/tests/ci-pipeline.test.js
// The CI helpers in tools/ci (startup smoke test, release gate) and the rules every workflow keeps: read-only
// permissions, no secrets, nothing that pushes, tags or publishes, and only commands that exist in the repository.
// The workflow checks skip when .github/workflows is absent (a fork or checkout without the workflow files).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..", "..");
const SMOKE = path.join(ROOT, "tools", "ci", "smoke-health.js");
const RELEASE = path.join(ROOT, "tools", "ci", "release-check.js");
const WORKFLOWS = path.join(ROOT, ".github", "workflows");
const { releaseChecks, SEMVER } = require(RELEASE);
const { parseArgs } = require(SMOKE);
const GATE = path.join(ROOT, "tools", "ci", "assurance-gate.js");
const { parseFindings, scanSuites, gate } = require(GATE);

const readText = file => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n"); // a Windows checkout may have CRLF

function run(script, args) {
  return new Promise(resolve => {
    execFile(process.execPath, [script, ...args], { cwd: ROOT, timeout: 90e3 }, (err, stdout, stderr) =>
      resolve({ code: err ? (typeof err.code === "number" ? err.code : -1) : 0, stdout, stderr }));
  });
}

test("smoke test starts the server, sees it healthy and reports its version", async () => {
  const r = await run(SMOKE, ["--server", "--timeout", "60"]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /ok {3}health: \{"ok":true/);
  assert.match(r.stdout, /ok {3}version: \{"app":"diabolic-vtt"/);
});

test("smoke test fails when the version is not the expected one", async () => {
  const r = await run(SMOKE, ["--server", "--timeout", "60", "--expect-version", "0.0.0-not-this"]);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /FAIL version: reports .* expected 0\.0\.0-not-this/);
});

test("smoke test fails when nothing answers before the timeout", async () => {
  const r = await run(SMOKE, ["--url", "http://127.0.0.1:1", "--timeout", "2"]);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /FAIL health: not healthy within 2s/);
});

test("smoke test usage errors exit 2", async () => {
  assert.throws(() => parseArgs([]), /exactly one of/);
  assert.throws(() => parseArgs(["--server", "--url", "http://x"]), /exactly one of/);
  assert.throws(() => parseArgs(["--server", "--timeout", "0"]), /positive/);
  assert.throws(() => parseArgs(["--bogus"]), /unknown argument/);
  assert.throws(() => parseArgs(["--server", "--expect-build"]), /needs a commit/);
  assert.equal(parseArgs(["--server", "--expect-build", "abc123def456"]).expectBuild, "abc123def456");
  assert.equal((await run(SMOKE, [])).code, 2);
});

test("release gate: SemVer, package.json and CHANGELOG must agree", () => {
  for (const v of ["0.5.0", "1.0.0", "0.5.0-rc.1", "1.2.3+build.7"]) assert.ok(SEMVER.test(v), v);
  for (const v of ["0.5", "01.0.0", "v1.0.0", "1.0.0-", "1.0.0 ", ""]) assert.ok(!SEMVER.test(v), v);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-release-"));
  try {
    // neither file: only the version format is checked
    let r = releaseChecks("v0.5.0", dir);
    assert.equal(r.ok, true);
    assert.equal(r.version, "0.5.0");
    assert.equal(r.results.filter(x => x.skipped).length, 2);
    assert.equal(releaseChecks("refs/tags/v0.5.0", dir).version, "0.5.0");
    assert.equal(releaseChecks("v0.5", dir).ok, false);

    fs.mkdirSync(path.join(dir, "app"));
    fs.writeFileSync(path.join(dir, "app", "package.json"), JSON.stringify({ name: "diabolic-vtt", version: "0.5.0-dev" }));
    r = releaseChecks("v0.5.0", dir);
    assert.equal(r.ok, false, "a -dev package version is not the 0.5.0 release");
    fs.writeFileSync(path.join(dir, "app", "package.json"), JSON.stringify({ name: "diabolic-vtt", version: "0.5.0" }));
    assert.equal(releaseChecks("v0.5.0", dir).ok, true);

    fs.writeFileSync(path.join(dir, "CHANGELOG.md"), "# Changelog\n\n## [Unreleased]\n\n## [0.4.0] - 2026-10-01\n");
    assert.equal(releaseChecks("v0.5.0", dir).ok, false, "no section for the release");
    fs.writeFileSync(path.join(dir, "CHANGELOG.md"), "# Changelog\n\n## [Unreleased]\n\n## [0.5.0] - 2026-12-20\n\n## [0.4.0]\n");
    assert.equal(releaseChecks("v0.5.0", dir).ok, true);
    assert.equal(releaseChecks("v0.5.0", dir).results.some(x => x.skipped), false);

    fs.mkdirSync(path.join(dir, "docs")); fs.writeFileSync(path.join(dir, "docs", "installer.md"), "**No release is published yet.**\n");
    assert.equal(releaseChecks("v0.5.0", dir).ok, false, "the page in the download would say that there is none");
    fs.writeFileSync(path.join(dir, "docs", "installer.md"), "Get it from the Releases page.\n"); assert.equal(releaseChecks("v0.5.0", dir).ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("release gate command line passes or fails with the right exit code", async () => {
  const bad = await run(RELEASE, ["not-a-version"]);
  assert.equal(bad.code, 1);
  assert.match(bad.stdout, /FAIL version "not-a-version" is SemVer/);
  assert.equal((await run(RELEASE, [])).code, 2);
});

const workflowFiles = fs.existsSync(WORKFLOWS) ? fs.readdirSync(WORKFLOWS).filter(f => /\.ya?ml$/.test(f)) : [];
const skip = workflowFiles.length ? false : "no .github/workflows in this checkout";

// publish.yml is the one that may write, and only the release check hands over to it
const HANDOVER = /\n {2}publish:\n {4}name: Publish\n {4}needs: \[release-gate, release-image\]\n {4}if: github\.event_name == 'push' && github\.repository == '[\w/-]+'\n(?: {4,6}.*\n)*? {4}uses: \.\/\.github\/workflows\/publish\.yml\n$/;
test("every workflow but the publishing one is read-only and cannot push, tag or publish", { skip }, () => {
  for (const f of workflowFiles.filter(f => f !== "publish.yml")) {
    let text = readText(path.join(WORKFLOWS, f));
    if (f === "release.yml") { assert.match(text, HANDOVER, "only a pushed tag that passed every check goes on to publishing"); text = text.replace(HANDOVER, "\n"); }
    assert.doesNotMatch(text, /publish\.yml$/m, `${f}: does not start the publishing`);
    assert.match(text, /^permissions:\n {2}contents: read\n/m, `${f}: top-level permissions are contents: read`);
    assert.doesNotMatch(text, /:\s*write\b|write-all/, `${f}: asks for no write permission`);
    assert.doesNotMatch(text, /secrets\./, `${f}: uses no secrets`);
    assert.doesNotMatch(text, /pull_request_target/, `${f}: never runs fork code with the base repository's rights`);
    assert.doesNotMatch(text, /\b(git push|git tag|docker push|docker login|gh release|npm publish)\b/, `${f}: pushes, tags or publishes nothing`);
    assert.doesNotMatch(text, /\b(docker compose up|docker-compose up|kubectl|helm |ssh |scp |rsync )/, `${f}: deploys nothing`);
    assert.doesNotMatch(text, /softprops\/action-gh-release|docker\/build-push-action|docker\/login-action/, `${f}: no publishing actions`);
    const checkouts = (text.match(/uses: actions\/checkout@/g) || []).length;
    const noCreds = (text.match(/persist-credentials: false/g) || []).length;
    assert.equal(noCreds, checkouts, `${f}: every checkout drops its token`);
    for (const [, ref] of text.matchAll(/uses: ([\w.-]+\/[\w.\/-]+@\S+.*)$/gm))
      assert.match(ref, /@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, `${f}: ${ref} is pinned to a full commit SHA with its version as a comment`);
  }
});

test("publishing starts from the release check alone, waits for a person, and ends at a draft", { skip }, () => {
  const text = readText(path.join(WORKFLOWS, "publish.yml")), jobs = Object.fromEntries(text.split("\njobs:\n")[1].split(/^(?= {2}[a-z]+:$)/m).filter(j => /^ {2}[a-z]+:\n/.test(j)).map(j => [/^ {2}([a-z]+):/.exec(j)[1], j]));
  assert.match(text, /^on:\n {2}workflow_call:\n\npermissions:\n {2}contents: read\n/m, "nothing else starts it");
  assert.deepEqual(Object.keys(jobs), ["ready", "approval", "image", "draft", "try"]);
  assert.match(jobs.approval, /^ {4}environment: release$/m); assert.match(jobs.ready, /required_reviewers/, "it stops when nobody would be asked"); assert.match(jobs.ready, /merge-base --is-ancestor "\$GITHUB_SHA" origin\/main/);
  for (const j of ["ready", "approval"]) assert.doesNotMatch(jobs[j], /:\s*write\b/, j + " writes nothing");
  assert.match(jobs.image, /needs: \[ready, approval\]/); assert.match(jobs.draft, /needs: \[ready, image\]/); assert.match(jobs.try, /needs: \[ready, draft\]/);
  assert.ok(jobs.image.indexOf("smoke-health.js") < jobs.image.indexOf("docker push"), "an image is started before it is uploaded");
  assert.equal((text.match(/gh release create .*--draft --verify-tag/g) || []).length, 1); assert.equal((text.match(/gh release create/g) || []).length, 1);
  assert.doesNotMatch(text, /gh release (edit|delete|upload)|--draft=false|git (push|tag)|secrets\.|write-all|:latest|--latest/);
  assert.doesNotMatch(jobs.try, /gh release create|docker push/);
  assert.equal((text.match(/uses: actions\/checkout@/g) || []).length, (text.match(/persist-credentials: false/g) || []).length);
  for (const [, ref] of text.matchAll(/uses: (\S+.*)$/gm)) assert.match(ref, /^actions\/[\w-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, ref);
  assert.doesNotMatch(text.replace(/^ *(env|with|if|name|runs-on|environment|matrix|path|version|subject-\w+|VERSION|ARCH|GH_TOKEN|DIGEST):.*$/gm, ""), /run: .*\$\{\{/, "no value of GitHub is put into a command");
});

test("workflows call only scripts that exist, and CI runs the documented local commands", { skip }, () => {
  for (const f of workflowFiles) {
    const text = readText(path.join(WORKFLOWS, f));
    for (const [, script] of text.matchAll(/node (tools\/(?:ci|distribution)\/[\w.-]+\.js)/g)) assert.ok(fs.existsSync(path.join(ROOT, script)), `${f}: ${script} exists`);
    for (const [, wf] of text.matchAll(/uses: \.\/(\.github\/workflows\/[\w.-]+)/g)) assert.ok(fs.existsSync(path.join(ROOT, wf)), `${f}: ${wf} exists`);
  }
  const ci = readText(path.join(WORKFLOWS, "ci.yml"));
  // required: Node 22, 24 and 26, Python 3.11 to 3.14 on Linux and 3.14 on Windows; allowed to fail: Python 3.15
  assert.match(ci, /node: \["22", "24", "26"\]\n/);
  assert.doesNotMatch(ci, /- node: /, "every Node version is required: none is added as an allowed-to-fail entry");
  assert.match(ci, /python: \["3\.11", "3\.12", "3\.13", "3\.14"\]\n {8}experimental: \[false\]\n/);
  assert.match(ci, /- os: windows-latest\n {12}python: "3\.14"\n {12}experimental: false\n/);
  assert.match(ci, /- os: ubuntu-latest\n {12}python: "3\.15"\n {12}experimental: true\n/);
  assert.equal((ci.match(/continue-on-error: \$\{\{ matrix\.experimental \}\}/g) || []).length, 1, "only the experimental Python entry may fail");
  assert.doesNotMatch(ci, /continue-on-error: true/);
  assert.match(ci, /run: node --test app\/tests\/\*\.test\.js$/m);
  assert.match(ci, /run: python -I -m unittest discover -s tools\/tests -v$/m);
  assert.match(ci, /docker build .* app$/m);
  assert.match(ci, /node-version: "26"\n {6}- name: Name the commit\n.*\n {6}- name: Build the image/, "the container job uses the image's Node line");
  assert.match(ci, /tools\/ci\/smoke-health\.js --url .* --expect-build "\$\{GITHUB_SHA::12\}"$/m, "the container reports the commit it was built from");
  assert.match(ci, /run: node tools\/ci\/docker-switch\.js$/m, "the guide's way to the database and back is done in real containers");
  assert.match(ci, /run: node tools\/ci\/docker-backup\.js --image "\$IMAGE"$/m, "so is the backup of the ready-made image");
  assert.match(ci, /runs-on: ubuntu-24\.04-arm\n[^]*docker build .* app\n[^]*= linux\/arm64 \]\n[^]*smoke-health\.js/, "the image is built and started on an ARM machine too");
  // the assurance jobs: the security and performance suites one file at a time, the gate, campaign integrity, endurance
  assert.match(ci, /run: node --test --test-concurrency=1 app\/tests\/security\/\*\.test\.js$/m);
  assert.match(ci, /run: node --test --test-concurrency=1 app\/tests\/performance\/\*\.test\.js$/m);
  assert.match(ci, /run: node tools\/ci\/assurance-gate\.js$/m);
  assert.match(ci, /part: \["1", "2", "3"\]\n[^]*run: node app\/tests\/on-database\/run\.js --part \$\{\{ matrix\.part \}\}\/3$/m, "all parts of the tests on the database");
  assert.match(ci, /run: node --test app\/tests\/campaign-integrity\.test\.js .*app\/tests\/halloween-maps\.test\.js app\/tests\/halloween-game-concepts\.test\.js$/m);
  assert.match(ci, /run: python -I tools\/validate_public\.py campaigns\/halloween-haunted-mansion$/m);
  assert.match(ci, /run: python -I -m unittest discover -s tools\/tests -p test_export_public\.py -v$/m);
  assert.match(ci, /^ {2}schedule:\n {4}- cron: /m);
  const jobs = ci.split(/\n(?= {2}[\w-]+:\n)/).filter(j => /^ {2}[\w-]+:\n {4}name: /.test(j));
  const job = id => jobs.find(j => j.startsWith("  " + id + ":\n")) || assert.fail("no job " + id);
  for (const id of ["node-tests", "database-tests", "python-tools", "container", "security", "performance", "assurance-gate", "campaign-integrity"])
    assert.doesNotMatch(job(id), /^ {4}if:/m, id + " runs on every event: required");
  assert.match(job("endurance"), /^ {4}if: github\.event_name == 'schedule' \|\| github\.event_name == 'workflow_dispatch'$/m, "endurance only on the schedule or by hand");
  assert.match(job("endurance"), /ENDURANCE_ACTIONS: "15000"/);
  for (const j of jobs) if (/actions\/checkout@/.test(j) && !/^ {2}assurance-gate:/.test(j))
    assert.match(j, /- name: Name the commit\n/, "every test job names the commit it tested: " + j.split("\n")[0]);
  assert.match(ci, /^ {2}pull_request:$/m);
  assert.match(ci, /^ {2}push:\n {4}branches: \[main\]$/m);
  const release = readText(path.join(WORKFLOWS, "release.yml"));
  assert.doesNotMatch(release, /^ {2}(push:\n {4}branches|pull_request|schedule)/m, "release runs only on a tag or by hand");
  assert.match(release, /tools\/ci\/release-check\.js/);
  assert.match(release, /run: node tools\/ci\/assurance-gate\.js --release$/m, "open critical and high findings block a release");
  assert.match(release, /needs: \[release-gate, ci, release-findings\]/);
  assert.match(release, /--expect-version "\$VERSION" --expect-build "\$\{GITHUB_SHA::12\}"$/m);
});

test("dependabot watches the base image and the workflow actions, weekly and grouped", { skip: fs.existsSync(path.join(ROOT, ".github", "dependabot.yml")) ? false : "no .github/dependabot.yml" }, () => {
  const text = readText(path.join(ROOT, ".github", "dependabot.yml"));
  assert.match(text, /package-ecosystem: docker\n {4}directory: \/app\n/);
  assert.match(text, /package-ecosystem: github-actions\n {4}directory: \/\n/);
  assert.equal((text.match(/interval: weekly/g) || []).length, 2);
  assert.equal((text.match(/groups:/g) || []).length, 2);
  assert.doesNotMatch(text, /package-ecosystem: npm/, "no npm dependencies to watch");
  // a new Node major is a reviewed upgrade, never an automatic one; patch, minor and digest updates still come
  assert.match(text, /package-ecosystem: docker\n(?: {4}.*\n)*? {4}ignore:\n {6}- dependency-name: node\n {8}update-types: \["version-update:semver-major"\]\n/);
  assert.doesNotMatch(text, /semver-(minor|patch)/);
});

test("assurance gate: open critical and high findings block a release; tests are never skipped; todos name open findings", () => {
  const table = id => `# Plan\n\n## Findings\n\n| Id | Priority | Finding | Risk | Proposed fix |\n| --- | --- | --- | --- | --- |\n${id}\n\n## Next\n\n| Id | Priority | Finding | Risk | Proposed fix |\n| --- | --- | --- | --- | --- |\n| X9 | High | not a finding | x | x |\n`;
  const rows = parseFindings(table("| P1 | Critical | a | b | Fixed in `abc` |\n| S2 | Medium | c | d | Answer 413 |\n| S9 | High | e | f | Not yet |"));
  assert.deepEqual(rows.map(r => [r.id, r.priority, r.open]), [["P1", "critical", false], ["S2", "medium", true], ["S9", "high", true]]);
  assert.throws(() => parseFindings("# no findings here"), /no "## Findings"/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-gate-"));
  try {
    fs.mkdirSync(path.join(dir, "docs"));
    fs.mkdirSync(path.join(dir, "app", "tests", "security"), { recursive: true });
    const suite = text => fs.writeFileSync(path.join(dir, "app", "tests", "security", "a.test.js"), text);
    fs.writeFileSync(path.join(dir, "docs", "system-acceptance-plan.md"), table("| S2 | Medium | c | d | Answer 413 |\n| P1 | Critical | a | b | Fixed |"));
    suite('test("x", { todo: "finding S2 is open" }, () => {});\n');
    assert.equal(gate(dir).ok, true);
    assert.equal(gate(dir, { release: true }).ok, true, "only medium findings are open");
    assert.deepEqual(gate(dir).todos, ["app/tests/security/a.test.js:1 (S2)"]);
    const problems = text => { suite(text); return scanSuites(dir, rows).problems.join("\n"); };
    assert.match(problems('test("x", { skip: true }, () => {});'), /skipped/);
    assert.match(problems('test.skip("x", () => {});'), /skipped/);
    assert.match(problems('test("x", { todo: true }, () => {});'), /must be a string/);
    assert.match(problems('test("x", { todo: "later" }, () => {});'), /names no finding/);
    assert.match(problems('test("x", { todo: "finding P1" }, () => {});'), /P1, which is fixed/);
    assert.match(problems('test("x", { todo: "finding Q7" }, () => {});'), /Q7, which is not in the Findings table/);
    fs.writeFileSync(path.join(dir, "docs", "system-acceptance-plan.md"), table("| S2 | Medium | c | d | Answer 413 |\n| S9 | High | e | f | Not yet |"));
    suite("// nothing to skip\n");
    assert.equal(gate(dir).ok, true, "a pull request is not blocked by an open high finding");
    const r = gate(dir, { release: true });
    assert.equal(r.ok, false, "a release is");
    assert.deepEqual(r.blocking.map(f => f.id), ["S9"]);
    assert.match(r.commit, /\S/, "the result names a commit");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("assurance gate on this repository passes and names the commit", async () => {
  const r = await run(GATE, []);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^Assurance gate \(pull request\) for commit \S+/);
  assert.match(r.stdout, /GATE PASSED$/m);
  assert.equal((await run(GATE, ["--bogus"])).code, 2);
});
