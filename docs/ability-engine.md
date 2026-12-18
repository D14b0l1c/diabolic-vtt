# 2014 ability engine
Note: the official SRD 5.1 covers ability scores and modifiers but not how starting scores are generated. The generation methods in this module are general procedures, not SRD material; see LICENSE-SRD.md.

References: Player's Handbook (2014), chapters 1, 3 and 7; the official SRD 5.1 (source link in LICENSE-SRD.md).

The standalone module app/engine/abilities-2014.js supports standard array assignment, optional 27-point buy, 4d6 drop lowest with six recorded rolls, and explicitly approved manual scores. Point buy permits unused points. Default random rolls use the server cryptographic random generator; a deterministic dice source can be injected for tests. Verification of supplied rolls is arithmetic only, not proof of provenance. Server integration must retain roll records and enforce the selected creation policy.

Permanent scores are derived from base scores, trusted racial adjustments and ordered ASI allocations of two points, capped at 20 for ordinary ASIs. ASI entitlement by class level, feats, exceptional cap-changing features and additional permanent modifiers are not implemented. Race adjustments are trusted inputs from the future catalog resolver, not free player-entered values.

Effective scores are derived separately from unique additive effect IDs and their adjustments. The caller supplies applicable active effects; source eligibility, durations, stacking categories, removal triggers and persistence are future effects-engine work. Default out-of-range policy rejects; explicit clamp policy preserves raw totals and limits effective scores to configured boundaries within 1–30. This is an engine option, not approval of any campaign-specific proposed bounds. Recompute from permanent scores when effects disappear rather than reversing accumulated arithmetic.

The future content catalog must support original themed items, spells, weapons, abilities and companions in campaign packs, alongside licensed SRD and locally supplied content. Do not embed campaign-specific item names or triggers into the shared engine. Use the uploaded 2014 Player's Handbook for character, weapon and spell rules; Dungeon Master's Guide for magic items and custom mechanics; Monster Manual for creature attacks and innate casting. Keep private books and non-distributable catalog content outside public commits.

Earlier foundation branches are not yet merged into the inspected main baseline. This module is independent and does not modify the existing application, saved sheets or campaign. Run node --test app/tests/abilities-2014.test.js. Ten tests authored; execution not verified at creation.
