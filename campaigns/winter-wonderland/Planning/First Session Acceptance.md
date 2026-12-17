---
visibility: dm-only
type: validation
status: app run done 2026-12-16; the run at a table with dice is still to do
---
# First Session Acceptance

Date: 2026-12-16. Item 4 of the finish list in the [[Development Tracker]].

The first session, as the [First-Time DM Guide](../DM%20Secrets/First-Time%20DM%20Guide%20-%20Winter%20Wonderland.md) gives it, was played on a test server of the tabletop by one DM screen and two player screens: the Sanctum of the First Star, the village overview, the road to the Archives and the Entrance Courtyard, to the stopping point at the Library doors. The game was started from the library as the DM dashboard starts it. The screens were driven through the tabletop's own interface for programs, not by people in a browser, so what is recorded here is what the server allows, refuses and sends to each screen. How each control looks and feels on the page is not covered, and neither is a table of people with dice: see What is still to do.

Two test heroes at level 1 were used, one per player.

## Result

| Acceptance point | Result |
|---|---|
| The pack loads without errors and the catalog lists its maps, monsters, notes, tokens, books, Library and forms | Pass |
| A DM and two players join and play the opening through the Entrance Courtyard | Pass, with the things done by hand listed under Gaps |
| A Corrupted Elf crossing a region boundary changes form, picture and powers, and changes back | Pass |
| A player cannot read the DM's notes and guides, lair maps or monster tokens before they are revealed | Failed on the first run in three ways; all three are fixed in the tabletop (see Bugs found and fixed) and the second run passes |
| Every step of the written first session can be carried out with what the tabletop offers | Pass for the session's path; ten gaps, none of which stops the session; gaps 1, 2, 3 and 7 are answered under Decided 2026-12-16 |
| Save and resume | Pass |
| Everything in the campaign can be reached in the tabletop, not only what the first session uses | Failed on the first sweep (181 notes and 562 embedded pictures could not be reached from the DM's screen); fixed in the tabletop and in the pack, and the second sweep passes (see Everything reachable in the tabletop) |

## Steps played

Each line was played on the running server. "Refused" means the server answered a player's attempt with a refusal and changed nothing.

### Starting and joining

| Step | Result |
|---|---|
| The server starts with the pack and its log holds no error | Pass |
| The DM's catalog: 31 maps, 21 monsters, 112 notes, 31 tokens, the rulebook reference, the Library with its 31 books and 2 rules, the Corrupted Elf with its six forms, the winter theme | Pass |
| A game started from the library begins with Eldrivar on the Sanctum map, Solstice off the map with its sheet ready, two Hollow Spirits hidden in the courtyard and the pinned notes | Pass |
| The DM joins with the game's DM key; a DM without it is refused | Pass |
| Two players join with the join code; a wrong code and no code are refused | Pass |
| Each player gets a hero and chooses it | Pass |
| A player's catalog at the start: the Sanctum map only, no monsters, no tokens, the three Player Guide notes | Pass on the second run (first run: all 31 map names) |

### Sanctum of the First Star

| Step | Result |
|---|---|
| The heroes arrive together on the dais | Pass |
| The opening note The Last Christmas Wish is shown to both players from the start | Pass |
| A player moves their own token; a player cannot move Eldrivar | Pass |
| The DM switches the room's vision setup on; each player gets their own view and their own explored area | Pass |
| The DM shows the pinned note Five Relics, One Hope and both players receive it; a player cannot show it | Pass |
| The DM asks one hero for the DC 10 check on Eldrivar's exhaustion; only that hero's player can roll it, the DC is not sent to the player, the result goes to the DM and the roller | Pass |
| Solstice placed on the map from its sheet when it returns, and removed again | Pass |
| The south doors: closed they stop a token ("A wall is in the way."), a player opens them only from beside them, and walks through | Pass |

### Winter Wonderland Village

| Step | Result |
|---|---|
| The DM moves the whole party to the village with the map list; a player cannot | Pass |
| The village has no grid and no vision setup, as written | Pass |
| A Wonderland Forgotten is shown to the players; the six destination notes start hidden and reach both players when the DM shows them | Pass |
| The DM's note on the road to the Archives is never sent to a player | Pass |
| The road d20 rolled by the DM in secret is not sent to the players; a player's own roll is seen by all | Pass |
| Split party: one hero is sent ahead to the courtyard, the other stays; each player gets only their own room's pins, tokens and view | Pass |

### Entrance Courtyard

| Step | Result |
|---|---|
| The heroes arrive at the open village gate | Pass |
| Dim light and four lit lanterns; each player sees by their own hero | Pass |
| The frozen fountain and the snow beds cost double movement and say so | Pass |
| The memorials and the walls stop a token | Pass |
| The Forgotten Knowledge is shown to the players | Pass |
| A knowledge check asked of one hero and rolled by its player | Pass |
| A lantern put out and lit again by a player standing beside it | Pass |
| The Library doors opened and closed by a player standing beside them | Pass |
| The hidden Hollow Spirits are in nothing a player is sent, and the spirit's picture is refused until the DM shows the spirit; a player cannot reveal it | Pass |
| The DM shows one spirit and removes the other | Pass |
| Initiative: the DM asks, a player rolls for their own hero only, the DM fills the rest, turns advance, the DM ends it; a player can do none of the DM's parts | Pass |
| A hero's attack and damage rolls, seen by everyone | Pass |
| Damage to the spirit set by the DM only; the players do not get its hit points or Armor Class | Pass on the second run (first run: its Armor Class was sent) |
| The spirit's Spectral Touch rolled by the DM in secret with plain dice, and the hero's damage applied | Pass, by hand (see Gaps) |
| Lantern of Lost Courage: the DC 12 Wisdom save asked of one hero, and frightened set on a failure | Pass |
| The spirit at 0 hit points falls for every screen | Pass |
| The session stops at the Library doors | Pass |

### The Library's books

| Step | Result |
|---|---|
| The DM picks a book and shows it found; its cover is refused to players before and served after | Pass |
| The book's text is refused to players until the DM shares it | Pass |
| The DM's reference page and reward page of a book are always refused to players | Pass |
| A restricted book can be marked located, and its text cannot be shared while it is only located | Pass |
| Showing the same book twice answers with a reminder of the duplicate rule | Pass |
| Eldrivar's gift shown on the players' shelf | Pass |
| A player cannot show, locate or share a book | Pass |

### Save and resume

| Step | Result |
|---|---|
| The server is stopped and started again on the same saved game | Pass |
| The same game is running: heroes at the Library doors with their hit points and conditions, door and lantern states, vision settings, shown pins, found books and what the players have discovered all kept | Pass |
| The maps the party has visited stay open to the players after the restart; the others stay refused | Pass |

### A Corrupted Elf crossing a boundary

Played on the outer road from the Archives to the Hall of Silent Bells, whose setup has two regions: Spirit on the Archives side and Air on the Bells side.

| Step | Result |
|---|---|
| An elf placed on the Archives side takes the Spirit Form: name, token picture and powers section as `campaign.json` gives them | Pass |
| Moved within the same region it keeps its form | Pass |
| Moved across the boundary it becomes the Air Form: name, picture and powers section change; it is the same token and keeps its hit points and conditions | Pass |
| The DM gets a private line naming the side of the boundary and the two forms; the players get only "Corrupted Elf changes into its Air Form." | Pass |
| Moved back it returns to the Spirit Form | Pass |
| A hidden elf changes form with no line and no picture sent to the players | Pass |
| A form's picture is refused to players until an elf in that form has been shown to them; the powers note is always refused to players | Pass |
| A player cannot set a form or move the elf | Pass |
| An elf placed on the central map takes the Convergence Form and the DM gets its entry roll | Pass |

### What a player is refused

| Step | Result |
|---|---|
| The DM guides, Hidden Truths, the lair notes, the monster notes and powers, `campaign.json` and the pack's content files | Refused |
| Every map setup, the saved game, the DM's routes and every DM-only action | Refused |
| Map pictures of places the party has not visited (the Throne, the Crown, the Underground Passage, the Library rooms, the roads) | Refused on the second run (first run: every map picture was served) |
| Pictures of Morvanna, Cursed Santa, Astravex and every monster token before the DM shows them | Refused on the second run (first run: a player could make the server serve one by naming it as a token picture) |
| Manuscript covers and texts before they are found and shared | Refused |
| Served to players, as intended: the Player Guide notes, Eldrivar's token, the opening picture, and each map once the party has been there | Pass |

## Bugs found and fixed

Found in the first run and fixed in the tabletop, on its branch `dev/winter-first-session-acceptance`, with tests. That branch is merged: they are in play.

1. **Every map of the pack was open to players.** The tabletop hid only maps listed in a door table, which this pack does not have, so a player's catalog named all 31 maps and any map picture could be opened, the Throne of the First Winter and the Crown included. Now, in a campaign pack without a door table, a map is hidden from players until the party or one of its heroes has been there.
2. **A player could unlock a hidden picture.** A player who added a token, or changed their hero's token, with the address of a hidden picture made the server treat that picture as revealed: Morvanna, Cursed Santa and Astravex could be opened that way. Now a picture a player may not see is not accepted from a player; the token gets a letter instead.
3. **A monster's Armor Class was sent to players** with its token. It is now left out, like its hit points.
4. **Most of the campaign's notes could not be opened from the DM's screen.** Only the guides, the lair and monster pages, the Library's notes and five listed notes were known to the tabletop; a link to any other note (Storyline, Locations, Mechanics, Characters, Relics, Magic, the monsters' powers and scaling) stayed plain words or opened as raw text. Now every note in the campaign's folders opens from a link.
5. **Pictures embedded in notes were not drawn.** A note's embedded picture was dropped by the note reader. Now it is drawn for the DM, and an embedded note is shown as a link to it.
6. **A monster's page had no picture and no Place button,** because the tabletop looked for a token in one picture format only. Now 20 of the 21 monster pages show their token; the Corrupted Elf has its six forms instead.

## Gaps

None of these stops the session. Each says what the DM does instead.

1. **Vision starts switched off.** A new game has every room's vision setup off until the DM ticks "Switch vision on for this map" for that room. With it off, players see the whole map and every token that is not hidden. Neither the First-Time DM Guide nor the room notes say to switch it on for the Sanctum and the Entrance Courtyard. Add the step to the guide's preparation. Closed 2026-12-16: a new game of this pack now starts with vision switched on for every map that has a vision setup (the pack asks for it in its manifest), and off for the two travel maps; the guide says so.
2. **Hollow Spirit attacks are rolled by hand.** The pack has no creature profiles yet (item 6 of the finish list), so the tabletop's monster attack button answers that the profile is unavailable. The DM rolls Spectral Touch and its damage with the dice, in secret, and applies the damage. The same goes for a Corrupted Elf. Closed 2026-12-16: the pack now has a creature profile for every runtime creature (`content/monster-profiles/`), and the attack button rolls from it.
3. **A Corrupted Elf token carries only its hit points.** Its Armor Class, attack, charge and the level it is locked at are read from [[Corrupted Elf at the Table]] and kept by the DM. Closed 2026-12-16: the elf's token card keeps its locked level, Armor Class, charges, spell points and used powers from its creature profile.
4. **The road is narration and dice.** The road maps have art and one of them has regions, but none has walls, lights or arrival squares yet. The road d20, d4 and d6 are rolled with plain dice; the room scene and the DM's pinned note give the tables. A Shadow at the Crossroads has no map of its own.
5. **The Guiding Lanterns puzzle is narration.** A lantern can be put out and lit, not turned, and its flicker from gold to violet is described. Whether it is solved, and the advantage it gives, are the DM's to record.
6. **Half cover from benches and low walls, the golden spark of Borrowed Courage and the duplicate-book rule** are applied by the DM; the tabletop reminds about the duplicate rule and does nothing more.
7. **The Opening scene handout does not reach players through the tabletop.** Its note is marked open to players, but it is listed in the DM's menu only (as decided in the design review), so a player asking for it is refused. Its words reach players as the pinned note The Last Christmas Wish. Decided 2026-12-16, point 2: the DM reveals it.
8. **There is no separate "show a handout" control.** Showing something to the players means showing a pinned note, showing a Library book, or revealing a token.
9. **Map names shown to players carry their number,** as in "The whole party moves to 01 Winter Wonderland Village."
10. **The area events data file labels its events with letter-and-number codes.** The tabletop does not read the file yet and no note shows the codes, but the campaign uses plain names; they should go before the file is wired in (item 6). Done 2026-12-16: the file holds all 128 events under their names, each with a plain key made from its name ([[Runtime Events Accounting]]).

On the first run the links from the First-Time DM Guide to the table sheets and to Chapter I opened as raw text, and links in the room notes showed as plain words. That is bug 4 above, fixed.

Also noted, already written in the pack and working as written: the tabletop's doors do not lead to other maps, so the DM moves the party with the map list; the Grand Reception is not set up, so the session ends at the Library doors.

## For live play

- **Start the game from the DM dashboard.** Only a game started from the library begins with Eldrivar, the hidden spirits and the pinned notes. A server merely pointed at the pack opens an empty game.
- **Vision is already on** for the Sanctum, the Entrance Courtyard and every other map with a setup when the game starts (gap 1, closed). Look at each map once as a player before the session.
- **Keep monsters hidden until they are met.** A token that is not hidden, on a map whose vision the DM has switched off, is sent to every player wherever their hero is, and a form change of an elf that is not hidden is announced to everyone. Elves placed ahead of time on a road should be hidden.
- **Until the tabletop fixes are merged,** every map picture is open to a curious player (bug 1), and most links in the DM's notes do not open (bug 4).
- **In a game without sign-in, players are trusted with each other's sheets:** one player can change another's hero. This is the tabletop's documented behaviour for a table of friends.
- The private campaign ledger of Chapter I (home realms, relic count, road rolls, the encounter's state) is kept by the DM outside the tabletop; saved positions, hit points, conditions, doors, lanterns, pins and found books are kept by the game.

## Everything reachable in the tabletop

A sweep of the whole pack, not only the first session: on the test server, as the DM, every address the catalog lists was opened; the catalog was compared with the 623 files of the pack; every link and embedded picture in every note the DM can open was followed; and as a player, every file of the pack was asked for by its address. The numbers are from the second sweep, after the fixes; "first sweep" gives what was found before them.

### What the DM's catalog lists

| Kind | Listed | Opened | Failed | First sweep |
|---|---|---|---|---|
| Map pictures | 31 | 31 | 0 | same |
| Lair notes | 29 | 29 | 0 | same |
| Map setups (walls, lights, regions), asked for each map | 31 | 31 | 0 | same |
| Monster notes | 21 | 21 | 0 | same |
| Monster page pictures | 20 | 20 | 0 | 0 listed |
| Notes in the reference menu | 18 | 18 | 0 | same |
| Notes opened from a link | 272 | 272 | 0 | 94 listed |
| Token pictures | 31 | 31 | 0 | same |
| Rulebook reference | 1 | 1 | 0 | same |
| Library book covers | 31 | 31 | 0 | same |
| Library book texts | 31 | 31 | 0 | same |
| Library DM references | 31 | 31 | 0 | same |
| Library reward pages | 30 | 30 | 0 | same |
| Library rules | 2 | 2 | 0 | same |
| Corrupted Elf form tokens | 6 | 6 | 0 | same |
| Corrupted Elf powers note (six sections, all found) | 1 | 1 | 0 | same |
| Pictures for the notes' embeds | 259 | 259 | 0 | 0 listed |

Nothing the catalog lists failed to open or came back empty, on either sweep. No listed address differs from its file's name in letter case.

### The pack's files against the catalog

"Listed" counts the files the DM's screen can reach from a menu, a panel or a link.

| Folder | Files | Listed, first sweep | Listed now | Left out |
|---|---|---|---|---|
| Artwork | 199 | 31 | 199 | none |
| Characters | 9 | 0 | 9 | none |
| DM Secrets | 43 | 37 | 43 | none |
| Feats | 30 | 30 | 30 | none |
| Lairs | 60 | 60 | 60 | none |
| Library | 35 | 32 | 35 | none |
| Locations | 81 | 5 | 81 | none |
| Magic | 5 | 0 | 5 | none |
| Maps | 4 | 1 | 4 | none |
| Mechanics | 20 | 1 | 20 | none |
| Monsters | 84 | 49 | 84 | none |
| NPCs | 5 | 5 | 5 | none |
| Player Guide | 3 | 3 | 3 | none |
| Relics | 7 | 0 | 7 | none |
| Storyline | 13 | 1 | 13 | none |
| Planning | 1 | 0 | 0 | By design: the tabletop does not read planning notes |
| Templates | 1 | 0 | 0 | By design: an authoring template |
| The pack's data folder | 20 | 0 | 0 | By design: data the tabletop reads itself (room scenes, checks, the start of a game, map setups); the 13 map setups are refused by address and reached through the Map Builder |
| The pack's root | 3 | 1 | 1 | By design: the Campaign Home is in the menu; the pack's readme and its manifest are not notes for the table |

The first sweep's gap was by design of the tabletop, which read only its own folders and left the authoring folders alone; for this campaign that left 181 notes and 166 pictures with no way to reach them from the DM's screen. Fixed in the tabletop (bugs 4 to 6).

Thirty-seven pictures are not embedded in any note: all are the small copies of art that is embedded at full size (the 512 pixel tokens and the lighter copies of five illustrations). They are listed and open; nothing shows them on its own.

Two maps have no lair note: the village overview and the Archives navigation map. Their room scenes carry their text.

Eighteen of the 31 maps have no setup yet (the village overview by design; the Grand Reception to the Celestial Vault, the four other districts, the Underground Passage, the three Crown maps and the Archives navigation map: item 5). Thirteen have one, and the eleven roads and the centre have their regions.

No monster has a profile for the tabletop's attack buttons yet (gap 2; item 6).

### Links and embedded pictures in the notes

340 notes can be opened by the DM (the catalog's notes, the monster pages and the lair notes). On the first sweep only 146 could.

| Kind | Found | Open or are drawn | Do not |
|---|---|---|---|
| Links between notes, written the vault's way | 4,482 | 4,428 | 54 |
| Links written the Markdown way | 223 | 221 open in the reader, 2 open as a file | 0 |
| Embedded pictures | 562 | 562 | 0 (first sweep: none was drawn) |
| Embedded notes, shown as a link | 126 | 126 | 0 (first sweep: none was shown) |

- No link points at a missing heading, no embedded picture is missing, and no file name is spelled with the wrong letter case.
- **38 links named a note that does not exist:** the five district bosses were linked by their short names (Astravex, Vaeloria, Ignarok, Gildrath, Crysalith) in 19 notes, broken in the vault as well. Fixed in the pack on this branch: each now links to the boss's note and still reads as the short name.
- **16 links go to the Development Tracker,** which the tabletop does not read, by design. They show as plain words.
- The two links that open as a file go to the data folder's readme and to the template index, by design.

### As a player

| Check | Result |
|---|---|
| The player's catalog: the three Player Guide notes, the maps the party has visited, no monsters, no tokens, no list of notes or pictures | Pass |
| The three Player Guide notes open | Pass |
| Every other note of the pack, 341 of them, is refused | Pass |
| Every file under the monsters and the non-player characters, the pack's manifest and every data file is refused | Pass |
| Every picture the pack keeps for the DM is refused | Pass |
| Shown notes, a found book's cover and shared text, a revealed token's picture and a visited map open (from the session above) | Pass |
| Eldrivar's and Solstice's tokens and the opening picture open | Pass |
| A player's own uploaded hero picture | Not exercised in this run |

**Found and fixed in the pack on this branch:** the full-size battle maps and the Archives navigation map under the artwork (30 pictures) and the two Convergence Form token pictures were open to anyone who typed their address, although the maps themselves are hidden until visited and the other five forms' art is kept for the DM. They are now in the pack's list of DM-only pictures.

After that fix a player who types addresses can still open 31 artwork pictures: the concept art of the districts and the Sanctum, the five uncorrupted relics, Eldrivar and Solstice, the first sight of the village, the village boundary, and the village overviews and travel map. They are classified under Decided 2026-12-16, point 5.

## Decided 2026-12-16

The six questions this run left open, and two gaps confirmed, were settled as design decisions on 2026-12-16. Each is recorded in the note it changes; the sentences given for the DM are in the [First-Time DM Guide](../DM%20Secrets/First-Time%20DM%20Guide%20-%20Winter%20Wonderland.md#design-decisions).

1. **Two heroes.** The opening session supports two to five heroes: a party of two faces one Hollow Spirit in the Entrance Courtyard (two to four heroes one, five heroes two) and the lowest established quantity elsewhere, with full hit points and normal statistics, no weaker variants and no extra companions. Applied in the guide, [[Entrance Courtyard]], [[02 Entrance Courtyard]], [[Hollow Spirit]], [[Chapter I - The Last Christmas Wish]], [[Campaign Chapters]] and the courtyard's room scene.
2. **The Opening scene handout.** The DM reads it aloud and then reveals it; from then on players may open it, and not before. Applied in the guide, [[Opening scene]], [[Run Winter Wonderland at the Table]] and the pack's manifest (the note is marked as a handout the DM shows). The tabletop change that lets the DM show a handout is merged.
3. **Vision on the village overview.** The whole travel overview is shown on arrival; it has no grid and no fog. Destination notes are revealed as their places come up. Applied in the guide and the village's [exploration hub](../Locations/Winter%20Wonderland%20Village/00%20Main.md).
4. **The first road fight.** Fought on its road battle map when the road roll gives a fight; never on the village overview, never skipped, never forced. The default opening walk is two segments with one road roll each: the Central Convergence (Convergence Form), then the star road Archives to House of the Hearth, travelled west to the Archives (Spirit or Fire Form by starting square). Both maps must be set up before the first Christmas session; the star road Archives to Grand Workshop is not needed for it. The elves' attacks may be rolled by hand (closed 2026-12-16: they are rolled from the Combat tab, from the creature profile). Applied in the guide and the village's exploration hub.
5. **Artwork open to players by address.** A picture is the players' when its character, place, relic or scene is introduced. The 31 pictures are classified one by one in the pack's list of DM-only pictures: 13 open on the party's arrival (the village pictures in the village, each district's concept art in its district), 10 wait for the DM (the five uncorrupted relics, Solstice, the village boundary, the corrupted House), 8 are open from the start (Eldrivar and the Sanctum concept). The table is in the pack's [data readme](../content/README.md).
6. **The Development Tracker at the table.** Planning notes, this report included, stay out of the tabletop. The sixteen links to the tracker keep showing as plain words.

Confirmed with them:

- **Vision starts switched off** (gap 1): the guide now says to switch it on for each tactical map before the players can see it. Switching it on automatically from the pack's map setups is recorded as tabletop work to follow. Closed 2026-12-16: the tabletop does this, and the guide no longer asks the DM to switch it on.
- **Monster attacks are rolled by hand** (gaps 2 and 3): attack profiles in the tabletop are not required for the first Christmas session and stay required for the finished campaign (finish list item 6). The guide carries the Hollow Spirit's and the Corrupted Elf's numbers and the manual steps. Closed 2026-12-16 by the pack's creature profiles; the guide keeps the numbers as a reference.

## Open questions

None of the six above is left. Raised by the decisions and still to settle or to do:

1. **The village map's own data.** Done 2026-12-16: the DM's pinned note The road to the Archives and the village's room scene said a road fight is run on a temporary map or by narration. Both now give the decision above: the fight is fought on its road battle map, and the default opening walk is the Central Convergence, then the star road Archives to House of the Hearth.
2. **The two road maps are not played yet.** The Central Convergence and the star road Archives to House of the Hearth need their setup accepted and one road encounter played on each with the dice and the saved state.
3. **Vision switched on automatically.** Done 2026-12-16: a new game starts with vision on for every map whose setup has one.
4. **Showing handouts and pictures.** Done: the tabletop change is merged. The DM can show the Opening scene and the kept pictures to the players, and the arrival pictures open when the party reaches their map; until one is shown or reached it stays with the DM.

## What is still to do

- The same opening run from the notes with dice at a table, by a first-time DM: the second half of item 4. The written steps were read against the tabletop here; nobody has yet run them aloud.
- A look at each step in a browser as a DM and as a player, for how the controls read.
- Merging the tabletop fixes and this branch's pack fixes, then a short repeat of What a player is refused in the live game.
- From the decisions of 2026-12-16: the setup of the two road maps the opening uses (the Central Convergence and the star road Archives to House of the Hearth) and a played road encounter on each; the tabletop change that lets the DM show the Opening scene handout and kept pictures and opens the arrival pictures; a repeat of the picture checks as a player once both are merged.

## Automated checks

The session is kept as a test in the tabletop (`app/tests/winter-wonderland-first-session.test.js`): it starts a server with this pack, starts a game from the library, joins a DM and two players and plays the steps above, the restart and the elf crossing included. A second test covers the rule that hides unvisited maps. The sweep is kept as a third (`app/tests/winter-wonderland-everything-reachable.test.js`): every listed address opens, every note and picture of the pack's folders is listed, every link and embed leads somewhere, and a player is refused what is the DM's.
