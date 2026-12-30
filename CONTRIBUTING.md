# Contributing to Diabolic VTT

By contributing original material you agree that software changes are licensed under MIT (`LICENSE`) and original campaign content, the monsters in `app/monster-profiles/` too, under CC BY-NC 4.0 (`LICENSE-CONTENT`). SRD-derived material stays under CC BY 4.0 and keeps the attribution in `LICENSE-SRD.md`, also when it is embedded in software. Contribute only material you have the right to share under these terms. Every new image is original artwork created for this project and gets a row in `ASSET-LICENSES.md` (folder, count, subject, how it was made, license); a new third-party component is listed in `THIRD-PARTY-NOTICES.md`. Use only rules material from the official System Reference Document 5.1 (`LICENSE-SRD.md` names the source).

Contributions are welcome to both campaign content and the tabletop application. Begin with the [campaign authoring guide](docs/campaign-authoring.md) and [architecture guide](docs/architecture.md).

## Choose a workstream

| Workstream | Branch convention | Scope |
|---|---|---|
| Campaign | dev/campaign-<topic> | Campaign vaults, rules, narrative, encounters, maps, tokens and guides |
| VTT | dev/vtt-<topic> | Application, reusable engine capabilities, regression tests and infrastructure |

Maintainers may gather several reviewed campaign branches into an integration branch named `campaign/<topic>` before it is merged to main.

Keep these changes independent. A campaign mechanic requiring new engine behavior should have a separate application change with its own tests. Use descriptive, neutral branch names and commit messages. Do not add tool-generated attribution or unrelated metadata.

## Fork and develop locally

Fork the repository on GitHub, clone your fork and configure an upstream remote if needed. Substitute your GitHub username:

```sh
git clone https://github.com/YOUR-USERNAME/diabolic-vtt.git
cd diabolic-vtt
git remote add upstream https://github.com/D14b0l1c/diabolic-vtt.git
git fetch upstream
git switch main
git merge --ff-only upstream/main
git switch -c dev/campaign-my-adventure
```

If the upstream remote already exists, inspect it rather than adding it again. If the fast-forward merge fails, reconcile your fork's changes deliberately; do not force-reset or overwrite local work. For application changes use a fresh dev/vtt-<topic> branch instead. Keep main stable and submit changes for review through a pull request. Do not merge another contributor's work without authorization.

## Campaign contributions

Create a separate campaign directory for a new adventure. Preserve existing campaign assets and saved games. Document the rules edition, supported character levels, required engine features, manual DM procedures and known limitations. Separate player-facing documents from DM-only notes. Check links, map dimensions, token references and consistency between encounter mechanics and monster definitions. Do not include real player information or private notes in a public fork.

## VTT contributions

Prefer reusable configuration and general-purpose mechanics rather than campaign-specific conditionals. Preserve existing behavior and state compatibility unless a reviewed migration explicitly changes it. Document configuration, state changes and failure modes. The application has no third-party npm dependencies; adding one needs the review in the [dependency policy](docs/dependency-policy.md). Do not change the version in `app/package.json` in a feature branch: add a line under `[Unreleased]` in [CHANGELOG.md](CHANGELOG.md) instead. Keep feature implementation and campaign content in separate pull requests.

## Verification

Run the full regression suite from the repository root with a supported Node version (22, 24 or 26; the image runs Node 26):

```sh
node --test app/tests/*.test.js
```

While working, run the tests for the area you changed (for example `node --test app/tests/campaign-profiles.test.js`), then the full suite before you open a pull request.

### Continuous integration

Every pull request and every push to main runs `.github/workflows/ci.yml`, and it also runs every night. A pull request is ready to merge only when every required job is green:

- Node 22, 24 and 26: the regression suite, the storage suite, then the startup smoke test.
- Node 24, in three parts: every test that starts a server, with the server [playing from the database](docs/engineering/sqlite-foundation.md#playing-from-the-database).
- Python 3.11, 3.12, 3.13 and 3.14 on Linux, and 3.14 on Windows: the publication tool tests.
- The database on Windows (Node 24): the storage suite, then the [way to the database and back](docs/engineering/switching-to-the-database.md) in PowerShell.
- The security suite and the performance suite, each one file at a time ([system acceptance plan](docs/system-acceptance-plan.md)).
- The assurance gate: no test in those suites is skipped, and every `todo` test names an open finding of the plan.
- Campaign integrity: the Halloween campaign's Devil's Die doors, room setups and pictures, candy and Essence cards and links all resolve, and a repeat publication keeps the whole structure ([Halloween test plan](docs/halloween-test-plan.md)).
- The container build and smoke test (on Node 26, the image's runtime): the image is built with the commit, started on a throwaway volume, `GET /api/health` must answer and `GET /api/version` must report the version and the commit, and the image's own health check must turn healthy. The [release files](docs/release-downloads.md) are made as a draft and checked, and the same image is started with one of their campaign ZIPs, with none, and with the full download's. The [installer](docs/installer.md) in the image changes the campaigns of a temporary folder and goes back. Then the Docker part of [Switching to the database](docs/engineering/switching-to-the-database.md) is done from start to finish with the commands of that page.

The endurance job (a 15 000-action session, the performance suite three times in a row, and the Halloween play-through five times side by side) runs only on the nightly schedule or when started by hand. It is not a merge check; a failure is investigated and recorded as a finding in the system acceptance plan.

Python 3.15 also runs, marked "allowed to fail": its result is shown but does not block a merge. Documentation-only changes run the same jobs, because some regression tests read the documents (the changelog, the release steps and the links between them). Each job runs a command you can run yourself from the repository root, so a local run gives the same result:

| CI job | Local command |
|---|---|
| Node 22, 24 and 26 tests | `node --test app/tests/*.test.js` |
| Tests on the database | `node app/tests/on-database/run.js`, or a part of them with `--part 1/3` |
| Startup smoke test (no container) | `node tools/ci/smoke-health.js --server` |
| Publication tool tests (Python 3.11 to 3.14 on Linux and 3.14 on Windows; 3.15 runs too, allowed to fail) | `python -I -m unittest discover -s tools/tests -v` |
| Database on Windows | `node --test --test-concurrency=4 app/tests/storage/*.test.js`, and `./tools/ci/database-switch.ps1` in a throwaway checkout |
| Security suite | `node --test --test-concurrency=1 app/tests/security/*.test.js` |
| Performance suite | `node --test --test-concurrency=1 app/tests/performance/*.test.js` (on a quiet machine: the targets are timings) |
| Assurance gate | `node tools/ci/assurance-gate.js` |
| Campaign integrity | `node --test app/tests/campaign-integrity.test.js app/tests/die-numbered-lairs.test.js app/tests/shipped-room-setups.test.js app/tests/halloween-maps.test.js app/tests/halloween-game-concepts.test.js`, `python -I tools/validate_public.py campaigns/halloween-haunted-mansion` and `python -I -m unittest discover -s tools/tests -p test_export_public.py -v` |
| Container build and smoke test | `docker build --build-arg GIT_COMMIT=<first 12 characters of the commit> --build-context licenses=. -t diabolic-vtt:local-check app` from the repository root, run it on a spare port with a throwaway volume, then `node tools/ci/smoke-health.js --url http://127.0.0.1:<port> --expect-build <the same 12 characters>` |
| The way to the database and back, with Docker | `node tools/ci/docker-switch.js` (about two minutes, port 30000; it does nothing when an installation is there, and removes what it made) |
| Endurance (nightly, not a merge check) | `ENDURANCE_ACTIONS=15000 node --test --test-concurrency=1 app/tests/security/long-session.test.js`, then the performance suite three times |

A failing test fails its job. Jobs marked "allowed to fail" show their result without blocking a merge; each becomes required once its toolchain upgrade lands. Each job's summary names the commit it tested. `tools/ci/smoke-health.js` waits for `GET /api/health` to answer 200 with `"ok": true` and checks `GET /api/version` (with `--expect-build`, that it reports that commit); it exits 1 if the server is not healthy in time.

A finding of the system acceptance plan that is not fixed yet is documented in its Findings table and may keep a `todo` test that names it (`todo: "finding S5 is open"`); it is never skipped to make a run pass. Fixing it makes the `todo` test pass; then remove the `todo` mark and mark the finding fixed in the table. The container job uses its own container, port and volume and removes them afterwards; never point it at a live game.

The workflows are read-only: they ask only for `contents: read`, use no secrets, drop the checkout token, pin every action to a full commit SHA (the version is in a comment), and never push, tag, publish an image or create a release. `app/tests/ci-pipeline.test.js` checks those rules and fails if a workflow breaks them.

`.github/workflows/release.yml` runs when a `vX.Y.Z` tag is pushed, or by hand with a version. It runs `node tools/ci/release-check.js <version>` (SemVer, the version in `app/package.json` and a `CHANGELOG.md` section must agree), the whole CI workflow (the security, performance and campaign integrity jobs and the container smoke test included), `node tools/ci/assurance-gate.js --release` (an open critical or high finding in the system acceptance plan blocks the release), and a build and smoke test of the image with that version and commit. It verifies only: CI never tags, publishes or deploys; maintainers tag and publish by hand after it passes.

`.github/dependabot.yml` opens grouped weekly update pull requests for the container base image and the workflow actions; they go through CI like any other change.

For application changes, also build and run the example service:

```sh
docker compose up -d --build
```

Open http://localhost:30000 and smoke-test the affected DM and player workflows. Use a disposable game state or a separate test service and volume; do not delete a live game's data. Stop the service with docker compose down. Report only tests actually performed and their results. A successful build is not evidence of complete gameplay validation.

## Cleaning up branches

Delete a branch only after checking, one branch at a time, that its work is on `main`:

1. Fetch first (`git fetch origin --prune`).
2. Ancestry: `git merge-base --is-ancestor origin/<branch> origin/main` exits 0 when every commit of the branch is in `main`.
3. If it is not an ancestor (for example the work was squashed, rebased or cherry-picked), check patch equivalence: `git cherry origin/main origin/<branch>` lists each commit of the branch with `-` when an equivalent change is already in `main` and `+` when it is not. Delete the branch only when no line starts with `+`, or when every `+` commit has been reviewed and is known to be superseded.
4. Then delete that one branch (`git push origin --delete <branch>`). Record what was checked in the pull request or the maintainers' notes.

Never delete branches in bulk, by age, by name pattern or because they look stale: an old branch may hold work that is not on `main` yet. Never delete `main`, a branch with an open pull request, or a branch someone else is working on without asking them. Tags are never deleted (see [Releases](#releases)).

## Pull request checklist

- State whether the change affects a campaign or the VTT.
- Summarize changed files and intended behavior.
- Identify any configuration changes, compatibility risks or migrations.
- Report test commands, actual results and outstanding checks. CI must be green.
- Verify rights and attribution for added assets and rules text under applicable repository licenses.
- Exclude credentials, private player information, personal rulebook PDFs and saved game data.

The current tabletop preview is intended for trusted groups. Do not treat its role selector as authenticated authorization. See [networking guidance](docs/networking.md).

Maintainers decide when to merge and release changes. Campaign and application release decisions remain separate.

## Releases

Only a maintainer cuts a release and creates tags. [docs/versioning.md](docs/versioning.md) explains the version numbers; `app/package.json` is the only source of the application version, and `main` carries the next version with `-dev` (for example `0.5.0-dev`).

To release application version X.Y.Z from an up-to-date `main`:

1. On a branch `dev/vtt-release-X.Y.Z`, rename the `[X.Y.Z]` draft in `CHANGELOG.md` to `## [X.Y.Z] - <today's date>`, move every `[Unreleased]` entry into it, leave `[Unreleased]` empty, and update the comparison links at the bottom.
2. Set `"version": "X.Y.Z"` in `app/package.json`, and the image tag, the `APP_VERSION` build argument and the `diabolic.version` label in `docker-compose.yml`, to the same value.
3. Complete the X.Y.Z section of [docs/upgrade-guide.md](docs/upgrade-guide.md). For the first release with downloads, also take "is published yet" out of [selected campaigns](docs/selected-campaigns.md) and [the installer](docs/installer.md), and point both to the Releases page; the release check stops until that is done.
4. Run the checks and fix anything they report:

   ```sh
   python tools/release-version.py check
   node --test app/tests/*.test.js
   ```

5. Build the image on a disposable service, volume and port (never the live game's), and check that `GET /api/version` reports X.Y.Z and the commit, and that a copy of a real saved game loads.
6. Merge to `main`, then tag the merge commit with an annotated tag and push it: `git tag -a vX.Y.Z -m "Diabolic VTT X.Y.Z"` and `git push origin vX.Y.Z`. Never move or delete a pushed tag; fix a mistake with a patch release. When the release check has passed, the publishing waits for your approval and makes a draft release: [Publish a release](docs/publishing.md).
7. On `main`, set the next development version (for example `X.(Y+1).0-dev`) in `app/package.json` and `docker-compose.yml`, add an empty draft section for it to `CHANGELOG.md`, and commit.

A campaign release is tagged `campaign/<name>/vX.Y.Z` and does not change the application version.
