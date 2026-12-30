#!/usr/bin/env node
// The text of a release page: which file to take, how to install it, how to check it, and how to go back, with this release's own
// numbers (docs/publishing.md). It ends on standard output; nothing is published.
//
//   node tools/distribution/release-notes.js --dir <a folder of build-release.js>
//
// Exits 0, 1 when it cannot be made, 2 on bad usage. Node built-ins only.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const Release = require("./build-release.js");

const ROOT = path.resolve(__dirname, "..", ".."), REPOSITORY = "D14b0l1c/diabolic-vtt", WORKFLOW = REPOSITORY + "/.github/workflows/publish.yml";
const size = n => (n >= 1e6 ? Math.round(n / 1e6) + " MB" : n >= 1e4 ? Math.round(n / 1e3) + " KB" : (n / 1e3).toFixed(1) + " KB");

// The words of CHANGELOG.md on this version, up to its first part: the list itself is long and stays there.
function opening(changelog, version) {
  const section = changelog.replace(/\r\n/g, "\n").split(/^## /m).find(s => s.startsWith("[" + version + "]")); if (!section) throw new Error("CHANGELOG.md has no section for " + version);
  return section.split("\n").slice(1).join("\n").split(/^###/m)[0].trim();
}

function notes({ catalog, sizes, changelog }) {
  const v = catalog.release, tag = "v" + v, n = Release.names(v), p = Release.parts(v), at = "https://github.com/" + REPOSITORY + "/blob/" + tag + "/", of = f => size(sizes[f]);
  const intro = opening(changelog, v), windows = "powershell -ExecutionPolicy Bypass -File .\\dvtt.ps1";
  return `${intro ? intro + "\n\n" : ""}Everything that changed is in the [changelog](${at}CHANGELOG.md). Updating from an earlier version: read the [upgrade guide](${at}docs/upgrade-guide.md) first.

## Which file do I need?

Players need nothing: they open the host's address. For the host:

| File | For whom | Size |
|---|---|---|
| **\`${n.full}\`** | **Most people.** The tabletop with every campaign | ${of(n.full)} |
| \`${n.setup}\` | A host who picks campaigns, or makes their own | ${of(n.setup)} |
${catalog.packs.map(c => `| \`${c.asset}\` | ${c.title}, to go with the setup | ${of(c.asset)} |\n`).join("")}| \`${n.campaigns}\` | Every campaign, for a host who has the tabletop already | ${of(n.campaigns)} |
| \`${p.characters}\` | Players who want to make a hero at home: open it in a browser, no internet needed | ${of(p.characters)} |

The others are for programs and for checking: \`${n.catalog}\` (the installer reads it), \`${p.manifest}\` (what the image is built on), \`${p.sources}\` (source code of the GPL, LGPL and MPL parts of the image) and \`SHA256SUMS\`. "Source code" below is the repository, for developers.

## Install

You need Docker with Compose: [Docker Desktop](https://docs.docker.com/desktop/) on Windows and macOS. It runs on 64-bit PC processors (x86-64) and on 64-bit ARM: most home computers are x86-64; newer thin laptops and small single-board computers are often 64-bit ARM.

1. Download \`${n.full}\` and unpack it.
2. Open a terminal in the folder \`diabolic-vtt\` and run

   \`\`\`
   sh dvtt setup --full
   \`\`\`

   On Windows, in PowerShell: \`${windows} setup --full\`
3. Open http://localhost:30000.

Docker downloads the application at the first start. With the setup alone, put the campaign ZIPs, \`${n.catalog}\` and \`SHA256SUMS\` into a folder \`release\` beside \`compose.yaml\` and run \`setup --packs <name>\`, or \`setup --packs none\`. More: [the installer](${at}docs/installer.md).

## Check a download

- **It arrived whole:** \`sha256sum --check --ignore-missing SHA256SUMS\`. On macOS \`shasum -a 256 <file>\`, on Windows \`Get-FileHash <file>\`, and compare with the line in \`SHA256SUMS\`.
- **It was made here:** with GitHub's program [gh](https://cli.github.com): \`gh attestation verify <file> -R ${REPOSITORY} --signer-workflow ${WORKFLOW}\`
- **The release was not changed afterwards:** the label **Immutable** on this page, or \`gh release verify ${tag} -R ${REPOSITORY}\`
- **The application:** the setup names it by its digest, so Docker runs exactly this one:

  \`\`\`
  ${catalog.image}
  \`\`\`

## Update, and go back

**Before you update,** make a backup, try it out and copy it to another disk: [Back up, update and go back](${at}docs/ready-made-backup.md). Write down the line \`DVTT_IMAGE=\` of your \`.env\`: it is the way back. Then set it to

\`\`\`
DVTT_IMAGE=${catalog.image}
\`\`\`

and run \`sh dvtt update --backup-made --from <folder with these files>\`.

**To go back:**

1. Only the campaigns are wrong: \`sh dvtt rollback\`.
2. The new version does not work: \`docker compose down\`, put your earlier \`DVTT_IMAGE=\` line back into \`.env\`, then \`docker compose up -d\`.
3. It had opened your games already: also restore the backup, into a new volume. The old volume stays untouched.
4. You had switched the database on: first set \`DVTT_GAME_STORAGE=files\` and start the newer version once. It writes the games back as files. Then do step 2.

## Licenses

The application is MIT. Original campaign content is CC BY-NC 4.0. Rules material from the System Reference Document 5.1 is CC BY 4.0. The image also holds Node.js and Alpine Linux under their own licenses. The notices are in every ZIP and in the image; details are in [THIRD-PARTY-NOTICES.md](${at}THIRD-PARTY-NOTICES.md). Diabolic VTT is not affiliated with, endorsed, sponsored, or specifically approved by Wizards of the Coast LLC.
`;
}

function read(dir) {
  const found = fs.readdirSync(dir).filter(f => /^catalog-.+\.json$/.test(f)); if (found.length !== 1) throw new Error("the folder does not have one catalog");
  return { catalog: JSON.parse(fs.readFileSync(path.join(dir, found[0]), "utf8")), sizes: Object.fromEntries(fs.readdirSync(dir).map(f => [f, fs.statSync(path.join(dir, f)).size])), changelog: fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8") };
}

module.exports = { notes, opening, read };

if (require.main === module) {
  const [flag, dir, ...rest] = process.argv.slice(2);
  if (flag !== "--dir" || !dir || rest.length) { console.error("usage: node tools/distribution/release-notes.js --dir <folder>"); process.exit(2); }
  try { process.stdout.write(notes(read(dir))); } catch (e) { console.error("FAIL " + e.message); process.exitCode = 1; }
}
