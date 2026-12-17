---
visibility: dm-only
type: validation
status: data complete and checked on a test server 2026-12-16; run-by-hand wording brought up to the creature profiles and the Events panel 2026-12-16; not yet played at a table
---
# Runtime Events Accounting

Date: 2026-12-16. Item 6 of the finish list in the [[Development Tracker]]: the 128 authored area events, accounted for one by one against the campaign's runtime data file `content/area-events.json`. The area notes stay authoritative ([[Area Events Index]]); the data file only repeats what they say.

Each area table below has one row per event: its area, its name, its source note, whether it is in the runtime data, and what the data cannot do by itself and the DM therefore runs by hand.

## Result

All 128 events are in the runtime data, in the approved order and count: Sanctum of the First Star 14, Winter Wonderland Village 12, Archives of Eternal Winter 16, Hall of Silent Bells 16, House of the Hearth 16, Grand Workshop 16, Starlit Reindeer Barn 16, Crown of Eternal Frost 12, Final Encounter and Recovery 10. The names and their order are the same as the register in the [[Area Events Index]].

The file carries 189 checks and saves with their DCs. Every DC was compared with the text of the event's own note (or the guardian's knowledge table the event points to); none disagrees. Every creature named resolves to the [[Monster index]] (22 profiles are used: the 20 district creatures and guardians, Morvanna and the Forsaken Claus). Every linked note and picture exists in the campaign.

## What an event carries

| Field | What it holds |
|---|---|
| Key and name | The event's name, and a plain key made from it (lower case, hyphens). No letter-and-number codes |
| Context | The note's own line: type, place, chapters, frequency, required or optional; each also as its own field |
| Trigger | When the event applies |
| Read-aloud | The words for the players, where the note has them. Where the note points to another note for them, the file says which note and does not copy the words |
| Play, tables and further paragraphs | The DM's text of the note, with its tables (objectives, signatures, damage by level, counters) kept as tables |
| Checks | Label, check or save, ability, skills, DC, trigger, success and failure, in the same shape as the room check list. A check that the room check list also offers names its room |
| Encounters and creatures | Each encounter by party size, and each creature by its Monster index name with its note |
| Reward, record, limits | As the note gives them |
| Run by hand | What the data cannot do by itself (the last column of the tables below) |
| Notes and pictures | The notes the event links to and the pictures it embeds |

Each area also carries its summary, its table of places, and its reference sections (counters at a glance, arena inputs, encounter difficulty).

## Design decisions 2026-12-16

All were settled from the campaign's own notes; no event was left without a DC, a trigger or an outcome.

1. **Plain keys.** The letter-and-number event codes of the first data file are gone. An event's key is its name in lower case with hyphens (The Silent Decorations is `the-silent-decorations`). No saved game used the old codes: the tabletop never read them.
2. **The Chamber of Ancient Spirit has its own heading.** In [[Crown of Eternal Frost - Area Events]] its text stood under the shared paragraph on the five approach chambers, without a title of its own; the register and the table of places both name it. The shared paragraph stays as it was; in the data it is a reference section, and its shared trigger and procedure are repeated on each of the five chambers.
3. **Restoration of the Sacred Star is an introduction, not an event.** That heading in [[Final Encounter and Recovery - Area Events]] opens the four binding-restoration events; the data keeps it as a reference section, which leaves the ten events of the register.
4. **Guardian history uses the guardian's knowledge table.** The Keeper of the Hearth, The Guardian of Abundance and The Heart of Winter give no DC of their own and point to the guardian's knowledge table; their checks are the seven rows of that table in each guardian's note. The Eternal Melody keeps the three checks its own text names.
5. **The Gates of the First Winter is a required step.** Its context line says neither required nor optional; the chapter outline lists courtyard access between the underground arrival and the five chambers ([[Chapters II-VIII - DM Outline]]). The ward always opens by its guaranteed route.
6. **Scaled DCs are written for levels 1 to 4.** Where a note gives a formula (the Living Manuscript's save, the Gift Mimic's escape), the check carries the number for levels 1 to 4 and its trigger gives the number at each later level.
7. **One wording for one check.** A check that the room check list already offers is repeated word for word, so the DM reads the same line in both places.
8. **Two code-like labels left the notes.** The Archives note said "LIB rooms" and the Final Encounter note "E-series rules"; they now say "Library rooms" and "established rules".

## Test-server check 2026-12-16

A new game of the pack was started from the library on a test server, with one DM screen and two player screens (two test heroes, level 1). The screens were driven through the tabletop's own addresses, as its pages use them; no browser was used.

| Checked | Result |
|---|---|
| The server starts with the pack and its log holds no error | Pass |
| The DM is served `content/area-events.json` | Pass |
| A player is refused the file: without a key, with a wrong key, from the player's own connection | Pass (refused each time) |
| This note is the DM's only | Pass |
| Each of the nine areas: its events served to the DM, the same names in the same order as the register | Pass, nine of nine; 128 events |
| Every creature's note and every linked note is served to the DM | Pass (22 creatures; 74 linked notes, 56 of them in the note menu and the other 18 monster notes in the monster list) |
| All nine area events notes are in the DM's note menu | Pass |
| One event per area played: the read-aloud shown to both players as a pinned note, its check asked of one hero and rolled by that hero's player, the outcome kept on a pinned note only the DM sees | Pass, nine of nine (below) |
| The other player cannot roll a check asked of someone else | Pass (refused each time) |
| A creature of an event put on its map hidden, by its Monster index name | Pass (a Fallen Star Sentinel on the Crown's entrance map; the players are sent nothing of it) |
| Nothing of the file on a player's screen | Pass: 1,354 DM-only passages of the file (triggers, play text, check results, records, limits, unshown read-aloud) were looked for in everything the two players were sent; none was there, apart from the two read-alouds the pack's own starting notes already show (A Wonderland Forgotten, The Forgotten Knowledge) |
| A player's note list has no area events note | Pass |

| Area | Event played | Map | Check asked | Roll |
|---|---|---|---|---|
| Sanctum of the First Star | The First Keeper | 00 Sanctum of the First Star | Eldrivar's exhaustion, DC 10 (room check list) | 13, success |
| Winter Wonderland Village | The Silent Decorations | 01 Winter Wonderland Village | The Silent Decorations, DC 10 (room check list) | 12, success |
| Archives of Eternal Winter | The Guiding Lanterns | 02 Entrance Courtyard | Guiding Lanterns: historical engravings, DC 10 (room check list) | 18, success |
| Hall of Silent Bells | The Ceremonial Bell Sequence | 11 Hall of Silent Bells | Ceremonial Bell Sequence: Voice begins, DC 10 (room check list) | 19, success |
| House of the Hearth | Regulate the Hearths | 12 House of the Hearth | Regulate the Hearths: the supply shutter, DC 10 (room check list) | 8, failure |
| Grand Workshop | Restore the Flow of Giving | 13 Grand Workshop | Restore the Flow of Giving: one match, DC 10 (room check list) | 3, failure |
| Starlit Reindeer Barn | Rescue the Starlit Reindeer | 14 Starlit Reindeer Barn | Clear the Shelter (Athletics), DC 12 (room check list) | 5, failure |
| Crown of Eternal Frost | The Gates of the First Winter | 16 Crown of Eternal Frost - Entrance | The Gates of the First Winter: entrance ward, DC 12 (typed request) | 17, success |
| Final Encounter and Recovery | The Connections Beneath the Star | 00 Sanctum of the First Star | The Connections Beneath the Star, DC 12 (typed request) | 20, success |

Not checked: the DM's screen in a browser, a fight of any event, and a session at a table with dice.

## What the data cannot do

These hold for every event and are not repeated in each row.

1. **The tabletop lists the events for the DM** (the Events panel, since 2026-12-16): an event is opened by its title, marked resolved or deferred, its read-aloud shown and its checks asked from there. Before that it only served the file. The DM reads an event in its area note (all nine are in the note menu) or in the file, and runs it with the tabletop's general tools: a pinned note to show the read-aloud, a requested check, tokens, dice.
2. **Event state is two marks.** The Events panel keeps resolved and deferred for each event, in the saved game, and says of a resolved event marked Once that it will not come up again. Active and declined, and what an event decided, are not kept: the DM keeps them on a pinned note of the map that players do not see, or on the session record. The mark is a reminder, not a lock.
3. **Checks and the room check lists.** 169 of the 189 checks are word for word in a room's check list and can be picked there; the 13 of the final encounter and the binding restoration (the five purifications, Break the Chains (self), The Connections Beneath the Star, the five neutralizations and Sever the binding enchantment) joined the Sanctum's list on 2026-12-16. The Crown's 17 checks are also in a room's list, but in the wording of the map setups of maps 16, 17 and 18, which name the control, the square and the door each one opens: the DM picks the row in the right-hand column below. Ability, skills and DC are the same on both sides (checked 2026-12-16); a word-for-word copy beside them would offer the same ward twice, so none was added. Three checks are in no room's check list and are asked from the Events panel, where every check of the file can be asked (checked 2026-12-16 on a test server: each of the three is asked of a hero and rolled by that hero's player). The Celestial Leystone's check (Restore the Celestial Current) is DC 12 at every level; its control assembly has no map, so no room lists it. The Gift Mimic's two grapple checks (Escape the Ribbons and Release the Wrapping, in The Unwanted Present) are asked at DC 12, the Mimic's escape DC for levels 1 to 4. From level 5 the DM types that request instead, with the number the check's own text gives for the Mimic's locked level: a check row of the tabletop holds one whole number, or one of the three campaign scales easy, medium and hard (10 + a quarter of the level, 12 + a third, 14 + a half, rounded down), and the escape DC of 10 + proficiency bonus + one per eight levels (12, 13, 14, 15, 16, 17, 18) is none of them. Writing the two checks once per number would put fourteen rows on one event; design decision 6 above keeps one row with the number for levels 1 to 4.

   | The event's check | Map | The row in that map's check list |
   |---|---|---|
   | The Gates of the First Winter: entrance ward | 16 Crown of Eternal Frost - Entrance | Entrance ward: release the palace gates |
   | Architecture: her original duties | 17 Crown of Eternal Frost - Interior | Architecture: the Mother of Winter's first duties |
   | Architecture: the palace's first roles | 17 Crown of Eternal Frost - Interior | Architecture: the palace's first roles |
   | Architecture: the throne-chamber ward links | 17 Crown of Eternal Frost - Interior | Architecture: the throne chamber's ward links |
   | Architecture: release controls exist | 17 Crown of Eternal Frost - Interior | Architecture: release controls exist |
   | Architecture: the full ward layout | 17 Crown of Eternal Frost - Interior | Architecture: the full ward layout |
   | Architecture: the deeper convergence | 17 Crown of Eternal Frost - Interior | Architecture: the deeper convergence |
   | Chamber of Ancient Spirit: approach ward | 17 Crown of Eternal Frost - Interior | Spirit chamber ward: the star compass ring |
   | Chamber of Primordial Air: approach ward | 17 Crown of Eternal Frost - Interior | Air chamber ward: the two-wheel console |
   | Chamber of the Primordial Flame: approach ward | 17 Crown of Eternal Frost - Interior | Fire chamber ward: the valve wheels |
   | Chamber of Ancient Foundations: approach ward | 17 Crown of Eternal Frost - Interior | Earth chamber ward: the storage mechanism |
   | Chamber of Preserved Waters: approach ward | 17 Crown of Eternal Frost - Interior | Water chamber ward: the basins |
   | Forbidden Research Vault: entrance ward | 17 Crown of Eternal Frost - Interior | Forbidden Research Vault: the entrance ward |
   | Sever the Winter Font | 18 Throne of the First Winter | Sever the Winter Font |
   | Break the Bastion Lattice | 18 Throne of the First Winter | Break the Bastion Lattice |
   | Disrupt the Rune Archive | 18 Throne of the First Winter | Disrupt the Rune Archive |
   | Break the Throne Seal | 18 Throne of the First Winter | Break the Throne Seal |
4. **The player who rolls reads the check's label.** A label such as "Ceremonial Bell Sequence: Voice begins" tells that player what the hint is about. The DM retypes the label when that matters.
5. **Tool checks and help.** A check made with thieves' or tinker's tools, a manuscript's advantage and a relic's help are added by the DM; the check row carries ability, skill and DC only.
6. **Fights.** Creature tokens are put on the map by the DM. Hit points, Armor Class, attack rolls, save DCs and scaling by level and party size come from the pack's creature profiles (`content/monster-profiles/`, one file per creature; design decision 2026-12-16), and the DM's token card tracks pools and used powers. The effects of signature powers, saves against them, phases and legendary resources are run by the DM from the monster notes. Morvanna and the Forsaken Claus have profiles and are in the DM's monster list (their stat blocks are in `Monsters/Bosses/`); Morvanna's token is put down as The Mother of Winter.
7. **Puzzles and restorations.** Rotating symbols, lanterns that turn, controls, braziers, mechanisms and the Prepared state of a failed attempt have no tabletop object. The DM narrates them and keeps their state.
8. **Time, dice tables and ledgers.** Minutes spent, the Library of Whispers d6, the discovery roll, the relic ledger, relic charges and mastery, Eldrivar's trust, the leystone tracker and its blessings, and each hero's knowledge record are kept by hand (the Library's book picker and the room dice help with two of them).
9. **Places without a map.** The districts' functional zones, the leystone control assemblies and the Crown's chambers are described, not drawn as separate maps; an event's place inside a district map is the DM's to choose until the map setup marks it.

## Totals

| Area | Events authored | In runtime data | With checks | Checks | With creatures | With a read-aloud |
|---|---|---|---|---|---|---|
| Sanctum of the First Star | 14 | 14 | 1 | 1 | 0 | 9 |
| Winter Wonderland Village | 12 | 12 | 5 | 5 | 1 | 12 |
| Archives of Eternal Winter | 16 | 16 | 12 | 41 | 3 | 15 |
| Hall of Silent Bells | 16 | 16 | 9 | 26 | 3 | 15 |
| House of the Hearth | 16 | 16 | 7 | 26 | 3 | 16 |
| Grand Workshop | 16 | 16 | 9 | 33 | 4 | 16 |
| Starlit Reindeer Barn | 16 | 16 | 7 | 27 | 3 | 16 |
| Crown of Eternal Frost | 12 | 12 | 9 | 17 | 9 | 10 |
| Final Encounter and Recovery | 10 | 10 | 4 | 13 | 4 | 6 |
| Total | 128 | 128 | 63 | 189 | 30 | 115 |

## Sanctum of the First Star

Source note: [[Sanctum of the First Star - Area Events]].

| Area | Event | Source note | In runtime data | Run by hand at the table |
|---|---|---|---|---|
| Sanctum of the First Star | The Last Christmas Wish | [[Sanctum of the First Star - Area Events]] | Yes | Each hero's identity, original realm and summoning connection are written down by the DM. The read-aloud is in the linked note, not in this file |
| Sanctum of the First Star | The First Keeper | [[Sanctum of the First Star - Area Events]] | Yes | Eldrivar's trust ledger |
| Sanctum of the First Star | Solstice, the Silent Companion | [[Sanctum of the First Star - Area Events]] | Yes | Whether Solstice has returned (Eldrivar's recovery stage) is judged by the DM; its token is placed by hand. When it may fire, or fire again, is judged by the DM |
| Sanctum of the First Star | Five Relics, One Hope | [[Sanctum of the First Star - Area Events]] | Yes | The shared 0/5 relic recovery ledger |
| Sanctum of the First Star | The Keeper's Counsel | [[Sanctum of the First Star - Area Events]] | Yes | What Eldrivar may say follows the chapter and discoveries, judged by the DM. No read-aloud: the DM narrates. When it may fire, or fire again, is judged by the DM |
| Sanctum of the First Star | A Place of Refuge | [[Sanctum of the First Star - Area Events]] | Yes | The once-per-24-hours long rest limit. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Sanctum of the First Star | A Lesson from the First Keeper | [[Sanctum of the First Star - Area Events]] | Yes | Each hero's own knowledge record (manuscript stages, practice, mastery). No read-aloud: the DM narrates. When it may fire, or fire again, is judged by the DM |
| Sanctum of the First Star | The Relic Remembered | [[Sanctum of the First Star - Area Events]] | Yes | Relic information and each hero's own mastery. When it may fire, or fire again, is judged by the DM |
| Sanctum of the First Star | The Keeper's Gratitude | [[Sanctum of the First Star - Area Events]] | Yes | Eldrivar's trust ledger, with the original act cited to prevent double scoring. No read-aloud: the DM narrates. When it may fire, or fire again, is judged by the DM |
| Sanctum of the First Star | Resonance Beneath the Star | [[Sanctum of the First Star - Area Events]] | Yes | The five-relic condition and the opened palace route |
| Sanctum of the First Star | Ashes of the First Winter | [[Sanctum of the First Star - Area Events]] | Yes | Custody of the ashes and the five relics |
| Sanctum of the First Star | The Last Moment of Preparation | [[Sanctum of the First Star - Area Events]] | Yes | The component check and the party's explicit authorization of the Rite. No read-aloud: the DM narrates. When it may fire, or fire again, is judged by the DM |
| Sanctum of the First Star | Silence After the Storm | [[Sanctum of the First Star - Area Events]] | Yes | The actual ending, relic records, spent resources and completed purifications |
| Sanctum of the First Star | Farewell to the First Keeper | [[Sanctum of the First Star - Area Events]] | Yes | Each hero's own choice (go home, stay, delay, another connection). Time spent is counted by the DM |

## Winter Wonderland Village

Source note: [[Winter Wonderland Village - Area Events]].

| Area | Event | Source note | In runtime data | Run by hand at the table |
|---|---|---|---|---|
| Winter Wonderland Village | A Wonderland Forgotten | [[Winter Wonderland Village - Area Events]] | Yes | The five landmark names and routes are revealed by the DM (the village map's pinned notes carry them) |
| Winter Wonderland Village | The Five Crossroads | [[Winter Wonderland Village - Area Events]] | Yes | Moving the party between maps is done with the map list; travel time follows the village map distances. When it may fire, or fire again, is judged by the DM |
| Winter Wonderland Village | Beyond the Circle | [[Winter Wonderland Village - Area Events]] | Yes | The boundary is not a tabletop wall: the DM refuses outward passage by hand. When it may fire, or fire again, is judged by the DM |
| Winter Wonderland Village | The Silent Decorations | [[Winter Wonderland Village - Area Events]] | Yes | Time spent is counted by the DM |
| Winter Wonderland Village | The Flickering Road Runes | [[Winter Wonderland Village - Area Events]] | Yes | Marker appearance must match the real leystone state. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Winter Wonderland Village | Echoes Along the Inner Star | [[Winter Wonderland Village - Area Events]] | Yes | Time spent is counted by the DM |
| Winter Wonderland Village | A Light in the Snow | [[Winter Wonderland Village - Area Events]] | Yes | A fitting tool check is asked as a typed request. Time spent is counted by the DM |
| Winter Wonderland Village | The Stranded Courier | [[Winter Wonderland Village - Area Events]] | Yes | The courier has no token or sheet; trust only if Eldrivar learns of it. Time spent is counted by the DM |
| Winter Wonderland Village | A Shadow at the Crossroads | [[Winter Wonderland Village - Area Events]] | Yes | Skipped without a fight if Astravex is already resolved. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |
| Winter Wonderland Village | The Returning Golden Current | [[Winter Wonderland Village - Area Events]] | Yes | The leystone tracker (0 to 5) and each district's markers. When it may fire, or fire again, is judged by the DM |
| Winter Wonderland Village | The Circle Remembers | [[Winter Wonderland Village - Area Events]] | Yes | Fires only after the binding restoration's last stage. When it may fire, or fire again, is judged by the DM |
| Winter Wonderland Village | A Wonderland Remembered | [[Winter Wonderland Village - Area Events]] | Yes | Described from the recorded guardian, environment and leystone states; epilogue choices per hero. When it may fire, or fire again, is judged by the DM |

## Archives of Eternal Winter

Source note: [[Archives of Eternal Winter - Area Events]].

| Area | Event | Source note | In runtime data | Run by hand at the table |
|---|---|---|---|---|
| Archives of Eternal Winter | The Forgotten Knowledge | [[Archives of Eternal Winter - Area Events]] | Yes |  |
| Archives of Eternal Winter | The Guiding Lanterns | [[Archives of Eternal Winter - Area Events]] | Yes | The four lanterns' orientation and the unused advantage |
| Archives of Eternal Winter | The Celestial Directory | [[Archives of Eternal Winter - Area Events]] | Yes | The five rotating symbols and the catalog reference counter |
| Archives of Eternal Winter | The Chronicle of the Five Guardians | [[Archives of Eternal Winter - Area Events]] | Yes | The five matches and the puzzle's solved state |
| Archives of Eternal Winter | The Convergence of Five Currents | [[Archives of Eternal Winter - Area Events]] | Yes | The five movable inscriptions and the puzzle's solved state |
| Archives of Eternal Winter | The Five Keepers of the Natural Order | [[Archives of Eternal Winter - Area Events]] | Yes | The exhibits' matches and the countermeasure the party chose |
| Archives of Eternal Winter | The Testament of the Five Virtues | [[Archives of Eternal Winter - Area Events]] | Yes | The five relationships and the virtue explanation |
| Archives of Eternal Winter | The Scholar's Refuge | [[Archives of Eternal Winter - Area Events]] | Yes | Eldrivar's recorded location, copies made, the finite component stock, the first Reconstruction reward. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Archives of Eternal Winter | The Library of Whispers | [[Archives of Eternal Winter - Area Events]] | Yes | The d6 table is rolled with the room's dice; each manuscript's ward state; the Living Manuscript's save number rises with level. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Archives of Eternal Winter | The Guardians of Forgotten Knowledge | [[Archives of Eternal Winter - Area Events]] | Yes | One encounter record per guarded room; the room notes give each fight's warning signs and countermeasures. The read-aloud is in the linked note, not in this file. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. When it may fire, or fire again, is judged by the DM |
| Archives of Eternal Winter | The Search for Ancient Knowledge | [[Archives of Eternal Winter - Area Events]] | Yes | The d20 and d10 discovery roll and the book it finds (the library picker shows the book); references and discoveries. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Archives of Eternal Winter | Beyond the Forbidden Seal | [[Archives of Eternal Winter - Area Events]] | Yes | The entrance ward, the five book wards and the puzzle's solved state. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Archives of Eternal Winter | The Seal of Elemental Harmony | [[Archives of Eternal Winter - Area Events]] | Yes | The five symbols' order; the DM opens the vault door |
| Archives of Eternal Winter | Astravex, the Hope Eater | [[Archives of Eternal Winter - Area Events]] | Yes | The five braziers' states, his hit point loss per purification, phases, signature uses and legendary actions; the Star of Hope's four charges. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |
| Archives of Eternal Winter | Restore the Celestial Current | [[Archives of Eternal Winter - Area Events]] | Yes | The leystone's four-state record, the tracker and the Blessing's use; no map of the control assembly yet. Its check is asked from the Events panel; it is in no room's check list, because the control assembly has no map yet. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Archives of Eternal Winter | The Light Endures | [[Archives of Eternal Winter - Area Events]] | Yes | District state: guardian outcome, relic ledger, environment and leystone kept separately. When it may fire, or fire again, is judged by the DM |

## Hall of Silent Bells

Source note: [[Hall of Silent Bells - Area Events]].

| Area | Event | Source note | In runtime data | Run by hand at the table |
|---|---|---|---|---|
| Hall of Silent Bells | Where the Bells Fell Silent | [[Hall of Silent Bells - Area Events]] | Yes |  |
| Hall of Silent Bells | The Songs We Once Shared | [[Hall of Silent Bells - Area Events]] | Yes | Time spent is counted by the DM |
| Hall of Silent Bells | The Broken Resonance | [[Hall of Silent Bells - Area Events]] | Yes | Which areas the unstable leystone touches; its effects end when it is stabilized. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Hall of Silent Bells | The Abandoned Instruments | [[Hall of Silent Bells - Area Events]] | Yes | That the party knows the traditional melody. Time spent is counted by the DM |
| Hall of Silent Bells | The Eternal Melody | [[Hall of Silent Bells - Area Events]] | Yes | Time spent is counted by the DM |
| Hall of Silent Bells | Hymns of Forgotten Joy | [[Hall of Silent Bells - Area Events]] | Yes | Manuscript access, reading and study follow each hero's own knowledge record. When it may fire, or fire again, is judged by the DM |
| Hall of Silent Bells | An Answer in the Silence | [[Hall of Silent Bells - Area Events]] | Yes | A roleplayed call and response between two heroes; no roll |
| Hall of Silent Bells | The Supports of the Procession | [[Hall of Silent Bells - Area Events]] | Yes | The fixed anchors are not marked on the map yet. When it may fire, or fire again, is judged by the DM |
| Hall of Silent Bells | The Ceremonial Bell Sequence | [[Hall of Silent Bells - Area Events]] | Yes | The five symbols' order; the DM opens the sanctuary entrance |
| Hall of Silent Bells | The Broken Carol | [[Hall of Silent Bells - Area Events]] | Yes | Discordant Noel's once-per-encounter use and its Constitution save, whose number scales with level. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |
| Hall of Silent Bells | The Lost Procession and Unanswered Choir | [[Hall of Silent Bells - Area Events]] | Yes | Which of the three encounters stands where (rooms are provisional); Anchor the Draft and Answer the Lament need no roll. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. When it may fire, or fire again, is judged by the DM |
| Hall of Silent Bells | Before the Eternal Melody | [[Hall of Silent Bells - Area Events]] | Yes | That the party knows the restoration method. When it may fire, or fire again, is judged by the DM |
| Hall of Silent Bells | Vaeloria, the Silent Song | [[Hall of Silent Bells - Area Events]] | Yes | The five mechanisms' states (restored, Prepared), Unity's two contributions, her hit point loss per movement, phases, signature uses and legendary actions; her two read-aloud passages are in her own note. The read-aloud is in the linked note, not in this file. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |
| Hall of Silent Bells | The Bell of Joy Awakens | [[Hall of Silent Bells - Area Events]] | Yes | The Bell's bearer, four charges and each hero's mastery stage |
| Hall of Silent Bells | Restore the Eternal Harmony | [[Hall of Silent Bells - Area Events]] | Yes | The leystone's four-state record, the tracker and the Blessing's use; no map of the control assembly yet. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Hall of Silent Bells | Let Every Voice Be Heard | [[Hall of Silent Bells - Area Events]] | Yes | District state: guardian outcome, relic ledger, environment and leystone kept separately. When it may fire, or fire again, is judged by the DM |

## House of the Hearth

Source note: [[House of the Hearth - Area Events]].

| Area | Event | Source note | In runtime data | Run by hand at the table |
|---|---|---|---|---|
| House of the Hearth | The Home Without Warmth | [[House of the Hearth - Area Events]] | Yes |  |
| House of the Hearth | The Christmas That Once Was | [[House of the Hearth - Area Events]] | Yes | Time spent is counted by the DM |
| House of the Hearth | The Uncontained Heat | [[House of the Hearth - Area Events]] | Yes | Which areas the unstable leystone touches; designated hazards only. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| House of the Hearth | The Flamekeeper's Instructions | [[House of the Hearth - Area Events]] | Yes | That the party knows Extinguish the Spark and Quench the Hearth. Time spent is counted by the DM |
| House of the Hearth | The Keeper of the Hearth | [[House of the Hearth - Area Events]] | Yes | One 30-minute research block per attempt, counted by the DM. Time spent is counted by the DM |
| House of the Hearth | Scriptures of the Eternal Hearth | [[House of the Hearth - Area Events]] | Yes | Manuscript access, reading and study follow each hero's own knowledge record. When it may fire, or fire again, is judged by the DM |
| House of the Hearth | A Place Beside the Fire | [[House of the Hearth - Area Events]] | Yes | A roleplayed act of care; whether it counts for a manuscript is the DM's ruling. Time spent is counted by the DM |
| House of the Hearth | The Safety of the Flame | [[House of the Hearth - Area Events]] | Yes | The hearth, lane and pressure controls are not marked on the map yet. When it may fire, or fire again, is judged by the DM |
| House of the Hearth | Regulate the Hearths | [[House of the Hearth - Area Events]] | Yes | The three controls' settings; the DM opens the ceremonial entrance |
| House of the Hearth | The Restless Ember | [[House of the Hearth - Area Events]] | Yes | The ember mark and its delayed damage at the end of the target's next turn; Spiteful Spark's once-per-encounter use. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |
| House of the Hearth | The Burning Household Guard | [[House of the Hearth - Area Events]] | Yes | Which composition stands where (rooms are provisional); heated squares, fury charges and the marked burst area. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. When it may fire, or fire again, is judged by the DM |
| House of the Hearth | Before the Black Hearth | [[House of the Hearth - Area Events]] | Yes | That the party knows the restoration method. When it may fire, or fire again, is judged by the DM |
| House of the Hearth | Ignarok, the Black Hearth | [[House of the Hearth - Area Events]] | Yes | The four objectives' states (restored, Prepared), the two final operations, his hit point loss per objective, phases, signature uses, marked squares and conduits, legendary actions. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |
| House of the Hearth | The Lantern of Warmth | [[House of the Hearth - Area Events]] | Yes | The Lantern's bearer, four charges and each hero's mastery stage |
| House of the Hearth | Restore the Eternal Hearth Current | [[House of the Hearth - Area Events]] | Yes | The leystone's four-state record, the tracker and the Blessing's use; no map of the control assembly yet. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| House of the Hearth | Let the Hearth Shelter Again | [[House of the Hearth - Area Events]] | Yes | District state: guardian outcome, relic ledger, environment and leystone kept separately. When it may fire, or fire again, is judged by the DM |

## Grand Workshop

Source note: [[Grand Workshop - Area Events]].

| Area | Event | Source note | In runtime data | Run by hand at the table |
|---|---|---|---|---|
| Grand Workshop | The Workshop That Stopped Giving | [[Grand Workshop - Area Events]] | Yes |  |
| Grand Workshop | Gifts for Every Home | [[Grand Workshop - Area Events]] | Yes | Time spent is counted by the DM |
| Grand Workshop | The Hoarded Current | [[Grand Workshop - Area Events]] | Yes | Which machinery the unstable leystone touches; designated hazards only. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Grand Workshop | Not Every Gift Is What It Seems | [[Grand Workshop - Area Events]] | Yes | Which gifts are Mimics is the DM's record; ordinary gifts and safe containers stay separate. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. When it may fire, or fire again, is judged by the DM |
| Grand Workshop | The Guardian of Abundance | [[Grand Workshop - Area Events]] | Yes | One 30-minute research block per attempt, counted by the DM. Time spent is counted by the DM |
| Grand Workshop | The Knowledge of the Golden Kingdom | [[Grand Workshop - Area Events]] | Yes | Manuscript access follows each hero's own knowledge record; the finite component stock. When it may fire, or fire again, is judged by the DM |
| Grand Workshop | Made to Be Shared | [[Grand Workshop - Area Events]] | Yes | A roleplayed act of Generosity; whether it counts for a manuscript is the DM's ruling. Time spent is counted by the DM |
| Grand Workshop | The Workshop's Safety Instructions | [[Grand Workshop - Area Events]] | Yes | That the party knows the four Earth counters. When it may fire, or fire again, is judged by the DM |
| Grand Workshop | Restore the Flow of Giving | [[Grand Workshop - Area Events]] | Yes | The four channels' settings; the DM opens the treasury entrance |
| Grand Workshop | The Unwanted Present | [[Grand Workshop - Area Events]] | Yes | The escape DC scales with level; the grapple and the one check-free 5-foot pull. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. Its two checks are asked from the Events panel at DC 12, the escape DC for levels 1 to 4. From level 5 the DM types the request with the number for the Mimic's locked level: a check row holds one number or the easy, medium or hard scale, and the escape DC (10 + proficiency bonus + one per eight levels) is neither |
| Grand Workshop | The Hoard's Protectors | [[Grand Workshop - Area Events]] | Yes | Which composition stands where (rooms are provisional); the Inventory Mark, the confiscated item and its return; tool proficiency is added by the DM. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. When it may fire, or fire again, is judged by the DM |
| Grand Workshop | Before the Golden Treasury | [[Grand Workshop - Area Events]] | Yes | That the party knows the restoration method. When it may fire, or fire again, is judged by the DM |
| Grand Workshop | Gildrath, the Hoarder | [[Grand Workshop - Area Events]] | Yes | The four objectives' states, the two final operations, his hit point loss per objective, seals and their temporary hit points, lanes, phases, signature uses and legendary actions. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |
| Grand Workshop | The Gift of Generosity | [[Grand Workshop - Area Events]] | Yes | The Gift's bearer, four charges and each hero's knowledge stage; the milestone |
| Grand Workshop | Restore the Foundation of Abundance | [[Grand Workshop - Area Events]] | Yes | The leystone's four-state record, the tracker and the Blessing's use; no map of the control assembly yet. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Grand Workshop | Abundance Belongs to Everyone | [[Grand Workshop - Area Events]] | Yes | District state: guardian outcome, relic ledger, environment and leystone kept separately. When it may fire, or fire again, is judged by the DM |

## Starlit Reindeer Barn

Source note: [[Starlit Reindeer Barn - Area Events]].

| Area | Event | Source note | In runtime data | Run by hand at the table |
|---|---|---|---|---|
| Starlit Reindeer Barn | The Forgotten Starlit Grounds | [[Starlit Reindeer Barn - Area Events]] | Yes |  |
| Starlit Reindeer Barn | The Bonds That Carried Christmas | [[Starlit Reindeer Barn - Area Events]] | Yes | Time spent is counted by the DM |
| Starlit Reindeer Barn | The Frozen Living Current | [[Starlit Reindeer Barn - Area Events]] | Yes | Which areas the unstable leystone touches; designated hazards only. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Starlit Reindeer Barn | The Caretakers of Nivareth | [[Starlit Reindeer Barn - Area Events]] | Yes | That the party knows Clear the Ice. Time spent is counted by the DM |
| Starlit Reindeer Barn | The Heart of Winter | [[Starlit Reindeer Barn - Area Events]] | Yes | One 30-minute research block per attempt, counted by the DM. Time spent is counted by the DM |
| Starlit Reindeer Barn | Chronicles of the Sacred Heart | [[Starlit Reindeer Barn - Area Events]] | Yes | Manuscript access follows each hero's own knowledge record; the two portions of diamond dust. When it may fire, or fire again, is judged by the DM |
| Starlit Reindeer Barn | No One Left Behind | [[Starlit Reindeer Barn - Area Events]] | Yes | A roleplayed act of care; whether it counts for a manuscript is the DM's ruling. Time spent is counted by the DM |
| Starlit Reindeer Barn | Stand Beside Your Companions | [[Starlit Reindeer Barn - Area Events]] | Yes | That the party knows the Water counters. When it may fire, or fire again, is judged by the DM |
| Starlit Reindeer Barn | Rescue the Starlit Reindeer | [[Starlit Reindeer Barn - Area Events]] | Yes | The three objectives' states and the one party-wide use of Starlit Companionship; the reindeer have no tokens. Time spent is counted by the DM |
| Starlit Reindeer Barn | The Disturbed Spring | [[Starlit Reindeer Barn - Area Events]] | Yes | Poisoned Affection's pair of heroes and its Wisdom save, whose number scales with level; Mend the Bond needs no roll. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |
| Starlit Reindeer Barn | The Frozen Watch | [[Starlit Reindeer Barn - Area Events]] | Yes | Which composition stands where (rooms are provisional); the icy area, the Bitter Winter Mark and the pursuit reaction. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. When it may fire, or fire again, is judged by the DM |
| Starlit Reindeer Barn | Before the Living Waters | [[Starlit Reindeer Barn - Area Events]] | Yes | That the party knows the restoration method. When it may fire, or fire again, is judged by the DM |
| Starlit Reindeer Barn | Crysalith, the Heartless | [[Starlit Reindeer Barn - Area Events]] | Yes | The four objectives' states, the two final operations, her hit point loss per objective, basins, frozen footprints, delayed damage, phases, signature uses and legendary actions. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |
| Starlit Reindeer Barn | The Heart of Love | [[Starlit Reindeer Barn - Area Events]] | Yes | The Heart's bearer, four charges and each hero's knowledge stage; the milestone |
| Starlit Reindeer Barn | Restore the Waters of Compassion | [[Starlit Reindeer Barn - Area Events]] | Yes | The leystone's four-state record, the tracker and the Blessing's use; no map of the control assembly yet. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Starlit Reindeer Barn | No Creature Faces Winter Alone | [[Starlit Reindeer Barn - Area Events]] | Yes | District state: guardian outcome, relic ledger, environment, reindeer and leystone kept separately. When it may fire, or fire again, is judged by the DM |

## Crown of Eternal Frost

Source note: [[Crown of Eternal Frost - Area Events]].

| Area | Event | Source note | In runtime data | Run by hand at the table |
|---|---|---|---|---|
| Crown of Eternal Frost | Beneath the Sacred Star | [[Crown of Eternal Frost - Area Events]] | Yes | The passage opens only after the five-relic resonance; the DM moves the party with the map list |
| Crown of Eternal Frost | The Gates of the First Winter | [[Crown of Eternal Frost - Area Events]] | Yes | The ward's released state; the DM opens the gates; the courtyard fight is optional. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. Its checks are in the room check list of map 16, in the wording of that map's setup. Time spent is counted by the DM |
| Crown of Eternal Frost | Architecture Before Christmas | [[Crown of Eternal Frost - Area Events]] | Yes | One 30-minute research block per attempt, counted by the DM. Its checks are in the room check list of map 17, in the wording of that map's setup. Time spent is counted by the DM |
| Crown of Eternal Frost | The Chamber of Ancient Spirit | [[Crown of Eternal Frost - Area Events]] | Yes | The ward's state (unresolved, Prepared, resolved); the fight is optional and placed by the DM. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. Its checks are in the room check list of map 17, in the wording of that map's setup |
| Crown of Eternal Frost | The Chamber of Primordial Air | [[Crown of Eternal Frost - Area Events]] | Yes | The ward's state; the fight is optional and placed by the DM; fixed anchors are not marked on the map. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. Its checks are in the room check list of map 17, in the wording of that map's setup |
| Crown of Eternal Frost | The Chamber of the Primordial Flame | [[Crown of Eternal Frost - Area Events]] | Yes | The ward's state; the fight is optional and placed by the DM; each Elemental needs a reachable pressure control. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. Its checks are in the room check list of map 17, in the wording of that map's setup |
| Crown of Eternal Frost | The Chamber of Ancient Foundations | [[Crown of Eternal Frost - Area Events]] | Yes | The ward's state; the fight is optional and placed by the DM; a confiscated item and its return. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. Its checks are in the room check list of map 17, in the wording of that map's setup |
| Crown of Eternal Frost | The Chamber of Preserved Waters | [[Crown of Eternal Frost - Area Events]] | Yes | The ward's state; the fight is optional and placed by the DM (an Ice Revenant instead only if assigned at map time). Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. Its checks are in the room check list of map 17, in the wording of that map's setup |
| Crown of Eternal Frost | The Forbidden Research Vault | [[Crown of Eternal Frost - Area Events]] | Yes | The vault's open state and which extracts were read; an extract is not the manuscript. Its checks are in the room check list of map 17, in the wording of that map's setup. Time spent is counted by the DM. When it may fire, or fire again, is judged by the DM |
| Crown of Eternal Frost | Audience with the Mother of Winter | [[Crown of Eternal Frost - Area Events]] | Yes | Her read-aloud passages and question-and-answer table are in her stat block note; what was revealed. The read-aloud is in the linked note, not in this file. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |
| Crown of Eternal Frost | Severance of the Primordial Ward Network | [[Crown of Eternal Frost - Area Events]] | Yes | The four wards' states, the two final operations, her hit point loss per objective, phases, signature uses, barriers, whiteouts, transposition markers and legendary resources; her scaled numbers are in the text. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. Its checks are in the room check list of map 18, in the wording of that map's setup |
| Crown of Eternal Frost | The Ashes of the First Winter | [[Crown of Eternal Frost - Area Events]] | Yes | Her defeat read-aloud and final words are in her stat block note; custody of the ashes and the relic ledger. The read-aloud is in the linked note, not in this file. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |

## Final Encounter and Recovery

Source note: [[Final Encounter and Recovery - Area Events]].

| Area | Event | Source note | In runtime data | Run by hand at the table |
|---|---|---|---|---|
| Final Encounter and Recovery | The Rite of Five Realms | [[Final Encounter and Recovery - Area Events]] | Yes | The six placements, the party's authorization and the 10-minute ceremony; the relics and ashes are not tabletop items |
| Final Encounter and Recovery | The Awakening | [[Final Encounter and Recovery - Area Events]] | Yes | The read-aloud is in its own note; the five relic records change into the corrupted weapons by hand; scaling is locked and initiative rolled. The read-aloud is in the linked note, not in this file. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |
| Final Encounter and Recovery | The Forsaken Claus | [[Final Encounter and Recovery - Area Events]] | Yes | His scaled numbers are in the text; phases, the five weapons' states, signature uses, legendary resources, Eldrivar's assistance uses and each hero's once-per-point advantage. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes |
| Final Encounter and Recovery | Restore the Five Virtues | [[Final Encounter and Recovery - Area Events]] | Yes | Each point's state (empowered, suppressed, Prepared, purified), the once-per-point suppression, his hit point loss per purification, the signatures' saves and scaled damage, the confiscated item. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. Its checks are in the Sanctum's room check list, word for word. When it may fire, or fire again, is judged by the DM |
| Final Encounter and Recovery | The Fate of Saint Nicholas | [[Final Encounter and Recovery - Area Events]] | Yes | Which ending the real encounter state gives; the two redemption contributions; what persists on a retreat. No read-aloud: the DM narrates. Creature tokens a new game does not already place are put on the map by the DM. The tabletop rolls the creatures' attacks from the Combat tab and takes their hit points, Armor Class and scaling from the creature profiles; the effects of powers, the saves against them, phases and legendary resources are the DM's, from the monster notes. When it may fire, or fire again, is judged by the DM |
| Final Encounter and Recovery | The Connections Beneath the Star | [[Final Encounter and Recovery - Area Events]] | Yes | That the five connections are identified. Its checks are in the Sanctum's room check list, word for word |
| Final Encounter and Recovery | Silence the Corrupted Resonance | [[Final Encounter and Recovery - Area Events]] | Yes | Which connections remain after the chosen ending; custody of any sealed vessel. Its checks are in the Sanctum's room check list, word for word. When it may fire, or fire again, is judged by the DM |
| Final Encounter and Recovery | Rebalance the Five Forces | [[Final Encounter and Recovery - Area Events]] | Yes | The five one-minute contributions; each stabilized district leystone already satisfies its own. Time spent is counted by the DM |
| Final Encounter and Recovery | Restore the Protective Circle | [[Final Encounter and Recovery - Area Events]] | Yes | The two one-minute steps of the last stage, in order; the read-aloud is narration inside the DM text. No read-aloud: the DM narrates. Its checks are in the Sanctum's room check list, word for word |
| Final Encounter and Recovery | The Future of Christmas | [[Final Encounter and Recovery - Area Events]] | Yes | Nicholas's fate, relic custody, village recovery and each hero's departure choice; the 10-minute banishment. No read-aloud: the DM narrates. When it may fire, or fire again, is judged by the DM |
