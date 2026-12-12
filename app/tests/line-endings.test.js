const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

// Several tests cut the server and client sources apart at their line breaks
// ("\n}\n"). A checkout with CRLF line endings, Git's default on Windows, made
// those tests fail there although the game was fine. The repository therefore
// keeps every text file in LF, in the store and in every checkout.

const root = path.join(__dirname, "..", "..");
const git = args => execFileSync("git", args, { cwd: root, encoding: "utf8" });
let haveGit = true;
try { git(["rev-parse", "--is-inside-work-tree"]); } catch { haveGit = false; }

test("text files are checked out with LF on every platform and pictures stay binary", () => {
  const rules = fs.readFileSync(path.join(root, ".gitattributes"), "utf8").split(/\r?\n/).map(l => l.trim());
  assert.ok(rules.includes("* text=auto eol=lf"), ".gitattributes sets LF for every text file");
  for (const ext of ["png", "jpg", "webp", "gif", "pdf"]) assert.ok(rules.includes(`*.${ext} binary`), `*.${ext} is binary`);
  if (!haveGit) return;
  const attrs = git(["check-attr", "eol", "text", "--", "app/server.js", "app/client/app.js", "app/tests/sheet-id.test.js"]);
  for (const file of ["app/server.js", "app/client/app.js", "app/tests/sheet-id.test.js"]) {
    assert.match(attrs, new RegExp(`^${file.replace(/[./]/g, "\\$&")}: eol: lf$`, "m"), `${file} checks out with LF`);
  }
});

test("every application file is stored with LF line endings", { skip: !haveGit && "not a git checkout" }, () => {
  const crlf = git(["ls-files", "--eol", "--", "app"]).split("\n")
    .filter(line => /^i\/(crlf|mixed)\b/.test(line)).map(line => line.split("\t").pop());
  assert.deepEqual(crlf, [], "application files stored with CRLF");
});
