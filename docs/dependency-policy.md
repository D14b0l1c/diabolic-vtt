# Dependency policy

Diabolic VTT runs on Node.js and its standard library alone. The server, the engine modules, the browser client and the test suite have **no third-party npm packages**, and the repository tools are Python standard library only. This keeps a home server small, auditable and able to run offline for years without a supply chain to watch.

## The rule

- **Zero runtime dependencies by default.** `app/package.json` has no `dependencies` and no `devDependencies`. A test (`app/tests/release-metadata.test.js`) fails if either appears without the steps below.
- **Built-in first.** Use `node:` modules (`node:http`, `node:test`, `node:crypto`, `node:fs`, ...) and browser APIs before reaching for a package. A few dozen lines of our own, with tests, usually beat a package.
- **Supported runtimes** are the Node.js lines in `app/package.json` `engines` (`^22 || ^24 || ^26`) and the image's base, Node 26 LTS on Alpine (`node:26.15.0-alpine3.25`, pinned by digest in `app/Dockerfile`). Do not use a Node API that the oldest supported line lacks.

### node:sqlite

`node:sqlite` is part of Node.js, so it is not a dependency, but it is younger than the rest and not the same on every line. Only `app/storage/` uses it, and only the experimental switch and the commands in `tools/` load it ([SQLite foundation](engineering/sqlite-foundation.md)). SQLite 3.51.3 or newer is needed.

| Node.js line | Status of the module | First release with SQLite 3.51.3 |
| --- | --- | --- |
| 22 | Absent before 22.5, behind a flag before 22.13, backup from 22.16. Experimental: loading it prints a warning | 22.22.3 |
| 24 | Experimental before 24.15, a release candidate since | 24.15.0 |
| 26 | Release candidate | 26.0.0 |

## Adding a dependency anyway

A dependency is accepted only when all of these are in the same pull request:

1. **A written reason** in the pull request and in this file's register below: what it does, why the standard library is not enough, and what we would do if it were abandoned.
2. **A licence review.** The package and everything it pulls in must be under a licence compatible with MIT distribution (MIT, ISC, BSD-2/3-Clause, Apache-2.0 or similar). No copyleft licences in the server image, and no packages without a licence.
3. **A maintenance review.** Recent releases, more than one maintainer or an active organisation, a published security policy, and a small transitive tree. Note the number of transitive packages.
4. **A committed lockfile.** `app/package-lock.json` is committed and installs use `npm ci`, never `npm install`, so every build gets the same bytes.
5. **Kept out of the production image** unless it is needed at run time. Build and test tools are `devDependencies`, installed only in a build stage or on a contributor's machine; the image copies `server.js`, `package.json` and the app folders, not `node_modules` from a development install.
6. **A version bump note** in `CHANGELOG.md` under `[Unreleased]`, in a "Dependencies" line.

Removing a dependency needs no review beyond the usual tests.

## Updates

- Base image and CI action updates are proposed by automated update pull requests and reviewed like any other change. For the base image these are patch, minor and digest updates within Node 26; a new Node major is never proposed automatically (`.github/dependabot.yml` ignores it). The base image tag is part of the app release (see [versioning](versioning.md)).
- A Node.js major upgrade changes `engines` and the image base together, in one reviewed change, with the full test suite run on every supported line.
- Security fixes to a dependency go out as a patch release of the app.

What the image is built on (Node.js, npm and the Alpine packages) is not in this register. A tool lists it from the image itself: [what is in the image](image-contents.md).

## Register

| Package | Version | Licence | Runtime or dev | Reason | Reviewed |
| --- | --- | --- | --- | --- | --- |
| (none) | | | | | |
