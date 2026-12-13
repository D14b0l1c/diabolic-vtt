---
visibility: dm-only
status: established (owner-approved 2026-12-10)
type: monster-powers
---
# Wraith of Despair - Powers

Creature: [[Wraith of Despair]] · Element: Spirit · Shared rules: [[Elemental Monster Powers]]. Numbers: [[Spirit Creature Scaling]]. Original campaign powers, not standard spells.

## Extinguished Recovery

Reaction, from level 1, no concentration. **Trigger:** a creature the wraith can see within 30 ft. (clear line of effect) would regain HP. **Limits:** once per round, only while the wraith holds no spark, and only one wraith may attempt it against any one healing event, even if that attempt fails (the DM picks which wraith reacts before the save). The recipient makes a Wisdom save against the signature DC. On a success the healing works normally; on a failure the healing is reduced by the wraith's PB (2 at L1–4 up to 6 at L17–20), minimum zero. The reaction is spent either way.

**Resolution order (F015, M853):** work out the original healing (H) and the recipient's missing HP (M); check the wraith is eligible; it spends its reaction; the recipient saves. On a failure, reduce the original healing by PB (minimum 0), then cap the result by missing HP: actual recovery = min(M, max(0, H − PB)). The spark stores min(H, M) minus the actual recovery, so excess healing absorbs the reduction first and overhealing never creates stored energy. If nothing was prevented, no spark forms; the reaction and attempt are still spent. The worked examples below follow this order.

| Healing | Missing HP | PB | Restored on a failed save | Stored |
|---|---|---|---|---|
| 8 | 15 | 2 | 6 | 2 |
| 2 | 10 | 2 | 0 | 2 |
| 1 | 10 | 3 | 0 | 1 |
| 10 | 3 | 3 | 3 | 0 |
| 5 | 4 | 3 | 2 | 2 |
| 15 | 20 | 6 | 9 | 6 |

**What it can intercept:** any real HP recovery: healing spells, potions, laying on of hands, a fighter's quick recovery, the healing waters of the Heart of Love, the Star of Hope's Light of Restoration. A multi-target heal is a separate event per recipient, but one wraith still has only one reaction. **Not:** temporary HP, maximum-HP increases without healing, stabilizing without healing, Hit Dice or spell slot recovery, healing returned by Rekindle the Spark, or a spark returned on the wraith's defeat.

**At 0 HP:** an unconscious recipient still saves normally (unconsciousness doesn't fail Wisdom saves). Example at L1: 3 HP of healing, failed save, 2 prevented: the hero wakes with 1 HP and the wraith stores 2. With only 2 HP of healing the hero stays down until the spark is recovered. No instant-death effect is involved.

**Telegraph:** as healing light gathers, the wraith reaches out and a thread of gold peels away into its body. Name the recipient and the exact amount prevented.

## Captive Radiance (the spark)

One spark at most, holding up to its PB in healing, belonging to the original recipient. It sheds dim light 5 ft., has no HP or AC, and gives the wraith nothing (no temporary HP, damage, actions). While it holds a spark the wraith cannot intercept again.

## Rekindle the Spark

Countermeasure, from level 1. Any creature (not only the healer) within 5 ft. of the wraith uses an action: Wisdom (Medicine or Insight) check, DC 12 at every level, no spell, manuscript or resources needed. On a success the spark returns to its original recipient, who must be alive and within 30 ft. of the wraith, restoring the recorded amount (capped by missing HP); the spark is removed and the wraith can intercept again when its reaction and round allow. It can't be redirected. On a failure the spark stays.

| Situation | Result |
|---|---|
| Recipient unconscious but alive | Healing can wake them normally |
| Recipient at full HP | Spark released, excess lost |
| Recipient more than 30 ft. away | Wait until they're in range |
| Recipient dead | Spark can't revive them; it fades |
| Wraith can't take reactions | Rekindle still works; interception is blocked |
| Returned healing | Can't be intercepted again |

**On defeat** the spark returns automatically, with no check or action, if its recipient is alive and within 30 ft.; otherwise it fades harmlessly. Capped by missing HP.

## Why it stays fair

Keep all seven limits: one wraith per healing event, one stored spark, the reaction cost (it trades away its opportunity attack), once per round, a fixed DC 12 countermeasure, automatic return on defeat, and no interception of returned healing. The wraith must not hover out of reach or hide behind solid barriers to make Rekindle impossible; a captured spark should always be a real chance to recover.

## Encounter identity

Healing denial with recoverable loss.
