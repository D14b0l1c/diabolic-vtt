"use strict";
// docs/ready-made-backup.md is followed by people who have no source code, so its commands may use only what is in the image and in
// the setup download. tools/ci/docker-backup.js runs them in real containers.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { steps } = require("../../tools/ci/docker-backup.js");
const Backup = require("../storage/installation-backup.js");

const root = path.join(__dirname, "..", ".."), read = rel => fs.readFileSync(path.join(root, ...rel.split("/")), "utf8").replace(/\r/g, "");
const PAGE = read("docs/ready-made-backup.md");

test("every command of the page is one the program in the image knows", () => {
  const runs = steps(PAGE).filter(l => l.includes(" node ")).map(l => l.split(" node ")[1].split(" "));
  assert.deepEqual(runs.map(([, command]) => command), ["backup", "drill", "restore"]);
  for (const [file, ...args] of runs) { assert.ok(fs.existsSync(path.join(root, "app", file)), file); Backup.parseArgs(args); }
  assert.match(read("app/Dockerfile"), /^COPY storage \.\/storage$/m);
  assert.doesNotMatch(PAGE, /\/repo|tools\/|git /, "nothing of the source is needed");
  assert.throws(() => steps(PAGE.replace("   docker compose down\n", "   docker compose down -v\n")), /does not know/);
});

test("the settings and the pages it names are there", () => {
  const settings = read("distribution/.env.example");
  for (const line of ["#DVTT_DATA_VOLUME=diabolic-vtt-data", "DVTT_IMAGE="]) { assert.ok(PAGE.includes("`" + line + "`"), line); assert.ok(settings.split("\n").includes(line), line); }
  for (const [, file] of PAGE.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) assert.ok(fs.existsSync(path.join(root, "docs", file)), file);
});
