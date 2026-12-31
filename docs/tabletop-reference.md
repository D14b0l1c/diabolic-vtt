# Diabolic VTT — detailed reference

[Back to the quick start](../README.md)

![Diabolic VTT: Your World. Your Rules. Your Table.](../assets/diabolic-vtt-cover.webp)

A self-hosted virtual tabletop for home games, plus ready-to-run campaign packs.

This reference has two parts. The first describes **the Diabolic VTT platform**: the tabletop itself, which works the same for every campaign. The second, the [Campaign Library](#campaign-library), describes **what each campaign adds**: its story, maps, monsters and its own mechanics.

- **Play offline** on your own network: players only need a browser.
- **One container for every campaign**: Halloween Haunted Mansion, Winter Wonderland, the Starter Campaign and the campaigns you make, at one address, each game saved apart.
- **One master notes vault, independent campaign packs**: every note is plain Markdown with `[[links]]`. Open the repository root as a vault in a Markdown notes app and start at [Diabolic VTT Home](../00%20Diabolic%20VTT%20Home.md), or open a single campaign pack on its own. Read, prep and customize them, or run them on any tabletop, or in person.

> **Status:** stable. The latest release is 1.0.0 (tagged `v1.0.0`), with API v1: terrain elevation (ledges, stairs, flying, bridges and balconies), the DM's Play, Build and Combat modes with map cards, what wins each fight, goals that open and resolve by themselves, and the Campaign Creator. What changed is in the [changelog](../CHANGELOG.md).

### Features at a glance

Available in the preview (see the [roadmap](#development-roadmap) for what is verified and what is still to come):

- Maps, tokens, uploads, 5E sheets, dice, initiative and journals.
- Split parties across rooms, with a DM screen and a player screen of large, plainly worded buttons.
- A built-in token maker that works offline.
- The free SRD 5.1 rules, searchable at the table without internet.
- Optional Local AI for the DM, and LAN or private-network multiplayer.
- A DM dashboard to start, resume and create games of any campaign in the library, one game running at a time.
- Optional protected mode: a DM sign-in and a join code for each player, checked on the server.
- The Map Builder: grid alignment, lighting and darkness, walls, doors and windows, line of sight, fog of war, terrain areas and their heights.
- Terrain elevation (2.5D): ledges, pits, stairs and ramps, walls and lights with a height, bridges and balconies over a path, flying, climbing and falling, a 3D ruler and areas of effect in three dimensions.
- The DM's three modes (Play, Build, Combat) and map cards for a door, a light or a terrain area.
- The Campaign Creator: a four-step wizard, monsters and NPCs, maps, events, goals and rules, Save to library, export and import as a ZIP.
- Whole monsters, [built or pasted](../docs/monster-builder.md) as stat blocks.
- Heroes made [without a game](../docs/character-builder.md), carried to another server [as a file](../docs/hero-files.md), or [read from a character sheet PDF](../docs/sheet-pdf.md).
- Maps [brought in](../docs/map-import.md) from a picture, a PDF or a Universal VTT file.
- [Lighting and surface effects](../docs/map-effects.md) over the map picture, chosen for each screen in Settings and off until then.
- [One command](../docs/backup-and-restore.md) that backs up the whole installation, checks the copy and puts it back.
- Off until switched on: [the Workshop](../docs/workshop.md) for homebrew, [drawn rooms and region maps](../docs/map-builder-draw.md), and [saving in a database](../docs/engineering/switching-to-the-database.md) for test installations.
- Rules engine modules for D&D 5E (2014), used by the builder, the sheets and play.
- API v1 with an OpenAPI description at `/api/docs`.

Still to come:

- The local DM and player assistants (roadmap Phases 8 and 9).
- More than one game running at once in one deployment (after 1.0).

## Installation and deployment (Docker)

**New to GitHub or Docker?** Follow [Getting started](../docs/getting-started.md): installing Docker on Windows, macOS or Linux, downloading this project (ZIP, Git over HTTPS or SSH), starting a game and running it without Docker.

**Preview:** a small self-hosted tabletop that loads a campaign's maps, tokens and monsters. Players join from any browser on your network: no installs, no accounts (unless you turn on [protected mode](../docs/security-model.md) for a game others could reach), and no internet needed once it's built. By default **everything is on the honor system**: anyone can join as DM (or anyone with the DM passphrase, if one is set), and everyone can open and edit every character sheet. Protected mode replaces this with a DM sign-in and a join code for each player.

Diabolic VTT runs as one Docker container on port 30000 with one data volume. Every campaign (Halloween Haunted Mansion, Winter Wonderland, the Starter Campaign and any made in the Campaign Creator) is picked under **Start** on the DM dashboard, and each game keeps its own saves. See [Run it in Docker](#run-it-in-docker) for the command, the address to open and how to reset everything.

**DM dashboard: Start, Join, Create.** **Join as DM** opens the DM dashboard:

- **Start** begins a new game of any campaign in the library (the server's own pack, prebuilt packs and your custom campaigns). The game gets its own join code, fresh state, autosave and a pinned copy of the campaign, so one campaign can be run for several groups, and later updates to the campaign never change a game already started.
- **Join** resumes a saved game, picked from the list or typed by its id or code.
- **Create** opens a new campaign in the tabletop's own builders (map upload, Map Builder, sheets, tokens); **Save to library** then puts it under Start.

Players choose **Join as Player**, then **Join a game**, and type the join code the DM shows. With no DM, a player chooses **Start a campaign** instead and the game runs it; this works while nobody else is playing a game on the server ([DM dashboard](../docs/dm-dashboard.md#the-screens)). The server runs one game at a time. Games, custom campaigns and the root game all live in the data volume, so rebuilding the image keeps them. The game that existed before the dashboard keeps running unchanged as the root game: players still join it without a code. See the [DM dashboard](../docs/dm-dashboard.md) for the storage layout, the permissions and how to recover a lost DM key.

**Rulebooks (optional):** put your own rulebook PDFs in `Reference Materials/Rulebooks/` (or any folder) and point `DVTT_BOOKS` at it in a local `.env` file (for example `DVTT_BOOKS=./Reference Materials/Rulebooks`). They are mounted read-only and listed under **Rulebooks**, in the Characters tab (DM) and under My hero (players); in protected mode they are the DM's unless `AUTH_PLAYER_BOOKS=1`. Books are never part of this repo; `.env`, `books/` and `Reference Materials/Rulebooks/` are git-ignored.

For LAN, remote and hybrid play, see [Multiplayer networking](#offline-and-online-multiplayer--local-or-geographically-distributed).

## DM interface

**Modes and map cards.** Above the map, beside **Measure**, **Dice** and **Find**, the DM switches between **Play** (run the campaign and talk to the players), **Build** (maps, tokens, characters and encounters) and **Combat** (initiative, turns, attacks and rolls). A mode only changes what comes first on the screen; players never see it. The screen turns to Combat by itself when a fight starts in the room on screen (Settings can switch that off). Click a door, a light or a terrain area's marker on the map and its card opens: Open or Close, Lock or Unlock, **Reveal secret door**; Put out or Relight, **Reset room lighting**; for an area what it is, the rolls that fit it and **Edit in the Map Builder**. See [the DM's modes and map cards](../docs/dm-ui-modes.md).

**DM screen:** the right sidebar has tabs (DM: Characters, Map, Tokens, Combat, Chat; players: My hero, Tokens, Chat, with an unread badge) for heroes, monsters, initiative, tokens and chat. Scene material sits in a collapsible panel on the left of the map.

- **Scene panel (left):** the campaign tracker, the current room's lair note as stages you tick off, with read-aloud boxes highlighted, and a reference dropdown for the guides, story and handouts. (What the tracker holds depends on the campaign; see [Halloween](#-halloween-haunted-mansion).)
- **Characters (DM).** Three buttons pick what the tab lists: **Players** (hero sheets, with **Online**, the party level, **+1 level to all** and **Players — Groups**, whose **Open Groups** opens the Scene panel at Groups and lairs), **NPCs** (NPC sheets, companions included) and **Monsters** (the campaign's monster list, which opens the monster card as before, then monsters built by hand). Click a character to open its sheet. Each screen remembers the choice. Players see their own **My hero** tab and never these lists.
- **Party (Scene panel).** Four folds, for any campaign. **Loot and coins:** add things (how many, a note) and coins; they stay hidden until you show them or give them to a hero, and **Split the purse evenly** shares the party's purse between the ticked heroes and keeps what is left over. **Experience (XP):** give points to the ticked heroes or split them, with the 2014 thresholds and a "can level up" hint; nobody levels up by itself, and a table with milestone levels can leave the fold closed. A hero with enough experience is offered the level on its own player's screen (**Level up!**, see [Character sheets](#character-sheets-and-rules)), with or without a DM. **Goals:** the campaign's goals, open and done, each with its event. **Session notes:** dated notes only the DM ever sees, saved with the game and kept through a campaign reset.
- Secret DM information (hidden tokens, monster Armor Class, trust, clues) is never sent to players' browsers. Monster HP is sent only while "Players see monster HP" is on.

**Rooms (split parties):** each hero is in a room (a lair map). Players see only their hero's room ("Playing as"). The DM views any map without moving anyone, sends each hero to a room (or **Send all heroes here**), places their tokens, and deletes players. When the party splits up, a **Party split** box appears on the DM's map with one button per occupied room (⚔ marks a room in combat) to jump between them.

## Player interface

**Players (My hero):** a player picks their hero (or makes one in three taps: name, kind of hero, start) and gets one panel with large, plainly worded buttons: health with "I got hurt / I got healed", the dice, ability checks and saving throws, initiative, attacks, "Show me on the map" and "Change my picture". Every section has a one-line hint. The panel folds into sections under their headings (Roll a die, Try something, Fight, My hero and so on): a tap opens one, what the player opened stays open, and Fight opens by itself while a fight is on. A player's own roll pops up on the map, and a banner says when it is their turn. Everything else sits behind **More options**. A **Character** button above the map, beside **Find**, opens the hero's sheet as a full page.
- **Quick actions on your token:** tap your own hero's token (or your hero's companion's). Its card has one row of the hero's ready attacks (to hit, and damage) and a **Roll a check** list of ability checks, saving throws and skills. Each posts the same roll as the button on the hero sheet, so the chat shows it the same way. Other people's heroes and the DM's characters have no quick actions on your card.
- **Session status:** the room line at the top of the menu ends with how many players are connected (a count, no names), for everyone. The DM also sees whether vision is on or off for the map being viewed.
- **Guide (under My hero, below the Journal):** the notes the campaign keeps for its players: the notes in its `Player Guide` folder, the main guide first, and any other note the campaign opens to players. Choose one to read it there, one fold per section. In the reader a link to a heading opens that section and scrolls to it, and a link to another of those notes (a record sheet, say) opens it, at the heading the link names. A link to a note that is the DM's stays plain words, and a picture is drawn only where it is in the `Player Guide` folder or one the DM has shown. A handout the DM shows stays under Handouts, and a link to it opens in the reader. **Close this note** puts the list back. A campaign with no player notes has no Guide.
- **Goals and Party things (under My hero):** the goals the DM has told, and the party's shared things and coins. **Take** puts a thing on your hero's sheet, **Give to the party** puts it back, and coins go both ways. If two people tap at once, one gets it and the other is told. Things typed by hand in the sheet's Inventory box stay there.
- **Journal (under My hero):** a read-only list of the map pins the DM marked **Show to players** on the rooms your hero has visited, grouped by room, and the clues revealed so far. Where vision is on, a pin from another room is listed only if your hero saw its square there. A pin the DM keeps hidden never reaches your screen. The DM has a **This room notes** button on the room line that opens the Scene panel at the current room's notes.
- **This room (players):** at the top of My hero, when the campaign wrote a line for the players about the room the hero is in (what they notice on arrival), the room's name and that line, with any roll the DM asks of them below it. The DM's own notes for the room are never sent.
- **Heights (players):** on a room with heights the token card shows the ground under your own hero, and **Fly** and **Land** when the hero has a flying speed. The ruler shows the flat distance, the height difference and the distance that counts. The heights of other places are never sent to your screen.
- **Combat under My hero (players).** While initiative runs in the hero's room, a read-only block lists the order and whose turn it is, with **Movement left?** on the player's own turn. It is hidden when there is no fight. On the hero's turn, **My moves** has a section **Actions in combat**: Dash, Disengage, Dodge, Ready, Search and Use an Object. Hide is **Sneak**, Help is on the card of a monster next to the hero (the next friend to attack it has advantage) and on a friend's card (their next ability check has advantage). A readied blow, shot or spell is offered as the hero's reaction when a monster comes close or moves in view. A spell held ready takes concentration; its slot is spent when it is cast, not when it is held.
- **Spells with an area, and healing for several (players).** A spell or breath with an area says its shape on its button ("20-foot ball"). Pressing it casts nothing yet: the shape is drawn on the map, everybody in it has a ring (friends a red dashed one), and the card says who is caught. The game first offers the place that catches the tapped monster and the fewest friends; **Catch the most** or **Right on** the monster may be offered too, and a tap on the map aims it anywhere in range and in view. **Do it** casts. The damage is one roll for everybody; each creature makes its own saving throw, takes half or nothing when it succeeds as the spell says, and its resistance, immunity or vulnerability counts. Friends and the caster are caught like anybody else, except by a cone, line or cube that starts at the caster. Walls and closed doors protect, unless the spell spreads around corners. Creatures the player cannot see are caught but never named: only the DM is told. A healing for up to six (and Bless or Aid for three) shows the heroes in reach with the worst hurt ticked. Monsters place their areas to catch the most heroes and the fewest of their own. **Meteor Swarm** comes down in four places: the game offers them, a tap on the map moves the one that is up (then the next), and **Number 1** to **Number 4** pick one again. A creature in more than one is hurt once. Not done by the game: cover's bonus to a save is the DM's.
- **Spells that stay on the map (players).** Moonbeam, Spirit Guardians, Cloudkill, Web and the like are drawn on the map with their name until they end. The aiming card says when they work: some at once, most on whoever walks in, or starts or ends a turn there (once for each creature on a turn). Monsters walk round them when they can. Cloudkill and Incendiary Cloud drift ten feet away from the caster each turn. On later turns the hero's cards offer **Move** (Moonbeam, Flaming Sphere), **Turn** (Gust of Wind) and **again** (Call Lightning, Sunbeam: no slot); **My moves** has **Let it go**. They can also be cast from **My moves**, at a place on the map with no monster in it. They end with the caster's concentration, when their time is up, or when the fight is won. One held by webs, roots or tentacles gets loose with **Break free**.
- **Walls (players).** Wall of Fire, Blade Barrier, Wall of Thorns, Wind Wall, Wall of Ice, Wall of Stone and Wall of Force: the card has **Turn it**, **Make it a ring**, **Half as long** and, for fire, **Burn the other side**; a tap on the map puts the wall there. A wall ends where a wall of the room stands. Nobody walks or shoots through ice, stone or force, nobody sees through fire, thorns or stone, and no arrow passes a wall of wind. A wall of ice or stone is broken 10 feet at a time: next to it (or with a shot or Fire Bolt) the hero's own card, and the card of a monster behind the wall, have **Break the Wall of Ice with ...**. Ice has armor class 12 and 30 hit points a piece and takes twice the damage from fire; stone has armor class 15 and 180 hit points a piece. A broken piece of ice leaves freezing air that hurts whoever walks through. **Disintegrate** takes out 10 feet, or a whole wall of force.
- **Shatter on walls.** Next to **Break the Wall of Ice with ...** there is **with Shatter** (60 feet): tap where it goes. Every piece of the wall in its area takes the damage, and so do creatures there. A Shatter cast at a monster beside a wall hits the wall too, as do Meteor Swarm and Fire Storm. The rules let Shatter harm things that are not magical; the game counts the ice of a Wall of Ice as such a thing.
- **Wind and clouds.** Gust of Wind, Wind Wall and the last rounds of Storm of Vengeance blow away a Fog Cloud, Cloudkill or Incendiary Cloud they touch, and a Stinking Cloud by the start of its caster's next turn. Fog Cloud is put on the map like the others and is 20 feet wider each way for every higher slot.
- **Storm of Vengeance (players).** The cloud reaches 360 feet, so on most maps everybody is under it, friends and the caster too. No wall or roof on the map keeps it off. It works by itself at the start of the caster's turns: acid rain in round 2, hail in round 4, and from round 5 freezing rain that slows everybody, hides everything more than 5 feet away, stops ordinary shots and makes whoever concentrates roll a Constitution save (DC 10). In round 3 a monster's card has **Call down a lightning bolt**, six in all and one for each creature; what is left when the turn ends strikes the enemies with the most hit points.
- **Prismatic Wall (players).** Put on the map like the other walls, up to 90 feet long or as a ring 30 feet across. It cannot go where somebody stands. The heroes walk through it. A monster that sees it from within 20 feet as it comes near or starts its turn makes a Constitution save or is blinded for ten rounds. One that goes through makes a Dexterity save for each layer: 10d6 fire, acid, lightning, poison and cold, then held fast (three failed Constitution saves turn it to stone), then blinded and, with a failed Wisdom save on the caster's next turn, sent to another world: it is out of the fight, except for a guardian or a story's own foe. Nobody sees through the wall, and no shot or spell passes it while the indigo layer stands. The layers fall in order: red to 25 cold damage from a spell with an area, orange to a strong wind, yellow to 60 force, green to **Passwall**, blue to 25 fire, indigo to **Daylight**, violet to **Dispel Magic**. The light the wall sheds is not drawn, and monsters do not cast it.
- **Webs burn.** Fire that touches a Web (a spell of fire, a burning blow, a wall of fire) sets those squares alight. Whoever starts a turn in them takes 2d4 fire damage, and after a round they are gone. With Fire Bolt the hero's own card has **Burn webs with Fire Bolt**: tap the webs.
- **Monsters raise walls too.** A monster whose spells or powers name a wall (a pit fiend, an archmage, an ice devil) uses it once: a harmful one across the heroes, a barrier between them. A monster shut in by ice or stone strikes at the wall. The game does not do cover behind a barrier.
- **Exploring with no DM (players).** A hero who enters an area is told the room's line and what a watchful eye notices at once, then asked "What would you like to do?" with a few plain actions: **Look around**, **Search something**, up to two that fit the room, and **More actions**. One action is one roll of its skill, and it settles every clue the room has for that skill. Each hero tries a clue once, and a success is the whole group's. With a DM at the table none of this runs: the DM asks for the rolls.
- **A screen that only watches (the TV).** Join as a player and choose no hero. While a DM is connected it shows the map the DM brought the party to. With no DM it goes where the heroes go, counting those who are played at a screen now. When they split up it shows a room with a fight, else the room with the most of them; it stays with a fight until that is over, and does not move for a room with only as many heroes as its own. When a DM comes back it stays where it is until the DM moves the party.
- **Sneak (players).** The hero's own card (**My moves**) has a **Sneak** block with every way that hero can go out of sight: **Sneak** (**Hide** in a fight) and any power or spell that hides the hero or turns it invisible. The other players are asked to **Roll to notice**; the game rolls for a player who does not press it in time. A hidden hero is faded on its own player's screen, with a line saying what gives it away.
- **Leaving alone (players, no DM).** A hero at a way out with friends near chooses how to leave: **Ask the others to come** (they choose to join or stay), **Go alone, quietly** (nobody is told) or **Stay here**.
- **Essence powers (players).** In a campaign with Essences, the power of an Essence a hero has taken in is applied by the game: advantage, resistance, immunity, proficiency and extra damage go on the hero's rolls by themselves, and a once-a-day power is a button (on **My moves**, or where its card says) that the game counts until a long rest. The Essence's card and the Campaign box say what is applied and whether the button is ready.

### Layout, settings and devices

- **Keys.** **Alt+1** to **Alt+5** (Option on a Mac) open Characters / My hero, Map, Tokens, Combat and Chat, and open a hidden menu first. A player's keys for the DM's tabs do nothing, and no key works while typing in a field. The map editor's and the ruler's letter keys are unchanged. **Keys for these tabs** at the bottom of the side panel lists them, and screen readers hear the name of each tab that opens. On a focused tab, Left and Right (Home, End) move between tabs. `/` puts the cursor in **Find**. **Escape** closes the open window (character sheet, builder, new-hero wizard, token maker; the builder asks first), then a card the focus is in, then stops a map tool or lets go of the selected token, and last closes the menu drawer on a phone. Every control has a visible focus ring and is at least 24 pixels (38 on touch screens, 44 in the player's hero panel). The DM's open Scene sections are remembered in the browser. The shared look and these rules are in the [UI design system](../docs/ui-design-system.md).

**Panel widths:** on a wide screen, drag the inner edge of the menu or of the DM's scene panel (or focus it and use the arrow keys) to make it wider or narrower, between 240 pixels and 45% of the window. Each width is remembered in that browser; double-click the edge for the normal width. Phones keep their drawers.

**Settings:** the **Settings** box under the menu header sets the text size (normal or large), reduce motion, and how grid lines look on this screen: show the grid, and a colour and strength of your own for maps the DM has not styled. The DM also gets a link to the **Online** list. Settings stay in that browser; nothing is sent to the server.

**Join screen:** one framed panel in the middle of any phone, tablet or TV, like the cover of a game box. It holds the Diabolic VTT banner, whole and sharp, and under it a name box and two large buttons, **Join as Player** and **Join as DM**. **Join as Player** then asks **Start a campaign** or **Join a game**; the box for the game's code shows only under **Join a game**. Behind the panel is a crimson glow with faint drifting embers, which stay still for reduced motion.

**Colours:** the join screen uses the banner's colours: crimson, antique gold, silver-grey and charcoal. A campaign can bring its own colours in `content/theme.json` (or a `theme` in `campaign.json`), and they show once you have joined. The Halloween Haunted Mansion keeps its pumpkin orange and purple. See [Start screen and colour themes](../docs/start-screen-and-themes.md).

**Phones and tablets:** on narrow screens the sidebar becomes a slide-up **☰ Menu** and the DM's scene panel slides in from the left. Pinch to zoom, drag with two fingers to pan, tap the map to teleport a selected token, and press and hold a token for its menu. A link like `http://<IP>:30000/?join=player&name=Hero` (or `join=dm`) skips the join screen.

## Map Builder and image uploads

The [Map Builder guide](../docs/map-builder-guide.md) walks through these controls; [your first room](../docs/map-builder-first-room.md) is a worked example.

- **Map (DM): Play | Build.** Two buttons at the top of the Map tab. **Play** (the default) shows the map picker, **Send all heroes here**, the vision switch, **Room lighting**, **Forget what heroes explored here**, **Reveal an area** and **Hide an area**, **See the map as**, **Add a pin** and **Sketch on the map**. **Build** shows the map picker, the grid, **Line the grid up with the map art**, **Edit walls and lights**, **Room setups**, **Bring in a map** and **Rename uploaded map** and **Delete uploaded map**. Each screen remembers its choice. Opening the wall editor (also through **Next room** or **Find wall 3 in editor** (and the like) under **Check room setups**) turns the tab to Build; going back to Play only hides the editor's controls, and the drawing stays open and unsaved work is kept.

## Lighting, vision and fog of war

The DM's lighting and vision controls are in the Map tab described above: the vision switch, **Room lighting**, **Forget what heroes explored here**, **Reveal an area** and **Hide an area** and **See the map as** under Play, and **Edit walls and lights** under Build. The [vision engine](../docs/vision-engine.md) document covers the underlying module.

Fog of war is in the preview: on a map with vision on, each hero sees only what is lit and in sight, and the tabletop remembers what the heroes have explored in each room (**Forget what heroes explored here** clears it).

## Tokens

**Tokens:** drag them, or click to select. Arrow keys then move one square, and clicking anywhere on the map teleports it. The grid size comes from the lair note (for example "34 x 34 map") and the DM can change it. Players move player tokens only; DM-placed monsters start hidden until revealed.

- **Tokens (everyone).** The token pictures to click and place, and **Make a token from a picture**. The DM gets every token, a player the player tokens. A remembered tab that a screen does not have (for example after an update) falls back to Map for the DM and My hero for a player.

**Token maker (works offline):** pick any picture and the built-in maker turns it into a round token: drag the picture, zoom, choose a ring colour and thickness, then **Use this token**. It is on every character sheet (**Make token**, then **Place token** for a token linked to that hero's HP) and under **Make a token from a picture** in the Tokens tab for loose tokens. Nothing is sent anywhere but your own server. A hero with no picture gets a lettered token automatically (first letter of the name), so **Place token** always works.

## Character sheets and rules

**Character sheets (5E 2014):** click any ability, save, skill, initiative, attack, damage or death save to roll it, with advantage/disadvantage. HP damage and heal, spell DC, features, inventory and notes. A token linked to a sheet shows an HP bar. The DM sees party **L / H / tier** and has **+1 level to all**. The sheet follows the standard sheet layout, in three pages with a button each: **Sheet** (the header band; ability scores with saving throws and skills; Armor Class, initiative, speed, hit points, hit dice and death saves; attacks; equipment and coins; personality, and features and traits), **Story** (age, height and looks, the hero's picture, backstory, allies, more features, treasure and notes) and, for a hero that casts spells, **Spells** (spellcasting class, ability, save DC and attack bonus, then cantrips and each spell level with its slots and spells). Only the chosen page shows, and each sheet reopens on the page last used in that browser. Where there is room (the DM's sheet, a player's **Full page**, the last step of the guided builder) the first page is three columns; in a player's side panel it is one column. The last step of the guided builder shows this same sheet. Boxes a hero saved earlier does not have are simply empty. A player opens the sheet as a full page with the **Character** button above the map.

**Level up! and Add from the rulebooks:** when a hero has enough experience, its player's screen says so once and opens the level-up screen; the sheet also has a **Level up!** button. The screen shows what the level gives and asks only what the rules leave to the player, each with an answer already chosen, so **Choose for me** or **Level up!** always works. A hero of several classes is first asked **Which class grows?** No DM is asked. **Add from the rulebooks**, on every hero's sheet, is a list to search (features of the hero's classes, feats, spells, skills and languages) and a small form to write in something from a rulebook the table owns. What was added can be removed.

The built-in sheet follows the standard fifth-edition sheet layout. A printable, fillable copy of the standard sheet is available from its publisher: [printable character sheet](https://media.wizards.com/2016/dnd/downloads/5E_CharacterSheet_Fillable.pdf). The sheet's **Printable sheet** button opens the same link.

### Free rules built in

The official System Reference Document 5.1 ships with the tabletop (`app/catalogs/srd-5.1/`, CC BY 4.0). Everyone sees the PDF under **Rulebooks**, and **Find** at the top of the menu, in every tab (also the **Find** button above the map, or the `/` key), finds any SRD spell, condition, piece of equipment or magic item by name; the DM can also look up the 317 SRD monsters, and put up to 12 of one on the map, hidden and with their numbers, in a game of any campaign ([adding to a running game](workshop.md#adding-to-a-game-that-is-being-played)). No internet needed. The same box finds characters by name (it opens the sheet): players find only their own heroes, their tokens and their own journal (the pins the DM showed them and the clues revealed); the DM finds every sheet, every map (it switches to it), every token on the map on screen (it selects it) and the campaign's guides (they open under Reference).

The server also offers the SRD equipment, spells and feats as option lists, together with a campaign's own entries (an optional `content/rules-catalog.json` in the campaign pack) and entries added at the table. The character builder takes its equipment, spell and feat choices from these lists; the file format and the routes are in [docs/rules-catalog.md](../docs/rules-catalog.md).

### Rules engine modules

`app/engine/` holds the 2014 rules modules: ability scores, races, classes, subclasses, multiclassing, backgrounds, character build records, an effects ledger, conditions, concentration and a content catalog. The running tabletop uses them: the guided builder and hero sheets are worked out by `build-sheet.js` and `derive-sheet.js` from the race, class, background and spell modules; `effects.js` runs active effects in play (rolls, AC and speed, and limited-use effects: a bonus die such as Bardic Inspiration, or a spell or ability use, spent once and regained on a rest or at the end of a fight); `conditions-2014.js` makes token conditions change rolls and speed; `concentration-2014.js` runs concentration. See [docs/engine-modules.md](../docs/engine-modules.md). Run every test with `node --test app/tests/*.test.js`.

## Combat, initiative, dice and chat

- **Initiative:** one tracker per room, shown as a strip over the map. Heroes roll d20 + DEX, monsters d20 + H (monster rolls are secret). The DM has Next/Prev/End and can edit values; the active token pulses. Players see hidden monsters as ???.
- **Monster HP and conditions:** select a token for a card with HP, Damage/Heal and condition chips. Every screen shows the HP of a monster the players can see, as numbers with a bar (on its token, in the turn list and on the card a player gets for it), unless the DM unticks *Players see monster HP* on the Combat tab; condition badges show to everyone. Conditions change rolls: a poisoned token attacks and checks with disadvantage, an attack on a prone or restrained token follows the 2014 rules, a paralyzed or unconscious token fails Strength and Dexterity saves, and speed 0 (grappled, restrained and others) stops a player's move. The chat line says which condition counted.
- **Combat (DM).** **Ask players to roll initiative**, **Roll initiative for everyone here** and **Remove defeated monsters** for the room on screen, plus two buttons that open the Scene panel at **Monster combat** and at **Ask a hero to roll · damage and healing**. The tab's button and the **Combat** mode button are marked in the accent colour (gold by default) while the room on screen has an initiative order. Both buttons follow the order of combat of the rules: identical monsters (one name, a number after it aside) share one roll and act together, and at the start of a fight heroes who sneak are compared with each monster's passive Perception, and monsters in ambush with each hero's. Whoever noticed none of the other side is surprised and misses the first turn. A fight that is already going keeps its order.

**Dice & chat:** a quantity and modifier box with d4 to d20, or type rolls like `/r 2d6+3` or `/r 1d8+2d6+4`. Chat to **Public**, **To the DM**, **Private** to one person, or a **group chat** anyone can create; rolls follow the chosen channel. The DM also has **Secret (DM only)** rolls.

- **Dice (everyone).** The **Dice** button beside **Measure** above the map opens Chat at the dice row. Rolls, **Quantity** (how many dice), **Modifier** (a number added to the roll, or taken away when it is negative) and the DM's **Secret** box work as before.

## Local AI (optional)

Diabolic VTT includes a DM-only **Local AI** walkthrough and an optional local model server container. Normal gameplay does not require AI.

Add `OLLAMA_URL=http://ollama:11434` to a local `.env`, then:

```bash
docker compose --profile local-ai up -d --build
```

Join as DM and open **Local AI (optional)** in the Characters tab: five numbered steps check the connection, download a model (for example `qwen3:8b`), list installed models and run a timed test prompt, with plain help when a step fails. The internal service address is `http://ollama:11434`. No host API port is published. Models persist in the Compose model volume; avoid `down -v` if you want to keep downloaded models. Initial model downloads require internet access; after that it runs offline. CPU is the default; GPU acceleration requires host-specific configuration. The local model server's image is pinned to a tested release by tag and digest (currently 0.40.21); the walkthrough explains how to bump or roll it back, and models are kept when the image changes. Only the DM's typed test prompt is sent to the model: no game state, and players never see it. Map, token and campaign generation are future work. See the [local AI walkthrough](../docs/local-ai-walkthrough.md) for hardware guidance, verification, troubleshooting and privacy.

## Offline and online multiplayer — local or geographically distributed

Run Diabolic VTT offline on a local LAN or home lab, online with players far away, or both at once. Local players open the host's address on port 30000. Remote players join a private network (VPN) the host also belongs to, then open the host's address on port 30000; no public port forwarding is needed. The [networking guide](../docs/networking.md) gives the setup, the private network options and the security limits. For a game people outside your table could reach, turn on [protected mode](../docs/security-model.md).

## Fork and build your own campaign

Create your own copy of Diabolic VTT on GitHub, develop an adventure in a separate campaign directory, and run it locally with Docker. The [campaign authoring guide](../docs/campaign-authoring.md) explains forking, local setup, campaign and VTT development separation, and includes a copyable prompt for a repository-connected development assistant. Most campaigns need no program change: the [Campaign Creator](../docs/campaign-creator.md) and the content files cover maps, heights, creatures, events, goals and rules; a mechanic the engine does not have is built as an engine feature for every campaign.

## Campaign Library

Each campaign is a pack under `campaigns/`: a vault of Markdown notes with its story, maps, monsters and guides, plus any mechanics of its own. Everything below is specific to that campaign, not part of the platform. The pack a deployment mounts is listed in the DM dashboard's Start list next to the packs and custom campaigns in its data volume ([DM dashboard](../docs/dm-dashboard.md)); the Halloween Haunted Mansion is the first prebuilt campaign, not the VTT itself.

### 🎃 Halloween Haunted Mansion

![Halloween Haunted Mansion](../campaigns/halloween-haunted-mansion/Handouts/Mansion%20Cover.webp)

*A horror campaign for D&D 5E (2014 rules), starting levels 1–4: 20 lairs behind 20 doors, with up to ten expedition rounds before midnight.*

An original Halloween-themed haunted mansion tabletop RPG adventure for D&D 5th Edition (2014), with a Markdown campaign notes vault, virtual tabletop (VTT) maps and tokens, a player guide, and a Dungeon Master's reference. *Status: playable in the VTT preview.*

#### Storyline

Ordinary trick-or-treaters step into the wrong house. The door slams, they transform into heroes, and a polite, very old butler explains the only way out before dawn: wake the master of the house and destroy him. To wake him, they need **five Evil Essences**, torn from the monsters behind the mansion's **20 doors**.

- A variable final encounter and a mansion full of secrets to uncover.
- Tone: spooky-fun with gore and tension. Every read-aloud has a "turn it down" line.

#### Mechanics

- **The Devil's Die picks the lairs.** Before each door, the heroes tell the butler whether they team up or split and who rolls; then the roller rolls 1d20 and they're committed to that lair. Each expedition round advances the clock by 30 minutes, even when groups split; a repeated number means going back in.
- **20 Essences** with mysterious powers and difficult choices. Five distinct bottled types are required to escape.
- **The Devil's Die in the VTT:** give each hero a group number in the Expedition steps and roll: each group gets a d20 door (from the Monster List), a d4 for how many of that monster, and a d6 lair twist. Groups that land on the same door enter together and their d4s add up. Door numbers go to public chat; quantities stay secret. The monster level **locks** for the round and unlocks when the clock strikes.
- **One-click encounter:** *Build here* (or *Build encounter* in the monster panel) places that many monsters with full HP (no discount for small groups), all hidden, and posts a secret summary with the twist, repeat-visit notes and merged-group notes.
- **Monsters (DM):** every monster has its own level 1-20 build in `app/monster-profiles/*.json` (ability scores, saves, skills, defenses, and abilities that unlock by level; the Witch also has a spell list). The panel builds the monster at **L = the average hero level** (to the nearest whole, halves up) (level 1 with no heroes), shows only what it can do at that level (with a fold-out list of later unlocks), and has clickable attack, damage, save and skill rolls, the lair's encounter setup and the monster page. Umbraeth uses his own scaling.
- **Campaign tracker (Scene panel):** clock from 7:00 PM, round n/10, unique Essences out of 5, secret trust, the 5 Alistair clues, and the campaign ledger: every Essence (bottled, carried, absorbed or smashed), each hero's Trick-or-Treat candy (rolled into the hero's inventory; Crush, Eat, Give, and Feed for Candy of Restoration), a hero's death and revival, the Fifth Toll at five Essence types (trust frozen, the villain at the altar), the dawn countdown and the four endings (victory, midnight, defeat and dawn). Each ledger row has the Essence's card picture.
- **Candy and Essence cards:** each Trick-or-Treat roll and each Essence awarded shows its card, one at a time, once per screen (never again after a reload). On the DM's screen the card lies over the page for six seconds or until clicked. On a player's screen it opens in a window that stays until it is closed: an Essence for every player, a candy for the player whose hero rolled it (the others read it in the chat). Under a candy the window says **What it does** and offers **Eat** (**Use** for a Trick) or **Store**; Candy of Restoration has **Store** only. Under a bottled Essence the player's own hero may use, it says what using it gives and that the bottle is consumed and no longer counts toward the five, and offers **Use** or **Store**. A hero holds the power of one Essence, so a second bottle can only be stored, and the party's only bottle of a kind asks once more before it is used. The hidden opening Treats show as one summary card. An Essence card says Essence Discovered or Additional Essence Acquired, who bottled or absorbed it and the unique count, never its powers. A player's screen is sent an Essence's picture only once that type has been awarded that night. A card whose picture the campaign does not have is shown as text.
- **Dawn countdown:** after the Fifth Toll the night has 12 final rounds from midnight, 30 mansion minutes each, until dawn at 6:00 AM, shown to the DM and the players. Each new round of the summoning room's initiative completes one final round; the DM can also step it back or forward by one, with a confirmation, for a fight run without the tracker. The mansion's signals are posted once at the 2nd, 4th, 6th, 8th, 10th and 11th completed rounds. If the twelfth round ends with the villain still standing, the night ends by itself with the dawn ending; the villain at 0 hit points stops the countdown.
- **Campaign (under My hero, for players):** a block with the clock and expedition round, the unique Essences bottled out of 5, the title of each clue revealed so far, and their own heroes' candy, carried bottles and absorbed powers, with thumbnails of each hero's Treats, the party's Tricks and the Essences discovered so far (an absorbed power's bonus only for the player's own hero). The candy a hero holds has its buttons here: **Eat** a Treat, **Crush** a Trick, **Give** either to another hero, and **Feed** Candy of Restoration to a hero at 0 hit points. A bottle the player's hero may use opens from its thumbnail with **Use** and **Store**, and an absorbed power shows what is applied by itself and how its button stands. After the Fifth Toll it also shows the dawn countdown. It updates as the DM changes the tracker. A clue the DM has not revealed, what a clue reveals, the trust score and the Devil's Die table are never sent to a player's screen.
- **Halloween candy is held until used:** a rolled candy goes into the hero's inventory and does nothing yet. A player crushes a Trick (a bonus action in a fight, free outside one; it curses every eligible monster of later encounters, never the fight running now) or eats a Treat (the effect goes to whoever eats it), hands either to a hero within 5 ft, or feeds Candy of Restoration to a hero at 0 hit points (back to full hit points). Players act only for their own hero; the DM can act for anyone. A death clears only the Treats that hero has eaten; candy it still holds stays with it, and the DM can hand it on.

#### Running a lair as DM

The Scene panel walks the DM through an encounter:

- **Groups and lairs**: tick the characters who travel together (one player can run several), pick a lair and create the group. Click a group to open its lair.
- **Clock**: step it 30 minutes either way, set the time directly, or strike the next round for everyone.
- **Run this encounter**: a short checklist before combat, a reminder of what happens on each turn, and the steps after the fight. In a campaign played by lairs it follows the lair groups. In any other campaign it shows itself on a map with monsters on it, or where the campaign's events have a fight: the monsters there (the hidden ones marked), the event the fight belongs to and what starts it, who is met at your party size, and afterwards the hurt heroes, the reward, what to write down and the next events of the area, each one click away. When the event or the lair note says what counts as winning a fight that does not end with every monster down, **Won when** shows it while the fight runs and in step 1 of After the fight.
- **Monster combat**: roll one monster's attack against a hero and apply the damage you confirm. The attacker list starts on the monster whose turn it is; a monster you pick yourself stays picked until the turn moves on, and on a hero's turn the list keeps its pick. On a monster's turn its other actions are below: Dash, Disengage, Dodge, Help, Hide, Ready, Search and Use an object, also **as a bonus action** for a monster that may (Nimble Escape). Pressing Dash, Disengage, Dodge or Ready again takes it back. A monster that plays its own turn dashes when it reaches nobody and searches when every hero hides; the other actions are for the DM to choose.
- **Room-specific checks**: the campaign's own checks for the room on screen, with the difficulty worked out for the current level.
- **Counterplay** (DM only, in the Story tab): for lairs that have one, the steps the heroes complete one at a time to blunt the lair's monsters, as tick boxes with an "n of m" count. A step can wait for the steps before it, or hold for the current round of the fight only. Once complete, the box shows what completing it does in the campaign's words; the DM applies it, the tabletop changes nothing. The ticks are kept for the lair's current visit and cleared by **Reset counterplay** or a campaign reset. Players never see it.
- **Start the campaign over**: resets the clock and all progress; heroes are kept unless you choose to delete them. Every creature you placed leaves the maps, and the creatures and people the campaign itself places stand where they stood in a new game.

Room checks, room summaries and counterplay steps come from the campaign pack (`content/room-checks.json`, `content/room-scenes.json`, `content/counterplay.json`), so the tabletop itself contains no campaign-specific rooms.

**Events (DM):** a campaign that brings area events (`content/area-events.json`) has an **Events** section in the Scene panel. Choose an area, then an event by its title; tick **Only events not yet resolved** to shorten the list. The open event shows its trigger, read-aloud, play text, checks, encounters, how its fight is won (Won when), reward, what to record, limits and what you run by hand, with links to the notes it names (they open in the Reference). **Available**, **Resolved** and **Deferred** mark it for this game (a resolved once-only event is marked as done for good). **Show read-aloud to players** sends those words to the chat. **Ask this check** asks the chosen hero's player to roll: they see the event's title and the dice, never the check's name, DC or outcomes, and the result comes to your chat. Players see nothing else of the events.

**Expedition (DM):** three numbered steps in the campaign tracker. 1) give each hero a group number (same number = same door, a number of their own = solo); 2) roll the Devil's Die, one door per group; 3) **Send them in and go there** moves that group into the lair (their screens follow), then **Build the encounter**. **Go to room** on any hero, or the party-split buttons on the map, jump the DM to wherever a group is. A hero's **Room** select in the Characters tab sends that one hero to another room; when the move is refused (for example a lair whose monsters still stand), the DM is told why and the select goes back to the room the hero is in.

#### Run it in Docker

```
docker compose up -d --build
```
Then open `http://<this computer's IP>:30000`, choose **Join as DM**, then **Start**, and pick Halloween Haunted Mansion.

Game state lives in the `diabolic-vtt-data` volume, for every campaign. `docker compose down -v` resets all of it. [Back it up](../docs/backup-and-restore.md) with one command.

#### Open the vault and guides

**Open it:** download this repo, then in a Markdown notes app open the folder `campaigns/halloween-haunted-mansion` as a vault (the campaign on its own), or the repository root (the master vault with the engine notes and every campaign; then open [Campaign Directory](../campaigns/00%20Campaign%20Directory.md)). DMs start at **00 Campaign Home**. Players should receive only the [Player's Guide](../campaigns/halloween-haunted-mansion/Player%20Guide/Player%27s%20Guide.md), not the complete vault. Public repository files are not spoiler access controls, and neither is the tabletop in trusted-table mode.

Explore the [Halloween Haunted Mansion campaign](../campaigns/halloween-haunted-mansion/README.md) or read the [player guide](../campaigns/halloween-haunted-mansion/Player%20Guide/Player%27s%20Guide.md). DMs: the [Dungeon Master's Guide](../campaigns/halloween-haunted-mansion/DM%20Secrets/Dungeon%20Master%27s%20Guide.md). The public repository also contains DM spoilers; players should avoid those files.

**What's inside:** the entrance hall plus 20 lairs, each with its map and an encounter setup (1d4 of the lair's monster per group, d6 lair twists); read-aloud openings for the hall and all 20 lairs; 20 monsters with art and tokens, the villain, NPCs, handouts (Essences, Tricks-or-Treats candy tables, Monster List), the storyline, rules and scaling tables.

*Player characters aren't included: players bring their own.*

### 🎄 Winter Wonderland: A Not So Silent Night

![Winter Wonderland village overview](../campaigns/winter-wonderland/Artwork/Village%20overview%20alternate.png)

*The Christmas-themed D&D campaign: a playable preview.*

Christmas is approaching, but Santa has vanished. In a snow-covered village far from home, an elderly elf has spent the last of his magic calling adventurers from different realms to help: the village's magic is fading, and Christmas is in danger. The heroes soon discover that they are trapped within Winter Wonderland, and must find a way out.

**Status:** Playable preview. The pack plays in the tabletop from a new game to one of its three endings: 31 maps (29 battle maps, each with its room setup and vision on from the start, the village travel overview and the Archives navigation map), 128 area events in the DM's Events panel, 23 creature profiles the attack buttons roll from, the Corrupted Elf's six forms by region, the Library's manuscripts and a Guide for the players. It also runs at a table with paper and dice. What was checked before the release is in the [release checklist](../docs/release-readiness-v0.6.0.md#11-winter-wonderland-pass).

**Themes:** exploration, investigation and cooperation, with curiosity and learning rewarded as well as combat. Knowledge is an extra path of advancement: any character can discover and study manuscripts, regardless of race, class or background. Rules: D&D 5e (2014).

- [Player's Guide (spoiler-free)](../campaigns/winter-wonderland/Player%20Guide/Player%20Guide.md)
- [Campaign folder](../campaigns/winter-wonderland/) (contains DM material; players should read only the Player's Guide)

#### Run it in Docker (Winter Wonderland)

The same command as above (`docker compose up -d --build`). Open `http://<host>:30000`, choose **Join as DM**, then **Start**, and pick Winter Wonderland. Its games are saved in the same data volume as every other campaign's, each game apart.

## Development Roadmap

- [x] Diabolic VTT app (preview): maps, tokens, uploads, 5E sheets, dice, initiative, journals, split parties
- [x] One container for every campaign: `docker compose up -d --build`, then play at `http://<host>:30000`
- [x] The Map Builder: grid, walls, doors and windows, lights, vision and fog of war, terrain areas
- [x] Halloween Haunted Mansion: all 21 maps configured and approved, the campaign played end to end
- [x] The DM screen (modes, map cards, fight guide, what wins each fight) and the player screen
- [x] API v1, with versioned names, one error shape and an OpenAPI description
- [x] The Campaign Creator, with import and export
- [x] Terrain elevation in the engine and in both campaigns
- [x] Second campaign pack: Winter Wonderland: A Not So Silent Night, playable from a new game to its endings, its creature statistics frozen
- [x] Built after 1.0 and not released yet: play without a DM, the Character Builder page, hero and sheet imports, whole monsters, homebrew, drawn rooms and full backups ([list](../docs/roadmap.md#after-10))
- [ ] The local DM and player assistants
- [x] Diabolic VTT v1.0.0
- [ ] More campaign packs

The path to 1.0 runs in fifteen phases: VTT engine, shared UI, DM UI, Player UI, Halloween maps, Halloween campaign and guided walkthrough, APIs, the DM and player local AI assistants, Campaign Creator, system integration, testing, documentation and deployment, release, then the Christmas campaign. Phase 16 adds terrain elevation to the engine and then to both campaigns. The checklist, with what is verified and what is still open, is in the [roadmap](../docs/roadmap.md).

## Contributing

Campaign content and VTT features are maintained as separate workstreams. See the [contribution workflow](../CONTRIBUTING.md) for branch conventions, review and testing, and the [architecture guide](../docs/architecture.md) for the program's layout, engine modules, API, tests and boundaries.

The image runs on Node 26 LTS; continuous integration runs the Node suite on Node 22, 24 and 26, the publication tool tests, the security and performance suites, the assurance gate, the Halloween campaign integrity checks and a container build with a startup health check on every pull request (all required), and an endurance run every night; each job is a command you can run locally (see [Continuous integration](../CONTRIBUTING.md#continuous-integration)).

## Technical documentation

- [Getting started: download and run it on Windows, macOS or Linux](../docs/getting-started.md)
- [Architecture and development boundaries](../docs/architecture.md)
- [DM dashboard: campaign library and game instances (Start, Create, Join)](../docs/dm-dashboard.md)
- [The DM's modes and map cards](../docs/dm-ui-modes.md)
- [Campaign Creator](../docs/campaign-creator.md)
- Heroes: [Character Builder](../docs/character-builder.md), [the same as one file](../docs/character-builder-file.md), [hero files](../docs/hero-files.md), [sheet PDF](../docs/sheet-pdf.md), [saved heroes](../docs/saved-heroes.md), [what the game works of a hero's abilities](../docs/ability-coverage.md)
- [Monster builder](../docs/monster-builder.md)
- Homebrew: [the Workshop](../docs/workshop.md), [guide for creators](../docs/homebrew-guide.md), [from a PDF](../docs/homebrew-pdf.md), [standard formats](../docs/import-formats.md)
- Drawn rooms: [drawing](../docs/map-builder-draw.md), [surroundings](../docs/map-surroundings.md), [making a map](../docs/map-generators.md), [art kits](../docs/map-kits.md), [region maps](../docs/region-maps.md), [putting one in the game](../docs/map-publishing.md), [switching it on](../docs/map-builder-release.md); for developers [the document](../docs/map-scenes.md) and [drafts](../docs/map-drafts.md)
- [Bring in a map](../docs/map-import.md)
- [Lighting and surface effects](../docs/map-effects.md)
- Saving: [back up everything](../docs/backup-and-restore.md), [saved-game backups](../docs/game-backups.md), [every place that writes](../docs/engineering/storage-inventory.md), [the SQLite groundwork](../docs/engineering/sqlite-foundation.md), [switching to the database](../docs/engineering/switching-to-the-database.md)
- Downloads: [selected campaigns](../docs/selected-campaigns.md), [installer](../docs/installer.md), [release downloads](../docs/release-downloads.md), [campaigns](../docs/campaign-downloads.md), [monsters](../docs/monster-downloads.md)
- [HTTP API](../docs/api.md) (also drawn at `/api/docs` in a running game)
- [Security model: trusted-table and protected mode](../docs/security-model.md)
- [Start screen and colour themes](../docs/start-screen-and-themes.md)
- [Fork Diabolic VTT and build your own campaign](../docs/campaign-authoring.md) and the [campaign framework](../docs/campaign-framework.md)
- [Publishing a campaign from a private vault](../docs/campaign-publication.md)
- [Offline and online deployment (networking)](../docs/networking.md)
- [Local AI walkthrough](../docs/local-ai-walkthrough.md)
- Map Builder: [guide](../docs/map-builder-guide.md), [your first room](../docs/map-builder-first-room.md), [two real lair layouts](../docs/map-builder-real-lairs.md), [browser test plan](../docs/map-builder-test-plan.md), [map configuration](../docs/map-configuration.md), [map grid](../docs/map-grid.md), [vision engine](../docs/vision-engine.md)
- Rules: [rules engine modules](../docs/engine-modules.md), [rules catalog](../docs/rules-catalog.md), [content catalog](../docs/content-catalog.md), [character and companion builders](../docs/character-and-companion-builders.md), [derived sheet](../docs/derive-sheet.md), [effects](../docs/effects-engine.md), [abilities](../docs/ability-engine.md), [races](../docs/race-engine.md), [classes](../docs/class-engine.md), [subclasses](../docs/subclass-engine.md), [multiclassing](../docs/multiclass-engine.md), [backgrounds](../docs/background-engine.md)
- [System acceptance plan](../docs/system-acceptance-plan.md): performance, security, browser and connectivity targets and baselines (`node --test --test-concurrency=1 app/tests/performance/*.test.js`, and the same for `security`)
- Interface: [UI design system](../docs/ui-design-system.md), [shared UI acceptance plan](../docs/ui-acceptance-plan.md), [DM modes acceptance](../docs/dm-ui-modes-acceptance-2026-12-18.md)
- Releases: [changelog](../CHANGELOG.md), [versioning](../docs/versioning.md), [upgrade guide](../docs/upgrade-guide.md) and [dependency policy](../docs/dependency-policy.md)
- [Roadmap](../docs/roadmap.md)

## License

- Software (`app/`, `tools/`, `docker-compose.yml`, except `app/catalogs/srd-5.1/` and `app/monster-profiles/`): **MIT** (see `LICENSE`): use it, change it, ship it, keep the notice.
- Original writing, maps and art, and the Halloween monsters in `app/monster-profiles/`: © the author, licensed **CC BY-NC 4.0** (see `LICENSE-CONTENT`): play it, share it, remix it, just don't sell it.
- Rules material from the D&D 5E System Reference Document 5.1 is used under **CC BY 4.0**. `LICENSE-SRD.md` has the required attribution and lists the files that use it.
- Campaign packs under `campaigns/` are original writing, maps and art under the same CC BY-NC 4.0 terms unless a pack says otherwise.
- Rulebook PDFs and anything taken from them are never part of this repository: `books/` and `local-content/` are ignored by Git.
- Not affiliated with or endorsed by Wizards of the Coast.
