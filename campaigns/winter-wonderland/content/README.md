---
visibility: dm-only
---
# Winter Wonderland Room & Event Data

**DM reference · the tabletop reads the files listed under Structured campaign data**

Find the campaign notes that define what heroes see, what can happen in each location, and what to record before they leave. Use the linked notes to prepare the adventure, and to run it by hand where the tabletop keeps no record.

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

## What the tabletop has, and what stays by hand

State on 2026-12-16.

| Data | In the tabletop | Kept by the DM |
| --- | --- | --- |
| Room scenes and map setups | A room scene for each of the 31 maps and a map setup for each of the 29 battle maps: player descriptions, DM notes, arrival squares, walls, doors, lights, and what each hero can see | The two travel maps have no grid or walls, by design |
| Events and checks | The Events panel lists the 128 events, marks one resolved or deferred, shows its read-aloud and asks its checks; the room check lists hold 329 rows | What an event decided, and every state the notes name beyond resolved and deferred |
| Encounters and roll tables | Creature profiles for all 23 creatures (the Combat tab rolls their attacks and locks their level at initiative), starting tokens and the room dice | The effects of powers, saves against them, phases and legendary resources |
| Campaign progress | Found books, and events marked resolved | Guardian outcomes, relic recovery and charges, research and leystone restoration |

An event's key in the data file is its name in lower case with hyphens; keep the keys as they are once saved games record completed events. Show room and event names at the table. The linked campaign notes define the rules.

## Walking between maps

`map-exits.json` says which doors, stairs and road ends lead to another map: a player who walks a hero into one goes there. The Library's inner corridor is the Archives of Eternal Winter picture, walked like the village overview: each room's corridor door leads out to it and back (Grand Reception, Chronicles, the Athenaeum's south door, Bestiary, Relics, Eldrivar's Study, Restricted Archives and the Vault). The Athenaeum's west door leads in from the corridor; going out that way leads through the passage to the Grand Reception.

## Structured campaign data

Files the tabletop reads from this campaign pack, laid out like the Halloween pack's `content/` folder. The campaign notes stay authoritative; these files only repeat what the notes say. Map-by-map work follows [[VTT Map Standard]].

### In place

| File | What it holds | Status |
|---|---|---|
| `../campaign.json` (pack root) | The campaign manifest: version 1, ruleset 5e-2014, id `winter-wonderland`, the title, and the switches. Lighting, personal fog, doors, scaling and split party are on; the Halloween-only clock, Devil's Die, Tricks-or-Treats, Essence and final progression are off. It also lists the five opening notes kept outside the menu folders (`extraNotes`), the two navigation maps drawn without a grid (`navigationMaps`), and the Library of the Archives (`library`): the 30 manuscripts by discovery roll and The Five Faces of Corruption as Eldrivar's gift, each with its accepted cover in `../Artwork/Manuscript covers/` (used in place), rarity, manuscript, DM reference and reward feat, plus the [[Library Discovery Roll]] and [[Ancient Knowledge Progression]] as the shared rules. In the tabletop the DM picks the book a roll found by its cover, sees its lore, rewards and rolls together, and shows it to the players (cover and title) or shares its text by hand. | Present; passes the tabletop's manifest check |
| `theme.json` | The campaign's colours: version 1, name and one hex colour per tabletop colour name. Deep winter navy (`#101827` page, `#142235` panels, `#45617d` lines), frost-white text `#f1f8ff`, pale blue hints `#b6c9dc`, ice-blue accent `#b6dff5` with navy text on it, gold `#eacb78` and holly red `#a52332`. The join screen keeps the app's own colours. | Present; passes the tabletop's theme check |
| `../Lairs/00 Sanctum of the First Star.md` and `../Lairs/images/00 Sanctum of the First Star map.webp` | The opening room: the DM's room note (scene steps, layout, starting tokens, the grid size line the tabletop reads) and the map picture, a runtime copy of the Sanctum overhead map in `Artwork/Scenes/` | Present |
| `../Lairs/images/01 Winter Wonderland Village map.webp` and `../Lairs/images/Archives of Eternal Winter map.webp` | The village travel overview (map 01) and the Archives navigation map, runtime copies of the pictures in `Artwork/Scenes/`. Neither is a tactical map, so neither has a room note ([[VTT Map Standard]] section 3); in the tabletop's map list they are the two maps without a room note and without a grid size | Present; set up 2026-12-16 (see the sections below) |
| `../Lairs/02 Entrance Courtyard.md` and `../Lairs/images/02 Entrance Courtyard map.webp` | The first Archives room: the DM's room note (layout converted to the map's 16 x 16 grid, arrival, exits, encounter start, the grid size line) and the battle map, a runtime copy of the picture in `Artwork/Scenes/` | Present; set up 2026-12-16 (see the sections below) |
| `../Monsters/images/Corrupted Elf - <Element> Form token.webp` | The six Corrupted Elf form tokens (Air, Convergence, Earth, Fire, Spirit, Water), copies of the 512-pixel tokens in `Artwork/Tokens/` | Present |
| `../Monsters/images/Corrupted Elf token.webp` | The neutral Corrupted Elf token (no form), a byte-identical copy of `Artwork/Tokens/Neutral/Corrupted Elf - Token - 512.webp`: the token the DM's monster list places for the Corrupted Elf. The tabletop knows it as the Corrupted Elf by its name; it takes a form in a marked region or when the DM picks one, and never returns to the neutral picture ([[Corrupted Elf at the Table]] section 4; owner-approved recommendation, 2026-12-18) | Present |
| `../Lairs/NN <Title>.md` and `../Lairs/images/NN <Title> map.webp` for maps 03 to 29 | The remaining 27 battle maps: Archives rooms 03 to 10 (Grand Reception, Hall of Chronicles, Arcane Athenaeum, Bestiary Chambers, Hall of Sacred Relics, Eldrivar's Study, Restricted Archives, Celestial Vault), the four districts 11 to 14, the Underground Passage 15, the three Crown maps 16 to 18, the ten elf road maps 19 to 28 and the Central Convergence 29. Each picture is a runtime WebP copy of the picture in `Artwork/Scenes/` (1024 × 1024 or 1536 × 1024); each room note gives the layout converted to the map's grid where the location note gives squares, arrival, exits, encounter start and the grid size line | Present; set up 2026-12-16 (see the sections below) |
| `../Monsters/images/<Name> token.webp` and `../NPCs/images/<Name> token.webp` | The 20 district creatures and guardians (all of them with accepted art) in `Monsters/images/`, and the five key characters (Cursed Santa, Eldrivar, Morvanna, Nicholas Restored, Solstice) in `NPCs/images/`, byte-identical copies of the 512-pixel tokens in `Artwork/Tokens/`; beside them, since 2026-12-18, `<Name>.webp`: runtime copies of the 26 monster cards and the Morvanna and Cursed Santa cards (1024 × 1024 WebP, as the Halloween pack keeps them), which the creature notes embed | Present |
| `monster-profiles/<Creature name>.json` | The creature profiles: one file for each of the 20 district creatures and guardians, the Corrupted Elf, Morvanna and the Forsaken Claus (23 files). Each holds the creature's stat lines by level band (hit points, by three, four and five heroes for a guardian or final boss; Armor Class; attack bonus; save DC; saves; attacks per action; damage dice), its attacks, its powers with the level each unlocks at, and for the Corrupted Elf what each of its six forms changes, its spell lists, spell points and corruption charges. The values are those of each creature's own level table and powers note, and nothing else; the notes stay authoritative | Present; every file passes the tabletop's profile check, and each level row matches the note |
| `map-configs/00-sanctum-of-the-first-star.json` | The Sanctum's walls, low pedestals and balustrade, the village doors, six star lanterns, two candle stands and dim ambient light | Present; passes the tabletop's map setup check |
| `map-configs/nn-title.json` for maps 02 to 29 | One per battle map (29 files with the Sanctum's): walls, doors, lights, ambient light and terrain, as fractions of the picture; the road maps and the Central Convergence also carry their elemental regions | Present, made 2026-12-16 |
| `map-things.json` | What lies on a map for a hero to take, the player-safe line of an NPC's card and what runs with no DM. The Village Map lies in the Sanctum. Thirty manuscripts lie on their shelves and are turned up by a shelf search (the Restricted ones only located until the entrance ward opens); The Five Faces of Corruption is Eldrivar's gift once the heroes have met a Corrupted Elf. The five relics and the Ashes appear when their room's fight is won. Guardians wait for their room's puzzle, and the puzzle objects (lettered markers) open the warded doors | Present |
| `room-scenes.json` | Keyed by map name: one player line, a DM summary and arrival squares per room; `ground` marks open ground (`outdoors`: the village, the Entrance Courtyard, the ten roads, the Central Convergence and the Crown of Eternal Frost entrance) and the Underground Passage (`cave`), where a hero may look for tracks with no DM | Present for all 31 maps |
| `room-checks.json` | Keyed by map name: the checks the notes give with a DC | Present for 29 maps, 329 rows (the Underground Passage and the Archives navigation map have none) |
|  `room-materials.json` | Keyed by map name, what belongs to each map (with the items a map holds and the road reminder): the DM's screen shows only that map's materials | Present for all 31 maps |
| `game-start.json` | What a new game starts with: Eldrivar's and Solstice's sheets, Eldrivar's token, two pinned notes for the players in the Sanctum (the opening, shown; the five-relic mission, hidden until the DM shows it), and the tokens and pinned notes of every later map (58 tokens and 253 pinned notes in all; the sections below say what each batch added) | Present |
| `dm-only-pictures.json` | The pictures kept from players' screens: the bosses, the corrupted relics, the monsters, the final scenes, the battle maps, and since 2026-12-16 the uncorrupted relics, Solstice the pictures that wait for the party's arrival, the five guardians' token pictures and the throne token's picture named by her title (see Pictures kept for the DM below) | Present |

### Still to make

The map setups, room scenes, room checks and starting tokens of every map were made on 2026-12-16 and are in the table above. One optional file is left.

| File | What it will hold | Made with |
|---|---|---|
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

Set up 2026-12-16 for the first session's destination (finish list item 3). `map-configs/02-entrance-courtyard.json` holds the courtyard's walls, the closed Library doors and the open village gate, the two memorials (block movement, not sight), the four lanterns (bright 15 ft., dim 15 ft. more), dim ambient light and the difficult snow beds and fountain basin. `room-scenes.json` and `room-checks.json` now also hold the village overview (DM summary, road dice, the six village checks) and the courtyard (arrival at the gate, the five knowledge checks and the two Guiding Lanterns hints). `game-start.json` adds the two hidden Hollow Spirit tokens of the Wandering Guide and pinned notes: on the village, A Wonderland Forgotten (shown), the six destinations (shown by the DM during that scene) and the DM's note for the road to the Archives; in the courtyard, The Forgotten Knowledge (shown). `../campaign.json` lists the village and Archives area events and the courtyard location note as extra notes. The village overview has no map setup: it has no grid and no exits, so the DM moves the party from it with the travel map or the map list.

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

### Village paths

`village-paths.json` holds the 11 stops and 21 paths of the village picture, the battle map each path is fought on, the Elves' form on it and where arriving heroes are placed. The DM's travel map reads it; players are sent nothing of it.

`dm-guide.json` is the DM's step-by-step guide: one short step at a time in the campaign's order (where, what to read aloud, what to do, the fight, buttons to each feature). Its lines come from the First-Time DM Guide, the chapter outline, the room notes and the area events. Players are sent nothing of it.

### Corrupted Elf travel regions: the ten road maps and the Central Convergence

Set up 2026-12-16, each map read from its own picture (design review (2026-12-16)). `map-configs/19-…` to `map-configs/29-…` keep the regions they were registered with (columns 1 to 20 and 21 to 36 on the roads, on the Central Convergence, since 2026-12-22, the crossroads and one set of road arms for each district) and now also hold, for each map: dim ambient light; the lit lanterns and lamps (bright 20 ft., dim 20 ft. more) and ember pits (bright 10 ft., dim 10 ft. more); walls around tree clumps, boulder piles, the hedges and the Sanctum's round building (movement and sight) and around crates, carts, log piles, bells, hay bales and the like (movement only); and difficult terrain for deep snow, slush, frozen ponds, snow drifts and snow-covered road ruts. Low walls, fences and benches give half cover and are not walls. Nothing is a hazard. `room-scenes.json` holds a scene for each of the eleven maps (arrival at the left road end, or on the path below the Sanctum's door on the Central Convergence; the road dice, with the dominant element d6 at the center) and `room-checks.json` their checks: the DC 12 sign check, the countermeasure checks of the forms met on that map, and the optional road event that has its place there. `game-start.json` adds pinned notes and two tokens for each map: for the players the road's read-aloud, the painted star footpath on the five star roads and, at the center, the read-aloud, the roads, the door path and the Sanctum's door; for the DM the boundary, forms, dice and countermeasures, the squares where elves stand and the ways off, and the event's place. No Corrupted Elf token waits on these maps (ruled 2026-12-22): `encounters.json` holds the road dice tables and the squares for a group guarding, on the move or in ambush; the app rolls when a group sets out and places the elves as it arrives, at the campaign's average hero level. The Archives to Hall of Silent Bells road also holds the one spawn point of A Shadow at the Crossroads (2026-12-17): a hidden Hollow Spirit at (6,9) near the Archives end and a pinned note kept for the DM, for the village area event, not a road roll. content/map-exits.json links the road ends, the center, the Sanctum door and every turn at the ten road crossings for walking (a crossing the picture does not draw has its turns at the top and bottom edges beside it), and the village overview's buildings lead back in. All ten road ends of the Central Convergence lead to the five star road maps, and the painted star path on each of those maps leads back. The map list still works.

### The finale at the Sanctum

Set up 2026-12-16 (finish list item 7), on map 00 and with its own picture: the last chapters add no map. The room note `../Lairs/00 Sanctum of the First Star.md` has the section The finale on this map: where each control is, the order of play, the exact conditions of the three endings, the five stages that free the village, what the players are shown and when, and the design decisions of 2026-12-16 (two heroes use the three-hero line; the ash-circle release control on the south star mark of the outer circle at columns 14 to 15, row 22; the Fire controls on the Fire pedestal and the star marks at 19, 8 and 6, 15; the central control on the dais ring; containment can still become the cleanse until the outbound banishment is activated; Stage I is one roll for the party; the middle of the dais is cleared before the Rite). `game-start.json` pins 19 more notes on the Sanctum, all kept for the DM and placed after the three it already had: the order of play, the return with the ashes, the ceremony, his token and numbers, the fight, one note on each of the five points, the central control, the ash-circle release, the two star-mark Fire controls, the three endings, the five stages, his fate and the way home, Eldrivar's place and the retreat. They are written plainly (rewritten 2026-12-16), with the names of the Rite, the Awakening, the Forsaken Claus and the five corrupted weapons: a note kept for the DM is never sent to a player. `room-scenes.json` adds the finale to the Sanctum's DM text, and `room-checks.json` holds its 13 checks with the opening's one: the five purifications, Break the Chains (self), The Connections Beneath the Star, the five neutralizations and Sever the binding enchantment, each word for word the check of the area events and named there by its room. A new game places one token of the finale (design decision 2026-12-16): The Forsaken Claus, hidden, Large, with the Cursed Santa token picture, 79 hit points and armor class 15, waiting inside the north-east wall on columns 27 to 28, rows 1 to 2, where no hero can stand. The DM drags it onto the middle of the dais before the Rite, shows it at the Awakening, and swaps it for Nicholas Restored at the cleanse. The relics, the ashes, the points' states, his phase and the five stages are kept by the DM.

[Campaign Home](../00%20Campaign%20Home.md) · [Development Tracker](../Planning/Development%20Tracker.md)

Monsters on every map (ruled 2026-12-22): the first time a group comes into a map, `encounters.json` places one or two of that map's creature for each hero going (1d4 halved), besides any guardians and prepared creatures: Hollow Spirits on maps 02 to 07 and 10, Wraiths of Despair on 09, Screaming Carollers on 11, Ember Imps on 12, Corrupted Nutcrackers on 13, Frostbound Nymphs on 14, Fallen Star Sentinels on 16 and 18, Frostwind Specters on 17 and Corrupted Elves on the roads (19 to 29). The Sanctum of the First Star gets none, and neither do the village, Eldrivar's Study and the Underground Passage, which have no creature of their own. This replaces "no supporting creatures" where a room note says so.
