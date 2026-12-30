#!/usr/bin/env node
// Release gate: is this commit ready to be released as version X.Y.Z? Prints each check and exits 0 when all pass,
// 1 when one fails, 2 on bad usage. It only reads files; it never tags, pushes or publishes.
//
//   node tools/ci/release-check.js v0.5.0      (a tag name or a bare version)
//
// Checks: the version is SemVer 2.0.0; when app/package.json exists its version is the same; when CHANGELOG.md exists it
// has a "## [X.Y.Z]" section; the pages that go into the downloads do not say that nothing is published yet. A pre-release tag (v0.5.0-rc.1) must match package.json exactly as well.
"use strict";
const fs = require("node:fs");
const path = require("node:path");

// SemVer 2.0.0 (https://semver.org), the official pattern.
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

function releaseChecks(ref, root) {
  const results = [];
  const add = (ok, what) => results.push({ ok, what });
  const version = String(ref || "").replace(/^refs\/tags\//, "").replace(/^v/, "");
  add(SEMVER.test(version), `version "${version}" is SemVer 2.0.0`);
  const pkgPath = path.join(root, "app", "package.json");
  if (fs.existsSync(pkgPath)) {
    let pkgVersion = "";
    try { pkgVersion = JSON.parse(fs.readFileSync(pkgPath, "utf8")).version || ""; } catch {}
    add(pkgVersion === version, `app/package.json version "${pkgVersion}" matches ${version}`);
  } else {
    results.push({ ok: true, what: "app/package.json not present: version source check skipped", skipped: true });
  }
  const changelog = path.join(root, "CHANGELOG.md");
  if (fs.existsSync(changelog)) {
    const text = fs.readFileSync(changelog, "utf8");
    const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    add(new RegExp(`^## \\[${escaped}\\]`, "m").test(text), `CHANGELOG.md has a "## [${version}]" section`);
  } else {
    results.push({ ok: true, what: "CHANGELOG.md not present: changelog check skipped", skipped: true });
  }
  // both pages are in the downloads themselves
  for (const page of ["docs/selected-campaigns.md", "docs/installer.md"]) {
    const file = path.join(root, page); if (!fs.existsSync(file)) continue;
    add(!/is published yet/.test(fs.readFileSync(file, "utf8")), `${page} does not say that nothing is published yet`);
  }
  return { version, results, ok: results.every(r => r.ok) };
}

if (require.main === module) {
  const ref = process.argv[2];
  if (!ref || process.argv.length > 3) { console.error("usage: node tools/ci/release-check.js <vX.Y.Z | X.Y.Z>"); process.exit(2); }
  const { results, ok } = releaseChecks(ref, path.resolve(__dirname, "..", ".."));
  for (const r of results) console.log(`${r.skipped ? "skip" : r.ok ? "ok  " : "FAIL"} ${r.what}`);
  process.exitCode = ok ? 0 : 1;
}
module.exports = { releaseChecks, SEMVER };
