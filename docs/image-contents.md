# What is in the image

The application has no npm packages, but the container image is built on other people's programs: Node.js, npm and Alpine Linux. Whoever passes an image on has to say so, give their license texts along, and for some of them the source code too. This page is for the maintainer who does that.

| What | Where |
|---|---|
| License texts | In the image, `/app/licenses/base-image/`, from [app/base-image-licenses](../app/base-image-licenses/README.md) |
| The list of every package, with version and license | `diabolic-vtt-<version>.spdx.json`, a file of the release |
| The source code of the GPL, LGPL and MPL packages | `diabolic-vtt-image-sources-<version>.tar`, a file of the release |

## Make the list

```sh
node tools/distribution/image-manifest.js --out <file> --image <image>
```

It needs Docker and the image on this computer. It starts the image without a network, reads what is installed and writes it in [SPDX 2.3](https://spdx.github.io/spdx-spec/v2.3/), a format that security and license scanners read. Give `--image` once more for the same version for another processor. The same images always give the same file. CI makes it on every pull request.

It stops when:

- an Alpine package is under a license whose text the image does not carry. Add the text to `app/base-image-licenses/`, its table and `TEXTS` in the tool;
- the image was not built from the commit that is checked out.

The licenses are the ones each package declares; nobody has judged them again (`licenseConcluded` says `NOASSERTION`). Parts built into Node.js are listed with their version; their licenses are in Node.js's own file.

## Get the source code

```sh
node tools/distribution/image-sources.js --out <file.tar> --image <image>
```

For every package under the GPL, LGPL or MPL it downloads the archives Alpine built it from, and Alpine's build instructions and patches at the exact commit. Each file is checked against the SHA-512 in those instructions. Nothing that was downloaded is run. For today's image it is 106 MB, nearly all of it GCC, from which three small libraries come. CI does not do this: it would load Alpine's servers at every change.

The file lies beside the release, so that whoever gets the image can get its source from the same page. Keep it there as long as the image can be downloaded.

## When the base image changes

A new base image in `app/Dockerfile` can bring other packages. CI makes the list again and stops at a license without a text. The source file is made anew for each release.
