# Versioning

Diabolic VTT uses [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html). Several things in the repository carry a version, and each one moves on its own; this page says which number means what, where it lives and who changes it.

## Version domains

| Domain | Where it lives | Form | Changes when |
| --- | --- | --- | --- |
| Application | `app/package.json` `version` (the only source) | SemVer, e.g. `0.5.0`, `0.5.0-dev` | A release is cut (see [releasing](#releasing)) |
| HTTP API | The `/api/v1/` prefix, `"api"` in `GET /api/version` and the `API-Version` header of every `/api` answer | Major only: `1` | A route or answer changes in a way an existing client would notice |
| OpenAPI document | `app/openapi.json` `info.version` | SemVer whose major is the API generation: `1.0.0` | Minor or patch when the description of API v1 is revised (a route or field documented, wording corrected); major only with a new API generation |
| Campaign manifest schema | `version` in a campaign manifest, checked by `app/engine/campaign-manifest.js` | Integer: `1` | The manifest's fields change incompatibly |
| Campaign content files | `version` in `room-checks.json`, `room-scenes.json`, `rules-catalog.json` and each map configuration | Integer: `1` | That file's format changes incompatibly |
| Saved game | `state.json` in the data volume, or the same text in the database | Not versioned yet | A later change adds a schema number and upgrade steps; until then every format change must load older saves unchanged |
| Campaign pack | The campaign's own folder and tags `campaign/<name>/vX.Y.Z` | SemVer | The campaign's story, maps or content are released |
| Image | `diabolic-vtt:<application version>` | Same as the application | Never on its own: the image is the application release |
| Build id | The git commit the image was built from (`build` in `GET /api/version`, the `org.opencontainers.image.revision` label) | Full or short commit SHA | Every build |

The application version does not move when only a campaign pack changes, and a campaign release does not move the application version. The HTTP API major and the schema numbers are independent of the application version: 0.5.0, 0.6.0 and 1.0.0 can all serve API v1.

`info.version` in `app/openapi.json` is the revision of the API description, not the application version. Its major always equals the API generation (`1.x.y` describes `/api/v1/`). Adding an optional field to an answer (as `build` was added to `GET /api/version`) is a compatible change within v1.

## The HTTP API: v1 and its deprecation policy

Decided in roadmap Phase 7 (2026-12-18):

- **The generation.** The API is v1. Every route answers under `/api/<path>` and `/api/v1/<path>` alike (`/api/v1/game/...` only under its own name), and every `/api` answer carries the header `API-Version: 1`. `GET /api/version` says `"api":"1"`. A program pins itself to v1 by calling `/api/v1/...`.
- **What may change within v1.** Only what an existing client does not notice: a new route, a new action type, a new optional field in a request or an answer, a new error `code` on a status a route already had, a clearer `message`. `info.version` in `app/openapi.json` moves its minor for such a change (1.1.0 for Phase 7) and its patch for a correction of the description alone.
- **What needs v2.** Removing or renaming a route, an action, a field or an error `code`; changing a field's type or meaning; making an optional field required; changing a status. Such a change is made under `/api/v2/`, served beside v1 (never instead of it) for at least one minor application release, with the change in the changelog's notes for DMs and program authors.
- **Deprecation.** A feature that is to go is first marked `deprecated: true` in `app/openapi.json` and named in [the API reference](api.md#deprecated). It keeps working for the rest of v1. A request that uses it is answered as before, with the headers `Deprecation: true` and `Warning: 299 - "Deprecated: <what to send instead>."`, and the server logs the first use. It is removed only with v2.
- **Errors are part of the contract.** Every refusal is `{"error":{"code","message"}}`; programs test `code` and the status, never the words of `message`, which may be made clearer at any time.

## The application version

`app/package.json` holds the version and nothing else does by hand:

- `GET /api/version` reads it when the server starts.
- `app/Dockerfile` refuses to build when it is told a release version that is not the one in `app/package.json`, and writes the version and commit into the OCI labels `org.opencontainers.image.version` and `org.opencontainers.image.revision`.
- `docker-compose.yml` names the image `diabolic-vtt:<version>` and labels the container `diabolic.version`. These copies are checked, not trusted: `app/tests/version-consistency.test.js` and `python tools/release-version.py check` fail when any of them differs from `app/package.json`.

`python tools/release-version.py` prints the version; `check` checks every place that names it.

### Between releases

`main` always carries the next version with the `-dev` pre-release label, for example `0.5.0-dev` after 0.4.0. A `-dev` version is never tagged or released, so any server reporting one is a development build. `build` in `GET /api/version` names the commit when the image was built with one.

The label is dropped only in the release commit the maintainer tags, never on a branch before it, so `main` never reports a release version that has no tag (`tools/release-version.py check` and `app/tests/release-metadata.test.js` also refuse a release version without a dated changelog section). That commit changes the version in `app/package.json`, the image tag, the `APP_VERSION` build argument and the `diabolic.version` label in `docker-compose.yml`, and dates the changelog section. A server rebuilt before it runs the image `diabolic-vtt:X.Y.Z-dev`, one rebuilt from the tag runs `diabolic-vtt:X.Y.Z`: two names, so the earlier image stays on the machine for a rollback ([upgrade guide](upgrade-guide.md)). [release-readiness-v0.5.0.md](release-readiness-v0.5.0.md) is the checklist for the first release made this way, [release-readiness-v0.6.0.md](release-readiness-v0.6.0.md) the one for 0.6.0 and [release-readiness-v0.7.0.md](release-readiness-v0.7.0.md) the one for 0.7.0.

### Choosing the next number

While the application is below 1.0.0:

- **Minor** (`0.5.0` to `0.6.0`): a preview with new features, or any change a DM must act on (a saved game that needs an upgrade step, a changed setting, a removed feature).
- **Patch** (`0.5.0` to `0.5.1`): fixes only, with no action needed by the DM.

From 1.0.0 on, the usual SemVer rules apply: a major release for a change that breaks saved games, campaign packs or API clients, a minor release for new features, a patch release for fixes.

## Tags

- Application releases are tagged `vX.Y.Z` (for example `v0.5.0`) on the release commit on `main`.
- Campaign releases are tagged `campaign/<name>/vX.Y.Z` (for example `campaign/halloween-haunted-mansion/v1.0.0`).
- Tags are annotated (`git tag -a`), name the release in their message, and are never moved or deleted once pushed. A mistake is fixed by a new patch release.
- `v0.1.0` predates this policy: it marks the first Halloween Haunted Mansion content pack, not an application release. It is never moved. The application previews 0.1.0 to 0.4.0 were not tagged; their commits are listed in [CHANGELOG.md](../CHANGELOG.md).
- Only the maintainer creates and pushes tags.

## Releasing

The release steps are in [CONTRIBUTING.md](../CONTRIBUTING.md#releases). In short: move the `[Unreleased]` notes into the release's section of `CHANGELOG.md`, drop `-dev` from the version in `app/package.json` and the Compose file, run `tools/release-version.py check` and the full test suite, commit, tag, then set `main` to the next `-dev` version.
