# Third-party notices

This file lists the material in Diabolic VTT, and in its container image, that is not covered by the project's own licenses. The project's own licenses are:

- Original software: MIT, see [LICENSE](LICENSE).
- Original campaign writing, maps and art, and the Halloween campaign's monsters in `app/monster-profiles/`: CC BY-NC 4.0, see [LICENSE-CONTENT](LICENSE-CONTENT).
- Rules material from the System Reference Document 5.1: CC BY 4.0, see [LICENSE-SRD.md](LICENSE-SRD.md).

The container image carries this file and the files above in `/app/licenses/`, together with the asset register [ASSET-LICENSES.md](ASSET-LICENSES.md).

## npm packages

None. `app/package.json` declares no dependencies of any kind, and there is no `package-lock.json` or other lockfile: the server and client use only Node.js built-in modules and the repository's own files. `app/tests/release-metadata.test.js` fails if a dependency or lockfile is added; a new dependency goes through the review in [docs/dependency-policy.md](docs/dependency-policy.md) and is then listed here with its license.

## Container base image

`app/Dockerfile` builds on the official Node.js image `node:26.15.0-alpine3.25`, pinned by digest. The application files and an empty data folder are added on top of it. Its components keep their own licenses, which the project's own licenses do not replace:

- Node.js: MIT, with the third-party components Node.js bundles (for example V8, libuv, OpenSSL, ICU and npm) under the licenses listed in Node.js's own `LICENSE` file: https://github.com/nodejs/node/blob/main/LICENSE
- The official image's build files: MIT, https://github.com/nodejs/docker-node
- Alpine Linux packages (for example musl libc, BusyBox and apk-tools) under their own licenses, some of them GPL. The table and the texts are in [app/base-image-licenses](app/base-image-licenses/README.md), and in the image in `/app/licenses/base-image/`.

Anyone who redistributes a built image takes on these components' notice and source obligations. Two tools do that for an exact image: one lists every package in it with version and license, the other gathers the source code that the GPL, LGPL and MPL ask for ([what is in the image](docs/image-contents.md)). A release carries both files.

## Optional images and tools

- The optional local-AI service in `docker-compose.yml` is a separate upstream image, pulled only when its profile is used. It is not built into the Diabolic VTT image and keeps its own license.
- Tools mentioned in the documentation (container runtimes, note-taking vaults, private networking tools, CI services) are used alongside the project and are not distributed or relicensed by it.

## System Reference Document 5.1

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode. [LICENSE-SRD.md](LICENSE-SRD.md) lists where it is used and what was changed. Diabolic VTT is not affiliated with, endorsed, sponsored, or specifically approved by Wizards of the Coast LLC.

## Community homebrew

The collections in [homebrew](homebrew/README.md) were made by Icearrow Games, Dungeon Masters Lair and The Forgotten Guild. They belong to their creators, are included with permission, and are covered by none of the project's own licenses; the `LICENSE.md` in each folder says so. They are not in the container image.

## Material users supply

Rulebook PDFs mounted at `/books`, uploads, and any other files a user adds at run time are not part of this project and are not covered by its licenses. Use and share them only as their rights holders allow.
