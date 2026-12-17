---
visibility: dm-only
---
# Winter Wonderland Room & Event Data

**DM reference · VTT integration pending**

Find the campaign notes that define what heroes see, what can happen in each location, and what to record before they leave. Use the linked notes to prepare and run the adventure manually.

| Start here | What it covers |
| --- | --- |
| [Locations](../Locations/00%20Winter%20Wonderland%20Locations.md) | The village, Sanctum, five districts, Crown of Eternal Frost, and finale |
| [Area Events](../Locations/Area%20Events%20Index.md) | The 128 authored events, their triggers, checks, outcomes, and whether they repeat |
| [Maps](../Maps/Map%20index.md) | Map artwork, battle-map plans, and setup status |
| [Library rolls](../Library/Library%20Discovery%20Roll.md) | The manuscript discovery roll and how to handle inaccessible books and duplicates |
| [Encounters](../Mechanics/Campaign%20Encounter%20and%20Advancement%20Budget.md) | Creature groups, scaling, and advancement |
| [Campaign progress](../Storyline/Campaign%20Chapters.md) | Required chapter steps, optional objectives, and milestones |

## At the table

Let the heroes choose where to go. Open the location and use its events when the party takes the relevant action or meets the stated conditions. For example, **The Silent Decorations** offers a check when the heroes investigate the fading enchantments. Record the result so a return visit reflects what they already learned.

## First data file

[Area event data](area-events.json) holds all 128 authored events in nine areas, in the order of the register: Sanctum of the First Star 14, Winter Wonderland Village 12, Archives of Eternal Winter 16, Hall of Silent Bells 16, House of the Hearth 16, Grand Workshop 16, Starlit Reindeer Barn 16, Crown of Eternal Frost 12, Final Encounter and Recovery 10. Each area points to its source note and repeats its summary, its table of places and its reference tables. Each event has a key (its name in lower case with hyphens), its name, context, type, place, chapters, frequency and whether it is required; the DM's trigger; the read-aloud where the note has one (`readAloudFrom` where the words are in another note); the DM's play text with its tables and further paragraphs; its checks in the shape of `room-checks.json` (label, ability, skills, DC, trigger, success, failure, and the room whose check list also offers the check); its encounters by party size and its creatures by their [[Monster index]] names; reward, what to record, limits, what the DM runs by hand, and its linked notes and pictures.

This is campaign data for the DM: the tabletop serves the file to the DM, refuses it to players, and lists the events for the DM in the Events panel, where an event is marked resolved or deferred, its read-aloud is shown and its checks are asked. Show read-aloud to players only when the DM reveals the event. The source notes stay authoritative; [[Runtime Events Accounting]] lists every event and what is run by hand.

## Planned VTT data

| Data | What it will describe |
| --- | --- |
| Room scenes and map setups | Player descriptions, DM notes, entrances, routes, doors, lights, and what each hero can see |
| Events and checks | Runtime controls for event availability, rolls, reveals, and outcomes (the event data itself is complete) |
| Encounters and roll tables | Creature profiles, placements, and the campaign's existing local dice procedures |
| Campaign progress | Resolved events, guardian outcomes, relic recovery, manuscript discoveries, and leystone restoration |

An event's key in the data file is its name in lower case with hyphens; keep the keys as they are once saved games record completed events. Show room and event names at the table. The linked campaign notes define the rules.

## Structured campaign data

Files the tabletop reads from this campaign pack, laid out like the Halloween pack's `content/` folder. The campaign notes stay authoritative; these files only repeat what the notes say. Map-by-map work follows [[VTT Map Standard]].

### In place

| File | What it holds | Status |
|---|---|---|
| `../campaign.json` (pack root) | The campaign manifest: version 1, ruleset 5e-2014, id `winter-wonderland`, the title, and the switches. Lighting, personal fog, doors, scaling and split party are on; the Halloween-only clock, Devil's Die, Tricks-or-Treats, Essence and final progression are off. It also lists the five opening notes kept outside the menu folders (`extraNotes`), the two navigation maps drawn without a grid (`navigationMaps`), and the Library of the Archives (`library`): the 30 manuscripts by discovery roll and The Five Faces of Corruption as Eldrivar's gift, each with its accepted cover in `../Artwork/Manuscript covers/` (used in place), rarity, manuscript, DM reference and reward feat, plus the [[Library Discovery Roll]] and [[Ancient Knowledge Progression]] as the shared rules. In the tabletop the DM picks the book a roll found by its cover, sees its lore, rewards and rolls together, and shows it to the players (cover and title) or shares its text by hand. | Present; passes the tabletop's manifest check |
| `theme.json` | The campaign's colours: version 1, name and one hex colour per tabletop colour name. Deep winter navy (`#101827` page, `#142235` panels, `#45617d` lines), frost-white text `#f1f8ff`, pale blue hints `#b6c9dc`, ice-blue accent `#b6dff5` with navy text on it, gold `#eacb78` and holly red `#a52332`. The join screen keeps the app's own colours. | Present; passes the tabletop's theme check |
| `../Lairs/00 Sanctum of the First Star.md` and `../Lairs/images/00 Sanctum of the First Star map.webp` | The opening room: the DM's room note (scene steps, layout, starting tokens, the grid size line the tabletop reads) and the map picture, a runtime copy of the Sanctum overhead map in `Artwork/Scenes/` | Present |
| `../Lairs/images/01 Winter Wonderland Village map.webp` and `../Lairs/images/Archives of Eternal Winter map.webp` | The village travel overview (map 01) and the Archives navigation map, runtime copies of the pictures in `Artwork/Scenes/`. Neither is a tactical map, so neither has a room note ([[VTT Map Standard]] section 3); in the tabletop's map list they are the two maps without a room note and without a grid size | Present; map setup pending |
| `../Lairs/02 Entrance Courtyard.md` and `../Lairs/images/02 Entrance Courtyard map.webp` | The first Archives room: the DM's room note (layout converted to the map's 16 x 16 grid, arrival, exits, encounter start, the grid size line) and the battle map, a runtime copy of the picture in `Artwork/Scenes/` | Present; map setup pending |
| `../Monsters/images/Corrupted Elf - <Element> Form token.webp` | The six Corrupted Elf form tokens (Air, Convergence, Earth, Fire, Spirit, Water), copies of the 512-pixel tokens in `Artwork/Tokens/` | Present |
| `../Lairs/NN <Title>.md` and `../Lairs/images/NN <Title> map.webp` for maps 03 to 29 | The remaining 27 battle maps: Archives rooms 03 to 10 (Grand Reception, Hall of Chronicles, Arcane Athenaeum, Bestiary Chambers, Hall of Sacred Relics, Eldrivar's Study, Restricted Archives, Celestial Vault), the four districts 11 to 14, the Underground Passage 15, the three Crown maps 16 to 18, the ten elf road maps 19 to 28 and the Central Convergence 29. Each picture is a runtime WebP copy of the picture in `Artwork/Scenes/` (1024 × 1024 or 1536 × 1024); each room note gives the layout converted to the map's grid where the location note gives squares, arrival, exits, encounter start and the grid size line | Present; map setup pending |
| `../Monsters/images/<Name> token.webp` and `../NPCs/images/<Name> token.webp` | The 20 district creatures and guardians (all of them with accepted art) in `Monsters/images/`, and the five key characters (Cursed Santa, Eldrivar, Morvanna, Nicholas Restored, Solstice) in `NPCs/images/`, byte-identical copies of the 512-pixel tokens in `Artwork/Tokens/` | Present |
| `monster-profiles/<Creature name>.json` | The creature profiles: one file for each of the 20 district creatures and guardians, the Corrupted Elf, Morvanna and the Forsaken Claus (23 files). Each holds the creature's stat lines by level band (hit points, by three, four and five heroes for a guardian or final boss; Armor Class; attack bonus; save DC; saves; attacks per action; damage dice), its attacks, its powers with the level each unlocks at, and for the Corrupted Elf what each of its six forms changes, its spell lists, spell points and corruption charges. The values are those of each creature's own level table and powers note, and nothing else; the notes stay authoritative | Present; every file passes the tabletop's profile check, and each level row matches the note |
| `map-configs/00-sanctum-of-the-first-star.json` | The Sanctum's walls, low pedestals and balustrade, the village doors, six star lanterns, two candle stands and dim ambient light | Present; passes the tabletop's map setup check |
| `room-scenes.json` | Keyed by map name: one player line, a DM summary and arrival squares per room | The Sanctum only |
| `room-checks.json` | Keyed by map name: the checks the notes give with a DC | The Sanctum only |
| `game-start.json` | What a new game starts with: Eldrivar's and Solstice's sheets, Eldrivar's token, and two pinned notes for the players (the opening, shown; the five-relic mission, hidden until the DM shows it) | Present |
| `dm-only-pictures.json` | The pictures kept from players' screens: the bosses, the corrupted relics, the monsters, the final scenes, the battle maps, and since 2026-12-16 the uncorrupted relics, Solstice the pictures that wait for the party's arrival, the five guardians' token pictures and the throne token's picture named by her title (see Pictures kept for the DM below) | Present |

### Still to make, map by map

| File | What it will hold | Made with |
|---|---|---|
| `map-configs/nn-title.json` | One per remaining battle map: walls, doors (sealed exits for the binding), windows, lights, ambient light and terrain, as fractions of the picture | Each map in [[VTT Map Standard]] section 8, after it passes the gate in section 6 |
| `room-scenes.json` | The remaining rooms, added to the file above | The room notes in `Lairs/` |
| `room-checks.json` | The remaining rooms' checks and saves (labels, ability, skills, DC, trigger, success, failure) | The area-events notes; DCs as written there, never new ones |
| `game-start.json` | The monster sheets and hidden encounter tokens of later maps, added to the file above | After the maps and monster sheets are in the tabletop |
| `rules-catalog.json` | Optional: the campaign's own items, feats and abilities for the character builder (relics, manuscript rewards) | Only if the owner wants them in the builder |

Halloween's `candy.json` and `counterplay.json` belong to its Tricks-or-Treats and lair counterplay and have no Christmas use.

### What the tabletop expects that this pack doesn't have yet

These are reported to the tabletop side; nothing in the campaign is moved or renamed for them.

- **Battle maps** are found only as `Lairs/images/NN Title map.<ext>`, with the grid read from `Size: C x R squares` in `Lairs/NN Title.md`. This pack's `Lairs/` folder now holds all 30 maps: the Sanctum, the village overview, the Archives navigation map and the 27 tactical maps 02 to 29 ([[VTT Map Standard]] section 3). The ten road maps and the Central Convergence take the numbers 19 to 29 in the order they were made, which the standard does not number. The village travel overview and the Archives navigation map are listed in `../campaign.json` under `navigationMaps`, so the tabletop draws no grid on them and names them as navigation maps in its map list. The Archives navigation grid (153 columns by 102 rows) is wider than the 120 columns the tabletop accepts, so it is written in the [[Map index]] only.
- **Monster tokens** are found only as `Monsters/images/<Name> token.<ext>` (a monster's own token as `.png`). This pack keeps its tokens in `Artwork/Tokens/<Element>/<Name> - Token.png`; every token with accepted art is copied into `Monsters/images/` (the six Corrupted Elf forms and the 20 district creatures and guardians) or `NPCs/images/` (the five key characters). The tabletop's monster list looks for `.png` tokens only, so the `.webp` tokens appear in the token menu, not as a monster's own token.
- **Notes in the DM's menu** are listed only from the pack root, `Player Guide/`, `DM Secrets/`, `Story & Rules/`, `Handouts/`, `NPCs/` and `Villain/`, and a link inside a note opens in the app only when its target is listed. The opening notes in `Storyline/`, `Locations/`, `Maps/` and `Monsters/` (the Map index, the Sanctum, the opening scene, Elf Routes, Corrupted Elf Encounters) stay where they are and are listed in `../campaign.json` under `extraNotes`, grouped as Maps, Places, Story and Encounters, so they are in the DM's menu and links to them open in the app. All five stay the DM's: the list never opens a note to players that its own front matter keeps back.
- **Monster notes** are listed from `Monsters/` itself (not its subfolders) when they carry `type: monster`. All 20 district monsters do; the two boss stat blocks are in `Monsters/Bosses/`.
- **Handouts and cover** come from `Handouts/`; the door table `Handouts/Monster-List.md` drives the Devil's Die, which this campaign switches off.

### Session 1 path: village overview and Entrance Courtyard

Set up 2026-12-16 for the first session's destination (finish list item 3). `map-configs/02-entrance-courtyard.json` holds the courtyard's walls, the closed Library doors and the open village gate, the two memorials (block movement, not sight), the four lanterns (bright 15 ft., dim 15 ft. more), dim ambient light and the difficult snow beds and fountain basin. `room-scenes.json` and `room-checks.json` now also hold the village overview (DM summary, road dice, the six village checks) and the courtyard (arrival at the gate, the five knowledge checks and the two Guiding Lanterns hints). `game-start.json` adds the two hidden Hollow Spirit tokens of the Wandering Guide and pinned notes: on the village, A Wonderland Forgotten (shown), the six destinations (shown by the DM during that scene) and the DM's note for the road to the Archives; in the courtyard, The Forgotten Knowledge (shown). `../campaign.json` lists the village and Archives area events and the courtyard location note as extra notes. The village overview has no map setup: it has no grid, and the tabletop's doors do not lead to other maps, so the DM moves the party with the map list.

### Pictures kept for the DM

Design decision 2026-12-16 (first-session acceptance): a picture is the players' when its character, place, relic or scene is introduced, and the DM's until then, also for a player who types its address. The 31 artwork pictures that were still open to players are classified below in `dm-only-pictures.json`. `paths` lists every picture kept for the DM, until a shown token wears it or the DM shows it by hand; `arrival` names those of them that open by themselves once the party has been on a map.

| Pictures | Count | Players have them |
|---|---|---|
| Village overview labelled (two sizes), Village overview alternate, the village Travel Map, First Sight of Winter Wonderland | 5 | When the party arrives on the village overview. The labels name the six public destinations only |
| Library concept (two sizes) | 2 | When the party arrives in the Entrance Courtyard |
| Bell hall concept (two sizes) | 2 | When the party arrives in the Hall of Silent Bells |
| House concept (two sizes) | 2 | When the party arrives in the House of the Hearth |
| Workshop concept | 1 | When the party arrives in the Grand Workshop |
| Starlit Reindeer Barn scene | 1 | When the party arrives in the Starlit Reindeer Barn |
| The five uncorrupted relics | 5 | When the DM shows the relic, at its discovery |
| Solstice's portrait and two tokens | 3 | When Solstice's token is shown on a map, or the DM shows the portrait |
| The Village Boundary | 1 | When the DM shows it, as the heroes examine the boundary |
| House concept corrupted | 1 | When the DM shows it; it gives away the corruption of the House |
| Eldrivar: Head Elf portrait, full body (two sizes), summoning (two sizes), two tokens; the Sanctum concept | 8 | From the start: Eldrivar stands in the Sanctum when the game begins, and the summoning picture belongs to the opening scene |

The DM can show a district's concept art earlier, when the district is first described in the village. Showing a picture by hand, the `arrival` list and showing the Opening scene handout (`"reveal": "dm"` on its entry in `../campaign.json`) use the matching tabletop change, which is merged: the DM can show a kept picture or the Opening scene to the players, and the pictures of the `arrival` list open when the party arrives on their map. Until one of these happens a picture listed here is the DM's, and the Opening scene is in the DM's menu only.

### Corrupted Elf travel regions: the ten road maps and the Central Convergence

Set up 2026-12-16, each map read from its own picture (design review (2026-12-16)). `map-configs/19-…` to `map-configs/29-…` keep the regions they were registered with (columns 1 to 20 and 21 to 36 on the roads, the whole map on the Central Convergence; checked, unchanged) and now also hold, for each map: dim ambient light; the lit lanterns and lamps (bright 20 ft., dim 20 ft. more) and ember pits (bright 10 ft., dim 10 ft. more); walls around tree clumps, boulder piles, the hedges and the Sanctum's round building (movement and sight) and around crates, carts, log piles, bells, hay bales and the like (movement only); and difficult terrain for deep snow, slush, frozen ponds, snow drifts and snow-covered road ruts. Low walls, fences and benches give half cover and are not walls. Nothing is a hazard. `room-scenes.json` holds a scene for each of the eleven maps (arrival at the left road end, or at the foot of the Sanctum's stair on the Central Convergence; the road dice, with the dominant element d6 at the center) and `room-checks.json` their checks: the DC 12 sign check, the countermeasure checks of the forms met on that map, and the optional road event that has its place there. `game-start.json` adds pinned notes and two tokens for each map: for the players the road's read-aloud, the star footpath on the five star roads and, at the center, the read-aloud, the five paths and the Sanctum's door; for the DM the boundary, forms, dice and countermeasures, the squares where elves stand and the ways off, and the event's place. The two hidden preparation Corrupted Elf tokens the review asked for on each map are in `game-start.json` (2026-12-16): on the map's guarding squares, hidden, AC 12 and HP 11, each named and pictured as the form of the square it stands on (`../Monsters/images/Corrupted Elf - <Element> Form token.webp`, the picture the form change knows); the room notes and the DM's pinned notes give the other squares. The tabletop's doors do not lead to other maps, so the DM moves the party between the roads, the center and the Sanctum with the map list.

### The finale at the Sanctum

Set up 2026-12-16 (finish list item 7), on map 00 and with its own picture: the last chapters add no map. The room note `../Lairs/00 Sanctum of the First Star.md` has the section The finale on this map: where each control is, the order of play, the exact conditions of the three endings, the five stages that free the village, what the players are shown and when, and the design decisions of 2026-12-16 (two heroes use the three-hero line; the ash-circle release control on the south star mark of the outer circle at columns 14 to 15, row 22; the Fire controls on the Fire pedestal and the star marks at 19, 8 and 6, 15; the central control on the dais ring; containment can still become the cleanse until the outbound banishment is activated; Stage I is one roll for the party; the middle of the dais is cleared before the Rite). `game-start.json` pins 19 more notes on the Sanctum, all kept for the DM and placed after the three it already had: the order of play, the return with the ashes, the ceremony, his token and numbers, the fight, one note on each of the five points, the central control, the ash-circle release, the two star-mark Fire controls, the three endings, the five stages, his fate and the way home, Eldrivar's place and the retreat. They name neither the enemy nor the turned relics. `room-scenes.json` adds the finale to the Sanctum's DM text, and `room-checks.json` holds its 13 checks with the opening's one: the five purifications, Break the Chains (self), The Connections Beneath the Star, the five neutralizations and Sever the binding enchantment, each word for word the check of the area events and named there by its room. No token of the finale is placed by a new game: the DM puts down the Cursed Santa token hidden before the Rite and shows it at the Awakening, and swaps it for Nicholas Restored at the cleanse. The relics, the ashes, the points' states, his phase and the five stages are kept by the DM.

[Campaign Home](../00%20Campaign%20Home.md) · [Development Tracker](../Planning/Development%20Tracker.md)
