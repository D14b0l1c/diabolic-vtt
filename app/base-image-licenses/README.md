# Licenses of what the container image is built on

The application is MIT, and its other notices are one folder up. The image also carries programs of other people, from the official Node.js image and Alpine Linux. They keep their own licenses, which the application's license does not change.

| Part | License | Text |
|---|---|---|
| BusyBox (with `ssl_client`), apk-tools, Alpine's base files, `scanelf` | GPL-2.0-only | [GPL-2.0.txt](GPL-2.0.txt) |
| GCC's runtime libraries: `libgcc`, `libstdc++`, `libatomic` | GPL with the GCC Runtime Library Exception; Alpine lists GPL-2.0-or-later and LGPL-2.1-or-later | [GPL-3.0.txt](GPL-3.0.txt), [the exception](GCC-RUNTIME-LIBRARY-EXCEPTION.txt), [GPL-2.0.txt](GPL-2.0.txt), [LGPL-2.1.txt](LGPL-2.1.txt) |
| Mozilla's list of certificate authorities | MPL-2.0 and MIT | [MPL-2.0.txt](MPL-2.0.txt) |
| musl libc | MIT; its tools also BSD-2-Clause and GPL-2.0-or-later | [MIT-and-BSD-musl.txt](MIT-and-BSD-musl.txt), [GPL-2.0.txt](GPL-2.0.txt) |
| OpenSSL | Apache-2.0 | [Apache-2.0.txt](Apache-2.0.txt) |
| zlib | Zlib | [Zlib.txt](Zlib.txt) |
| Alpine's keys and release files | MIT | [MIT-and-BSD-musl.txt](MIT-and-BSD-musl.txt) has the text of the license |
| Node.js, with everything built into it | MIT and others | `/usr/local/LICENSE` in the image |
| npm and its packages | Artistic-2.0 and others | in each package's folder under `/usr/local/lib/node_modules` in the image |

## Which versions

Each release has a file `diabolic-vtt-<version>.spdx.json`. It names every one of these packages with its exact version, license and the commit Alpine built it from.

## The source code

The complete source code of the packages under the GPL, LGPL and MPL, with Alpine's build instructions and patches, is a file of the same release: `diabolic-vtt-image-sources-<version>.tar`, at https://github.com/D14b0l1c/diabolic-vtt/releases. Diabolic VTT does not change these packages.

An image you built yourself is not from a release. If you pass it on, the same tools make both files for it (`docs/image-contents.md` in the repository).
