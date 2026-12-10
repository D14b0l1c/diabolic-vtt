"use strict";
// The application version (docs/versioning.md). app/package.json is its only source. A build can mark itself with two
// optional values: APP_VERSION, the version it was built as (the package.json version, optionally with +build metadata),
// and APP_BUILD, the commit it was built from. An APP_VERSION that names another version is a wrong build: the image build
// refuses it (checkBuild, run by Dockerfile), and a server started with one reports the package.json version and warns.

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const BUILD = /^[0-9A-Za-z][0-9A-Za-z.-]{0,63}$/;

const clean = v => String(v == null ? "" : v).trim();

// { version, build, problem }: version is always packageVersion; build is APP_BUILD, else the +metadata of a matching
// APP_VERSION, else null; problem is a sentence when APP_VERSION or APP_BUILD cannot be accepted, else null.
function resolveVersion({ packageVersion, appVersion, appBuild } = {}) {
  if (typeof packageVersion !== "string" || !SEMVER.test(packageVersion) || packageVersion.includes("+"))
    throw new TypeError("app/package.json has no valid version: " + packageVersion);
  const given = clean(appVersion), b = clean(appBuild);
  let build = null;
  const problems = [];
  if (given) {
    const m = SEMVER.exec(given);
    if (!m || given.split("+")[0] !== packageVersion)
      problems.push("APP_VERSION " + JSON.stringify(given.slice(0, 80)) + " is not this app's version " + packageVersion + " (app/package.json)");
    else if (m[5]) build = m[5];
  }
  if (b) {
    if (BUILD.test(b)) build = b;
    else problems.push("APP_BUILD " + JSON.stringify(b.slice(0, 80)) + " is not a commit or build id");
  }
  return { version: packageVersion, build, problem: problems.length ? problems.join("; ") : null };
}

// For the image build: exits 1 with the reason when APP_VERSION or APP_BUILD contradicts package.json.
function checkBuild(env = process.env, pkg = require("./package.json")) {
  const r = resolveVersion({ packageVersion: pkg.version, appVersion: env.APP_VERSION, appBuild: env.APP_BUILD });
  if (r.problem) { console.error("Refusing to build: " + r.problem + "."); process.exit(1); }
  console.log("Diabolic VTT " + r.version + (r.build ? " (build " + r.build + ")" : ""));
  return r;
}

module.exports = { SEMVER, resolveVersion, checkBuild };
