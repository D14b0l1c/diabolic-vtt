# Asset licenses and provenance register

This register lists every image and document asset tracked under `app/`, `assets/` and `campaigns/`, grouped by folder. Files in one folder that share a source and license are counted on one row and described by their file name pattern. It answers the provenance register recommended in the Halloween acceptance results (decision D3): which files, what they show, when they entered the repository and how they were made.

`app/tests/license-notices.test.js` compares the counts with the tracked files: adding, removing or moving an asset means updating its row here.

## Rules for new assets

- Every campaign image is a new image made for this project. Nothing may be sourced, copied, traced or adapted from someone else's work.
- Before an asset is committed, add or update its row: folder, count, file pattern, subject, how it was made and its license.
- An asset found to come from somewhere else is replaced, and its row corrected, before the next release.
- Rulebook PDFs, art taken from rulebooks and anything else under `books/` or `local-content/` never enter the repository.

## Licenses used

| Short name | Terms |
|---|---|
| CC BY-NC 4.0 | Original artwork created for this project, under [LICENSE-CONTENT](LICENSE-CONTENT) |
| MIT | Original software, under [LICENSE](LICENSE) |
| CC BY 4.0 | The System Reference Document 5.1, with the attribution in [LICENSE-SRD.md](LICENSE-SRD.md) |

## Application and project files

| Folder | Files | Pattern | Subject | How it was made | License | First added |
|---|---|---|---|---|---|---|
| `app/catalogs/srd-5.1/` | 1 | `SRD_CC_v5.1.pdf` | System Reference Document 5.1 | Official document by Wizards of the Coast LLC, included unmodified | CC BY 4.0 | 2026-12-07 |
| `app/client/` | 2 | `diabolic-vtt-cover.webp`, `minion.svg` | Project cover shown by the client; minion token icon | Cover: original artwork created for this project (same file as `assets/diabolic-vtt-cover.webp`). Icon: hand-written SVG markup | Cover: CC BY-NC 4.0. Icon: MIT | 2026-12-06 to 2026-12-10 |
| `app/client/map-kits/expedition-kit/1.0.0/` | 28 | `<thing>.png` | The expedition art kit for drawn rooms: space, sky, snow, sea bed, caves and ships | Drawn by `tools/draw_expedition_kit.js` from its own shapes and noise | MIT | 2026-12-28 |
| `app/client/map-kits/harbor-kit/1.0.0/` | 31 | `<thing>.png` | The harbor art kit for drawn rooms: grounds, floors, walls, doors, a window and furniture | Drawn by `tools/draw_map_kit.js` from its own shapes and noise | MIT | 2026-12-28 |
| `assets/` | 1 | `diabolic-vtt-cover.webp` | Project cover | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-10 |

## Halloween Haunted Mansion (`campaigns/halloween-haunted-mansion/`)

| Folder | Files | Pattern | Subject | How it was made | License | First added |
|---|---|---|---|---|---|---|
| `campaigns/halloween-haunted-mansion/Handouts/` | 1 | `Mansion Cover.webp` | Campaign cover | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-06 |
| `campaigns/halloween-haunted-mansion/Handouts/images/Candy/` | 22 | `Candy of <name>.webp` (11), `Trick of <name>.webp` and `<name> Trick.webp` (11) | Candy and trick handout cards | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-11 |
| `campaigns/halloween-haunted-mansion/Handouts/images/Essences/` | 20 | `Essence of <name>.webp` | Essence handout cards | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-11 |
| `campaigns/halloween-haunted-mansion/Lairs/images/` | 21 | `<NN> <lair> map.jpg` (15) or `.webp` (6), `00` to `20` | Start map and the twenty lair battle maps | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-05 |
| `campaigns/halloween-haunted-mansion/Monsters/images/` | 40 | `<monster>.webp` (20 portraits), `<monster> token.png` (20 tokens) | The twenty lair monsters | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-05 |
| `campaigns/halloween-haunted-mansion/NPCs/images/` | 4 | `<NPC>.jpg` (2 portraits), `<NPC> token.png` (2 tokens) | The two non-player characters | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-05 |
| `campaigns/halloween-haunted-mansion/Villain/images/` | 2 | `<villain>.jpg` (portrait), `<villain> token.png` (token) | The campaign villain | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-05 |

## Winter Wonderland (`campaigns/winter-wonderland/`)

| Folder | Files | Pattern | Subject | How it was made | License | First added |
|---|---|---|---|---|---|---|
| `campaigns/winter-wonderland/Artwork/` | 22 | `<subject>.png` (16), `<subject> - runtime.webp` (6) | Location concepts, village overviews, character art and comparison sheets | Original artwork created for this project; each `- runtime.webp` file is a copy of the `.png` of the same name, prepared for use in play | CC BY-NC 4.0 | 2026-12-09 to 2026-12-12 |
| `campaigns/winter-wonderland/Artwork/Manuscript covers/` | 31 | `<title>.png` | Covers of the in-world manuscripts | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-09 to 2026-12-15 |
| `campaigns/winter-wonderland/Artwork/Monster concepts/` | 5 | `<element>.png` | One concept sheet per element | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-09 |
| `campaigns/winter-wonderland/Artwork/Monsters/` | 26 | `<monster>.png` | The twenty campaign monsters and the six Corrupted Elf form cards | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-09 to 2026-12-15 |
| `campaigns/winter-wonderland/Artwork/Relics/` | 10 | `<relic>.png` | The ten relics | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-09 |
| `campaigns/winter-wonderland/Artwork/Scenes/` | 42 | `<scene>.png` | Scene art and battle maps | Original artwork created for this project | CC BY-NC 4.0 | 2026-12-12 to 2026-12-15 |
| `campaigns/winter-wonderland/Artwork/Tokens/Air/` | 10 | `<monster> - Token.png` (5), `<monster> - Token - 512.webp` (5) | Air monster tokens, with the Corrupted Elf in that form | Original artwork created for this project; each `- 512.webp` file is a 512-pixel copy of the `.png` token of the same name | CC BY-NC 4.0 | 2026-12-11 to 2026-12-12 |
| `campaigns/winter-wonderland/Artwork/Tokens/Characters/` | 13 | `<character> - Token.png` (6), `<character> - Token - 512.webp` (7) | Character tokens, with the Stranded Courier | Original artwork created for this project; each `- 512.webp` file is a 512-pixel copy of the `.png` token of the same name, and `The Mother of Winter - Token - 512.webp` is the same picture as `Morvanna - Token - 512.webp`, named by her title for the token on the throne map | CC BY-NC 4.0 | 2026-12-10 to 2026-12-17 |
| `campaigns/winter-wonderland/Artwork/Tokens/Convergence/` | 2 | `<monster> - Token.png` (1), `<monster> - Token - 512.webp` (1) | Token of the Corrupted Elf in its Convergence form | Original artwork created for this project; each `- 512.webp` file is a 512-pixel copy of the `.png` token of the same name | CC BY-NC 4.0 | 2026-12-11 to 2026-12-12 |
| `campaigns/winter-wonderland/Artwork/Tokens/Earth/` | 10 | `<monster> - Token.png` (5), `<monster> - Token - 512.webp` (5) | Earth monster tokens, with the Corrupted Elf in that form | Original artwork created for this project; each `- 512.webp` file is a 512-pixel copy of the `.png` token of the same name | CC BY-NC 4.0 | 2026-12-12 |
| `campaigns/winter-wonderland/Artwork/Tokens/Fire/` | 10 | `<monster> - Token.png` (5), `<monster> - Token - 512.webp` (5) | Fire monster tokens, with the Corrupted Elf in that form | Original artwork created for this project; each `- 512.webp` file is a 512-pixel copy of the `.png` token of the same name | CC BY-NC 4.0 | 2026-12-11 to 2026-12-12 |
| `campaigns/winter-wonderland/Artwork/Tokens/Neutral/` | 2 | `<monster> - Token.png` (1), `<monster> - Token - 512.webp` (1) | Token of the Corrupted Elf with no form; its runtime copy is in `Monsters/images/` | Original artwork created for this project; the `- 512.webp` file is a 512-pixel copy of the `.png` token of the same name | CC BY-NC 4.0 | 2026-12-18 |
| `campaigns/winter-wonderland/Artwork/Tokens/Spirit/` | 10 | `<monster> - Token.png` (5), `<monster> - Token - 512.webp` (5) | Spirit monster tokens, with the Corrupted Elf in that form | Original artwork created for this project; each `- 512.webp` file is a 512-pixel copy of the `.png` token of the same name | CC BY-NC 4.0 | 2026-12-11 to 2026-12-12 |
| `campaigns/winter-wonderland/Artwork/Tokens/Water/` | 10 | `<monster> - Token.png` (5), `<monster> - Token - 512.webp` (5) | Water monster tokens, with the Corrupted Elf in that form | Original artwork created for this project; each `- 512.webp` file is a 512-pixel copy of the `.png` token of the same name | CC BY-NC 4.0 | 2026-12-12 |
| `campaigns/winter-wonderland/Lairs/images/` | 31 | `<room> map.webp` | Room maps prepared for use in play: tactical battle maps, the village travel overview and the Archives navigation map | Original artwork created for this project; each file is a copy of a map in `Artwork/Scenes/`, prepared for use in play | CC BY-NC 4.0 | 2026-12-15 to 2026-12-16 |
| `campaigns/winter-wonderland/Monsters/images/` | 53 | `<monster> token.webp` (27), `<monster>.webp` (26) | The neutral Corrupted Elf token, the six Corrupted Elf form tokens and the 20 district creature and guardian tokens, and their cards, prepared for use in play | Original artwork created for this project; each token is a copy of the `- Token - 512.webp` token of the same name in `Artwork/Tokens/` (the neutral one of `Artwork/Tokens/Neutral/Corrupted Elf - Token - 512.webp`), and each card a 1024-pixel WebP copy of the card of the same name in `Artwork/Monsters/` | CC BY-NC 4.0 | 2026-12-15 to 2026-12-18 |
| `campaigns/winter-wonderland/NPCs/images/` | 8 | `<character> token.webp` (6), `<character>.webp` (2) | The five key character tokens and the Stranded Courier, and the Morvanna and Cursed Santa cards, prepared for use in play | Original artwork created for this project; each token is a copy of the `- Token - 512.webp` token of the same name in `Artwork/Tokens/Characters/`, and each card a 1024-pixel WebP copy of the card of the same name in `Artwork/` | CC BY-NC 4.0 | 2026-12-16 to 2026-12-18 |

Total: 468 files.

## Notes

- "First added" is the date the files first appear in this repository's history, not necessarily the date they were made.
- `app/client/diabolic-vtt-cover.webp` and `assets/diabolic-vtt-cover.webp` are the same file (identical Git blob).
- Campaign art is not built into the container image: the image holds only the `app/` files. Campaign folders are mounted read-only at run time.
- No third-party source has been identified for any listed image. The early history of the oldest Halloween files cannot be fully verified from the repository alone; any image later found to be external is replaced under the rules above.
