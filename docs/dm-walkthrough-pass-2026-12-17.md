# DM walkthrough pass, 2026-12-17

One pass through the DM guides of both bundled campaigns as a first-time DM, on a test server with a fresh data folder, and the victory conditions for every fight (roadmap Phase 3: "A sequential, ready-to-run campaign walkthrough" and "Victory conditions and rewards").

The guides were read from start to end in their order: [Getting started](getting-started.md), the [tabletop reference](tabletop-reference.md), the [DM dashboard](dm-dashboard.md), the [Map Builder first room](map-builder-first-room.md), and in each campaign its first-time DM guide, DM guide and DM walkthrough. The steps the guides give for the tabletop were then done in a browser, in order, on a new game of each campaign.

## What was done in the browser

**Halloween Haunted Mansion.** Join as DM, choose the campaign, name the game, Start new game, confirm, Open the game. Three heroes made. In the hall: "1. Who goes together?", roll the Devil's Die, **Send them in and go there** (the die sent the group to 14 Ghoul Cold Storage). In the Campaign tracker, **Build the encounter** (three Ghouls, placed hidden). Run this encounter: the three before-combat ticks, start the fight; **Won when** shows the lair's line while the fight runs. All three Ghouls to 0 HP; After the fight: step 1 shows Won when, End the fight, Remove defeated (3); step 2 the Essence bottled; step 3 Send back, Go to 00 Start; step 4 ready, Next round.

**Winter Wonderland.** A second new game from the dashboard (the running game is saved and closed first). Three level 1 heroes. The Sanctum's Start here line, then the Entrance Courtyard: Send all heroes here; two hidden Hollow Spirits are on the map and Run this encounter says one is met by three heroes, so one was removed as the guide says. Start the fight: **Won when** with the event's line, the event to open and the next events of the area. The spirit to 0 HP; After the fight: step 1 End the fight with Won when, step 2 Look after the heroes, step 3 the reward and what to write down with **Mark resolved**, step 4 what comes next. The Events panel, Archives area, The Guardians of Forgotten Knowledge: Won when sits between the encounters and the reward.

The chapters after the first session (the remaining lairs and the finale in Halloween; the districts, Guardians, Crown and the three endings in Winter) were followed in the guides and their events and lair notes, not played round by round in the browser.

## Findings and fixes

### Both campaigns (app and docs)

| Where | Finding | Fix |
| --- | --- | --- |
| Run this encounter, After the fight | No step said what counts as winning a fight that does not end with every monster down. | An event's `victory` and a lair note's front matter `victory` show as **Won when** while the fight runs and in step 1 of After the fight; the Events panel shows it; the Campaign Creator can write it. DM only: the player catalog carries no monsters and no events. |
| Getting started, "Start the game" | Said only to write down the join code. The dashboard first asks to confirm, shows the DM key once (needed to be the DM from another browser), and has an **Open the game** button. | Step rewritten to the screens as they are. |
| Campaign authoring, tabletop reference | Did not know the new field. | `victory` documented for area events and lair notes, and where the DM sees it. |
| Local AI walkthrough | Named a "Party tab"; the DM's tab is **Characters**. | Corrected. |
| Dashboard | Starting a second game while one runs takes several seconds before **Open the game** appears. | Not changed; the game opens correctly from the join link meanwhile. Noted only. |

### Halloween Haunted Mansion (campaign data)

| Where | Finding | Fix |
| --- | --- | --- |
| Every lair note | "Nobody leaves until all monsters are cleared" without what cleared means for monsters that return, regenerate, possess or flee. | A **Won when** line by the sealed exits (and in the front matter for the tabletop): the general rule plus what that lair's monster needs. |
| Dungeon Master's Guide, sealed exits | Lifting the seal had no consequence stated. | **Winning a lair**: what counts as cleared, how Banishment counts, and that a group leaving an uncleared lair has failed (no Essence, no candy roll, no short rest; the clock still advances). |
| First-Time DM Guide, example fight and finale | The example's "cleared" and the finale's win were not spelled out. | Step 6 points to the lair's Won when; the finale step says it is won when Umbraeth reaches 0 HP with any Undying Resilience attempt resolved, before the clock advance in round 12. |
| Campaign Clock and Progression | Dawn and death outcomes were implied. | The finale's win and permanent failure stated. |
| First-Time DM Guide | Named another note-taking product and linked an outside rules site; said **Go to room** is on a "Party tab". | Product name and link removed; Characters tab. |
| Halloween Campaign DM Walkthrough | Generated from the lair notes. | Regenerated, so each room chapter has its Won when line. |

### Winter Wonderland (campaign data)

| Where | Finding | Fix |
| --- | --- | --- |
| Every fight event in `content/area-events.json` | No win condition. | A `victory` line on all 23 fight events. |
| DM Guide, section 08 | No rule for fleeing, surrender or leaving a fight. | **Winning a fight**: a creature that flees at the DM's choice counts as defeated and does not return that scene, for no extra reward; withdrawing is neither win nor loss and the state is kept; rewards are given once; a defeated party goes to Rest, Death and Defeat. |
| First-Time DM Guide, road to the Archives | Still said to roll the elves' attacks by hand "until the tabletop rolls their attacks"; the Combat tab does. | Combat tab first, by hand only without the tabletop. |
| First-Time DM Guide, the road elves and the Entrance Courtyard | Did not say when the first fights are won. | A Won when sentence for each, and that retreating is neither a win nor a loss. |

## Victory conditions

Owner-approved planning recommendations, 2026-12-17.

### Halloween: every lair

General line, in every lair: every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory.

| Lair | Added for its monster |
| --- | --- |
| 01 | Nothing more. |
| 02 | From level 14, a Vampire's Misty Escape and its resting place must be resolved. |
| 03 | A Werewolf that retreats into the trees returns a round later and must still be cleared. |
| 04 | From level 7, Undead Fortitude must fail, be bypassed (fire and radiant damage) or be unavailable. |
| 05 | Undead Fortitude must fail, be bypassed or be unavailable. |
| 06 | Ending a Possession or Etherealness does not defeat a Ghost; a possessed hero is never a foe. |
| 07 | Cursed Resistance must be resolved where it is unlocked. |
| 08 | Misty Escape is movement, not a return. |
| 09 | Every Soulbound transfer must be resolved or disabled. |
| 10 | Every rolled rider must be cleared; the spectral steed is part of its rider. |
| 11 | No bargain or surrender ends the fight. |
| 12 | Undead Fortitude and any pending Reassembly, twist returns included, must be resolved. |
| 13 | Ordinary regeneration cannot bring the monster back from 0 hit points. |
| 14 | Undead Fortitude must fail, be bypassed or be unavailable where it is unlocked. |
| 15 | A Goblin distracted by candy or a riddle is not defeated. |
| 16 | From level 19, Straw Rebirth must be resolved unless fire damage prevented it. |
| 17 | From level 19, False Finale must be resolved or disabled through the stage controls. |
| 18 | Every Nine Lives return must be resolved or bypassed. |
| 19 | Its regeneration never brings it back from 0 hit points. |
| 20 | From level 9, Refuse to Die must be resolved; ordinary regeneration alone cannot bring a Troll back. |

Finale: won when Umbraeth reaches 0 HP with any applicable Undying Resilience attempt resolved, before the end-of-round clock advance in round 12. Dawn with Umbraeth undefeated, or the confirmed death of every hero, is permanent failure. Banishment does not replace the win.

### Winter Wonderland: every fight event

| Fights | Won when |
| --- | --- |
| The five first-visit fights (A Shadow at the Crossroads, The Broken Carol, The Restless Ember, The Unwanted Present, The Disturbed Spring) | All hostile creatures are defeated, incapacitated for the rest of the scene, or have fled and abandoned the fight. |
| The five district guards (Guardians of Forgotten Knowledge, Lost Procession and Unanswered Choir, Burning Household Guard, Hoard's Protectors, Frozen Watch) | The area is secured and all hostile creatures are defeated, have fled, or are no longer hostile. |
| The five Guardians | The Guardian is defeated through combat, restoration, or a valid combination of both, as its encounter says; its relic may then be recovered. |
| The Gates of the First Winter and the five ward chambers | The ward is released; remaining optional keepers cease hostilities. |
| Severance of the Primordial Ward Network | Morvanna is defeated through combat, all five environmental objectives and both final actions, or the combined path; every valid victory awards the Ashes of Morvanna. |
| The Forsaken Claus | One of the three endings is completed: Kill, Cleanse or Contain, by its requirements. |

## Left for later

- Lifting a lair's seal could record the group's failure in the tabletop (today the DM applies it from the guide).
- Two checks fail on main before this work and are untouched by it: the Halloween monster stat block reference for the Zombie is stale (`node tools/generate_monster_stat_blocks.js --check`), and the public export test expects the Winter `Planning/Map Audit.md` in the export.
