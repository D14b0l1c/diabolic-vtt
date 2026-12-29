# Monster downloads

The monsters of a campaign as one file, for someone who wants the creatures without the adventure. **The tabletop cannot install such a file yet**: it can be built, checked and kept. To play these monsters now, use their campaign.

| File | Monsters | Taken from | License |
|---|---:|---|---|
| `winter-wonderland-monsters.json` | 23 | `campaigns/winter-wonderland/content/monster-profiles/` | CC BY-NC 4.0 |
| `halloween-haunted-mansion-monsters.json` | 20 | `app/monster-profiles/` | CC BY-NC 4.0 |

`tools/distribution/build-release.js --monsters` makes them with the other [release files](release-downloads.md); a release leaves them out until the tabletop can install them. The code is `tools/distribution/monster-collections.js`. The contents, version and license come from `app/engine/built-in-packs.js`.

## What is in one

A collection in the format of the [content contract](engineering/content-contract.md#monsters). Each monster is its whole profile, unchanged, so its numbers still grow with the party's level. Nothing is worked out for one level.

Not in it: pictures and tokens, lore, loot, encounters and the DM's notes. They stay with the campaign. A path in a profile, such as `note` or `token`, still means a file of that campaign.

The Halloween monsters are part of the application and stay there. The file is a copy made for the download.

## Which version it is

- `packVersion` is written by hand in `app/engine/built-in-packs.js` and raised when a monster changes. A test fails when the monsters no longer are what their version was.
- `digest` in the catalog names the exact content, however the file is laid out. Compare a collection with an installed one by it. `sha256` is the checksum of the file.

A collection is not made when a monster does not play at every level, when the contract's check finds anything, or when its license does not let it be passed on.
