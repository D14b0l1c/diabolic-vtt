# Release downloads

`tools/distribution/build-release.js` makes the files of a release in one folder and checks them. It publishes nothing. For a release the publishing job calls it ([publish a release](publishing.md)); by hand it is for trying out.

| File | For |
|---|---|
| `<id>.zip` | One campaign ([campaign downloads](campaign-downloads.md)) |
| `diabolic-vtt-campaigns-<version>.zip` | Every campaign ZIP, for someone who has the application |
| `diabolic-vtt-setup-<version>.zip` | A host who picks their campaigns: the Compose file, settings, the [installer](installer.md), instructions and an empty `packs` folder ([selected campaigns](selected-campaigns.md)) |
| `diabolic-vtt-full-<version>.zip` | A host who wants everything: the setup with every campaign already in `packs/` |
| `catalog-<version>.json` | Programs: the image, the commit, and each campaign's ruleset, pack schema, revision, sizes and checksum. The monster collections are in a list of their own, `collections`, with `"installable": false` |
| `diabolic-vtt-character-builder-<version>.html` | Players: the [Character Builder as one file](character-builder-file.md) |
| `diabolic-vtt-<version>.spdx.json` | Scanners: [what the image is built on](image-contents.md) |
| `diabolic-vtt-image-sources-<version>.tar` | Anyone: [the source code that goes with the image](image-contents.md#get-the-source-code) |
| `SHA256SUMS` | Checking a download: `sha256sum --check SHA256SUMS` |

`<id>-monsters.json`, the monsters of Winter Wonderland or Halloween without their campaign ([monster downloads](monster-downloads.md)), is made only with `--monsters`. The tabletop cannot install one yet, so a release leaves them out.

The setup and full downloads do not hold the application image. Docker downloads it at the first start. Files unpacked from a ZIP made here are not marked as programs, so the installer is started with `sh dvtt`, not `./dvtt`.

## Make and check them

From a clean checkout of the release's commit, once its image exists:

```sh
node tools/distribution/build-release.js --out <new folder outside the repository> --image <registry/name@sha256:digest> --manifest <list> --sources <source code>
node tools/distribution/build-release.js --verify <that folder>
```

`--verify` requires that:

- the folder holds exactly the files of the release, and each matches `SHA256SUMS` and the catalog;
- every campaign ZIP can be imported and mounted, and is the revision the catalog names;
- every choice of campaigns, from none to all, is listed as chosen;
- the list of what the image is built on is of this version and commit, and the Character Builder and the monster collections, if there are any, are of this checkout;
- the bundles are made of these campaign ZIPs and this checkout's files, byte for byte.

A catalog says `"draft": true` when the version is a development one, the image is named without its digest, `--manifest` or `--sources` is missing, or something was not committed. Do not publish a draft. CI makes and checks a draft on every pull request, and starts the image with campaigns from it.

A campaign's `revision` is the fingerprint of its content. It changes when the campaign does and stays the same when a release leaves the campaign alone.

## Sizes

Measured on 30 December 2026 with a draft of 1.1.0-dev, in bytes:

| Download | Size |
|---|---:|
| Starter Campaign | 36 788 |
| Halloween Haunted Mansion | 37 814 559 |
| Winter Wonderland | 199 029 593 |
| Halloween's monsters alone (`--monsters`) | 125 155 |
| Winter's monsters alone (`--monsters`) | 240 874 |
| All campaigns | 236 890 388 |
| Setup, no campaign | 25 754 |
| Full, without the image | 236 947 782 |
| Character Builder as one file | 1 493 032 |
| What the image is built on | 131 834 |
| The source code that goes with the image | 106 301 440 |

The image for 64-bit PC processors (x86-64) is 273 MB on the disk and about 75 MB to download.
