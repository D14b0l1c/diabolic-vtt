# Contributing to Diabolic VTT

By contributing original material you agree that software changes are licensed under MIT (`LICENSE`) and original campaign content under CC BY-NC 4.0 (`LICENSE-CONTENT`). SRD-derived material retains CC BY 4.0 and must carry the attribution in `LICENSE-SRD.md`, including when embedded in software. Third-party material retains its own terms. Contribute only material you have the right to redistribute under the applicable terms; record its source, permissions, license and modifications. Use only rules material from the official System Reference Document 5.1 (`LICENSE-SRD.md` names the source).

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

Run the current profile regression suite from the repository root with a compatible Node installation:

```sh
node --test app/tests/campaign-profiles.test.js
```

For application changes, build and run the example service:

```sh
docker compose --profile halloween up -d --build
```

Open http://localhost:30001 and smoke-test the affected DM and player workflows. Use a disposable game state or a separate test service and volume; do not delete a live game's data. Stop the service with docker compose --profile halloween down. Report only tests actually performed and their results. A successful build is not evidence of complete gameplay validation.

## Pull request checklist

- State whether the change affects a campaign or the VTT.
- Summarize changed files and intended behavior.
- Identify any configuration changes, compatibility risks or migrations.
- Report test commands, actual results and outstanding checks.
- Verify rights and attribution for added assets and rules text under applicable repository licenses.
- Exclude credentials, private player information, personal rulebook PDFs and saved game data.

The current tabletop preview is intended for trusted groups. Do not treat its role selector as authenticated authorization. See [networking guidance](docs/networking.md).

Maintainers decide when to merge and release changes. Campaign and application release decisions remain separate.
