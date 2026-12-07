---
campaign: "[[00 Campaign Home]]"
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

## Integration blockers

The baseline tree contains twenty monster profiles, twenty monster reference notes, twenty lairs plus entrance, two NPCs, the villain, player and DM guides and session templates. Essence Collection and Corruption and Candy Adjudication are present. The following supplemental notes are absent from this baseline and their source branches still exist:

| Missing note | Source branch | Source branch tip at prior handoff |
|---|---|---|
| NPC Assistance and Trust.md | dev/npc-final-review | 8b0d41444ef9a14b3158345364de80c26e6ab2dd |
| Campaign Clock and Progression.md | dev/campaign-timing | 7358e38be083ae2d89380a4a4cf253dc68ac2f8a |
| Narrative and Endings.md | dev/narrative-finalization | 911fb47323d3107b3304d78b9ea16f0c515fdf56 |
| Gameplay Balance Review.md | dev/gameplay-balance | 22ac2f44b57810571ed011da0667f8e75e90fc9f |

The Candy Adjudication note references the missing NPC note. The current villain scaling note should be checked for the superseded two-clears-per-level guidance after integrating the balance branch. Integrate or selectively reconcile the missing content through the normal maintainer workflow; verify retained files and links after vault synchronization. Do not assume a prior handoff means content was merged. Do not overwrite newer notes with entire older versions without comparing changes.

## Navigation and distribution

Start at [[00 Campaign Home]] or [[Dungeon Master's Guide]]. [[Player's Guide]] and its compatibility note [[Campaign Rules]] are the player-facing rules. The public promotional README is not a spoiler-free distribution of the vault. [[Campaign Search Index]] provides lookup terms. Original maps, artwork, tokens and profile data remain unchanged by this review.

The repository is public. DM labels and client role controls are not authorization. The inspected server accepts client-supplied role values for event streams and actions and serves content files without an authenticated role check. Operate only in a trusted group/network unless authentication and authorization are separately implemented and tested. Do not place personal player information or private secrets in the public repository or assume hidden interface elements prevent access.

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
| Dawn timer | Pending approval; do not activate |
| Role isolation | Presentation only, not authenticated security |

For a DM-assisted release, disclose manual procedures and use the Session and Lair Run templates. For an enforced campaign engine, implement persisted round identifiers, explicit group membership and resolution, atomic reunion transactions, milestone history, bottle inventory, personal powers and candy ledgers, and terminal campaign states. Preserve the existing numerical rules. Separate authorized corrections from ordinary gameplay actions. Test duplicate requests and reloads before enabling automation.

## Release gates

- [ ] Integrate and verify the missing supplemental references; reconcile overlapping edits.
- [ ] Resolve all wiki links and asset references against the final tree, including Obsidian base views; check ambiguous basenames and aliases.
- [ ] Verify original artwork and token paths remain intact and no private player details are introduced.
- [ ] Run node --test app/tests/campaign-profiles.test.js against the final merged tree. The earlier maintainer report of 22 passing tests is historical, not a result for this baseline.
- [ ] Add coverage for matching door/Essence/boss power numbering, reward and milestone idempotency, duplicate inventory, death and revival, and expedition deadline enforcement when implemented.
- [ ] Confirm player handbook and DM guide agree on public mechanics; never include hidden discovery or boss secrets in player handouts.
- [ ] Approve or revise proposed candy boundaries, underspecified Essence powers and final countdown before enforcing them.
- [ ] Complete the balance playtest matrix, including solo low-level maximum quantities, level five breakpoint, merged groups, hidden discovery, final defensive and control combinations.
- [ ] Rebuild the container and smoke-test DM and player views, map assets, initiative, encounter generation, save/reload and manual campaign workflow.
- [ ] For public deployment, implement and verify server-side authentication, authorization and content access policy; otherwise restrict operation to a trusted environment.
- [ ] Record final merged commit, test output, known manual procedures and release decision.

## Release disposition

Campaign content is substantially authored, but integration, full link validation, runtime verification, explicit rule approvals and playtesting remain open. Do not label the campaign fully tested or the service secure. This review is documentation only; no application code, security controls, profile values or assets were changed.
