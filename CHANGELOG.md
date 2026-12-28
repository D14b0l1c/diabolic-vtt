# Changelog

All notable changes to the Diabolic VTT application are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the application follows [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html); [docs/versioning.md](docs/versioning.md) explains what each version number covers.

Campaign packs have their own versions and notes in their folders under `campaigns/`; they are listed here only where the application changed for them.

## [Unreleased]

### Added

- **Rules credit (SRD 5.1)**, a fold-out under Find on the DM's and the players' screens: the attribution statement of the System Reference Document 5.1, links to the official document and page and to the CC BY 4.0 licence, a note that the text was reformatted for the app, and the PDF on this server.
- The Campaign Creator builds and imports whole monsters ([monster builder](docs/monster-builder.md)). **Build a full monster** is a form for a complete stat block, which can start from any SRD 5.1 monster and shows what the tabletop will roll and what stays with the DM. **Import monsters** reads a monster file or pasted stat blocks in the SRD's layout, shows what is wrong with each before anything is saved, and **Export** writes the campaign's monsters to one file. A monster whose numbers grow with the party's level is carried as its whole profile. A creature profile's power may have its own save DC (`dc`) and a recharge (`recharge`). Saved games and existing profiles are unchanged.
- **A character sheet PDF as a hero:** **Bring in a hero file or sheet PDF** reads the fillable 5e character sheet, in a game and on the Character Builder page. The hero comes in with the numbers on the sheet, and what should be checked is named first.
- **Character Builder without a game:** a page of its own, linked from the first screen, with the guided builder, pictures, copies and hero files. Heroes are kept in the browser; **Load a saved hero** in a game brings them in under **From the Character Builder**.
- **Hero files:** in **Load a saved hero**, **Save as file** downloads a hero with its picture and **Bring in a hero file** adds it on another server. The numbers are worked out again there, nothing saved is replaced, and an item, spell or feat that server does not know is named before anything is kept ([hero files](docs/hero-files.md)).
- Back up a whole installation with one command, also while it runs: every game, the saved heroes, pictures, maps, campaigns, sign-in records and the database, each file with its checksum. Other commands check a backup, try it out on a temporary server, and restore it into a new folder or Docker volume, never over an existing one. `DVTT_DATA_VOLUME` in `.env` chooses the restored volume ([Back up everything, and get it back](docs/backup-and-restore.md)).
- Playing alone made plain for a young player. A player with no hero is asked **Who is your hero?** in a pop-up, whatever tab was open last. What a hero is told or given pops up in the middle of the screen, one card at a time, and "What would you like to do?" waits behind it. Above the map a line says where the hero is and the next step. Things on the map carry their names and a press walks the hero to them round the walls; every way out is a named travel point with **Go here**; a hero walking out past something to take is told once. Something to work (a panel, a mechanism) keeps its card open, says what each job did and counts them ("2 of 3 done"). The choice that moves the story on ("I'm ready to go") is always with the main choices, and Attack on a friend of the story is behind **More**. Starting a campaign says it is working and takes one press. "It is your turn!" goes away when the fight ends. A card closed a moment ago is not opened a second time over the screen.
- With no DM the next step is never missing: where the story has no line of its own, the line above the map says what the hero's place asks for (the puzzle that keeps a door shut, the guardian to face, the thing to take), and a new step pops up once in the middle of the screen. Out on the roads of a campaign with a travel file, **Pick a place to visit** offers the buildings by name and one press takes the whole group in. A press on the line walks to what it names.
- A room's recommended rolls by name, with no DM: a clue the campaign gives a name for the players (`"ask"` in `content/room-checks.json`) is a button of its own at the top of the arrival pop-up, with the roll it makes ("Roll Medicine +3", the hero's best skill for it). The answer says the roll, **Success!** or **Not this time.**, and the clue's own words for the players (`"say"`).
- **Pick a place to visit** makes the journey's road roll: a group the roll stops on a road gets **Keep going to ...** once the road is clear. On arriving in a room, the first pop-up also says what to do there.
- Travelling together with no DM: a hero who gives no answer to "Go too?" comes along when the group leaves; only a hero who chose **Stay** is left, and that hero is offered **Join your party** on its own screen. A player's tap on the map walks their hero there round the walls, with no need to choose the token first.
- An absorbed Essence's power is played by the table itself: advantage on its checks and saves, resistance, immunity, proficiency and extra damage are applied to the hero's rolls, and a once-per-day power is a button on the hero's own moves, counted until a long rest. The Essence's card and the Campaign box say what is applied and whether the button is ready. A campaign gives each Essence its power in a `Power:` line of the Essence note ([campaign authoring](docs/campaign-authoring.md#essence-powers)).
- Guided exploration with no DM: a hero who enters an area is told the room's line and what a watchful eye notices at once (passive Perception against creatures lying in wait, hidden things, traps and the room's Perception clues), then asked "What would you like to do?" with at most five plain actions (Look around, Search something, up to two that belong to the room, More actions). One action is one roll of its skill and settles every clue of the room written for that skill; each hero tries a clue once, a success is the whole group's, and leaving and coming back changes nothing. With nothing written, a roll that reaches the area's number is answered from what the game knows. A room's `ground` in `content/room-scenes.json` (`outdoors` or `cave`) lets heroes look for tracks there. With a DM at the table nothing changes.
- A hero's own level-up screen: when the experience is there the player is asked on their own screen, sees what the level gives (hit points, features with a line each, the numbers that grow, spell slots) and makes the choices the rules leave open (path, ability scores or a feat, fighting style, expertise, new spells and so on) from lists with a default already chosen. "Choose for me" takes the defaults. No DM is asked, connected or not. A hero of several classes picks the class that grows; experience for two levels gives them one after the other.
- Hand-filled heroes level like built ones: the new features, choices and slots are written under the player's own text, the hero's path is read from the sheet's words or asked once, and its powers and counters work in play.
- Add from the rulebooks, on every hero's sheet: a searchable list (features of the hero's classes, feats, spells, skills, languages) and a small form to write in something from a rulebook the table owns, with links to the Library's books. What is added lands in its box on the sheet, has a Use/Undo counter when it has uses, can be cast from the spell buttons when it is a spell, and can be removed.
- The Assassin and the Circle of the Moon can be chosen as paths, with their features by level in short summaries.
- A server may be started with any of the shipped campaigns, or with none ([choosing the campaigns](docs/dm-dashboard.md#choosing-the-campaigns)). With nothing to start, **Start** on the DM dashboard shows **Import a campaign**, **Create a campaign** and, when there is a saved game, **Resume a saved game**.
- A server may offer all of the application (as before) or only some of its tools: `DVTT_TOOLS=play` in `.env` is a table to play at, without the Campaign Creator, map editing and the guided character builder ([choosing the tools](docs/dm-dashboard.md#choosing-the-tools)). What was made with them stays and plays. `GET /api/capabilities` says what a server offers whoever asks; a switched-off tool is refused with 409 `TOOL_DISABLED`.
- An installer for servers that run a ready-made image: `sh dvtt` or `dvtt.ps1` changes which campaigns are offered, shows the plan first, checks every file, and goes back when the tabletop does not come up or when asked. It never touches saved games ([installer](docs/installer.md)).
- The monsters of Winter Wonderland and of the Halloween campaign as files of their own among the release downloads, with their numbers for every level. The tabletop cannot install one yet.

### Fixed

- A saved hero of the guided builder keeps the table's own weapons, armor, items, spells and feats when it is loaded into another game; before, they became plain things without numbers. A hero saved earlier gains this at its next change.
- A player who picks a hero sees what it carries, and the attacks that come with it, at once, also in a game without map vision; before, they were missing until something else in the game changed.
- A power cut can no longer leave a saved game, a game record or a saved hero cut short: each is flushed to the disk before it takes the old one's place. A save that fails leaves no temporary file behind.
- On a table with a DM passphrase, and in a game with its own DM key, the DM's own tools (map setup, backups and the rest) and the rules entries kept for the DM answer only the DM's screen or the key. A table with neither works as before.
- A switch to another game that the disk refuses leaves the running game open for everyone, and trying again makes the whole switch. A new game that could not be started is not left in the list, and a last-played date that cannot be saved no longer stops a switch.
- A fight worth more than 7,200 experience gives its full amount.
- Constitution raised at a level-up counts for the levels already gained on a hand-filled sheet.
- With no DM, the experience for a fight is the announced share for each hero, not the whole amount for each.
- A quest counts the things the heroes carry as well as the party's list.
- A spell that always hits has no attack roll on the sheet, the hero panel or the token card.
- Damage cantrips on a hand-filled sheet gain their dice when the hero gains a level.
- A hero who is down rolls no saving throw at the end of a turn and is not asked for a concentration save.
- A player's own level-up names that hero; a campaign without Essences no longer mentions them.
- A story object such as a panel offers only its own choices: no social skills and no attack.
- Several things found by one search read as separate sentences.
- A creature that keeps to its chamber is no longer put down outside it when another creature stands on its square: it takes the nearest free square inside, and stands outside only when the chamber is full.
- What a victory leaves in a room, such as the Ashes of the First Winter, is laid out as soon as the room's last monster falls. It never came when that monster had stood too far off to be part of the fight and fell outside one.
- An empty folder in the campaigns folder is no longer listed as a campaign.
- The server's first game stays in the list, with its heroes, when its campaign is no longer mounted, and the lights put out and secret doors found in it are kept for when the campaign is mounted again.
- A request from a player's screen can no longer import a campaign, as it already could not rename, duplicate or delete one.
- An exported or duplicated campaign that had no `campaign.json` (the Halloween campaign) starts new games with vision on, as the original does.
- Exporting the same campaign gives the same ZIP in every time zone.

### Changed

- The character sheet follows the standard sheet layout, in three pages: Sheet, Story and, for a hero that casts spells, Spells. A player's side panel shows it in one column, and Full page shows the three columns. The last step of the guided builder shows the same sheet.
- A sheet has new boxes to type in: background, alignment, personality traits, ideals, bonds, flaws, other proficiencies and languages, age, height, weight, eyes, skin, hair, backstory, allies, more features and treasure. A hero saved earlier opens with them empty.
- A less crowded DM screen, above all at half a laptop screen: the creature-form region outlines show only in Build; below 1280 px the Scene panel starts folded and the DM's choice is remembered; the Map tab's story scenes fold into one line, and its long lists no longer run over "Keys for these tabs".
- Monsters are built for the party's average hero level (to the nearest whole, halves up), no longer the highest; the DM's level lock still wins.
- Players see a monster only while a hero can see it; hiding and invisible creatures must be spotted. A hero another screen is playing is never taken over without asking.
- A monster's own turn pays its powers' charges and uses and its spell points, and keeps spell damage within its limit. The Winter Wonderland Corrupted Elf is eased at levels 5 to 8.
- The DM's screen shows the map building tools (Build: grid, walls and lights, room setups, uploads) only in a Create session. A game being played has none of them.
- A player's character sheet and token card are in the side panel, not a window over the map.
- Talking to an NPC follows the story: a campaign's own choices, whose read-aloud opens for everyone in the room, and questions the DM answers in one send. Everything a player is told or shown, and pinned notes they open (in a large window), is kept in the Journal.
- A campaign's story can play by itself, step by step: it opens on the players' screens, waits to be read, keeps a door shut until its part is done, adds quests, and the DM can play, replay or switch it off. Players see a Quests list with progress.
- The finale's pinned controls and its hidden enemy stay off the DM's screen until the DM shows them.
- Playing the story is simpler: a tap on an NPC walks the hero over, the next thing to do is shown large and highlighted, stories come in short pieces with a Next button, and everyone in the room sees what an NPC says. Attacking someone the campaign protects asks first, costs the attacker, and the DM can undo it.
- A map, book or item a hero takes or is given opens on that player's screen and stays under Items on the hero; the DM can also just show one ("Show..."), to all or to chosen heroes, without giving it.
- Players can use what is on the map: read and take books, papers and items their hero stands next to, and talk to an NPC with what their own sheet supports (the DM is told privately and decides). The DM puts things down, hides, gives and takes them back; a campaign can place its own with `content/map-things.json`.
- The initiative strip has its own row above the map: the map moves down and is fitted again instead of being covered.

### Added

- With no DM, a party that is all down no longer gets stuck: after a short pause the fight ends and the heroes wake at the campaign's start, rested, keeping what they have found, while the monsters that beat them wait where they were at full strength.
- Encounters play with one press. A player taps a monster (or a button under My hero) and sees a few plain choices from their own sheet: weapons, spells, class powers and simple tricks; the server walks up, rolls, checks reach and Armor Class, applies damage and healing, counts uses and turns, and tells the room in one sentence. A choice that cannot be used says why.
- On a monster's turn the DM has one button: the app picks the nearest hero, moves, attacks and goes on. Monsters' numbers stay on the DM's side.
- A fight starts by itself when a player's hero sees a monster and ends when the monsters are down. The DM can switch off monsters and fights coming by themselves.
- A party's first road always has monsters on it; heroes the DM sends to a road meet them like walking heroes do; the DM's screen follows the heroes and a new fight.
- A door the story keeps shut opens by itself once its part is done. An NPC card shows a few large choices first, the rest under More.
- A campaign may bring a step-by-step guide (`content/dm-guide.json`): the DM's left panel shows one short step at a time (where, what to read aloud, what to do, the fight). Buttons and feature names in the text go to that feature, with a way back; the other tools are under More. Players are sent none of it. See [docs/dm-guide.md](docs/dm-guide.md).
- A campaign may bring exits (`content/map-exits.json`): a player who moves a hero through a door or off the end of a road goes to that map, companions too, and the screen follows. Closed and locked doors and the lair exit seal hold. The DM is told in the chat, can outline the exits (**Show exits**) and can switch it off (**Walk through doors**). See [docs/map-exits.md](docs/map-exits.md).
- A campaign may bring travel paths (`content/village-paths.json`): the DM opens a travel map showing where each group is, is offered only the next stops with their compass direction, battle map and road roll, and moves a group there in one click, with a step back. Players are sent none of it. See [docs/village-travel.md](docs/village-travel.md).
- The DM's Groups box lists every group on any map: look at its map with all the DM's tools (nobody is moved), go back in one click, or watch it in a second window. Send a group has a Send everyone row.
- A player's screen plays the hero it chose, never one picked by the typed name, and follows the DM's sends under any name. A screen whose connection silently died (a slept phone or tablet) connects again by itself.
- Saved heroes: every hero and its token picture is saved by the server itself, and a player (My hero, **Load a saved hero**) or the DM can load it into any game, rested and without the party's loot. Kept in the data folder only, never in a campaign, an export or the repository ([saved heroes](docs/saved-heroes.md)).
- The DM's screen can show only the materials of the map on screen (tokens, monster stats, events, goals, Library books, Essences, candy, Reference notes), from a campaign's optional `content/room-materials.json`, with a **Show everything** switch ([campaign authoring](docs/campaign-authoring.md#room-materials)). The Campaign Creator chooses them per map (**Map materials**).
- The DM can give or show a Library book, a handout, a picture (by clicking it) or an item to all players, a group or chosen heroes. Only they are sent it; it opens over the map, closes, and can be reopened. A held item opens with the campaign's text and picture for it.
- What belongs to one room (candy, the Devil's Die, the summoning, the clock, a resurrection, trust, and their parts of the guides) is on that map only. A Library roll finds any book, says where it is shelved, and offers to recover it there or mark it as located.
- A player is no longer sent what another player's hero carries (inventory, equipment list, and attacks named after it).

### Fixed

- A hero with a hand-filled sheet can heal itself and friends from its card (in and out of a fight), with spell slots counted until a long rest; its spells reach only as far as the spell does.
- A knocked out hero can no longer move or cast; a paralyzed or stunned one is offered nothing to do.
- A monster whose damage type waited for a choice takes one by itself.
- A player whose hero walks through a way out during a fight, or leaves other heroes behind, is asked first (Go or Stay); leaving a fight draws opportunity attacks.
- Where vision is applied, the painted walls of a room are drawn with what a player sees: a hero who sees the foot of a wall sees the art behind it, out to the picture's edge, and remembers it like floor. The thin black wedges beside the steps of an outer wall are filled. Another room, what lies behind a closed door, and every token are as before. It is worked out from the walls of the map's vision setup, so games already under way have it too.

## [1.1.0] - unreleased draft

The next release. Its notes are gathered under [Unreleased] above until it is released.

## [1.0.0] - 2026-12-18

Diabolic VTT 1.0.0: the first stable release, with API v1. Everything merged since 0.7.0. Upgrading from 0.7.0 needs nothing: a 0.7.0 save opens with nothing lost, and 0.7.0 still opens what this version saved ([integration evidence](docs/integration-acceptance-2026-12-18.md#3-upgrades-and-backward-compatibility)); see the [upgrade guide](docs/upgrade-guide.md#070-to-100).

### Engine

- **Terrain elevation (2.5D).** A terrain area can have a height in feet (a ledge, a dais, a pit) or a slope (stairs, a ramp), checked on the server and saved with the map; maps without heights are 0 ft everywhere and unchanged. Tokens stand on the ground under them: walking a stair is movement, a sheer rise is climbed at the climbing cost, and a drop of 10 ft or more asks the DM to apply falling damage (1d6 per 10 ft). The DM sees each area's height; a player sees only the ground under their own tokens. See [the Map Builder guide](docs/map-builder-guide.md#elevation-in-five-minutes).
- **A 3D ruler, reach and range with height.** The ruler shows the flat distance, the height difference, the rules distance and the straight-line distance; reach and range follow the rules distance, and doors and lights are worked only from within 5 ft of the ground at them.
- **Sight, light and cover with height.** Walls can have a height (a creature above a low wall sees over it), lights a height they shine from, ledges hide what is below their edge, and cover between an attacker and a target accounts for height.
- **Flying, hovering, climbing and falling.** A creature with a flying speed can fly (Fly and Land on its token card); one that is knocked prone, held at speed 0 or drops to 0 hit points falls unless it hovers or the DM holds it aloft. A climbing speed removes the extra cost of climbing. Spheres, cones, cylinders and lines are measured as true 3D shapes.
- **Several levels on one map.** A bridge or a balcony is a level surface with open space under it: each token stands on one level, walks stay on their level, walls can stand on a level, and floors hide what is under them.
- **Goals that open or resolve by themselves.** A goal can carry conditions (the party has been on a map, another goal or event is resolved, a creature is defeated, an item is held). The server tells the goal to the players, or marks it done, once in a game, never against what the DM did by hand.
- **Creatures with forms are known by their identity.** A token named as the creature ("Corrupted Elf", "Corrupted Elf 2", "Corrupted Elf - Fire Form") is that creature even with its own neutral picture: placed in a tagged region it takes that region's form at once, elsewhere it waits until it enters one or the DM picks a form.
- **A monster DC for room checks.** A row of `content/room-checks.json` may give `"dc": "monster"`: the save DC of the room's lair monster at the campaign's level, worked out from the monster's own profile (its `scaling.dc` formula, such as 10 + floor(L/2) or 11 + floor(L/2)) or a pack profile's stat line. The DM's check list shows the number and the formula; on a map with no lair monster it says so and prepares no request. See [docs/campaign-authoring.md](docs/campaign-authoring.md#room-checks).
- **A player's screen is sent only its heroes' rooms,** whatever the vision setting; the other group's room of a split party never reaches it.
- **A pack with no `campaign.json` starts a new game with vision on** for every map that has a vision setup, as `visionAtStart` does.

### DM screen

- **Play, Build and Combat.** Three modes above the map change what comes first on the DM's screen (and send nothing to the server). The screen turns to Combat by itself when a fight starts in the room on screen, and back when it ends; a setting switches that off. See [the DM's modes and map cards](docs/dm-ui-modes.md).
- **Map cards.** Clicking a door, a light or a terrain area opens its card: open, close, lock, unlock, reveal a secret door; put out, relight, reset the room's lighting; an area's kind, the rolls that fit it, and Edit in the Map Builder. Area markers sit under the tokens.
- **The encounter workspace follows the room.** A roll or check prepared for one room and not sent is cleared when the DM goes to another.
- **Won when.** An area event's or a lair note's `victory` line, what counts as winning a fight that need not end with every monster down, is shown to the DM while the fight runs and in step 1 of After the fight. Both shipped campaigns now say what wins each fight.
- **The room's player line reaches the players.** The line a campaign writes for its players about a room is shown at the top of My hero; the player's page no longer asks for the DM's room file.
- **One code for everybody, if you want it** (`DVTT_ONE_CODE=1` in `.env`, off by default). A game's code lets you in as a player or as its DM, so there is no DM key to keep, and one DM is in the game at a time: a second one is told who the DM is. When the DM leaves, or their screen is gone, the next person can join as DM. For a table that trusts each other: [docs/dm-dashboard.md](docs/dm-dashboard.md#one-code-for-everybody).
- **A game's codes under More.** Join, More shows the players' join code with a Copy button. In a browser that holds the game's DM key, **Show DM key** shows that too.
- **Games.** The DM's menu has a Games button: straight back to the list of games, while the game stays open.
- **Protected mode: the DM's session is the DM.** A signed-in DM is given no DM key in the browser, and Games opens the dashboard without signing in again.
- **Start asks first,** and says which campaign it starts and which open game it saves and closes. The list of games says which one is open now, which are saved and which are new.
- **Send a group.** In a campaign without the Devil's Die (Winter Wonderland), the Campaign tracker sends each group of heroes, with their companions, to its own map in one step (`teamRoom`), so a party can split onto different roads and join again. Before, a group went one hero at a time.
- **The banner's colours are the app's own.** Charcoal, crimson, gold and silver-grey everywhere a campaign sets no colours of its own (it was the Halloween campaign's purple and orange, which Halloween keeps as its theme). Every colour, text size and target size of the DM's and the players' screens is one shared design token; no text off the map is smaller than 12px; button outlines are silver-grey in every campaign, readable on Winter Wonderland's buttons too. On a landscape tablet (901 to 1279 pixels wide) both side panels are narrower, so the map keeps the biggest share. The dice row says Quantity and Modifier, and the tabs, dice and roll buttons have tooltips (docs/ui-design-system.md).
- **Elevation for a new DM.** Tooltips on the height, stairs and underside fields, a hint for light heights, Fly and Land explained, a worked step in [your first room](docs/map-builder-first-room.md) and a five-minute guide.

### Campaign Creator

- **Won when** on the Events tab, and the Goals tab's **Opens by itself when** and **Is done by itself when**.
- **Races, subclasses and backgrounds** on the Rules tab, beside items, spells, feats and abilities.
- **A hand-made campaign round-trips unchanged.** Opened in the Creator and saved to the library, a campaign keeps every file as it was and changes only what the DM changed; the Winter Wonderland pack is checked this way file by file.
- **The wizard's Rules choice** is what the new campaign is made with.

### API

- **API v1.** Every `/api` route also answers under `/api/v1/`, every answer carries `API-Version: 1`, and a deprecated way of asking is answered with `Deprecation: true` and a `Warning`. See [versioning](docs/versioning.md#the-http-api-v1-and-its-deprecation-policy).
- **One error shape.** Every refusal of every `/api` route is JSON `{"error":{"code","message"}}`; an `/api` address no route answers is 404 `NOT_FOUND`, a wrong method 405 with `Allow`. The campaign ledger's DM steps refuse a player with 403 like every other DM action.
- **A campaign import check** (`?step=check`) checks a package without importing it.
- **The OpenAPI description, the route list and the authorization table are kept in step by tests,** and every action is swept by role. `pinAdd` is described as the server checks it (`note` and `shown` required).

### Campaigns

- **Halloween Haunted Mansion:** heights on the rooms with stairs, daises, a loft and a pit, and low walls; what wins each lair and the finale; twist saves with the lair monster's DC; Umbraeth north of the altar; every room re-audited; a split party played through two doors at once.
- **Winter Wonderland:** heights for the Sanctum's balcony, platforms, stairs, underground passages and the palace; what wins each fight; every map audited; the 22 validated creature profiles' statistics frozen after an attrition and tactics review, with Astravex's legendary actions counted; runtime copies of the creature cards; the Stranded Courier's token and a neutral Corrupted Elf token; the pack re-saved through the Campaign Creator.

### Testing

- **Regression, performance, security, browser and connectivity** ([Phase 12 results](docs/phase-12-test-results.md)): every `/api` route swept signed out, as a player and as the DM; every route needs a row in the authorization table; rooms with heights, many moving tokens and a long session in the performance suite; no outside requests, a session with no network and reconnects in the connectivity tests; a browser smoke check at desktop, tablet and phone sizes; the Halloween play-through five times side by side every night.
- **Full system integration** ([evidence](docs/integration-acceptance-2026-12-18.md)): an end-to-end scenario on both campaigns, from the library and the Creator through a fight with heights, the party ledger, backups and export, checking that no player is ever sent the DM's data; live play with a DM and four players; a 0.7.0 save fixture and its upgrade test.
- Test kits wait by the clock and give a server a minute to start.

### Fixed

- **A chat line or roll sent through the API to the DM alone stays with the DM.** API v1 documented the fields `dmOnly`, `to` and `group` for `chat` and `roll`, but the server read only `channel` (what the page sends), so such a line went to everybody. Both are read now; a private line whose people cannot be found goes to the DM, never to everybody. `channel` is documented (OpenAPI 1.2.0).
- **A hero made through the API starts at full hit points.** A guided-builder hero sent without hit points started at the plain sheet's 10 (10 of 12 for a first-level fighter), and a sheet sent again without them was set back to 10. A new built hero now starts at its maximum and a sheet already in the game keeps its hit points.
- **Every campaign the library exports can be imported again.** The Halloween campaign's export held two view files the import refuses, and no `campaign.json`, so its ZIP could not be imported. The export now leaves out files a campaign does not have (and logs them) and gives a pack without `campaign.json` one with every feature on, as a copy of it gets.
- **The browser tab's name.** The start page is called Diabolic VTT. The tab has the campaign's name only once you are in its game.
- **The top of the dashboard can always be reached.** When Join or Create was taller than the screen, its top was cut off and could not be scrolled to. The banner is also smaller while the dashboard is open.
- **A page that is left disconnects at once.** A browser could keep it, and its place in the game, for minutes.
- **The open game can be deleted.** Join, More had no Delete for the game that is open, so a server with a single saved game had no way to remove it. Delete is there now: it says the game is open, closes it and deletes it. It is refused while a player is still connected.
- **Save to library: a monster put down in a Create session still starts hidden** in a new game.
- **A lair group opens with its companions already inside;** a member's companion was refused as unrelated.
- **A refused new sheet leaves the screen** at once instead of staying until the next update.

### Known limitations

- The local DM and player assistants (roadmap Phases 8 and 9) are not built; the Local AI panel checks a model service and runs a test prompt only.
- One game runs at a time in a deployment.
- The Winter Wonderland export is about 196 MB, close to the import's 200 MB limit.

## [0.7.0] - 2026-12-17

Make a campaign in the app, run every fight step by step, and keep the party's loot and goals on one screen. Everything runs in one container on one address. This section holds every change merged since 0.6.0, checked against the release checklist ([docs/release-readiness-v0.7.0.md](docs/release-readiness-v0.7.0.md)); the release commit set the version in `app/package.json` and `docker-compose.yml` to `0.7.0`. Upgrading from 0.6.0: [docs/upgrade-guide.md](docs/upgrade-guide.md#060-to-070).

### Added

- **One container, one address, one data volume.** `docker compose up -d --build` (no profile) starts a single service, `diabolic-vtt`, on port 30000 with the data volume `diabolic-vtt-data`. The Start list shows every campaign in the library: Halloween Haunted Mansion and Winter Wonderland (shipped, mounted read only), the Starter Campaign, and every campaign made in the Campaign Creator. Each game keeps its own saves and its own copy of its campaign, and a game of one campaign cannot read another's content. New setting `CONTENT_PACKS_DIR`: every folder under it is a campaign of the library. `CONTENT_DIR` (a single campaign, as a bare `node app/server.js` uses it) works as before.
- **Campaign Creator.** Create is a four-step wizard (title and description, rules and look, features, review). In a Create session the DM's Creator panel makes monsters and NPCs (with the creature profile their attack buttons roll from), token and handout pictures, text handouts, area events and maps (uploaded and set up in the Map Builder), and checks the campaign. A campaign is saved to the library, exported as a ZIP and imported from one (`/api/creator/...`, `/api/library/validate`, `/api/library/export`, `/api/library/import`). Uploads are limited in size and type, ZIPs are checked against hostile content, and every Creator route is for the DM only, in trusted and in protected mode.
- **Campaign Creator: goals and rules.** A Goals tab writes the campaign's goals by chapter (needed or side goal, when it opens, what the players are told, reward); in play they are in the DM's Events panel, marked resolved there and sent to the players when the DM says so. A Rules tab writes house rules (text, the DM's until shown) and the campaign's own items, magic items, weapons, armor, spells, feats and abilities for the hero builder, each hidden from players until the DM opens it. All of it is in the ordinary campaign files, checked on the server, and part of Check, Save to library, export and import (`/api/creator/goal`, `/api/creator/rule`, `/api/creator/rule/remove`).
- **Party loot and coins.** The Scene panel's Party box keeps a shared list of things (how many, a note) and coins (cp, sp, ep, gp, pp). What the DM adds is hidden until shown or given. The DM gives things to a hero, players take them onto their own hero's sheet and put them back, and the DM splits the coins evenly with the remainder kept. The server makes each move whole: two people who tap at once cannot double or lose anything. A thing named exactly like a rules item works as that item on a hero made with the guided builder.
- **Experience points, for tables that count them.** The DM gives points to chosen heroes or splits them evenly and sees the 2014 thresholds; a hero with enough is marked "can level up" and is never levelled by the program. Nothing is shown at a table that does not use them.
- **Goals on one list.** The DM sees the campaign's open and done goals with a link to each event; players see, under My hero, only those the DM has shown or sent.
- **Session notes for the DM.** Dated private notes, saved with the game, that no player's screen is ever sent.
- **Rename, duplicate and delete saved games and campaigns.** On the DM dashboard every saved game (Join) and every campaign of your own (Create) has a **More** button. A duplicated game is a separate game with the same heroes and progress and its own join code and DM key. A campaign you made or imported can be renamed, duplicated and deleted; one that came with the server can be duplicated and the copy edited. Deleting asks first in the page, names what goes and says it cannot be undone. The open game, the server's first game and a campaign that saved games still use are not deleted; the message says how many games use it. New routes: `GET /api/games/{id}`, and `rename`, `duplicate` and `delete` under `/api/games/{id}/` and `/api/library/campaigns/` ([docs/dm-dashboard.md](docs/dm-dashboard.md#managing-the-library)).
- **Saves of 0.6.0 are part of the upgrade check:** a game saved by 0.5.0 or 0.6.0 is listed, opened, renamed and duplicated with nothing lost.
- **Starter Campaign.** `VTT Engine/Starter Campaign/`: a small, generic, valid campaign (one map, a monster with a profile, an NPC, a handout, area events and a rules entry) that shows the format.
- **Campaign feature switches are enforced on the server.** A feature a campaign switches off (essence, candy, the clock, the final progression, the Devil's Die, groups in different rooms, doors players open) is refused with 409 `FEATURE_OFF` whatever the client sends. The campaign tracker can no longer set Essences or clues when the Essences are off, and the Trust slider is shown and accepted only with the final progression. The wizard no longer offers three switches that did nothing (dynamic lighting, fog of war for each hero, monsters that scale); `campaign.json` still accepts them. Halloween Haunted Mansion, which switches nothing off, and Winter Wonderland play as before, except that Winter Wonderland no longer shows the Trust slider it does not use.
- **Turn helper.** In a fight the player's screen says in plain words what their hero can still do: movement (feet left), action, bonus action and reaction, on the turn banner and as a step-by-step "Your turn" box under My hero. Attack rolls, spells, Dash and movement are marked by the game, the rest with a tap, and every mark can be taken back. The DM sees and corrects each hero's marks in the Combat tab. It is a guide and stops no roll and no move.
- **Spell slots and spell buttons under My hero.** A hero made with the three quick questions gets its spell slots and good first spells for its class and level, with Cast, Attack, damage and healing buttons, and can swap spells on the sheet; a hero from the guided builder has the same buttons. Casting spends the slot. Quick heroes made earlier stay as they are until "Add spell slots and spell buttons" is tapped on their sheet.
- **A roll the DM asks for stays on the banner above the map**, with its Roll button, until it is rolled; the pop-up names the roll.

### Changed

- **The DM dashboard asks for the DM passphrase or a DM key in the page**, in a small window of its own, not in a browser pop-up.
- **The `halloween` and `winter` Compose profiles and the ports 30001 and 30002 are removed.** There is one way to run Diabolic VTT. The only profile left is the optional `local-ai`. The README quick start, the getting-started guide, the upgrade guide and the other current guides say so.
- **The old per-campaign containers had their own separate saved games** (`diabolic-halloween-data` and `diabolic-winter-data`). The all-in-one does not import them: it starts on its own volume with no saved games until one is started.

- **Run this encounter works in every campaign.** The DM's checklist before a fight, the start-combat buttons and the steps after a fight showed only for creatures linked to a lair group. On any other map with monsters, or with a fight in the campaign's area events, they are now put together from what is there: the monsters on the map with the hidden ones marked, the event and what starts it, who is met at the party's size, then the hurt heroes, the reward, what to write down and the area's next events, so an ending is one click from its fight. No word of a clock, Essence or lair die appears where the campaign switches it off, and a campaign without lairs is told how to move its heroes instead of being offered an empty lair list. A campaign played by lairs is unchanged.

### Fixed

- **A dragged token stays with the pointer.** The screens redrew the tokens while one was being dragged, so a long drag was dropped part-way. A redraw now waits until the token is put down.
- **Starting a campaign over puts the campaign's own creatures back.** A reset took every creature off the maps, also those the campaign places itself (Winter Wonderland, campaigns made in the Creator), so its fights were empty afterwards. A campaign without a clock is no longer told that the clock reads 7:00 PM.
- **A `?join=dm` link to a started game uses the DM key this browser holds.** It could connect before the page knew which game was running, and was refused.
- **DM dashboard: a wrong passphrase is asked for again, in words.** The window closed and left an empty dashboard. After too many wrong ones the dashboard says how long to wait.
- **A hero at 0 hit points has "Roll a death save" on the turn banner**, and the DM's turn helper no longer offers that hero actions.
- **The fight guide waits for a lair's monsters.** A fight could be started with only heroes on the map, and the checklist then counted it as fought. The guide also says how to take a monster off the map, and "Damage and healing" opens the tool itself with the most hurt hero chosen.
- **A new player on a phone sees where to make a hero:** the menu opens once by itself. A refused party move is also said on the map.
- **Campaign Creator: the creature form numbers its attacks from 1.** The rows read Attack 2, 3 and 4; they read Attack 1, 2 and 3, and an error message names the row it means. A row left blank no longer moves the ones after it, editing keeps the notes and any further attacks, and a refused form keeps what was typed.
- **Campaign Creator: it says when a save is done.** The panel went on saying "Saving to the library..."; it now shows the result. Opened before the screen was connected, it waits instead of refusing, with a Try again button.
- **DM dashboard: Create and Start bring the new game's key and Open the game into view.** They were below the library list, out of sight, so nothing seemed to happen.
- **Phone width: the dashboard's campaign list and the Creator's token picture button fit the screen.** At 360 px the Export button was cut off and both scrolled sideways.
- **A failed Creator or library request no longer tells the browser a file path of the server.** The reason is in the server's log.
- **"Ask a hero to roll" uses the hero's own number.** The modifier was worked out again from the ability score and proficiency, so magic items, auras and half proficiency were left out. The same held for a hazard's saving throw and an area event's check. A request the server refuses is told in a pop-up instead of a dialog that stopped the player's page.
- **Phone width: the Events panel's Area list, the token card and the map pins fit a fingertip.** At 360 to 390 px the Events Area list ran past the Scene panel and was cut off, a hero's room list ran a few pixels past the Characters tab, the token card's fold-outs (Conditions, Effects, a creature's powers) were about 17 px tall, its amount box showed "amo", and a map pin could be 10 to 18 px wide; each is now sized for touch, and a pin has a larger press area than it shows.

- **Area events: the notes an event names are links.** An event's `notes` and `creatures` (a creature and its note) are kept and drawn under **Notes** in the DM's Events panel as links that open in the Reference, so an event that says its read-aloud is in a linked note now has the link. Every one of the Winter Wonderland pack's 128 events and 189 check rows was walked through the engine and a running game at party levels 1, 5, 11 and 17 (`area-events-every-event.test.js`).

## [0.6.0] - 2026-12-16

The Winter Wonderland preview: the second shipped campaign plays in the tabletop from a new game to its endings, beside Halloween Haunted Mansion. This section holds every change merged since 0.5.0, checked against the release checklist ([docs/release-readiness-v0.6.0.md](docs/release-readiness-v0.6.0.md)); the release commit set the version in `app/package.json` and `docker-compose.yml` to `0.6.0`. Upgrading from 0.5.0: [docs/upgrade-guide.md](docs/upgrade-guide.md#050-to-060).

### Added

- **Winter Wonderland: A Not So Silent Night is a playable preview, with a profile of its own.** `docker compose --profile winter up -d --build` starts the second shipped campaign in its own container (`diabolic-winter`) on port 30002 with its own data volume (`diabolic-winter-data`), from the same image as the Halloween game, which is unchanged. A game started from the DM dashboard begins on the campaign's opening map with its tokens and notes in place, vision on for its 29 battle maps, 128 area events in the DM's Events panel and 23 creature profiles behind the attack buttons; the entries below are the application features it is built on. See [getting started](docs/getting-started.md) and the [upgrade guide](docs/upgrade-guide.md#050-to-060).
- **Publication tools know Winter Wonderland.** `tools/export_public.py --profile winter-wonderland` publishes the campaign from a private vault with the bundled profile `tools/publication-profiles/winter-wonderland.json` (a profile is now also found by its name), and `tools/package_campaign.py` builds its stand-alone DM and player packages as it does for Halloween. The tests export a vault laid out like the campaign's against a frozen export, and require the pack in the repository to come back whole and unchanged. See [docs/campaign-publication.md](docs/campaign-publication.md#winter-wonderland).
- **Guide: players read the campaign's player notes on their own screen.** Under My hero a player gets a Guide: the notes the campaign keeps for its players (its `Player Guide` folder, the main guide first, and any `extraNotes` open to players), each opened in a reader there. A heading link, `[[#Heading]]`, opens that section and scrolls to it; a link to another of those notes, `[[Note]]` or `[[Note#Heading]]`, opens it at that heading; a link to any other note stays plain words with no address in the page, and a picture is drawn only where it is under `Player Guide` or one the DM has shown. The reader is the DM's Reference reader, which is unchanged; the server sends players nothing new. A campaign with no player notes has no Guide. See [the tabletop reference](docs/tabletop-reference.md#player-interface).
- **Area events: an Events panel for the DM.** A campaign pack's `content/area-events.json` (areas, and in each its events with trigger, read-aloud, play text, tables, checks, encounters, reward, what to record, limits and what is run by hand) now gives the DM an Events section in the Scene panel: choose an area, then an event by its title, with a tick box that leaves out the resolved ones. The DM marks an event available, resolved or deferred (saved with the game, cleared by a campaign reset; a resolved once-only event is marked as done for good), sends its read-aloud to the players' chat, and asks a chosen hero for one of its checks through the ordinary roll request, which the player sees named by the event's title only. The file is checked when the game is loaded (sizes capped, a bad entry left out with one line in the log). Players are sent nothing of the file, the statuses or the panel; the three new actions (`areaEvent`, `areaEventReadAloud`, `areaEventCheck`) are the DM's. A pack without the file is unchanged. See [docs/campaign-authoring.md](docs/campaign-authoring.md#area-events).
- **Vision on from the start, when the campaign asks.** `"visionAtStart": true` in `campaign.json` starts a new game with vision switched on for every map whose shipped room setup has a vision setup, and off for maps without one (overviews, navigation maps). A game that is already saved is not changed, the DM still switches each map, and a campaign without the line (or without a `campaign.json`, as the Halloween pack) starts with vision off everywhere, as before. See [docs/campaign-authoring.md](docs/campaign-authoring.md#vision-at-start).
- **Creature profiles from the campaign pack.** A pack can bring the statistics of its own creatures in `content/monster-profiles/<name>.json`: a table of stat lines by level band (hit points, armor class, attack bonus, save DC, saves, attacks per action, dice), its attacks, its powers with the level each unlocks at, and what each form of a creature with forms changes. Such a creature's attack button rolls with these numbers (no more "Monster profile unavailable"), with a choice of attack when it has more than one; the monster page shows its statistics, and a profile with no note in `Monsters/` joins the DM's monster list. The level is chosen when the fight starts in the creature's room (the campaign's locked level, else the highest hero in the room) and kept on the token through a level-up; the DM can choose again on the token card. A token seeded with other hit points or armor class takes the profile's when its fight starts, and the DM's log says what it had. See [campaign authoring](docs/campaign-authoring.md#creature-profiles).
- **Pools, powers and temporary hit points on a monster token.** The DM's token card of a creature with a profile shows the level its statistics are kept at, its pools (charges, spell points), its powers with a Use button (uses per encounter and costs are checked; damage dice are rolled into the DM's log) and its form's spells with their cost. All of it stays on the token through a change of form. Any monster token can hold temporary hit points, which take damage first. Three DM actions do it over the API: `monsterLevel`, `monsterPower` and `monsterTrack`; `monsterCombatRoll` takes an optional `attack`.

- **The Library: choosing the book the players' roll found.** A campaign.json `library` lists a campaign's books (title, cover picture, discovery number or a source such as a gift, rarity, and the paths of the manuscript, DM reference, reward and rule notes). The DM's Scene panel gets a Library of covers: type the players' roll to highlight the book with that discovery number, or choose any cover, and the book opens there for the DM alone with its lore, DM reference, reward and rule notes, and the rolls those notes name as written (Use fills the Dice & Checks label). Its buttons show the book to the players (cover and title), show it as located, share its manuscript text, or hide it again; the players keep a Found books shelf under My hero, saved with the game and cleared by a campaign reset. A player can fetch a cover only once its book is shown and its manuscript only once shared, never the DM's notes. A pack without the key has no Library. See [docs/campaign-authoring.md](docs/campaign-authoring.md#runtime-paths-and-authoring-folders).
- **Creatures with forms and a region trigger.** `campaign.json` `creatureForms` names a creature's forms (tag, name, token picture, powers note or section, an optional entry roll), and the DM draws named, tagged regions of whole squares on a map in the Map Builder (part of the room setup, never shown to players). A token of such a creature that moves or is put down into a region of another of its forms changes form on the same token: picture, name and form change; hit points, conditions, effects, concentration and initiative place stay. The DM gets a private line (and any entry roll), players who can see the token one short line; the DM can set a form by hand and turn the automatic change off on the token card, which also shows the form's powers. A pack without `creatureForms` is unchanged. See [docs/campaign-authoring.md](docs/campaign-authoring.md#creatures-with-forms).
- **Extra notes and navigation maps from campaign.json.** `extraNotes` lists notes kept in other folders of the campaign for the DM's reference menu, by group; they open from a link like every listed note, and stay the DM's unless the list and the note's own front matter (`visibility: player-open`) both open them to players. `navigationMaps` marks travel and navigation overviews, which are drawn with no grid and named as such in the map list. See [docs/campaign-authoring.md](docs/campaign-authoring.md#runtime-paths-and-authoring-folders).
- **A campaign's opening notes and DM-only pictures.** `content/game-start.json` can pin notes on the campaign's maps for a new game (`pins`): a shown note reaches the players whose heroes are in that room, a hidden one waits until the DM shows it. `content/dm-only-pictures.json` lists pictures and folders served to the DM alone, on the picture request itself, until a token the players are shown wears one.
- **Campaign switches reach the remaining Halloween wording.** With the clock, the Devil's Die, the Essences or the candy switched off in `campaign.json`, a player's Campaign block, the expedition round and the wait for the Devil's Die, the DM's Clues list, first steps, reset hint and the candy modifiers wording are hidden or reworded.
- **Shared interface, second pass (Phase 2).** Enter joins from the join screen and a reload keeps the join code; a browser shared by two players starts each on their own hero; a player's own token is drawn on top and named in bold; a refused move, door or light is said on the map; the map pans and zooms by keyboard (arrows, + and -, 0); bigger candy buttons and fold-outs on the hero panel. See [docs/ui-acceptance-plan.md](docs/ui-acceptance-plan.md).
- **Heading links in the note reader.** A link to a heading of the same note, `[[#Heading]]` or `[[#Heading|Label]]` as wiki-link notes write it, is a control under Scene > Reference: it opens the section with that heading and scrolls to it. Headings match by their text, ignoring case; a link to a heading the note does not have stays plain text. The DM walkthrough's door directory now jumps to each chapter.
- **Stand-alone campaign packages.** `tools/package_campaign.py` builds a DM package (the whole pack with the licence notices) and a spoiler-free player package (the player notes and their pictures) of a campaign pack, as a folder and a ZIP, and checks each before it is kept. See [docs/campaign-publication.md](docs/campaign-publication.md#stand-alone-packages).
- **Every note of a campaign pack opens from a link, and embedded pictures are drawn.** In a campaign with a `campaign.json`, the DM's catalog now also carries every other note in the campaign's folders (Storyline, Locations, Mechanics and the rest), left out of the reference menu, so a `[[link]]` to one opens in the note reader instead of staying plain words; and it carries the campaign's pictures by file name (`pictures`), so a note's `![[Picture.png]]` is drawn for the DM, with the width the embed gives (`![[Picture.png|300]]`), and an embedded note is shown as a link. `content/`, `Planning/`, `Templates/` and `Characters/Heroes/` are not read. Players are sent neither list. See [campaign authoring](docs/campaign-authoring.md#runtime-paths-and-authoring-folders).
- **Creatures with forms: the rulings of the Corrupted Elf rules validation.** A defeated creature (0 hit points) keeps the form it fell in when its token is moved across a region boundary, and nobody is told. A form's entry roll is rolled again at the start of each of the creature's turns in initiative while it wears the form (`"eachTurn": false` in `entryRoll` keeps it to the entry); the last result is kept on the token and shown on the DM's token card. Players who can see the creature read the result's label, never the die. The players' line about a change of form now reaches only the players whose hero is in that room. A campaign without `creatureForms` plays as before.

### Fixed

- **Monster list: a Large creature is put down two squares wide.** A campaign creature whose profile `type` starts with Large, Huge or Gargantuan now comes down from the DM's monster list (Place) two, three or four squares wide; before, every such creature was put down one square wide and the DM had to resize it by hand.
- **A creature with forms placed by the campaign starts in its form.** A token that `content/game-start.json` puts down with the picture of one of a creature's forms (`campaign.json` `creatureForms`) now carries that form from the start of the game, as one put down from the token menu does, so the DM's token card shows it and automatic change by region is on.
- **A monster's page shows its token whatever the picture format.** The monster page and its Place button looked only for `<name> token.png`, so a campaign whose tokens are `.webp` (Winter Wonderland) had neither.

### Security

- **What a monster token keeps of its profile is the DM's.** The level of its statistics, its pools, used powers and temporary hit points (`stat`, `temp`) are left out of a player's state, the log lines about them are secret, and the profile files are served to the DM alone.
- **Maps of a campaign without a door table stay hidden until visited.** A pack with a `campaign.json` and no Devil's Die table (Winter Wonderland) named every one of its maps in a player's catalog and served every map picture to anyone who knew the address. Such a map is now a player's only once the table or a hero has been there, like a numbered lair; a pack with neither a `campaign.json` nor a door table is unchanged.
- **A player cannot reveal a picture by wearing it.** A token put down from a player's screen, or a sheet picture set from one, with a campaign picture the players may not load yet (a creature not shown, a map not revealed, a picture the campaign keeps for the DM) made the server serve that picture to every player. It now gets a lettered token, or keeps the picture it had.
- **A monster token's Armor Class is the DM's.** A token placed by `content/game-start.json` with an Armor Class carried it into the players' state; it is left out, like its hit points.

### Known limitations

- **Winter Wonderland is a preview.** Its creature statistics are not frozen (campaign-wide attrition and tactical validation are still open in the roadmap), and some creature art is still to come. The pack's own `README.md` still describes it as in development.
- **Not verified on this release's checklist machine:** the container build and rollback, and the Node 22 and 26 and Python 3.12 to 3.15 jobs; they run in GitHub CI and in the release check on the tag ([docs/release-readiness-v0.6.0.md](docs/release-readiness-v0.6.0.md)).
- The limitations listed under 0.5.0 still hold.

## [0.5.0] - 2026-12-12

The next preview, and the first release checked against the full release checklist ([docs/release-readiness-v0.5.0.md](docs/release-readiness-v0.5.0.md)). This section holds every change merged since 0.4.0; the release commit set the version in `app/package.json` and `docker-compose.yml` to `0.5.0`.

### Added

- **Rules engine (D&D 5E 2014).** Reusable engine modules for races, classes, subclasses, multiclassing, ability scores, backgrounds, character schema and derived sheets, a content catalog with stable ids and equipment, and a rules catalog. Conditions are enforced in play, active effects change rolls and statistics, and concentration and triggered events run with turn-timed expiry.
- **Free rules at the table.** The SRD 5.1 catalogs with a lookup box that works offline; campaign monsters take precedence over the free-rules ones.
- **Character building.** A DM character builder, multiclass heroes, option lists for class choices and spellcasting, hero preview, and a hero bound to each connection.
- **Map Builder.** Grid alignment by clicking, vision and sight shapes, darkness and fog of war, exploration memory, lights and light presets, carried light, walls that stop movement, one-way walls, doors (several kinds, players can open them), windows, openings cut in walls, room shapes, terrain areas and movement cost, obscured areas, reveal areas, map pins, map drawings, grid styles and a ruler. The editor has multi-select, duplicate, bulk edit, find, selection tools, undo that keeps the selection and local drafts of unsaved drawings.
- **Room setups.** A setup status and lint report for every room, readiness by campaign, revision-checked saves, and a bundle that exports every room setup of a game and imports it into another.
- **Combat and movement.** Movement allowance in combat, Dash, terrain cost, monster combat with the attacker list starting on the acting monster, initiative improvements and a combat tab.
- **DM screen.** Lair group tabs, structured room checks and scenes for every lair, clocks, campaign reset, hazard and saving-throw requests, lair exit seals, stored groups and player initiative.
- **Player screen.** The My hero panel, a built-in token maker that works offline, lettered tokens for heroes without a picture, a knocked-out panel, advantage and long rests, and optional rulebook PDFs under Party > Rulebooks.
- **HTTP API.** `GET /api/health` and `GET /api/version`, a Docker `HEALTHCHECK`, every `/api/<path>` route also under `/api/v1/<path>`, `GET /api/v1/game/state`, saved-game backups and restore for the DM, JSON refusals for actions, and an OpenAPI 3.1 description served at `/api/openapi.json` with a page at `/api/docs`. [docs/api.md](docs/api.md) documents every route and is checked by the tests.
- **Protected mode.** Off by default: with `AUTH_MODE=protected` the DM signs in with a passphrase and each player with a join code the DM makes in the Sign-ins panel; every route and the event stream are checked on the server, and a player acts only on their own heroes. See [docs/security-model.md](docs/security-model.md). In the default mode, wrong DM passphrases from one address are limited.
- **Limited-use effects.** A bonus die (Bardic Inspiration, d4 to d12) for one attack roll, check or save, on the roll or just after it, and spell or ability uses; each use is spent once, refused when none is left, and regained on a rest or at the end of a fight.
- **Critical hits.** A hero's damage roll right after a natural 20 rolls its damage dice twice; the player can also mark a damage roll as a critical hit.
- **Shared interface.** One look for the DM and players, keyboard and focus rules for every window, larger controls on touch screens, and Find above the tabs (the `/` key): the DM also finds guides, players also their own journal.
- **Start screen and campaign colours.** The join screen shows the Diabolic VTT banner; a campaign may set its own colours (`content/theme.json`), which the tabletop takes once someone joins.
- **Halloween campaign ledger.** Essences (bottled, carried, absorbed or smashed), Trick-or-Treat candy rolls, a hero's death and revival, the Fifth Toll and the four endings (victory, midnight, defeat and dawn), in the DM's Campaign tracker; players see their own heroes' candy, bottles and powers.
- **Continuous integration.** CI runs the Node suite on Node 22, 24 and 26, the publication tool tests and a container smoke test; automated pull requests propose container image and workflow action updates weekly.
- **Performance and security suites.** `app/tests/performance` and `app/tests/security`, with targets and baselines in [docs/system-acceptance-plan.md](docs/system-acceptance-plan.md).
- **Optional local model helper for the DM.** DM-only routes to a local model server (pinned image) with a setup walkthrough. Off unless configured.
- **Campaign framework.** Campaign manifest validation, campaign profiles, and publication tools that export a public copy of a campaign vault.
- **Licences.** MIT for the software, CC BY-NC 4.0 for campaign content, and the SRD 5.1 attribution.
- `app/package.json` is the one source of the application version (`0.5.0-dev`). `GET /api/version` reads it, and the image tag, the image labels and the Compose label are checked against it.
- `GET /api/version` also reports `build`, the commit the image was built from, when the build was given one.
- The image carries the standard OCI labels for its version and source commit, and refuses to build when it is given a release version that is not the one in `app/package.json`.
- Versioning, dependency and upgrade documents: [docs/versioning.md](docs/versioning.md), [docs/dependency-policy.md](docs/dependency-policy.md) and [docs/upgrade-guide.md](docs/upgrade-guide.md). Release steps in [CONTRIBUTING.md](CONTRIBUTING.md).
- `tools/release-version.py` prints the version and checks that every place that names it agrees.
- The OpenAPI description states what its `info.version` means: the description's own revision, `1.0.0`, whose major is the API generation (`/api/v1/`).
- **Halloween at the table** (campaign mechanics the tabletop now runs; the rules themselves are the campaign's). Candy and Essence cards: each Trick-or-Treat roll and each Essence awarded shows its card on every screen, once per screen; players see thumbnails of their heroes' Treats, the party's Tricks and the Essences discovered so far, and a player's screen is sent an Essence's picture only once that type is awarded (`GET /content/...`, see [docs/api.md](docs/api.md)). The dawn countdown: after the Fifth Toll, 12 final rounds of 30 mansion minutes from midnight, counted from the summoning room's initiative or stepped by the DM (`dawnStep`), with the signals posted once and a new `dawn` ending when the twelfth round ends with the villain standing. Lair counterplay: a DM-only checklist in the Story tab from the campaign's `content/counterplay.json` (`counterplay`, `counterplayReset`), kept per lair visit; it applies no rule.
- **Halloween candy is held until used.** A Trick-or-Treat roll puts the candy in the hero's inventory (the card shows as before). New actions `candyUse` (crush a Trick: it joins the shared Tricks for later encounters only, never the fight running now; eat a Treat: the effect goes to the eater), `candyGive` (to a hero within 5 ft) and `candyFeed` (Candy of Restoration to a hero at 0 hit points, back to full hit points). Players act only for their own hero; the DM for anyone. Each use and hand-over is told in the log. A death clears only the Treats that hero has eaten; held candy stays with the hero for the DM to hand on. Each fight begun on an initiative tracker gets an encounter number (the DM's only). A saved game whose candy was applied at once loads with that candy already used.
- **DM dashboard.** **Join as DM** opens Start, Join and Create: start a new game of any campaign in the library (the deployment's pack, prebuilt packs and custom campaigns), each with its own id, join code, DM key, autosave and pinned copy of the campaign; resume a saved game; and create a custom campaign in the tabletop's builders and add it to the library with **Save to library**. The server runs one game at a time. The game from before the dashboard keeps running unchanged as the root game `main`, with nothing moved. In protected mode the DM's session is the DM of every game. See [docs/dm-dashboard.md](docs/dm-dashboard.md).

### Changed

- DM authority comes from the sender's connection, with an optional DM passphrase; players delete only their own sheets.
- Sheets save only what changed, so an open sheet cannot undo someone else's change.
- Uploaded maps are stored and managed more strictly (names, dimensions and upload transactions are checked).
- The game is saved at most about a second after a change, even during steady play (before, nothing was written until play paused).
- **Node 26 LTS.** The image runs on `node:26.15.0-alpine3.25`, pinned by its digest (before: `node:22-alpine`). CI now requires the Node suite on Node 22, 24 and 26, and the container job uses Node 26. Dependabot still proposes patch, minor and digest updates of the base image but no longer a new Node major, which is a reviewed upgrade. See [docs/upgrade-guide.md](docs/upgrade-guide.md).
- A server started from source without `APP_VERSION` reports the version in `app/package.json` (for example `0.5.0-dev`) instead of `dev`.
- `info.version` in `app/openapi.json` is `1.0.0` instead of `1`. API v1 routes and the `"api":"1"` field are unchanged.
- A server started with an `APP_VERSION` that contradicts `app/package.json` still starts, warns on the console and reports the `app/package.json` version.
- **CI assurance gates.** CI also requires the security and performance suites, a campaign integrity job for the Halloween campaign and an assurance gate (no skipped test; every `todo` test names an open finding), runs nightly, and runs a 15 000-action endurance job on the schedule only. The container smoke test checks that the image reports the commit it was built from (`tools/ci/smoke-health.js --expect-build`). A release is blocked while a critical or high finding of [docs/system-acceptance-plan.md](docs/system-acceptance-plan.md) is open (`tools/ci/assurance-gate.js --release`). See [CONTRIBUTING.md](CONTRIBUTING.md).

### Fixed

- **The clock keeps time through the dawn countdown.** After the Fifth Toll every clock (the player's Campaign block, the clock by the room name and the DM's tracker) moves on 30 minutes for each final round, to 6:00 AM at dawn, instead of stopping at 12:00 AM.
- **A long game title no longer covers the DM's name and join code.** The menu header wraps when both do not fit.
- **Tests pass on Windows checkouts.** `.gitattributes` keeps every text file in LF, so the tests that cut sources at line breaks no longer fail where Git would write CRLF.
- Many fixes from table play: the server keeps running and the saved game stays safe after a bad request, sheet saves and level-up, hero switching and turn cues, initiative layout, arrival squares in every lair, repeat-visit counts, grid clearing, note display and the expedition box refresh.
- **`dawnStep` refuses in words.** A `dawnStep` sent before the Fifth Toll is refused with "The dawn countdown starts with the Fifth Toll.", and one without `by`, or with any `by` other than 1 or -1, with "Step the countdown by one round." Before, a missing `by` was answered with a JavaScript error before the toll and, after it, posted a countdown line that changed nothing. A refused step changes nothing and posts nothing (finding S5).
- **Games saved by earlier versions keep their Halloween lairs.** The lairs were renamed to their Devil's Die door numbers (`01 Vampire Lair` is `02 Vampire Lair`). A game saved before is brought up to date when it is loaded or restored: every saved name and address of a renamed lair (the party's room, tokens, hero rooms, trackers, visits, counterplay, the Journal, the Devil's Die doors and groups sent, pins, sketches, areas, lights, doors, exploration, effect clocks) becomes the new one, and the DM's room setups saved for those lairs move with them. Before, such a game lost those rooms and the players' screens hid the lairs the heroes stood in. A restored backup also reveals its heroes' rooms to the players' screens at once. Saved games of 0.4.0 and later are checked by `app/tests/upgrade-compatibility.test.js`; see [docs/upgrade-guide.md](docs/upgrade-guide.md).

### Security

- **Token pictures are checked.** `POST /api/upload` takes a picture only when its `Content-Type` is exactly `image/png`, `image/jpeg`, `image/webp` or `image/gif` (before: those words anywhere in the header) and its bytes are a whole picture of that same type. A page or SVG sent as a picture, a picture sent as another type, and a damaged or cut-short file are refused with 400 and a reason, and nothing is stored. `GET /uploads/...` sends a file as the image type its extension names, with `X-Content-Type-Options: nosniff`, and answers 404 for a file without a picture extension. Pictures made by the token maker upload as before.
- **Player information isolation**, in both modes. One rule (`contentAccess` in `app/engine/authorization.js`) decides every `GET /content/...` file: a player's screen gets the Player Guide, the cover, candy cards and theme pictures, an Essence card once that type is awarded, a room's map once that room is revealed (a numbered lair's file name carries its Devil's Die door number), and a monster's, villain's or NPC's pictures once a token of it has been shown on a board. Every other campaign file (notes, the Monster List, lair notes, counterplay, room scenes, candy and map setup data, DM Secrets) is the DM's. A refusal is a 404, the same as a missing file. Before, a signed-in player could fetch any picture by its address, and in trusted-table mode anybody could fetch any file.
- A player's catalog and state hold only what the game has revealed: no numbered lair before it is revealed (not its map entry, grid, grid style, initiative tracker or tokens), no monster list (notes, lair links, Essences, profiles), no monster token pictures and no notes but the Player Guide. What was revealed is saved with the game (`state.discovered`) until a campaign reset; the catalog is sent again when something new is revealed.
- **Oversized request bodies are answered 413.** Every route that reads a body checks it against the route's limit with one reader: over it, the answer is 413 (`TOO_LARGE` on the API routes; a sentence on the map, room setup and picture routes, as before), sent before the body is read when its `Content-Length` says so, and nothing more is kept. Before, an action over 100 kB had its connection cut, so the screen saw a network error.
- **Security headers on every answer.** A `Content-Security-Policy` that runs only the app's own script and style files (no inline script or style attribute, nothing from another site; the API docs page's one style block by its hash), `X-Frame-Options: DENY` and `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: same-origin`. The few places the page built `style` attributes now set the style from script or use classes in `style.css`. See [docs/security-model.md](docs/security-model.md#security-headers).
- Trusted-table mode: the DM's campaign files need the DM's content key, told only to the DM's screen in its hello and added by that tab to every campaign file address it builds (`?ck=`). It is never a cookie, so a player's tab in the same browser as the DM's stays a player. It is made again when the server starts, switches games or the game's DM key is replaced. `?role=dm` in an address no longer opens an Essence card. See [docs/security-model.md](docs/security-model.md#player-information).

### Known limitations

- In the default (trusted) mode anyone who can reach the server can join the root game as DM unless the DM passphrase is set (a game started from the DM dashboard asks for its DM key), and the role selector is not authentication; use protected mode, over HTTPS, for a game others could reach. See [docs/networking.md](docs/networking.md) and [docs/security-model.md](docs/security-model.md).
- Saved games carry no schema version yet; a later change adds one with upgrade steps. Saved games from 0.4.0 load as the root game and are brought up to date when loaded (see [docs/upgrade-guide.md](docs/upgrade-guide.md#saved-games-from-earlier-versions)).
- The Map Builder is complete for the Halloween showcase only after every room has been set up and checked; see [docs/roadmap.md](docs/roadmap.md).
- No published images: build the image locally with Docker Compose.
- One game runs at a time in a deployment; two tables playing at the same hour need two deployments.
- Campaign feature switches are applied by the screens, not yet enforced on the server.

## [0.4.0] - 2026-12-06

Preview. Recorded in the commit history, not tagged.

### Added

- Monster profiles for levels 1 to 20, built at the highest hero level, the Devil's Die (d20 door, d4 quantity, d6 twist per group) and d4 encounters.

## [0.3.0] - 2026-12-06

Preview. Recorded in the commit history, not tagged.

### Added

- The DM screen: sidebar tabs, a per-room initiative tracker, monster hit points and conditions, one-click encounters, the DM Story tab and a room jumper. Players no longer receive hidden tokens or DM-only state.

## [0.2.0] - 2026-12-06

Preview. Recorded in the commit history, not tagged.

### Added

- Rooms for split parties, token moves, the DM monster panel, dice quantity and modifier, secret DM rolls and chat channels.

## [0.1.0] - 2026-12-06

Preview. Recorded in the commit history, not tagged.

### Added

- A playable tabletop in Docker for the Halloween profile: maps and tokens from the campaign pack, uploads, hidden tokens, dice and chat, kept in sync with Server-Sent Events. No dependencies.

The tag `v0.1.0` (2026-12-05) predates this versioning policy and marks the first Halloween Haunted Mansion content pack, not an application release. It stays where it is.

[Unreleased]: https://github.com/D14b0l1c/diabolic-vtt/compare/v1.0.0...main
[1.1.0]: https://github.com/D14b0l1c/diabolic-vtt/commits/main
[1.0.0]: https://github.com/D14b0l1c/diabolic-vtt/releases/tag/v1.0.0
[0.7.0]: https://github.com/D14b0l1c/diabolic-vtt/releases/tag/v0.7.0
[0.6.0]: https://github.com/D14b0l1c/diabolic-vtt/releases/tag/v0.6.0
[0.5.0]: https://github.com/D14b0l1c/diabolic-vtt/releases/tag/v0.5.0
[0.4.0]: https://github.com/D14b0l1c/diabolic-vtt/commit/79a2066
[0.3.0]: https://github.com/D14b0l1c/diabolic-vtt/commit/ea7bd01
[0.2.0]: https://github.com/D14b0l1c/diabolic-vtt/commit/88d2353
[0.1.0]: https://github.com/D14b0l1c/diabolic-vtt/commit/e9b1776
