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
- [ ] Resolve all wiki links and asset references against the final tree, including Obsidian base views; check ambiguous basenames and aliases.
- [ ] Verify artwork and token paths resolve and no private player details are introduced.
- [ ] Run node --test app/tests/campaign-profiles.test.js against the final merged tree. The earlier maintainer report of 22 passing tests is historical, not a result for this baseline.
- [ ] Add coverage for matching door/Essence/boss power numbering, reward and milestone idempotency, duplicate inventory, death and revival, and expedition deadline enforcement when implemented.
- [ ] Confirm player handbook and DM guide agree on public mechanics; never include hidden discovery or boss secrets in player handouts.
- [x] Resolve candy boundaries and underspecified Essence powers for consistent tabletop adjudication. See [[Candy Adjudication]] and [[Essence Collection and Corruption]]. The final countdown is approved.
- [ ] Complete the balance playtest matrix, including solo low-level maximum quantities, level five breakpoint, merged groups, hidden discovery, final defensive and control combinations.
- [ ] Rebuild the container and smoke-test DM and player views, map assets, initiative, encounter generation, save/reload and manual campaign workflow.
- [ ] For public deployment, implement and verify server-side authentication, authorization and content access policy; otherwise restrict operation to a trusted environment.
- [ ] Record final merged commit, test output, known manual procedures and release decision.

## Release disposition

Campaign content development is complete for the planned scope. The identified integration blocker is resolved; full link validation, explicit rule approvals and playtesting remain open. Runtime verification belongs to the independent VTT workstream. A DM-assisted campaign playtest does not require completion of the generic engine or automated campaign mechanics. Do not label the campaign fully tested or the service secure. This review is documentation only; no application code, security controls, profile values or assets were changed.

## Campaign playtest freeze

Do not expand the storyline, add lairs or change approved numerical scaling during final validation. Use the recorded candy, granted Essence spell and daily recovery rulings during trials; do not treat them as a completed balance test. The separate final countdown is approved and active. Use the existing gameplay balance matrix to record observations and propose changes after a trial. Separate campaign corrections from application defects; route the latter to independent dev/vtt-* branches. No new rule is approved merely by this checklist.
