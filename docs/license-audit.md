# Licensing audit

Baseline: `250ade5047f27279e2f91232a3a139dd3b5e2117`.

- All 262 tracked files enumerated; one PDF, the SRD 5.1. No other tracked PDF, common archive or font file found. Initial tree contained 134 tracked files and no PDF.
- 443 reachable commit metadata records enumerated. Path history queries returned no commits under root `books/` or `local-content/`; SRD PDF path has one introduction. This does not exclude renamed or deleted files elsewhere or unreachable commits.
- 70 image paths, 69 unique image blobs; map, monster, NPC and villain art directories originate in the initial commit; both cover paths were added later and share a blob. Authorship and permission remain pending; see `ASSET-LICENSES.md`.
- MIT text, CC license designation, SRD attribution, README, contribution policy, Git exclusions, server imports, container configuration and catalog README inspected. No independent byte comparison of the SRD PDF or passage-by-passage comparison with official source performed.
- Docker build context changed to repository root with an allowlist; license notices copied into `/app/licenses/`. Campaign remains a read-only mount and is not baked into the image. Build and regression tests remain pending.

## Release gates

Run from a full clone: `git log --all --full-history --name-only --format= -- '*.pdf' '*.PDF' '*.epub' '*.zip' '*.7z' '*.rar'` and `git rev-list --objects --all`; inspect unexpected historical paths and binary objects, compare the SRD PDF with the official download, and review non-SRD text and asset provenance. These commands are follow-up checks, not evidence that they have been run. Confirm rights for all assets and contributor changes, inventory the exact base image and its licenses, build the container, confirm `/app/licenses/` contains all four notices, and run the full Node regression suite. Do not certify copyright compliance or publish a formal release while material rights questions remain unresolved.
