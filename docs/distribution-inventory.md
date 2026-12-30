# Distribution inventory

What a host downloads today, what each official campaign weighs, and whether each one can be handed out alone. This is the baseline for separate campaign downloads; nothing here changes how the tabletop is installed.

```sh
node tools/distribution/inventory.js            # the report
node tools/distribution/inventory.js --json     # the same as JSON
node tools/distribution/inventory.js --check    # exit 1 when there is a problem
```

The official campaigns are the packs `docker-compose.yml` mounts under `/packs`, so there is no second list. The report exports each pack, imports it into a temporary library and compares the result with the mounted original. `app/tests/distribution-inventory.test.js` runs it on every pull request.

These are problems, because each would break a separate download:

- a file the export leaves out that is not in the tool's list of accepted omissions (hidden files are only counted, because the tabletop never reads them);
- JSON that names a file the pack does not hold, or spells it in another case;
- a link into another campaign;
- two file names that differ only in case;
- a ZIP the import refuses, or one whose id, title, features, vision at the start, colours or files come back different.

## Measured on 28 December 2026

Commit `7208e0c`. Sizes are bytes; run the report for current numbers.

| Part | Files | On disk | As a ZIP | Share of the import limit |
|---|---:|---:|---:|---:|
| Application (what the image copies from `app/`) | 235 | 9 102 174 | not packed | |
| Halloween Haunted Mansion | 342 | 40 450 122 | 37 788 789 | 18.9 % |
| Winter Wonderland | 711 | 202 533 956 | 198 992 505 | 99.5 % |
| Starter Campaign | 13 | 28 910 | 28 582 | under 0.1 % |

- The whole repository as one ZIP (`git archive --format=zip`) is 244 501 421 bytes.
- The base image the build pulls is 63 064 948 bytes compressed on amd64 and 68 180 742 on arm64, added up from the layer sizes in its registry manifests. The application's own image was not built or measured.

## Findings

1. **Each campaign stands on its own.** No campaign links to another, no file is shared between campaigns or with the application, and every file their JSON names is there. All three import with the same files, id, title, features and colours.
2. **Winter Wonderland is 1 007 495 bytes below the 200 000 000-byte import limit.** One more large picture makes its ZIP impossible to import. `Artwork/` holds 172 341 194 of its bytes. Another 3 480 672 bytes are second copies of a picture the pack already has.
3. **The same campaign gave a different ZIP in another time zone.** `exportZip` wrote a fixed date but read it in local time. Corrected since.
4. **Halloween has no `campaign.json`.** The export writes one with every feature on, as the pack plays, but left out `visionAtStart`: a new game of the imported copy started with vision off, and one of the mounted pack with vision on. **Duplicate** did the same. Corrected since. Its id and title come from the folder name it is mounted under, so that name must stay `halloween-haunted-mansion`.
5. **Two Halloween files are left out of its export:** `Planning/Views/Lairs.base` and `Planning/Views/Monsters.base`. They are views of a note-taking tool that the tabletop never reads, and are the only accepted omissions.
6. **Halloween's creatures use all 20 creature profiles in `app/monster-profiles/`.** The application must keep them, or the pack must bring its own, before the application is made smaller.
7. **No pack holds the licence notices.** They are at the repository root. The import refuses `LICENSE` and `LICENSE-CONTENT` inside a campaign because they have no file extension, so a [campaign download](campaign-downloads.md) carries them in `licenses/`, those two with a `.txt` ending.
8. **Halloween and Winter Wonderland have no description,** so the Start list shows only their titles.
