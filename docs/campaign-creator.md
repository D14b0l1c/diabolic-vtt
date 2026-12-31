# Campaign Creator

The Campaign Creator makes a campaign inside the running Diabolic VTT: no files to edit by hand, no program changes. It is for the DM. See [DM dashboard](dm-dashboard.md) for the library and games, [campaign authoring](campaign-authoring.md) for writing a pack by hand, and the [security model](security-model.md#campaign-creator) for who may do what.

## The way through

1. **Join as DM**, then **Create or import**, and choose one:
   - **Create a campaign** asks for four things: its name, and whether to begin with an empty campaign or a copy of one in the library; rules (Fifth edition 2014) and look (colours); features (the seven switches a campaign can turn on or off); a review. A copy brings its own look and features, so those steps are left out. **Create campaign** opens a Create session on it, with the Creator at **Maps**. When a game is open, the DM is asked first: the question says how many players are in it, and that it is saved and closed. With **Not now** the game stays open, and the new campaign waits in the list with **Go on**.
   - **Import a campaign** takes a ZIP: **Choose** the file, **Check** what is in it (its title, which can be changed; how many maps, monsters and so on; what is left out and what is worth a look), **Add this campaign**, then **Start a game** or **Look through it and change it**. Nothing is added before that button. See [Bringing in a ZIP](#bringing-in-a-zip).
2. In the session the **Creator** goes step by step: **Name**, **Maps**, **Monsters and people**, **Place them**, **Story**, **Rules and items**, **Check and play**. A tick marks a step that has something in it, **Next** or **Skip for now** goes on, and any step can be opened at any time. What was typed and not kept is asked about once before a step is left. The Creator opens where it was left, so it goes on after the Map Builder.
3. **Save and start a game**, in the last step, saves the campaign to the library, checks it, closes the session and starts a new game of it, with its join code. It needs one map. **Save to library** alone keeps the campaign for later.
4. To stop in the middle, leave: the work stays in the session. **Go on** (a campaign not saved yet) or **Edit**, beside the campaign, opens that same session again, a campaign not saved yet at the first step that is still empty. A new session is made only when there is none that can still be saved to the campaign, or when this browser does not have its DM key.

### Adding and changing later

A campaign that was imported is as open as one made here, at every point:

- **While it is brought in:** its title in the Check step, and **Look through it and change it** as soon as it is added.
- **In the library:** **Edit**, beside the campaign, at any time. Games started before keep the campaign they have; new ones have the change. A campaign that came with the server is changed in a copy (**Duplicate**, or **Create a campaign** beginning with a copy).
- **While a game of it is played:** **Add or change** in the DM's menu opens the same steps for this game. What is added is there at once, for this game alone: each game has its own copy of its campaign, and the one in the library stays as it is until the DM puts a change there ([Into the library](#into-the-library)). **Open in the Map Builder** there shows the building tools in this game until the page is loaded again. The server's first game, which plays the mounted campaign itself, does not have the button.

### Beside a game

On a server with the builders switched on (`BUILDERS=1`), a campaign is made on a page of its own, `/campaign.html`, while a game is open. The game stays open and nobody is sent away: **Create a campaign**, **Go on** and **Edit** lead to that page instead of closing the game, and no longer ask.

- The page lists your own campaigns and makes a new one from a name. Choosing one opens the Creator on its Create session. A session that does not exist yet is made without being opened.
- **Name**, **Monsters and people**, **Story**, **Rules and items** and **Check and play** work there as at the table, token pictures and the monster builder included. **Save to library** and **Export as a ZIP** work there too.
- **Maps** works there too: **Add from your library** takes a map you made on the [Map Builder's own page](map-library.md), with its rooms, grid, walls, doors and lights, and **Upload map** takes a picture, which has no setup yet. **Remove** takes a map out again, unless the session's saved game or the campaign's start already knows it. Changing the grid, walls or lights of a map that is in the campaign is done at the table.
- **Place them** works there for a campaign that has not been opened at the table yet: choose a map and a creature, put a group on the map, and drag each token where it belongs on the page's own board (the arrow keys move a token too). They are written into the campaign as what a new game starts with. Once the session has been at the table, what stands on its maps is in its saved game, and placing is done there.
- What belongs to each map, and the grid, walls and lights of a map, need the map on the screen. Those steps say so and offer **Open it at the table**, which opens the session as the game at the table. That closes the game that is open, so it asks first and says how many players are in it.
- **Save and start a game** starts a game, which closes the open one too, and asks first in the same way.
- **Delete** in the page's list takes a campaign away for good, with its work in progress, and asks first in the words of what goes: a campaign that was never saved to the library is gone entirely. A campaign that saved games use, or that is open at the table, is not deleted.
- Things from the Monster Builder and the Homebrew Builder are added to a campaign at the table for now.

Nothing of such a session is kept in memory. The server reads and writes its folder for each request, never reads or changes the open game for it, and tells the open game's screens nothing. A session can be worked on in either place: when it is the open game, the page says so and leads to the table.

Who may: whoever may use the DM dashboard (the DM passphrase where one is set, a signed-in DM in protected mode) and holds the session's DM key, which the browser that made the session keeps. A screen that joined the game as a player is refused.

A session that has things put on its maps by hand, or rooms being drawn, is saved at the table: those are written down from the open game. The page says so instead of leaving them out.

Without `BUILDERS=1` all of this is off, and the Creator works as described above. The routes: `POST /api/games` with `mode: "authoring"` and `open: false`; `?session=<game id>` on every `/api/creator` address; `GET /api/creator/file?session=...&at=/content/...` for a picture of the session's campaign; `POST /api/games/{id}/save-to-library` for a session that is not open.

### Into the library

What the DM made or changed while playing can go into the campaign too, so that new games have it. In a running game: **Add or change**, the last step, **See what is different**. The list shows what this game has that the campaign in the library has not, or has otherwise. The DM ticks what is to go and chooses:

- **Put the ticked ones into** the campaign. New games of it have them; games already started stay as they are.
- **Make a new campaign with the ticked ones:** a copy of the campaign, with a title of its own. The campaign itself stays as it is. For a campaign that came with the server this is the only way, since it cannot be changed.

What can go: the title, look and features; maps with their walls, doors, lights and drawings; monsters and people with their pictures; events and goals; handouts and house rules; items, spells and other options; what belongs to each map; and what was added to the game from the Monster Builder and the Homebrew Builder, classes, conditions, NPCs and effects included. What such a thing needs goes along when the campaign has none of it.

What never goes: heroes, tokens and where they stand, hit points, notes pinned on the map, chat, explored ground, and character sheets of monsters and people made in play.

- Nothing is taken out of the campaign. What only the library has is named and stays: it may have been removed in this game, or added to the library after the game began.
- What was changed in the library after the game began is marked and not ticked. If it is ticked, the game's version takes its place.
- Open Create sessions of the campaign get the same, so that saving one does not take it out again. A session that has its own version of a thing keeps it, and the DM is told.
- Everything is tried on a copy and checked first. When something is refused, the campaign is as it was.
- The game goes on while it is done (as it does while a campaign is copied or exported on the dashboard): the campaign is copied a file at a time in between, and only the change itself, about a tenth of a second for the largest campaign, holds the players' requests up. When the campaign is changed in the library meanwhile, nothing is done and the DM is asked to look at the list again.

With a DM passphrase on the server, this asks for it: the library is not every game's DM's.

The words and choices of the way are in `app/client/campaign-flow.js`. It adds no way of its own to store a campaign: it uses the routes below.

The steps hold these parts:

- **Campaign:** title, description, rules, colours, features, vision at the start.
- **Maps:** upload a map picture (20 MB at most), open it in the Map Builder to set the grid, walls, doors, lights and vision, or remove it. **Add from your library** lists the maps of the [Map Builder's own page](map-library.md) and puts a copy of one here, with all its rooms, ready to play.
- **Monsters and NPCs:** a form for armor class, hit points, attack bonus, save DC, abilities, up to three attacks and a power; a token picture. A creature with an attack gets a creature profile, so its attack buttons roll in the tabletop with its numbers at levels 1 to 20. **Build a full monster** and **Import monsters** make one from a whole stat block instead: see the [monster builder](monster-builder.md).
- **Encounter:** put a group of one creature, hidden, on a map. A new game of the campaign starts with it there. **Monster scaling** and **Map encounter** set how strong monsters are and what is rolled when the heroes reach a map ([how](monster-scaling.md)).
- **Handouts:** text handouts and picture handouts, shown to players by the DM.
- **Events:** the area events the DM's Events panel offers in play: when it happens, read aloud, what to do, **Won when** (for a fight that need not end with every monster down; the DM sees it while the fight runs and after it, players never), a check, a reward.
- **Goals:** what the heroes are to do, chapter by chapter: the goal, whether the story needs it or it is a side goal, when it opens, what the players are told, how it is reached, the reward, and optionally when it opens or is done by itself.
- **Rules:** house rules in words, and the campaign's own races, subclasses, backgrounds, items, magic items, weapons, armor, spells, feats and abilities.
- **Check and export:** checks the whole campaign and lists what is wrong or worth a look.

**Save to library** writes the campaign to the library (`templateVersion` goes up). It then appears under **Start** with the shipped campaigns. A game started from it keeps its own copy and its own saves; saving the campaign later never changes a started game.

**Export** (on the dashboard, beside each campaign) downloads a ZIP that **Import a campaign** takes on any Diabolic VTT.

On a server with [the builders](builder-library.md) (`BUILDERS=1`), **Add from your library** in **Monsters and people** and in **Rules and items** adds a copy of what was made on their pages. A map is added from the Map Builder's page.

### Bringing in a ZIP

- A ZIP made by **Export**, or a ZIP of a campaign's folder, the folder itself or what is in it.
- What a computer or a notes program puts there by itself (`.DS_Store`, `__MACOSX`, `Thumbs.db`, `desktop.ini`, `.obsidian`) is passed over.
- Other files a campaign does not use, such as a PDF, are named and left out. They are never written on the server.
- A folder with no `campaign.json` is asked for a title. It then plays with every feature on, as a shipped campaign without one does.
- A campaign that is there already is added beside it under an id of its own; the first one is not changed.
- A ZIP that is damaged, too large, holds unsafe names or does not pass the [checks](#checks) is refused, with the reasons.

## Map materials

**Map materials** (also **Materials** beside a map, and **Materials for this map** on the Map tab) chooses what belongs to each map: monsters, NPCs and tokens, events and goals, Library books, Essences, candy and Reference notes, from the campaign's full lists. It is saved to `content/room-materials.json` ([format](campaign-authoring.md#room-materials)), which Save to library, export and import carry with the campaign. In play the DM's screen shows a map's own materials, with **Show everything** for the rest.

## Heights, stairs and flying

A map picture is flat. When a room has a ledge, a pit, a staircase, a balcony or a bridge, open the map in the Map Builder (**Maps**, **Open in the Map Builder**) and draw it there as a terrain area with a height: **Raised or sunken ground** for solid higher or lower ground, **Stairs or ramp** for ground creatures walk up, an **Underside** for a balcony or bridge that has room beneath it, and a **Wall height** for crates or a parapet that a creature on higher ground looks over. Walking up stairs is ordinary movement; climbing a sheer edge costs one extra foot per foot, and a drop of 10 ft or more asks the DM about fall damage. A flat map needs none of it. [Elevation in five minutes](map-builder-guide.md#elevation-in-five-minutes) explains each piece, and [your first room](map-builder-first-room.md#18-try-heights-optional) builds a small example.

For a creature with a profile (one with an attack), the **Speed** field is where flying and climbing come from: `30 ft., fly 40 ft. (hover), climb 20 ft.`. A flying speed lets the creature fly at that speed (its height is set on its token card in play; with hover it stays up when knocked prone). A climbing speed lets it climb without the extra cost; a creature without one still climbs, at the usual cost.

## What the Creator writes

Everything is the ordinary campaign format, so a campaign made here and one written by hand are the same thing:

| What | Where in the campaign |
|---|---|
| settings | `campaign.json` (title, description, ruleset, features, theme, visionAtStart, extraNotes) |
| monster, NPC | a note in `Monsters/` or `NPCs/`, a token in `images/` beside it, and `content/monster-profiles/<Name>.json` |
| text handout | `Handout Notes/<Name>.md`, listed in `extraNotes` as a DM handout |
| picture handout | `Handouts/<Name>.<ext>` |
| area events | `content/area-events.json` |
| goals | `content/area-events.json`: an area `Goals: <chapter>` with one event of type `Goal` for each goal |
| house rule | `Handout Notes/<Name>.md`, listed in `extraNotes` in the group `House rules` |
| items, spells and other rules options | `content/rules-catalog.json` |
| classes, effects, conditions, NPCs and packs from the [Homebrew Builder](homebrew-builder.md) | `content/homebrew.json`, an ordinary homebrew file |
| maps and their setups | the lair notes and map pictures, and the saved map setups |
| the encounter | the tokens of `content/game-start.json` |

Every field these files can carry, with examples, is in [campaign authoring: content field reference](campaign-authoring.md#content-field-reference); the room setups' file is described in [map configuration](map-configuration.md).

No script, no code and no program change is part of a campaign. `app/tests/campaign-creator.test.js` checks that the engine names no shipped campaign and that a campaign made through the routes plays (a started game rolls the made monster's attack).

On a server that plays from its database, what is written here is also sorted into the database's lists by its 5e category, by itself ([how](engineering/sqlite-foundation.md#campaigns-made-here)). The files stay the campaign.

## Round trip

A campaign written by hand opens in the Creator and is saved back as it was: the Creator changes what the DM changes and nothing else. A pack is put in the library's `custom/` folder (or imported as a ZIP), opened with **Create**, and **Save to library** writes it again.

- **Save to library** keeps every file of the campaign as it is, adds what the session made, and writes `campaign.json` with its `schemaVersion`, `templateVersion` and `status`. `content/game-start.json` keeps the campaign's own fields, its sheets as they were written (the empty fields a game fills in are not added), its starting tokens (a monster it starts in view stays in view while it is; a monster put down in the session starts hidden), and its pinned notes, each map's in their order. A person the campaign brings gets no second note.
- A form sent back as it was shown writes nothing. **Settings** change only what is given: the accent and background colours change and the theme's other colours and name stay, in the file the campaign keeps them in (`content/theme.json` or `campaign.json`), and a colour written as the accent or the background with an alpha follows it. An empty description is not added.
- **Monsters and NPCs** of a campaign are found by the name their note has, commas included. A creature that is there already is changed, not written anew: its profile keeps every field the form has no box for, its attacks and powers keep theirs (matched by name; an attack's damage left empty keeps a damage that scales by level), a profile that scales with the party's level keeps its stat lines and refuses other numbers (409 `SCALING_PROFILE`: they are changed in its file), and its note keeps its front matter, heading and text where the form left them.
- **Events**, goals and rules options keep their texts longer than the form's limit when they are not changed; an event is found by its id, or its area by its title.

`app/tests/winter-creator-roundtrip.test.js` opens the Winter Wonderland pack in the Creator on a server of its own, saves it, and compares the saved campaign with the pack file by file (`app/tests/pack-compare.js`: JSON by its values, notes by their words, pictures by their bytes); then sends back every form as the panel fills it and compares again.

## Goals

In play each chapter is an area of the DM's Events panel. The DM marks a goal available, resolved or deferred there, the list counts what is left, and the marks are saved with the game. Players see nothing of a goal until the DM sends its "what the players are told" to the chat with **Show read-aloud to players**.

"When it opens" is text for the DM. A goal can also open or be done **by itself** ([engine/goal-rules.js](../app/engine/goal-rules.js)): the Goals tab has two boxes, **Opens by itself when** and **Is done by itself when**, with one condition a line, all of which must hold:

| Line | Holds when | Stored in `content/area-events.json` |
|---|---|---|
| `map: Cottage` | the party has been on that map (the map picture's name without " map"; a leading number may be left out) | `{ "kind": "map", "map": "Cottage" }` |
| `goal: <title>` | that goal is resolved | `{ "kind": "goal", "goal": "<goal id>" }` |
| `event: <title>` | that area event is resolved | `{ "kind": "event", "event": "<event id>" }` |
| `defeated: Goblin Scout` or `defeated: Goblin Scout on Cottage` | a token of the creature has been at 0 hit points (on that map) and none of it is left standing there. A token removed or hidden is no defeat; a token's number ("Goblin Scout 2") does not count | `{ "kind": "defeated", "creature", "map"? }` |
| `item: Silver Key` | a thing of that name is on the party's list (shown to the players) or carried by a hero | `{ "kind": "item", "item": "Silver Key" }` |

They are kept on the goal as `opensWhen` and `doneWhen`; goals and events by their ids, so a title can change. The server checks them whenever the screens are about to be told of a change:

- When **opensWhen** holds, the goal is told to the players (as **Show** does) with the line "A goal for the party".
- When **doneWhen** holds, the goal is marked resolved, the players read "Goal done" and the DM gets a secret line. A goal is done by itself only once the players have been told of it, by the DM or by its own opensWhen; when both hold at once it is told first, then done.
- Each step happens once in a game, and is remembered in the saved game (`goalAuto`, the DM's alone). A goal the DM already showed or resolved by hand is only written into that record. So the DM can always undo it in the Events panel, and it is never done again; a campaign reset forgets the record.
- A goal without the boxes, or with empty ones, is the DM's alone, as before. Nothing of the conditions reaches a player's screen.
- Goals that wait on each other in a ring (A opens after B, B after A) are refused by the Goals tab (409 `GOAL_CYCLE`) and are an error of **Check**; a goal or event that is named but missing is a warning.

Decided in the project's design review (owner approved recommendation, 2026-12-18): both lists, all five kinds, all conditions together, ids rather than names, told before done, never against the DM's hand, rings refused.

The Scene panel's **Party**, **Goals** fold lists every goal, open ones first, each with a button that opens its event and one that shows it to the players or takes it back. A player's **My hero** lists only the goals the DM showed or whose read-aloud was sent: the title, what the players are told, and whether it is done.

## Rules

- **House rules** are text. They stay with the DM until shown from **Scene > Reference > Show this note**; the player then reads them under Handouts. The tabletop does not apply them.
- **Items, weapons, armor, spells, feats and abilities** join the hero builder and sheets of this campaign, beside the free rules, and their numbers count on the sheet. An entry marked "Only the DM sees it in the lists" is not sent to players. New entries start marked.
- **Switches** (the Campaign tab) turn whole features on or off.

- **Races, subclasses and backgrounds** have forms too, and the hero builder offers them in this campaign: a race's size, speed, darkvision, ability score bonuses, languages, skills, tools, weapons, resistances, traits and extra hit points a level; a subclass of one of the twelve classes with its features by class level (one a line, `3: Shadow Step`); a background's two skills, tools, tools and languages of the hero's choice, and its feature. Skills are the rules' own skill names. A whole new class (hit die, spell slots, proficiencies) is not offered: the engine's twelve classes are what heroes are built from, and a campaign adds subclasses to them.

Other mechanics can't be changed from a campaign: that would need scripting, which a campaign never holds.

## Limits

A campaign is 300 MB at most, with up to 200 creatures, 100 handouts, 400 pictures, 60 areas, 200 events an area and 300 rules options. A chapter of goals is one of the areas. A picture is 5 MB, a handout note 20000 characters. A ZIP is 200 MB, 5000 entries, and only notes, JSON, text and PNG, JPEG, WebP or GIF pictures are kept.

## Checks

`GET /api/creator/validate` (in a session) and `GET /api/library/validate?ref=` (any campaign) report `ok`, the `errors` that stop a start, the `warnings`, and a count of maps, monsters, NPCs, handouts, house rules, rules options, events and goals. They check the manifest, the theme, links, files that look like programs, map setups, creature profiles, tokens placed at the start, extra notes, area events, goals, the rules options and the [content collections](campaign-authoring.md#collections) the campaign names (a missing one is only a warning). A ZIP import runs the same checks.

## Feature switches

A campaign that switches a feature off has the matching actions refused by the server with 409 `FEATURE_OFF`: Essences and clues, candy, the clock, the final progression (with the secret Trust score it is played with), the Devil's Die (the expedition's rolls), groups in different rooms (groups, and sending a group into a lair) and doors heroes can open. With groups switched off the DM can still move a single hero to another room. With doors switched off players see the doors but only the DM opens them. A switch that `campaign.json` leaves out counts as off. A campaign with no `campaign.json`, such as Halloween Haunted Mansion, has every action.

`campaign.json` also accepts `dynamicLighting`, `individualFog` and `dynamicScaling`. They change nothing, so the wizard and the Creator do not offer them: vision is switched on map by map (or at the start, with `visionAtStart`).

## The routes

See [the API](api.md#campaign-creator-and-campaign-packages-json) and `app/openapi.json`.

## The Starter Campaign

`VTT Engine/Starter Campaign/` is a complete small campaign that passes every check: one cottage map, a goblin scout with a profile, an innkeeper, a welcome letter, area events and a rules entry. The Compose file mounts it so it is in the Start list; copy it as the beginning of your own.
