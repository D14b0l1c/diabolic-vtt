# Publishing a campaign from a private vault

A campaign is usually written in a private Markdown notes vault that also holds things that must never be public: the players' heroes, session notes, raw exports, rulebook PDFs and private planning. `tools/export_public.py` copies the public part of one campaign into `campaigns/<slug>/` of this repository, and `tools/validate_public.py` checks the result before anything in the repository is written.

```sh
python tools/export_public.py --vault <vault root> --campaign "<campaign folder>" \
       --out campaigns/<slug> --scrub <private file with one forbidden word per line> \
       [--profile <publication profile .json, or the name of a bundled one>] [--dry-run] [--strict] [--prune-unknown]
```

The scrub file lists the words that must never appear in the export (real names, handles, home network names), one per line; lines starting with `#` are comments. Keep it outside the repository.

## What happens

1. **Plan.** The publication profile says what is exported. Nothing else is (default-deny).
2. **Build.** The export is written to a staging folder next to `--out`: the listed files are copied, book text is swapped for original summaries, hero links become "the heroes", vault path prefixes are removed, private blocks are cut out, and the campaign home is rewritten for the public.
3. **Validate.** `validate_public.py` checks the staging folder (see below).
4. **Put in place.** Only when every check passes is `--out` touched. A failed check deletes the staging folder and leaves the previous `--out` exactly as it was, byte for byte and with its timestamps.
   - When `--out` does not exist yet, the staging folder is renamed to `--out`.
   - When `--out` exists, the export first compares it with the staging folder. A published file that would be removed and that lies outside every folder and file the profile writes (for example a folder added to the repository by hand, or a section a newer profile publishes and an older one does not) is never removed silently: the export stops with exit code 1, prints `REFUSED`, lists those files and leaves `--out` as it was. Add them to the private vault and the profile, or run again with `--prune-unknown` to delete them. Files inside a folder the profile writes (a lair note deleted or renamed in the vault) are removed as usual.
   - When `--out` exists, it stays the same folder and is updated in place, because a running game may have it mounted (a container bind-mounts `campaigns/<slug>/`, and a replaced folder would leave it looking at the removed one; on Windows a folder in use cannot be replaced at all). New and changed files are written, each one whole (through a temporary file renamed over it); files whose bytes are unchanged are left alone, timestamps included; then the files, and after them the empty folders, that the export no longer has are removed. The report says how many files were written, removed and unchanged; an export run twice from the same vault writes and removes nothing the second time.
   - Links inside `--out` (symbolic links, Windows junctions) are never followed: a link where the export has a file or folder, or one the export does not have, is removed as a link, and what it points to is not touched. Nothing outside `--out` is ever written or deleted. An `--out` that is itself a link or a file is refused before anything is built.
   - If a write fails part-way (a file locked by another program, a full disk), the export stops with exit code 1, prints `EXPORT INCOMPLETE`, and lists the files it had already written and removed. `--out` then holds part of the new export; run the same export again to complete it (files already written are unchanged the second time and are skipped).

## Master vault

The repository root is the Diabolic VTT master Markdown notes vault (its settings are in the root `.obsidian/`, its home is `00 Diabolic VTT Home.md`), and each folder under `campaigns/` is a campaign pack that also opens on its own as a vault. Campaign notes link inside their own pack (wiki links by note name, or by the pack-relative folder path when two notes share a name), so they work both ways. An export never writes vault settings (`.obsidian/`) into a campaign pack, and never touches the repository root or another pack.

The private vault stays the source of the Halloween Haunted Mansion pack: notes added to the pack in the repository (location hubs, index notes) are copied into the private vault before the next export, or the export refuses to delete them (see above). The layout of a pack is described in `campaigns/01 Campaign Layout Standard.md`.

## Publication profile

Without `--profile` the built-in profile for the Halloween Haunted Mansion is used. It expects the vault's folder layout and exports it into the same places:

| In the vault (campaign folder) | In `campaigns/halloween-haunted-mansion/` |
|---|---|
| `Lairs/`, `Monsters/`, `Villain/`, `NPCs/`, `Handouts/`, `content/` | the same folders |
| `Player Guide/`, `DM Secrets/` | the same folders |
| `Planning/Views/Lairs.base`, `Planning/Views/Monsters.base` | `Planning/Views/` (`Planning/Views/Heroes.base` stays private) |
| `Planning/Campaign Release Review.md`, `Campaign Search Index.md`, `Vault Validation.md`, `Playtest Validation Record.md` | `Planning/` (each optional) |
| the listed story and rules notes in `Planning/` (`Storyline.md`, `Campaign Rules.md`, `Lair Scaling.md`, ...) | `Story & Rules/` |
| `Locations/`, `Storyline/`, `Maps/`, `Mechanics/`, `Artwork/` (the master-vault sections: location hubs and index notes) | the same folders |
| `Characters/00 Haunted Mansion Characters.md` (only the index note: `Characters/` also holds the heroes) | `Characters/` |
| `Templates/` in the campaign folder (the campaign's own templates) | `Templates/` |
| `00 Campaign Home.md` | rewritten for the public (players, heroes, sessions and private links removed) |
| `README.md` and other notes at the campaign root | the root |
| `Characters/Heroes/`, the rest of `Characters/`, `Planning/Sessions/`, the rest of `Planning/`, `Templates/` at the vault root | never published; hero names are checked against `Characters/Heroes/` |

A vault in the older layout (guides at the root, `Heroes/`, `Sessions/`, `Views/`) must be moved into this layout first; the default profile fails on a missing `Player Guide/` or `DM Secrets/` folder, and on a missing master-vault section or campaign `Templates/` folder (these are required, so a vault that is missing them cannot publish a pack without them). Moving a note in a vault breaks the relative Markdown links that point to it or out of it (`[text](Note.md)`, as in a campaign `README.md`); wiki links by note name keep working.

A profile is a JSON file:

| Key | Meaning |
|---|---|
| `include` | Required. The allowlist, in order. Each entry is `{"src": ..., "dest": ..., "from": "campaign" or "vault", "optional": true}`. `src` is a folder (copied with its subfolders), a single file, or a pattern such as `*.md` (matching files in one folder, not its subfolders). `dest` defaults to `src` (to the root for a pattern). `from: "vault"` reads from the vault root instead of the campaign folder (for example shared `Templates`). A missing source fails the export unless it is `optional`. |
| `exclude` | Paths (or `fnmatch` patterns) under an included folder to leave out, relative to the campaign folder. |
| `heroes` | The folder of hero notes. Links to them become "the heroes", and their names must not appear anywhere in the export. |
| `home` | `{"src": "00 Campaign Home.md", "rewrite": [...]}`: the home note is rewritten instead of copied. Each rewrite is `{"pattern": <regex>, "flags": "s", "replace": ...}` or `{"text": <literal>, "replace": ...}`. |
| `readme` | The text of a folder README, written only when the campaign has no README of its own. |
| `obsidian` | Settings for a stand-alone copy outside this repository: `copy` (files from the vault's `.obsidian`), `drop` (keys removed from `app.json`), `bookmarks`. Leave it out for `campaigns/<slug>/`: the repository root holds the vault settings, and neither bundled profile sets it. |
| `swaps` | `{"file": ..., "lines": {"Trait name": "original summary"}}`: replaces the text of `- **Trait name** - ...` lines. |
| `strip` | Text removed from every note, such as the vault prefix `Campaign Folder/` of links. Defaults to the campaign folder name followed by `/`. |
| `allow_pdf` | `true` to publish PDF files (off by default: rulebooks are PDFs). |

### Winter Wonderland

`--profile winter-wonderland` uses the bundled profile `tools/publication-profiles/winter-wonderland.json` (a name without a path is looked up in `tools/publication-profiles/`). The vault's campaign folder has the pack's own layout, so every folder is exported to the same place:

| In the vault (campaign folder) | In `campaigns/winter-wonderland/` |
|---|---|
| `Artwork/`, `Characters/`, `DM Secrets/`, `Feats/`, `Lairs/`, `Library/`, `Locations/`, `Magic/`, `Maps/`, `Mechanics/`, `Monsters/`, `NPCs/`, `Player Guide/`, `Relics/`, `Storyline/`, `Templates/` | the same folders |
| `content/` (room setups, area events, creature profiles, the opening game, room checks and scenes, the theme) and `campaign.json` | the same places: what the tabletop plays |
| `Planning/Development Tracker.md`, `Planning/First Session Acceptance.md`, `Planning/Runtime Events Accounting.md` | `Planning/` (named one by one) |
| `00 Campaign Home.md`, `README.md` and other notes at the campaign root | the root, unchanged (no rewrite: the home note holds nothing private) |
| `Characters/Heroes/`, any `Sessions`, `Rulebooks` or raw-source folder, every PDF, the rest of `Planning/`, notes marked private | never published (see below); hero names are checked against `Characters/Heroes/` |

```sh
python -I tools/export_public.py --vault <vault root> --campaign "<campaign folder>" \
       --out campaigns/winter-wonderland --scrub <scrub file> --profile winter-wonderland --dry-run
```

Nothing is stripped or swapped: links are written from the pack's own folders, and the pack quotes no rulebook text. A folder added to the pack must be added to the profile too, or the next export refuses to go on (it would delete the folder); a test exports the pack in this repository with the profile and requires every file back, byte for byte.

`tools/publication-profiles/guide-folders.example.json` is a smaller profile for another campaign in the same layout, with guides in `Player Guide/` and `DM Secrets/`, heroes in `Characters/Heroes/`, and the housekeeping notes in `Planning/`.

### Never published

Whatever a profile lists, these are left out, at any depth and also inside an included folder:

- folders or files named `Heroes`, `Sessions`, `_raw`, `raw`, `Raw Sources`, `Rulebooks` or `Private` (any letter case, with or without the extension). Names are compared as whole path parts: `Heroes.md` and `Characters/Heroes/` are private, `Hall of Heroes.md` is not;
- secrets and tool folders: `.env` files, `credentials` and `secrets` files, `.git/`, `.trash/`, and any `.obsidian/` folder inside an included folder;
- notes whose front matter says `private: true` or `publish: false`;
- symbolic links, which could reach outside the vault;
- PDF files, unless the profile sets `allow_pdf` (a `Rulebooks` folder stays private even then);
- notes under a `Planning` folder, unless the profile names the note by its own path (`{"src": "Planning/Storyline.md"}`). Listing the whole `Planning` folder exports nothing from it.

## Private blocks

Anything between `<!-- private:start -->` and `<!-- private:end -->` is cut out of every exported note, markers included. A block on lines of its own takes its lines with it; a block inside a line takes the spaces before it.

```markdown
The baker sells bread at dawn.
<!-- private:start -->
She is the villain's cousin and will betray the party in act two.
<!-- private:end -->
Her shop closes at dusk. <!-- private:start -->The back door is never locked.<!-- private:end -->
```

A marker without its partner fails the export, so a forgotten `private:end` can never publish the rest of the note.

## Dry run

`--dry-run` builds the export in a temporary folder outside the repository, validates it, prints the report and deletes it. Nothing is written to `--out`.

- `INCLUDED`: every exported file, with its source when it moves (`Story & Rules/Storyline.md (from Planning/Storyline.md)`) and the files the export writes itself (home, README, vault settings).
- `EXCLUDED`: every campaign file that is left out and why: private, excluded by the profile, or simply not in the profile. A folder left out as a whole is one line with its file count.
- `WOULD REMOVE FROM`: every published file in an existing `--out` that the export no longer has. Those the profile does not know are marked; a real export refuses to remove them without `--prune-unknown`.
- `PROBLEMS` and `FLAGGED`: what the validation found (below). The exit code is 1 when there are problems.

## Validation

`validate_public.py` runs on every export and also on its own, for example on a campaign that is already in the repository:

```sh
python tools/validate_public.py campaigns/<slug> [--scrub <file>] [--heroes-dir <folder of hero notes>] [--strict]
```

Problems, which stop an export:

- `WORD`: a forbidden word, a Windows path (as written in JSON) or an e-mail address in a `.md`, `.base` or `.json` file. Only the file and line number are printed, never the word.
- `NAME`: a forbidden word in a file name (printed masked as `***`).
- `HERO`: a hero's name left in a note (file and line only).
- `LINK`: a wiki link (`[[Note]]`, `[[Folder/Note]]`, `![[image.webp]]`), relative Markdown link (`[text](../Folder/Note.md)`) or image (`![alt](images/map.webp)`) that leads to no file of the folder, leaves the folder, or uses an absolute path; also a wiki link that several files answer to (two notes of the same name in different folders) when no folder path picks one.
- `PRIV`: an unpaired private marker.
- `BIG`: a file over 50 MB.

Flags, which are printed but only stop an export with `--strict`. The rule of thumb: privacy and confirmed integrity problems always stop an export; uncertain content-quality findings are left to a human.

- `SCRUB`: text that looks damaged by removing words or lines: an empty `>` quote line at the start or end of a quote block, two in a row, or a quote block left empty; a double space inside a line (`Note:  grouped`); an empty `Source:` label; an empty list item.
- `LINK?`: a wiki link whose folder path is wrong but whose note name still resolves to exactly one file, or a link whose letter case differs from the file (it works on Windows and breaks on Linux).

Notes under a `Templates` folder are not checked for links or scrub damage, because templates hold placeholders. Code spans and fenced code blocks are not checked either.

## Stand-alone packages

`tools/package_campaign.py` builds a copy of a published pack to hand to people who do not use the repository: one for the Dungeon Master and one, without spoilers, for the players. A package opens as a Markdown notes vault or in any Markdown reader and needs neither the tabletop application nor the network.

```sh
python -I tools/package_campaign.py campaigns/<slug> --audience dm     --out <folder outside the repository> --zip
python -I tools/package_campaign.py campaigns/<slug> --audience player --out <folder outside the repository> --zip \
       [--scrub <private file with one forbidden word per line>] [--heroes-dir <folder of hero notes>] [--strict]
```

Each run writes the folder `<out>/<slug>-<audience>/` and, with `--zip`, the file `<out>/<slug>-<audience>.zip` (one top folder of the same name inside). The report gives the number of files and the sizes. Packages are build outputs: write them outside the repository and never commit them.

| Audience | What the package holds |
|---|---|
| `dm` | Every file of the pack, unchanged: the campaign home, guides, lairs, maps, monsters and their stat blocks, handouts, worksheets, templates and the runtime `content/`. The licence notices `LICENSE-CONTENT` and `LICENSE-SRD.md` are added in `Licenses/`. |
| `player` | Only the notes whose front matter says `audience: player`, the pictures those notes show, the cover the pack's `README.md` shows, a start page (`README.md`) written by the tool that lists the player notes, and the licence notices in `Licenses/`. |

Rules that hold for both:

- The pack is read as the repository holds it: its tracked files when it lies in a git work tree (an untracked local file is never packaged), otherwise every file of the folder.
- The names in [Never published](#never-published) are left out of a package too.
- The finished folder is checked with `validate_public.py` (`--scrub`, `--heroes-dir` and `--strict` mean the same as there). A package that fails is deleted and no ZIP is written; the exit code is 1 and the report starts with `PACKAGE FAILED`.
- An existing package of the same name in `--out` is never overwritten: remove it first or choose another folder.
- The ZIP holds the same bytes for the same files (sorted names, fixed dates), so two builds of one commit can be compared by checksum.

What the packages of the two shipped packs hold, and what they leave out, is listed in the [0.6.0 release checklist](release-readiness-v0.6.0.md#12-standalone-packages-and-public-export-pass). No package holds a rulebook file: the packs have none, and a PDF is never packaged.

The player package is built by audience, not by folder. A player note that links to a note of another audience, or to nothing, stops the build with the file and line: a spoiler is never copied to make a link work, and a link is never left dangling. To give players another note, set `audience: player` in its front matter and keep its links among the player notes. A note without an `audience` line is not a player note. Pictures are copied only when a player note shows them, so a handout picture the DM reveals during play stays in the DM package.

## Tests

```sh
python -I -m unittest discover -s tools/tests
```

The tests use synthetic vaults only. One of them exports a vault laid out like the Halloween campaign's with the built-in profile and requires byte-for-byte the export frozen in `tools/tests/expected_halloween_export.json` (no vault settings are written). After a deliberate change to the profile or the exporter, check the new export by hand, then refreeze it with `python -I tools/tests/test_export_public.py --freeze` and review the diff of the JSON file. Other tests export the same vault twice and require 0 files written and 0 removed the second time, and check that a profile without the master-vault sections is refused instead of deleting them. The Winter Wonderland profile has the same three checks on a vault laid out like that campaign's (frozen in `tools/tests/expected_winter_wonderland_export.json`, refrozen by the same command), and a fourth that exports the pack in this repository and requires it whole and unchanged. `test_package_campaign.py` builds both packages from a synthetic pack and from each shipped pack (Halloween Haunted Mansion and Winter Wonderland), and requires that the player package of each holds no DM note, map, token or creature name, and that the Winter Wonderland DM package holds a room setup for every battle map and all its creature profiles.
