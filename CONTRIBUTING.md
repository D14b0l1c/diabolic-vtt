# Contributing to Diabolic VTT

By contributing you agree that software changes are licensed under MIT (`LICENSE`) and campaign content under CC BY-NC 4.0 (`LICENSE-CONTENT`). Use only rules material from the official System Reference Document 5.1 (`LICENSE-SRD.md` names the source).

Contributions are welcome to both campaign content and the tabletop application. Begin with the [campaign authoring guide](docs/campaign-authoring.md) and [architecture guide](docs/architecture.md).

## Choose a workstream

| Workstream | Branch convention | Scope |
|---|---|---|
| Campaign | dev/campaign-<topic> | Campaign vaults, rules, narrative, encounters, maps, tokens and guides |
| VTT | dev/vtt-<topic> | Application, reusable engine capabilities, regression tests and infrastructure |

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

Prefer reusable configuration and general-purpose mechanics rather than campaign-specific conditionals. Preserve existing behavior and state compatibility unless a reviewed migration explicitly changes it. Document configuration, state changes and failure modes. Avoid adding dependencies without a clear need. Keep feature implementation and campaign content in separate pull requests.

## Verification

Run the full regression suite from the repository root with a supported Node version (22 or 24; 26 is being validated):

```sh
node --test app/tests/*.test.js
```

While working, run the tests for the area you changed (for example `node --test app/tests/campaign-profiles.test.js`), then the full suite before you open a pull request.

### Continuous integration

Every pull request and every push to main runs `.github/workflows/ci.yml`. A pull request is ready to merge only when every job is green. Each job runs a command you can run yourself from the repository root, so a local run gives the same result:

| CI job | Local command |
|---|---|
| Node 22 and 24 tests (Node 26 runs too, allowed to fail until the Node 26 upgrade) | `node --test app/tests/*.test.js` |
| Startup smoke test (no container) | `node tools/ci/smoke-health.js --server` |
| Publication tool tests (Python 3.11 to 3.14 on Linux and 3.14 on Windows; 3.15 runs too, allowed to fail) | `python -I -m unittest discover -s tools/tests -v` |
| Container build and smoke test | `docker build -t diabolic-vtt:local-check app`, run it on a spare port with a throwaway volume, then `node tools/ci/smoke-health.js --url http://127.0.0.1:<port>` |

A failing test fails its job. Jobs marked "allowed to fail" show their result without blocking a merge; each becomes required once its toolchain upgrade lands. `tools/ci/smoke-health.js` waits for `GET /api/health` to answer 200 with `"ok": true` and checks `GET /api/version`; it exits 1 if the server is not healthy in time. The container job uses its own container, port and volume and removes them afterwards; never point it at a live game.

The workflows are read-only: they ask only for `contents: read`, use no secrets, drop the checkout token, pin every action to a full commit SHA (the version is in a comment), and never push, tag, publish an image or create a release. `app/tests/ci-pipeline.test.js` checks those rules and fails if a workflow breaks them.

`.github/workflows/release.yml` runs when a `vX.Y.Z` tag is pushed, or by hand with a version. It runs `node tools/ci/release-check.js <version>` (SemVer, the version in `app/package.json` and a `CHANGELOG.md` section must agree), the whole CI workflow, and a build and smoke test of the image with that version. It verifies only: maintainers tag and publish by hand after it passes.

`.github/dependabot.yml` opens grouped weekly update pull requests for the container base image and the workflow actions; they go through CI like any other change.

For application changes, also build and run the example service:

```sh
docker compose --profile halloween up -d --build
```

Open http://localhost:30001 and smoke-test the affected DM and player workflows. Use a disposable game state or a separate test service and volume; do not delete a live game's data. Stop the service with docker compose --profile halloween down. Report only tests actually performed and their results. A successful build is not evidence of complete gameplay validation.

## Pull request checklist

- State whether the change affects a campaign or the VTT.
- Summarize changed files and intended behavior.
- Identify any configuration changes, compatibility risks or migrations.
- Report test commands, actual results and outstanding checks. CI must be green.
- Verify rights and attribution for added assets and rules text under applicable repository licenses.
- Exclude credentials, private player information, personal rulebook PDFs and saved game data.

The current tabletop preview is intended for trusted groups. Do not treat its role selector as authenticated authorization. See [networking guidance](docs/networking.md).

Maintainers decide when to merge and release changes. Campaign and application release decisions remain separate.
