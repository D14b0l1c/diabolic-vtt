---
campaign: "[00 Campaign Home](../00%20Campaign%20Home.md)"
type: rules
audience: dm
tags:
  - dnd
  - dnd/5e
  - halloween-mansion
  - audience/dm
---
# Campaign Release Review

Audit baseline: eadb1048975b6a75c68b07a79ec60255f1d1d047. This review distinguishes authored content, integrated content, implemented behavior and verified behavior. It does not authorize a release or merge other branches.

## Integration verification

Rechecked remote main at 028054b0a289f1ab265b8c166a0a0be6f8411943. The complete tree includes all four previously missing supplemental documents: [[NPC Assistance and Trust]], [[Campaign Clock and Progression]], [[Narrative and Endings]] and [[Gameplay Balance Review]]. [[Essence Collection and Corruption]] and [[Candy Adjudication]] remain present. The DM guide links the four recovered notes. The Candy Adjudication reference to NPC Assistance and Trust now has a matching document. Umbraeth Scaling uses the highest reconciled unique bottled milestone progression, replacing the obsolete two-lair advancement rule. Umbraeth Final Encounter explicitly conditions the proposed numerical countdown on approval.

The identified missing-document blocker is resolved. This is a targeted integration check, not a full wiki-link, asset-integrity or playtest audit. The earlier runtime inspection below remains historical; application development and release verification belong to the separate VTT workstream.

## Navigation and distribution

Start at [00 Campaign Home](../00%20Campaign%20Home.md) or [[Dungeon Master's Guide]]. [[Player's Guide]] and its compatibility note [[Campaign Rules]] are the player-facing rules. The public promotional README is not a spoiler-free distribution of the vault. [[Campaign Search Index]] provides lookup terms.

The repository is public. DM labels and client role controls are not authorization. The inspected server accepts client-supplied role values for event streams and actions and serves content files without an authenticated role check. Operate only in a trusted group/network unless authentication and authorization are separately implemented and tested. Do not place personal player information or private secrets in the public repository or assume hidden interface elements prevent access.

## Distribution and accessibility verification

Recorded 2026-12-15, after the content freeze. These are static checks of the pack as an Obsidian vault and of the two stand-alone packages built from it. No live table session was part of this work, and no Drive synchronization is recorded here.

### Navigation and artwork

Checked across the 331 tracked files of the pack (192 notes, 110 pictures), starting from [00 Campaign Home](../00%20Campaign%20Home.md):

- All 1,439 wiki links, 381 wiki embeds, 244 relative Markdown links and 23 Markdown images lead to exactly one tracked file; no link is answered by two notes. The two names that several files share (the location dashboards named `00 Main` and the two `README` files) are linked by relative path only, never by bare name.
- Every heading named in a link exists once in its note, with the one exception listed under open items.
- Every note is reachable from the Campaign Home, and every picture is shown by a reachable note. The pack `README` is the entry page above the Home.
- The DM chain has no dead end: Campaign Home → [[First-Time Dungeon Master Guide]] → [[Halloween Campaign DM Walkthrough]] → the entrance and each of the twenty lair notes. Every lair note leads back to [[00 Start]], the walkthrough leads back to both guides, and both guides link the Campaign Home.
- The entrance and all twenty lairs have a walkthrough chapter, a location dashboard and an embedded battle map. Each of the twenty lair notes shows its monster card and token, and so does each monster note.
- Each monster note links its stat block note; each stat block note holds exactly twenty level sections (400 in all) and links back to its monster and lair. [[Monster Stat Blocks]] lists all twenty.

Corrected during this check: nineteen lair notes did not show the monster card and token (only the Vampire Lair did), and no monster note linked its printable stat blocks. Both are fixed, and the walkthrough was regenerated. The two DM guides gained a link back to the Campaign Home. No file was renamed or moved. No new artwork is needed: every map, card and token the notes call for is in the pack.

Open items, left as they are during the freeze:

- The door directory at the top of the DM walkthrough uses web-style heading anchors. They jump to the chapter on GitHub and in most Markdown readers; Obsidian matches in-page links by heading text and may not follow them. In Obsidian use the outline pane or the `Canonical source` link of each chapter. Changing the anchor style is a change to the walkthrough generator and should be decided with the web view in mind.
- [[Dynamic Monster Profiles]] and the Session template have no onward link; return with the back button. The [[Player's Guide]] deliberately links to no other note.

### Stand-alone packages

Both packages are built from this pack by `tools/package_campaign.py` (see `docs/campaign-publication.md`, section Stand-alone packages) and open as an Obsidian vault or in any Markdown reader, without the tabletop application or the network. From the repository root:

```sh
python -I tools/package_campaign.py campaigns/halloween-haunted-mansion --audience dm     --out <folder outside the repository> --zip --strict
python -I tools/package_campaign.py campaigns/halloween-haunted-mansion --audience player --out <folder outside the repository> --zip --strict
```

Add `--scrub <private word list>` when building a package that will be handed out. Packages are build outputs and are not kept in the repository.

| Package | Files | Folder | ZIP | What it holds |
|---|---:|---:|---:|---|
| Dungeon Master, `halloween-haunted-mansion-dm` | 333 | about 40 MB | about 38 MB | The whole pack, unchanged (193 notes with the SRD attribution, 110 pictures, 27 runtime data files, 2 table views), plus the two licence notices in `Licenses` |
| Players, `halloween-haunted-mansion-player` | 28 | about 8.6 MB | about 8.6 MB | The Player's Guide (with character preparation), the Campaign Rules pointer note, the 22 candy and trick cards the guide shows, the cover, a start page and the two licence notices |

Verified on the built packages:

- **Dungeon Master package.** It holds every tracked file of the pack byte for byte: the guides, the walkthrough, the entrance and twenty lairs with their maps, the twenty monsters with cards, tokens and all 400 stat blocks, the handouts and their pictures, the Tabletop Play Sheets and the other templates, the story and rules notes, and the licence notices. The navigation check above gives the same result inside the package, and `validate_public.py --strict` reports 0 errors and 0 flags. It holds no hero notes, session notes, rulebook files or settings folders. A Dungeon Master still needs their own D&D 5e (2014) rules reference.
- **Player package.** A content scan found none of the 182 DM notes, no lair, monster, villain, NPC, location, planning or template file, no map, token, monster card or Essence card, and none of the twenty monster names, twenty lair names, twenty Essence names or the villain's name in any note. Its only pictures are the cover and the 22 candy and trick cards. Every link resolves inside the package, and `validate_public.py --strict` reports 0 errors and 0 flags. Essence cards and other discoveries stay in the Dungeon Master package and are shown by the DM during play.
- Each ZIP lists the same files as its folder, passes its integrity test and is the same bytes when built twice.
- These builds ran without the private word list, which is kept outside the repository. The built-in checks for Windows paths and e-mail addresses passed; the word list check must be run again before a package is handed out.

### What remains

- A live table playtest of the frozen content. None is recorded here.
- The final Drive synchronization by the design partner. Not done as part of this work.
- A rerun of both package builds with the private word list, then the stable release tag.
- A decision on the walkthrough's door directory anchors (above).

## Runtime versus rules

Source inspection: app/server.js, app/client/story.js, app/client/scaling.js and app/tests/campaign-profiles.test.js. No running container or browser integration test was performed.

| Feature | Status at baseline |
|---|---|
| Dynamic monster profile builder, quantities and merged destinations | Implemented in source |
| Locked highest active level | Implemented, with manual unlock control |
| Clock, unique Essence list, trust, clue flags | Manual DM tracking |
| Expedition commitment | Reroll confirmation in client; server can replace existing expedition |
| Ten-round and five-type stop conditions | Not enforced by expedition action |
| Round finalization | Manual round change clears expedition; no verified transaction requiring resolved groups |
| Physical bottle identities, duplicate copies, sacrifice and absorption transactions | Not represented in inspected campaign state |
| Highest awarded ordinal milestone | Not represented in inspected campaign state |
| Candy ledger and derived statistics | End-to-end application not verified |
| NPC eligibility, trust event deduplication and final support | DM adjudication |
| Boss selected powers and suppression | DM adjudication; base builder is not a complete encounter engine |
| Dawn timer | Approved; the tabletop runs the twelve-round countdown after the Fifth Toll |
| Role isolation | Protected mode (`AUTH_MODE=protected`) signs in the DM and each player and checks every route on the server; players receive only the campaign files the game has revealed in either mode. Trusted-table mode (the default) is not authenticated security. |

For a DM-assisted release, disclose manual procedures and use the Session and Lair Run templates. For an enforced campaign engine, implement persisted round identifiers, explicit group membership and resolution, atomic reunion transactions, milestone history, bottle inventory, personal powers and candy ledgers, and terminal campaign states. Preserve the existing numerical rules. Separate authorized corrections from ordinary gameplay actions. Test duplicate requests and reloads before enabling automation.

## Release gates

- [x] Verify presence of the previously missing supplemental references and targeted progression/countdown corrections on the integrated tree.
- [x] Resolve all wiki links and asset references against the final tree, including Obsidian base views; check ambiguous basenames and aliases. See Distribution and accessibility verification above.
- [ ] Verify artwork and token paths resolve and no private player details are introduced. Artwork and token paths resolve (see above); the private word list check is still to be rerun.
- [ ] Run node --test app/tests/campaign-profiles.test.js against the final merged tree. The earlier maintainer report of 22 passing tests is historical, not a result for this baseline.
- [ ] Add coverage for matching door/Essence/boss power numbering, reward and milestone idempotency, duplicate inventory, death and revival, and expedition deadline enforcement when implemented.
- [ ] Confirm player handbook and DM guide agree on public mechanics; never include hidden discovery or boss secrets in player handouts.
- [x] Resolve candy boundaries and underspecified Essence powers for consistent tabletop adjudication. See [[Candy Adjudication]] and [[Essence Collection and Corruption]]. The final countdown is approved. The rule questions found in the playtest validation (findings 13 to 18) are settled as rulings from the design review (2026-12-15); see [[Playtest Validation Record]].
- [ ] Complete the balance playtest matrix, including solo low-level maximum quantities, level five breakpoint, merged groups, hidden discovery, final defensive and control combinations. Calculated desk runs and simulations are recorded in [[Playtest Validation Record]]; live table play is still open.
- [ ] Rebuild the container and smoke-test DM and player views, map assets, initiative, encounter generation, save/reload and manual campaign workflow.
- [ ] For public deployment, implement and verify server-side authentication, authorization and content access policy; otherwise restrict operation to a trusted environment.
- [ ] Record final merged commit, test output, known manual procedures and release decision.

## Release disposition

Campaign content development is complete for the planned scope. The identified integration blocker is resolved; full link validation and playtesting remain open. The open rule questions from the playtest validation are settled as rulings from the design review (2026-12-15) and are reopened only if live play exposes a material problem. Runtime verification belongs to the independent VTT workstream. A DM-assisted campaign playtest does not require completion of the generic engine or automated campaign mechanics. Do not label the campaign fully tested or the service secure. This review is documentation only; no application code, security controls, profile values or assets were changed.

## Campaign playtest freeze

Do not expand the storyline, add lairs or change approved numerical scaling during final validation. Use the recorded candy, granted Essence spell and daily recovery rulings, and the settled rule rulings in [[Playtest Validation Record]], during trials; do not treat them as a completed balance test. The separate final countdown is approved and active. Use the existing gameplay balance matrix to record observations and propose changes after a trial. Separate campaign corrections from application defects; route the latter to independent dev/vtt-* branches. No new rule is approved merely by this checklist.
