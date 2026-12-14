---
campaign: "[00 Campaign Home](../00%20Campaign%20Home.md)"
type: validation
audience: dm
---
# Vault Validation

## Historical static audit

Pinned main: 028054b0a289f1ab265b8c166a0a0be6f8411943.

Checked every Markdown note (68) and Obsidian Base file (2) in the campaign tree. For each wiki-link and embedded wiki-link with a nonempty file target, removed display aliases and heading fragments, then matched the target against the exact vault-relative path or basename, with or without the Markdown extension. Counted occurrences rather than unique destinations.

| Check | Result |
|---|---|
| Markdown notes inspected | 68 |
| Base definitions inspected | 2 |
| Wiki-link target occurrences | 617 |
| Unresolved file targets | 0 |
| Ambiguous file targets under the matching procedure | 0 |
| Lair map files | 21 |
| Monster illustrations | 20 |
| Monster tokens | 20 |
| NPC illustrations and tokens | 4 |
| Villain illustration and token | 2 |
| Cover illustration | Present |

The two Base files define Table and Gallery views for their respective Lairs and Monsters folders. The home-page Table embeds resolve to these files. The campaign README's four local Markdown destinations also exist, including the cover image and the player and DM guides.

## Current redundancy audit (2026-12-13)

See [[Vault Redundancy Audit]] for the later pinned-tree inventory, verified walkthrough duplication, consolidation candidates and CI status. The 68-note results above remain historical, not the current vault count.

## Scope and limitations

This audit verifies static wiki-link file targets and asset presence, not heading or block anchors, aliases in metadata, complete Markdown-link syntax, asset decoding, visual appearance, map dimensions, or live Obsidian Base rendering. A local clone could not be obtained because the execution environment could not resolve the GitHub host. The pinned repository tree and individual note contents were inspected through the repository connection instead. No automated application tests, container smoke tests or live gameplay tests were executed.

The previous campaign final-validation branch is a separate documentation change. This note is based on main and does not assume that branch has been merged. Recheck the final merged tree after vault synchronization. No application, existing campaign rule, map or token is modified by this audit.

## Remaining campaign release work

- Verify the complete vault opens in Obsidian and inspect both Base views.
- Open the map and token assets during the first DM preparation session.
- Candy and player Essence adjudication is now recorded in [[Candy Adjudication]] and [[Essence Collection and Corruption]]. Use it in the playtest. The twelve-round dawn countdown is approved; see [[Umbraeth Final Encounter]].
- Conduct actual playtesting using the Gameplay Balance Review and Session templates.
- Record the stable campaign release revision after review.

Application regression testing and engine feature development remain in the independent VTT workstream. This audit is not a release declaration.
