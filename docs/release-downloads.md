# Release downloads

`tools/distribution/build-release.js` makes the files of a release in one folder and checks them. It publishes nothing: a maintainer looks at the folder and decides.

| File | For |
|---|---|
| `<id>.zip` | One campaign ([campaign downloads](campaign-downloads.md)) |
| `<id>-monsters.json` | The monsters of Winter Wonderland or Halloween without their campaign ([monster downloads](monster-downloads.md)). The tabletop cannot install one yet |
| `diabolic-vtt-campaigns-<version>.zip` | Every campaign ZIP, for someone who has the application |
| `diabolic-vtt-setup-<version>.zip` | A host who picks their campaigns: the Compose file, settings, the [installer](installer.md), instructions and an empty `packs` folder ([selected campaigns](selected-campaigns.md)) |
| `diabolic-vtt-full-<version>.zip` | A host who wants everything: the setup with every campaign already in `packs/` |
| `catalog-<version>.json` | Programs: the image, the commit, and each campaign's ruleset, pack schema, revision, sizes and checksum. The monster collections are in a list of their own, `collections`, with `"installable": false` |
| `SHA256SUMS` | Checking a download: `sha256sum --check SHA256SUMS` |

The setup and full downloads do not hold the application image. Docker downloads it at the first start. Files unpacked from a ZIP made here are not marked as programs, so the installer is started with `sh dvtt`, not `./dvtt`.

## Make and check them

From a clean checkout of the release's commit, once its image exists:

```sh
node tools/distribution/build-release.js --out <new folder outside the repository> --image <registry/name@sha256:digest>
node tools/distribution/build-release.js --verify <that folder>
```

`--verify` requires that:

- the folder holds exactly the files of the release, and each matches `SHA256SUMS` and the catalog;
- every campaign ZIP can be imported and mounted, and is the revision the catalog names;
- every choice of campaigns, from none to all, is listed as chosen;
- the monster collections are the monsters of this checkout;
- the bundles are made of these campaign ZIPs and this checkout's files, byte for byte.

A catalog says `"draft": true` when the version is a development one, the image is named without its digest, or something was not committed. Do not publish a draft. CI makes and checks a draft on every pull request, and starts the image with campaigns from it.

A campaign's `revision` is the fingerprint of its content. It changes when the campaign does and stays the same when a release leaves the campaign alone.

The list of what the image is built on, and the source code that has to go with it, are made from the image: [what is in the image](image-contents.md).

## Before the first public release

These are not decided or done yet:

- where the image is published, and for which processors;
- how a download proves who made it. `SHA256SUMS` finds a damaged file, but someone who can replace a download can replace the checksums beside it.

## Sizes

Measured on 28 December 2026 with a draft of 1.1.0-dev, in bytes:

| Download | Size |
|---|---:|
| Starter Campaign | 36 369 |
| Halloween Haunted Mansion | 37 796 676 |
| Winter Wonderland | 199 000 302 |
| Halloween's monsters alone | 125 155 |
| Winter's monsters alone | 228 441 |
| All campaigns | 236 842 721 |
| Setup, no campaign | 22 998 |
| Full, without the image | 236 897 319 |
