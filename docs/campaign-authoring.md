# Fork Diabolic VTT and build your own campaign

Diabolic VTT is a self-hosted virtual tabletop with independent campaign packs. The repository root is one master vault of plain Markdown notes (with `[[links]]`), and each pack also opens on its own as a vault. Use the [campaign layout standard](../campaigns/01%20Campaign%20Layout%20Standard.md) and both bundled campaigns as working references for creating your own local adventure.

## What is a fork?

A [GitHub fork](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/about-forks) is a copy of a repository under your own account. You can create branches, change files, maintain your own version history and propose contributions to the original repository. Your changes do not modify the original repository unless its maintainer accepts them. You can also synchronize upstream changes, reviewing conflicts as necessary.

Forking does not itself install or run the tabletop. Clone your fork to your computer to work locally and run Docker. Public forks are public; do not commit private player details, credentials, personal rulebook PDFs or unpublished material you lack permission to distribute.

## Get started

1. Open [Diabolic VTT](https://github.com/D14b0l1c/diabolic-vtt) and click **Fork** in GitHub.
2. Clone your fork to your computer using Git. Replace YOUR-USERNAME with your GitHub username:

   ```sh
   git clone https://github.com/YOUR-USERNAME/diabolic-vtt.git
   cd diabolic-vtt
   ```
3. Open the cloned repository in your preferred coding assistant or editor. If using a repository-connected assistant, authorize access to your fork and select the correct repository. Capabilities vary: some can edit a checkout, while others can only review files or suggest changes.
4. Use the prompt below to start planning your campaign.
5. Keep the original campaign intact. Put your new campaign in its own directory under campaigns/.

## Copyable campaign-building prompt

Copy the following into your preferred development assistant and replace the placeholder with your fork URL.

```text
I have forked Diabolic VTT from:
https://github.com/D14b0l1c/diabolic-vtt

My fork: https://github.com/YOUR-USERNAME/diabolic-vtt

Review my fork, its documentation, the existing Halloween Haunted Mansion
campaign and the current VTT capabilities.

Help me design and build a D&D campaign that I can run locally using
Diabolic VTT. Ask me about my preferred theme, setting, rules edition,
party size, starting levels, difficulty and session length before making
major creative or mechanical decisions.

Guide me through developing:
- Campaign theme, setting, storyline and endings.
- Character creation and progression.
- NPCs, villains and monsters.
- Maps, tokens and artwork.
- Encounters, traps, puzzles and custom mechanics.
- Separate player-facing and Dungeon Master guides.

Use campaigns/01 Campaign Layout Standard.md as the authoring structure and
both bundled campaigns as examples for metadata, asset naming and navigation.
Link notes inside the campaign only, so it also opens on its own as a vault.
Create my campaign in a separate directory
under campaigns/ without overwriting the original.

Keep campaign content separate from VTT feature development. Use
dev/campaign-<topic> branches for campaign changes and dev/vtt-<topic>
branches for application features. Read the latest main before branching.
Commit changes to development branches, not directly to main. Report
changed files, commit identifiers, tests performed and known limitations.

Inspect the actual VTT implementation before claiming a mechanic is
supported. Identify any campaign-specific dependencies or missing features.
If additional application functionality is necessary, propose it separately
as reusable, configurable VTT functionality rather than hardcoding my
campaign into the engine.

Guide me through configuring a separate Docker service or profile, content
mount, port and persistent data volume for my campaign, then testing and
running it locally. Preserve the existing campaign and its saved games.

Use only rules text from the D&D 5E SRD 5.1; write anything else in your own
words and never copy text from published books. Do not add rulebook PDFs,
real names, join links, network addresses or credentials to the repository.
Keep the licence files and credit the original project.

Work with me interactively. Do not invent successful tests, expose DM
spoilers to players, commit personal information or redistribute materials
without permission. Ask for approval before major rule changes or merges.
```

## Run the existing example locally

Install Git and Docker with the Compose plugin. From the root of your cloned repository:

```sh
docker compose up -d --build
```

Open http://localhost:30000 on the host. Other players on your trusted local network can use the host's LAN address on port 30000. Stop it without deleting its data:

```sh
docker compose down
```

See the [root README](../README.md) and [networking guide](networking.md) for more details. By default the tabletop is on the honor system; [protected mode](security-model.md) adds sign-in for a game others could reach.

Open the repository root as a vault in a Markdown notes app (the Diabolic VTT master vault) and start at `00 Diabolic VTT Home`, or open one campaign folder such as `campaigns/halloween-haunted-mansion` on its own and start at `00 Campaign Home`. Everything is plain Markdown, so any text editor works too.

## Build and run your own campaign

The easiest way is the [Campaign Creator](campaign-creator.md), in the running Diabolic VTT: **Join as DM**, then **Create or import**. It saves the campaign in the library (the data volume), where it appears under **Start**, and exports it as a ZIP you can load into another Diabolic VTT.

A campaign written by hand, as a folder (a pack) of notes and pictures in the layout described below, can be added to the library without touching the program: put the folder in a new subfolder of `campaigns/` and add one line under `volumes:` of the `diabolic-vtt` service in `docker-compose.yml`, next to the shipped campaigns (every folder mounted under `/packs` is a campaign in the library, read only):

```yaml
      - ./campaigns/your-campaign-name:/packs/your-campaign-name:ro
```

Then run `docker compose up -d` again. Its title comes from its `campaign.json`, or from the folder's name when it has none. Or zip the folder (with a `campaign.json`) and import it under **Create or import**.

What the tabletop reads from a campaign pack today: lair notes and their map images under `Lairs/` (a lair note's front matter may hold `victory: "..."`, one quoted line saying what counts as winning the fight there when not every monster is down; the DM sees it as "Won when" while the lair's fight runs and in step 1 of After the fight, and players are sent none of it), monster notes under `Monsters/`, the door table in `Handouts/Monster-List.md` (one row per door, linking a lair), the villain under `Villain/`, and the guides and `Story & Rules` notes for the DM's reference list. A monster's level 1-20 numbers come from a profile file named after it in `app/monster-profiles`; a monster without one gets baseline numbers.

### Runtime paths and authoring folders

Some folder names are read by the tabletop and are fixed; everything else is up to you. The [campaign layout standard](../campaigns/01%20Campaign%20Layout%20Standard.md) gives the recommended authoring sections (Storyline, Locations, Maps, Characters, Mechanics, Artwork, Templates) around them.

- **Fixed runtime paths:** `Lairs/` (lair notes, `Lairs/images/<name> map.*`), `Monsters/` (notes, `Monsters/images/<name> token.*`), `NPCs/` (notes and `NPCs/images` tokens), `Villain/`, `Handouts/` (the door table `Monster-List.md` and the cover image), and `content/` (structured room data such as `room-scenes.json`, `room-checks.json`, `area-events.json` and `rules-catalog.json`, and the optional colour theme `theme.json`; see [Start screen and colour themes](start-screen-and-themes.md)). Keep these names exactly.
- **Guides**, the notes in the DM's reference menu, are found in two layouts, and a campaign may use either or both:
  - the folder layout, used by both bundled campaigns: notes directly inside `Player Guide/` and `DM Secrets/` (one level deep; subfolders are not listed);
  - the original layout, still read for older campaigns: Markdown notes at the root of the campaign folder (except `README.md`).
  The housekeeping notes `Campaign Release Review`, `Campaign Search Index` and `Vault Validation` sit in `Planning/` (or, in the original layout, at the root). They are left out of the menu but open from a link. Nothing else in `Planning/` is read, and neither is anything under `Characters/Heroes/`, `Planning/Sessions/` or a raw-sources folder.
- **`Story & Rules/`** notes are listed in the menu as "Story & rules".
- **Flexible authoring folders:** anything else (`Characters/`, `Locations/`, `Mechanics/`, `Artwork/`, `Planning/`, ...) is yours to organise. In a campaign without a `campaign.json` the tabletop does not read it, but notes can still link to the notes it lists.
- **A campaign with a `campaign.json`: every note opens from a link, and embedded pictures are drawn.** The DM's catalog also carries every other `.md` note in the campaign's folders, left out of the reference menu: a `[[link]]` or a Markdown link to one opens in the app, and so does a link from that note onward. It also carries the campaign's pictures by file name, so a note's `![[Picture.png]]` (or `![[Picture.png|200]]` for a width) is drawn for the DM; give each picture a file name of its own, because the first of two with the same name is the one drawn. An embedded note, `![[Note]]`, is shown as a link to it. Not read: notes at the root that are not guides (`README.md`), folders whose name starts with a dot, `content/`, `Planning/`, `Templates/` and `Characters/Heroes/`. Players get none of this: their catalog has neither list, and each note and picture is still served by the rules of the [security model](security-model.md).
- **Extra notes for the DM's menu:** a note that lives in an authoring folder can be listed in `campaign.json` under `extraNotes` without moving it. Each entry is `{ "path": "Maps/Map index.md", "group": "Maps", "audience": "dm" }`:
- **Handouts and pictures the DM shows:** an `extraNotes` entry with `"reveal": "dm"` (for example `{ "path": "Storyline/Opening scene.md", "group": "Story", "reveal": "dm" }`) is a handout. It stays the DM's until the DM opens it under Reference and presses "Show this note"; from then on the players have it under Handouts and may open it. The note's own front matter must say `visibility: player-open`. `content/dm-only-pictures.json` keeps pictures for the DM: `{ "version": 1, "paths": [...], "arrival": [{ "map": "01 Village", "paths": [...] }] }`. A picture under `paths` is the players' once a shown token wears it or the DM shows it from a note that embeds it; a picture under `arrival` is kept only until the party has been on the named map. Both keys list pictures inside the pack; `paths` may also name a folder with a trailing `/`.
  - `path` (required) is the note's path inside the campaign folder, written with `/`. It must be an existing `.md` file inside the campaign folder: no `..`, no absolute path or drive letter, no hidden folder, nothing that leads out of the folder by a link, nothing in the private `content/map-configs/` folder.
  - `group` (optional) is the menu group it is listed under, a short plain label; without it, "Campaign notes".
  - `audience` (optional) is `dm` (the default) or `players`. `players` opens the note to players only when the note's own front matter already says `visibility: player-open` and it is not under `DM Secrets/`; any other note stays the DM's (a player asking for it gets "not found"). The list never opens a note its own front matter keeps back; `player-discoverable` notes stay the DM's.
  The notes are listed in the DM's reference menu under their group, served like every other note, and a `[[link]]` to one opens in the app. A bad entry is left out with one line in the server log; the rest of `campaign.json` still applies. At most 100 entries.
- **The Library:** `campaign.json` `library` gives the DM a Library in the Scene panel: a gallery of book covers to choose the book the players' roll found, and that book's notes in one panel. It is `{ "title": "The Archives", "rules": [note path], "books": [ ... ] }`, each book `{ "title", "cover", "discovery", "rarity", "source", "manuscript", "reference", "reward", "rules", "id" }`:
  - `title` and `cover` (required): a short plain title, and the path of its cover picture (`.png`, `.jpg`, `.webp` or `.gif`) inside the campaign folder, never under `DM Secrets/`. The cover stays where it is; it is served to the DM, and to the players only once the DM shows the book. A picture the tabletop sends should stay under 1.5 MB.
  - `discovery` (optional): the roll result that finds the book, a whole number from 1 to 1000, each used by one book only. The DM types the players' roll and the book with that number is highlighted as a suggestion; any cover can still be chosen. `source` (optional) is a short label shown instead, for a book that is not rolled (a gift). `rarity` (optional) is a short label.
  - `manuscript`, `reference`, `reward` (optional): note paths, checked as extra notes are. `manuscript` is the book's own text, the only note the DM can share with players (never under `DM Secrets/`); `reference` and `reward` are the DM's notes. `rules` (optional, on the library and on a book, at most 10 each) are rule notes shown with every book or with that one.
  - `id` (optional): the book's lasting key in a saved game; without it the title is the key, so keep titles stable once a game has started.
  The DM's book panel shows the cover, discovery number and rarity, the rolls its notes name (each line that names a check, a save, a DC or dice, as written with its heading, and one per row of a table with a `DC` column; nothing is worked out, and a note that names none gives none), then the manuscript, the DM reference, the reward and the rule notes. Its buttons show the book to the players (cover and title), show it as located (found, not yet reachable: its text cannot be shared), share its manuscript text, or hide it again. A book already on the shelf is not added twice, so the campaign's own duplicate rule applies. Players see a Found books shelf under My hero, saved with the game and cleared by a campaign reset. A bad book (no usable cover, a repeated id or discovery number) or a bad note path is left out with one line in the server log. At most 200 books. A campaign without `library` has no Library on any screen.
- **Room checks:** <a id="room-checks"></a>`content/room-checks.json` (optional) gives the DM's check list in each lair: `{ "version": 1, "rooms": { "<map name>": [ rows ], "*": [ rows for every room ] } }`, each row `{ "label", "kind": "check" | "save", "ability", "skills": [...], "dc", "trigger", "success", "failure", "fixedAbility" }` (a save has no skills; `H d6` in the texts is read at the campaign's level). `dc` is a number from 1 to 30; `easy` (10 + floor(L/4)), `medium` (12 + floor(L/3)) or `hard` (14 + floor(L/2)) on the campaign's scale; or `monster`, the save DC of the room's lair monster at the campaign's level L (the locked level once the DM locks it). A `monster` DC is worked out from the monster's own profile, its `scaling.dc` formula `base + floor(L / levelDivisor)` (`10 + floor(L/2)` when the profile gives none), or from a pack profile's stat line, so it is always the DC the monster's stat block shows; the check list shows the number and the formula. The lair monster of a room is the `Monsters/` note whose `lair:` links the room. A map with no lair monster has no monster DC: the check list says so and does not prepare the request, and the campaign's content test refuses a `monster` row there or under `*`. Two optional fields are for a table with no DM: `"ask"`, a few plain words that name the roll for the players ("Look at the road sign"; the row is then a button of its own when a hero arrives), and `"say"`, what a success tells the players in their own words (without it the `success` line is told).
- **Area events:** <a id="area-events"></a>`content/area-events.json` (optional) lists what can happen in each area of the campaign, and gives the DM an Events panel in the Scene panel. It is `{ "version": 1, "areas": [{ "id", "title", "summary", "events": [ ... ] }] }`, each event `{ "id", "title", "context", "type", "where", "chapters", "frequency", "required", "trigger", "readAloud", "readAloudFrom", "play", "more", "tables", "checks", "encounters", "victory", "reward", "record", "limits", "byHand", "tabletop", "notes", "creatures" }`:
  - `id` and `title` (required): `id` is the lasting key of the area or event in a saved game, lower-case letters, digits and hyphens (80 at most), each event id used once in the whole file; keep it once games have started. It is never shown. `title` is what the DM reads, and what a player reads on a roll request made from the event, so it must not give an answer away (90 characters at most; 120 for an area).
  - The texts (all optional): `context` (one line under the title, for example `Arrival · Chapter II · Once · Required`), `type`, `where`, `chapters`, `frequency`, `trigger`, `readAloud` (the words for the players, sent to them only when the DM presses the button), `readAloudFrom` (where the words are when they are kept in a note), `play` (the DM's text, 6000 characters at most), `victory` (what counts as winning the event's fight when it does not end with every creature down, 2000 characters at most), `reward`, `record`, `limits` and `tabletop` (a hint for running it). `required` is `true` or `false`. An event whose `frequency` is exactly `Once` is marked as done for good once resolved.
  - `more`: further paragraphs, `[{ "label", "text" }]`. `tables`: `[{ "with", "columns": [...], "rows": [[...]] }]`, drawn under the play text (`with` is its heading; `"play"` means none). `byHand`: a list of what the DM runs by hand. `encounters`: `[{ "name", "room", "groups": { "3 heroes": [{ "creature", "count" }] } }]`, shown as one line per party size. `notes`: campaign paths of the notes the event is about (`["Storyline/Chapter I.md"]`), and `creatures`: `[{ "name", "note" }]`; the panel lists them under Notes as links the DM opens in the Reference (a path the app does not list is shown as its name).
  - `checks`: rows shaped like the rows of `content/room-checks.json`: `{ "label", "kind": "check" | "save", "ability", "skills": [...], "dc", "trigger", "success", "failure", "fixedAbility" }` (`dc` a number from 1 to 30, or `easy`, `medium` or `hard` on the campaign's scale; an area event has no lair monster, so not `monster`). The DM chooses a hero and presses **Ask this check**: the hero's player gets the ordinary roll request, named by the event's title only.
  - The DM's **Run this encounter** steps use the same file in a campaign without lair groups: an event with `encounters` belongs to a map when an encounter's `room` or the event's `where` is the map's name (without its number), when its area has the map's name, or when its creatures stand on the map; its `trigger`, party sizes, `victory` ("Won when", while the fight runs and in step 1 of After the fight), `reward` and `record` are shown there, and the events after it in the area are offered as what comes next.
  The file may be 2 MB at most, with at most 60 areas, 200 events in an area, 1000 in all and 30 checks in an event. An area or event without a usable `id` and `title`, or with an id used before, is left out; a field of the wrong kind or over its size is left out and the event kept; each with one line in the server log. Keys the tabletop does not know (`source`, `pictures` and others) are passed over, so the file can carry more than the panel shows. In the panel the DM chooses an area, then an event by its title (a tick box leaves out the resolved ones), reads it, and marks it available, resolved or deferred; that is saved with the game and cleared by a campaign reset. Everything in the file is the DM's: players are sent nothing of it but a read-aloud the DM sends and the roll request for a check the DM asks.
- **Room materials:** <a id="room-materials"></a>`content/room-materials.json` (optional) says what belongs to each map. While the DM views a map that has an entry, the DM's screen lists only that map's materials; **Show everything** (off each time the page is opened) lists the rest. It changes nothing for players, who are sent no part of it. A map without an entry, and a campaign without the file, show everything.
  - The shape is `{ "version": 1, "everywhere": <lists>, "rooms": { "<map name>": <lists> } }`, the map name as the map list gives it. `everywhere` is added to every map that has an entry.
  - `<lists>` holds any of: `creatures` (token or monster names: the Tokens tab, the monster stats lists), `events` (area ids or event ids: the Events section and the party's goals), `books` (Library book titles), a room's `sections` (`"Note.md#Heading"`, or `"Note.md#|Cell"` for table rows: left out of that note on other maps), `warded` (its books are recovered only once its ward is open), a top-level `bookPlaces` (where the DM is told a book is), `tools` (`candy`, `devilsDie`, `fifthToll`, `clock`, `resurrection`, `trust`), `items` (names of things the DM can give a hero from that map; a top-level `itemCards` object, `{ "<name>": { "text", "art" } }`, is what the hero who holds one reads and sees), `essences` (Essence names in the tracker), `tools` (`"candy"`: the DM's Trick-or-Treat rolls, held candy and Tricks ledger; players' screens are not changed), `notes` (paths such as `Folder/Note.md`, or `Folder/` for all of one: the Reference list; a note the menu leaves out is offered on the maps that name it).
  - A room may also have `reminders`: `[{ "text": "...", "until": "<Library book title>" }]`, a line shown to the DM at the top of the Scene panel on that map, until that book has been shown to the players (`until` is optional). The Campaign Creator keeps them when it saves a map.
  - A kind is filtered only if the file names it somewhere. On a map with an entry such a kind shows that entry's list and the `everywhere` list, so an empty list means none.
  - A token already standing on the map and the heroes are always listed, and so are books the players have been shown, goals they have been told and what the party holds.
  - A name the campaign does not have is reported once in the server's log and passed over. The file may be 512 KB at most.
- **Map numbers:** `campaign.json` `"hideMapNumbers": true` shows players each map's name without the two-digit number its file name starts with. The DM still sees the numbers.
- **Vision on from the start:** <a id="vision-at-start"></a>`campaign.json` `"visionAtStart": true` starts every new game of the campaign with vision switched on for each map whose shipped room setup (`content/map-configs/`) has a vision setup: walls, doors, windows, lights, an ambient light other than bright, or obscured terrain. A map without one (a travel overview, a navigation map) starts with vision off. Only a new game is touched: a game that is already saved keeps what it has, and the DM still switches each map under **Switch vision on for this map**. Without the line, or in a campaign with no `campaign.json`, every map starts with vision off.
- **Content collections:** <a id="collections"></a>`campaign.json` `collections` (optional) names the collections of monsters, spells or items the campaign needs or suggests. The campaign does not own them, and a campaign needs none. For example `[{ "source": "srd-5-1" }, { "source": "pier-nights", "versions": ["1.0.0", "1.1.0"], "required": false }]`:
  - `source` (required) is the collection's id: lower-case letters, digits and hyphens. `srd-5-1`, `halloween-haunted-mansion` and `winter-wonderland` come with the application.
  - `versions` (optional) is one exact version label or a list of them; ranges such as `^1.0` are not read. Without it any version will do.
  - `required` (optional) is `true` (the default) for a collection the campaign needs, `false` for one it only suggests.
  The check of the campaign says in a warning when a required collection is not there, and the library tells the DM's side the state of each; players are not told. A campaign always starts, also when one is missing: it brings its own monsters and rules options in its folder. A row that cannot be read is left out with a warning. At most 200 rows. The rules are in the [content contract](engineering/content-contract.md#the-collections-a-campaign-names).
- **Navigation maps:** `campaign.json` `navigationMaps` lists maps by the name the map list gives them (the file name before ` map.`), for example `["01 Village Overview"]`. Such a map is a travel or navigation overview: the board draws no grid on it (whatever its room note's size line says) and the map list shows it as "(navigation map)". Everything else about the map is unchanged.
- **Creatures with forms:** <a id="creatures-with-forms"></a>`campaign.json` `creatureForms` names a creature that is one creature in several forms (the Corrupted Elf of Winter Wonderland is one in six), and the tabletop changes its form when it crosses into a region of the map that the DM has tagged in the Map Builder (see [Regions for creature forms](map-builder-guide.md#regions-for-creature-forms)). Each entry is `{ "creature": "Corrupted Elf", "forms": [ ... ] }`, and each form is `{ "tag", "name", "token", "powers", "entryRoll" }`:
  - `tag` (required) is the region tag that calls the form: a short lower-case word such as `fire` (letters, digits and `-`).
  - `name` (required) is the form's name as the token shows it at the end of its name, such as `Fire Form`.
  - `token` (required) is the form's token picture inside the campaign folder, written with `/`, for example `Monsters/images/Corrupted Elf - Fire Form token.webp`. A token whose picture is one of these is a token of that creature, in that form. A token is also that creature by its identity, its name: the creature's name alone, with a number (`Corrupted Elf 2`, `Corrupted Elf #3`), or with a form name after a dash or in brackets (`Corrupted Elf - Fire Form`); a longer name (`Corrupted Elf Captain`) and a hero's token never are. So the creature's own picture, the one the DM's monster list places (`Monsters/images/Corrupted Elf token.webp`, a neutral token with no form), is the same creature in no form yet: put down in a region it takes that region's form at once; put down elsewhere it keeps its own picture until it enters a region or the DM chooses a form on its token card (the Form choice reads **No form yet** until then and lists only the forms), and once in a form it never goes back to its own picture.
  - `powers` (optional) is the note holding the form's powers, or a section of it after `#`: `Monsters/Signature Powers/Corrupted Elf - Powers.md#Fire — Wrath (House of the Hearth)`. The DM's token card shows that section; the note stays the DM's.
  - `entryRoll` (optional) is a die the server rolls when the creature takes the form and again at the start of each of its turns in initiative while it wears the form: `{ "die": 6, "label": "First influence", "results": [ six labels ] }`. Add `"eachTurn": false` to roll it on entry alone. The DM's log gets the die and the result, and the token card shows the last one; players who can see the token read the result's label without anything written in brackets (`Perfect Convergence (the DM chooses one of the five)` is read as `Perfect Convergence`) and never the number. A defeated creature rolls nothing.
  Paths are checked like extra notes (inside the campaign folder, no `..`, no hidden folder, nothing in `content/map-configs/`) and then on the disk; a bad form or creature is left out with one line in the server log, and a creature needs two good forms. At most 20 creatures of 12 forms each. A pack without `creatureForms` has no forms, and its tokens never change.
  When a token of such a creature ends a move (the DM's, a push or a teleport alike) or is put down in a region whose tag names another of its forms, coming from outside that region, it changes at once on the same token: the picture, the form name at the end of its name and the form change, and nothing else. Its hit points, conditions, active effects, concentration and initiative place stay as they are; the initiative entry takes the new name. The square under the token's centre counts: on a boundary line, in unmarked ground or where regions with different tags overlap it keeps its form (an overlap is told to the DM). The DM's log gets a private line with the old and new form, the region and the hit points kept, and any entry roll; players whose hero is in that room and can see the token after the move read only "<creature> changes into its <form>." (with the entry roll's result label in brackets when the form has one); players in other rooms read nothing. A hidden token changes silently. A defeated creature (0 hit points) keeps the form it fell in: moving its token across a boundary changes nothing and tells nobody. On a token card the DM can choose the form by hand (it holds until the creature next enters a region) and untick **Change form by region** to keep the form until the DM changes it or ticks it again. Everything is kept with the saved game.
- **Creature profiles:** <a id="creature-profiles"></a>a pack can bring the statistics of its own creatures, one file per creature in `content/monster-profiles/`, named after the creature (`content/monster-profiles/Snow Beast.json`). A creature with a profile is rolled with these numbers: the monster page shows them, the Combat tab's attack button rolls its attack, and the DM's token card tracks its pools, powers and temporary hit points. The files are the DM's: a player's screen is sent no profile and nothing of what a token keeps. Write only what the campaign's notes say; leave a field out when the notes are silent.

  ```json
  {
    "version": 1,
    "name": "Snow Beast",
    "note": "Monsters/Snow Beast.md",
    "type": "Large beast", "speed": "40 ft.",
    "abilities": { "str": 16, "dex": 14, "con": 14, "int": 3, "wis": 12, "cha": 6 },
    "attacks": [ { "name": "Bite", "kind": "melee", "reach": 5, "damageType": "piercing", "damage": "Bite", "multiattack": true } ],
    "powers": [ { "name": "Howl", "level": 1, "kind": "action", "uses": 1, "per": "encounter", "save": "wis", "text": "..." } ],
    "statLines": [
      { "levels": "1-4", "pb": 2, "attack": 4, "dc": 12, "ac": 11, "attacksPerAction": 1, "damage": { "Bite": "1d6+1" } },
      { "levels": "5-8", "pb": 3, "attack": 5, "dc": 13, "ac": 12, "attacksPerAction": 2, "damage": { "Bite": "1d8+2" } },
      { "levels": "9-20", "pb": 4, "attack": 7, "dc": 15, "ac": 13, "attacksPerAction": 2, "damage": { "Bite": "2d6+3" } },
      { "levels": "1", "hp": 12 }, { "levels": "2", "hp": 16 }, { "levels": "3-20", "hp": 20 }
    ]
  }
  ```

  - `version` is `1`; `name` is the creature's name as its note in `Monsters/` and its tokens carry it ("Snow Beast 2" is a Snow Beast). `tokenNames` lists other names its tokens carry (a title the players know it by); a profile with no note in `Monsters/` joins the DM's monster list and is put down under the first of them. `note`, `powersNote` and `token` are paths inside the campaign folder. A `type` that starts with Large, Huge or Gargantuan makes the monster list's Place put the creature down two, three or four squares wide.
  - `statLines` is the table of stat lines by level band. `levels` is one level (`"3"`) or a band (`"1-4"`); **every line that covers a level is merged, in the order written**, so a table can be split the way the notes split it (hit points per level, armor class by one set of bands, dice by another). A line may give `pb`, `hp`, `ac`, `attack` (the attack bonus), `dc`, `attacksPerAction`, `saves` (`{ "wis": 4 }`), `damage` (named dice: `{ "Bite": "1d8+2" }`), `pools` (named pools and how much they start with: `{ "Spell points": 5 }`), `maxSpellLevel`, `legendaryActions`, `legendaryResistance` and `values` (anything else worth showing, by label). Hit points and armor class must be given for every level 1 to 20, or the file is left out.
  - A number that depends on how many heroes are in the fight is written by heroes: `"hp": { "3": 90, "4": 110, "5": 130 }`. The column for the heroes in the room is used; with fewer or more heroes than the table has, the nearest column, and the DM's log says so.
  - `attacks`: `name`, `kind` (`melee` or `ranged`), `reach` or `range` in feet, `damageType`, and its dice: `damage` names a column of the stat lines' `damage`, or `fixedDamage` gives dice that never change. `extraDamage` or `extraFixed` with `extraType` adds a second part of another type. The first attack is the one the attack button rolls unless the DM picks another.
  - `powers`: `name`, `level` (the level it unlocks at), `kind` (`action`, `bonus action`, `reaction`, `legendary` or `passive`), `text`, and where the notes give them `uses` with `per` (`encounter`, `round`, `turn`), `cost` (`{ "Corruption charges": 1 }`: taken from the token's pool), `save` with `onSave` (`half` or `none`), `attack: true`, `range`, `damage` or `fixedDamage`, `damageType` and `counter` (what the heroes can do about it). `dc` (1 to 40) is the power's own saving throw DC, instead of the stat line's; `recharge` (2 to 6) is the lowest d6 roll that gives a used power back: the DM rolls it and presses **Take back**.
  - `pools`: `[ { "name": "Fury charges", "start": 0, "max": 3 } ]` for a pool that does not depend on level.
  - `initiative` is a fixed initiative bonus; without it the creature rolls with its Dexterity modifier from `abilities`.
  - A creature with forms ([`creatureForms`](#creatures-with-forms)) writes what each form changes under `forms`, by form tag: `attack` (`{ "name", "damageType" }` for its first attack), `resistance` (`{ "type", "level" }`), `casting` (`{ "ability", "modifier", "maxSpellLevel" }`), the form's own `powers` and its `spells` (`{ "name", "level", "spellLevel" }`: the creature level it unlocks at and the spell's own level). `spellcasting` is `{ "pool": "Spell points", "costs": [0, 2, 3, 5, 6, 7, 9] }`: the pool spells are paid from and the cost of a spell of each level from cantrip up. A form that takes on another form's nature by its entry roll lists `influences`: one form tag per face of the die, `null` where the DM chooses.

  A power may carry `targets` (1 to 12): the most heroes one use of it catches; without it, everyone in its range. A profile with `"powersWithAttacks": true` uses one power and then makes its attacks in the same turn, when the tabletop plays its turn by itself; without it the power takes the place of the attacks.

  **Level and lock.** A creature has no level until its fight starts: when initiative is rolled in its room (or it joins the initiative, or its first attack or power is used), it takes the campaign's locked level if the DM set one, else the average level of the heroes in that room, and keeps it. Its token then takes the profile's hit points and armor class for that level (a token the game start seeded with other values is told so in the DM's log; damage already taken stays taken). A hero's level-up in the middle of the fight changes nothing for it. The DM can choose again for a token or a room, by the room's level or by a level typed on the token card; what the creature spent stays spent. Its pools, used powers and temporary hit points stay on the token through a change of form.

  A monster made with the Creator's [monster builder](monster-builder.md) also keeps its whole stat block here, as `statBlock`. Change such a monster in the builder: the numbers and the note are written from the stat block again.

  A bad file is left out with one line in the server log that says why (a wrong `version`, a level without hit points, an attack with no dice, a damage column no stat line has), and the creature is then rolled by hand like one without a profile. At most 200 files.
- **Image sizes:** keep a picture the tabletop sends (maps, cards, monster, NPC and villain art) to about 500 KB, and never over 1.5 MB. A 1024 px map or card as WebP or JPEG fits easily; tokens are 256 px PNGs with transparent corners. Concept or reference art kept only in an authoring folder such as `Artwork/` may be larger, as an exception noted in the campaign.
- **Links between notes:** `[[Note]]`, `[[Folder/Note]]` (the note at that path first, then any note of that name) and relative Markdown links such as `[DM Guide](../DM%20Secrets/DM%20Guide.md)` (written in a note) open in the app when they lead to a note the DM can open.

### Content field reference

<a id="content-field-reference"></a>Every field below is optional: a pack without it plays as before. The Campaign Creator and the Map Builder write most of them for you; this list is for a campaign written by hand, and for checking one.

| Field | File | What the engine does with it | Details |
|---|---|---|---|
| `victory` | a lair note's front matter (`Lairs/*.md`) or an area event (`content/area-events.json`) | One line: what counts as winning a fight that does not end with every monster down. The DM sees it as **Won when** while the fight runs and in step 1 of After the fight; players are sent none of it. At most 2000 characters. | [Area events](#area-events) |
| `opensWhen`, `doneWhen` | a goal (an area event of the type `Goal`) | Lists of conditions (`map`, `goal`, `event`, `defeated`, `item`), all of which must hold, at most 10 each: the goal is told to the players, or marked done, by itself, once a game. | [Campaign Creator: goals](campaign-creator.md#goals) |
| `player`, `dm`, `rolls`, `arrival`, `villain` | a room of `content/room-scenes.json` | `player`: the line players read at the top of My hero while their hero is in the room (2000 characters at most; the rest of the file is the DM's). `dm`: the DM's summary. `rolls`: the room's dice (`{ "label", "dice", "repeat"? }`). `arrival`: where heroes arrive (`x`: preferred columns, `y`: first and last row, as fractions of the map). `villain`: where the campaign's villain is placed (`x`, `y`). | below |
| `elevation`, `slope` | a terrain area of a room setup (`content/map-configs/*.json`, `terrain`) | The ground's height in whole feet from -500 to 500: a flat `elevation`, or a `slope` (`toward`: `up`, `down`, `left` or `right` on the picture, `fromFt`, `toFt`) for stairs and ramps. Outside every such area the ground is 0 ft; where areas overlap, the one drawn last decides. | [Map Builder: elevation](map-builder-guide.md#elevation-ledges-pits-stairs-and-ramps), [map configuration](map-configuration.md) |
| `underFt`, `levelId` | a terrain area with an `elevation` | `underFt` (from -500 to one below its elevation) makes the area a level surface, a bridge or a balcony with open space under it; `levelId` (1 to 40 letters, digits, `-` or `_`, unique in the room) names it. A slope cannot have an underside. | [Map Builder: several levels](map-builder-guide.md#several-levels-on-one-map-bridges-and-balconies-phase-16f) |
| `height`, `onLevel` | a wall of a room setup (`vision.walls`) | `height`: a low wall, 1 to 500 ft above the ground under its middle; a creature above it sees and is seen over it. `onLevel`: the `levelId` of the level surface the wall stands on. Not on a one-way wall. | [Map configuration](map-configuration.md) |
| `heightFt` | a light of a room setup (`vision.lights`) | How far above the ground under it the light shines from, 0 to 500 ft. | [Map Builder: sight, light and cover](map-builder-guide.md#sight-light-and-cover-with-height) |
| `creatureForms` | `campaign.json` | A creature that is one creature in several forms, each with a region tag, a name and a token. A token is that creature by its form's picture or by its identity, its name (`Corrupted Elf`, `Corrupted Elf 2`, `Corrupted Elf - Fire Form`), so the creature's own neutral token can be placed and takes a form when it enters a tagged region. | [Creatures with forms](#creatures-with-forms) |
| `statsFrozen` | a creature profile (`content/monster-profiles/*.json`) | A date (`"2026-12-18"`) that marks the profile's statistics as validated and frozen. The engine reads past it; a campaign's own test can pin the numbers of every frozen profile, so a later change is a deliberate one. | [Creature profiles](#creature-profiles) |
| `theme` | `campaign.json`, or `content/theme.json` (the same shape, used first) | The campaign's colours, `{ "version": 1, "name"?, "colors": { "accent": "#rrggbb", "bg": "#rrggbb", ... } }`, named after the page's colour variables. An unknown name or a value that is not a hex colour makes the server ignore the whole theme (and say why in its log). | [Start screen and colour themes](start-screen-and-themes.md) |
| `schemaVersion`, `templateVersion` | `campaign.json` | `schemaVersion`: the version of the pack layout (none means 1); a pack newer than the server reads is not listed. `templateVersion`: the revision of the campaign's content, a whole number that Create starts at 0 and every Save to library raises by 1. A game keeps the version it was started from. | [DM dashboard: campaign.json](dm-dashboard.md#campaignjson) |
| `Power:` | an Essence of the Essence note (`Handouts/Essence.md`), on its own line beside `Buff:` | One JSON object: what the Essence does in play for the hero who absorbed it. The table applies it by itself: advantage, resistance, immunity, more damage, and one button on the hero's own moves. `Buff:` stays the words on the card. A line that cannot be read is left out with one line in the server log. | [Essence powers](#essence-powers) |

A lair note's front matter with its victory line:

```yaml
---
type: "lair"
victory: "The heroes win when the sheet music is destroyed or both Vampires are down."
---
```

An area event with a fight, and a goal that opens and resolves by itself, in `content/area-events.json`:

```json
{ "version": 1, "areas": [ { "id": "cottage", "title": "The Cottage", "events": [
  { "id": "goblin-ambush", "title": "Goblin ambush", "trigger": "The heroes open the cellar door.",
    "encounters": [ { "name": "Cellar goblins", "room": "Cottage",
      "groups": { "3 heroes": [ { "creature": "Goblin Scout", "count": 3 } ], "4 heroes": [ { "creature": "Goblin Scout", "count": 4 } ] } } ],
    "victory": "Won when the goblins flee or fall; one that runs off still counts." },
  { "id": "find-the-key", "title": "Find the silver key", "type": "Goal",
    "opensWhen": [ { "kind": "map", "map": "Cottage" } ],
    "doneWhen": [ { "kind": "defeated", "creature": "Goblin Scout", "map": "Cottage" }, { "kind": "item", "item": "Silver Key" } ] }
] } ] }
```

A room with its player line, in `content/room-scenes.json`:

```json
{ "version": 1, "rooms": {
  "01 Cottage": {
    "player": "Smoke hangs under the low beams. Something scratches below the floor.",
    "dm": "Three Goblin Scouts wait in the cellar. The key is in the chest by the hearth.",
    "rolls": [ { "label": "Cellar trap", "dice": "1d6" } ],
    "arrival": { "x": [0.5], "y": [0.85, 0.95] }
  } } }
```

A room setup with heights: a stair up to a balcony at 10 ft with open space under it, a low wall on the balcony, a raised dais and a lamp hung at 8 ft (`content/map-configs/01-cottage.json`; the Map Builder writes this file, and **Room setups** carries it to a campaign):

```json
{
  "version": 1,
  "map": "/content/Lairs/images/01%20Cottage%20map.webp",
  "vision": {
    "ambient": "dark",
    "walls": [ { "a": {"x": 0.30, "y": 0.20}, "b": {"x": 0.60, "y": 0.20}, "height": 3, "onLevel": "balcony" } ],
    "doors": [], "windows": [],
    "lights": [ { "position": {"x": 0.50, "y": 0.50}, "brightFeet": 15, "dimFeet": 30, "heightFt": 8 } ]
  },
  "doorIds": [], "lightIds": ["hearth-lamp"],
  "terrain": [
    { "points": [{"x":0.10,"y":0.10},{"x":0.20,"y":0.10},{"x":0.20,"y":0.40},{"x":0.10,"y":0.40}], "label": "Stair",
      "difficultTerrain": false, "obscured": false, "hazard": false, "slope": { "toward": "up", "fromFt": 0, "toFt": 10 } },
    { "points": [{"x":0.20,"y":0.10},{"x":0.70,"y":0.10},{"x":0.70,"y":0.25},{"x":0.20,"y":0.25}], "label": "Balcony",
      "difficultTerrain": false, "obscured": false, "hazard": false, "elevation": 10, "underFt": 0, "levelId": "balcony" },
    { "points": [{"x":0.45,"y":0.60},{"x":0.55,"y":0.60},{"x":0.55,"y":0.70},{"x":0.45,"y":0.70}], "label": "Dais",
      "difficultTerrain": false, "obscured": false, "hazard": false, "elevation": 2 }
  ]
}
```

`campaign.json` with a theme, its versions and a creature with forms:

```json
{
  "id": "cottage-tales", "title": "Cottage Tales", "schemaVersion": 1, "templateVersion": 3, "status": "published",
  "theme": { "version": 1, "name": "Cottage", "colors": { "accent": "#c9a227", "bg": "#1b1b1f" } },
  "creatureForms": [ { "creature": "Ember Wisp", "forms": [
    { "tag": "fire", "name": "Fire Form", "token": "Monsters/images/Ember Wisp - Fire Form token.webp" },
    { "tag": "ice", "name": "Ice Form", "token": "Monsters/images/Ember Wisp - Ice Form token.webp" } ] } ]
}
```

A creature profile marked as frozen begins `{ "version": 1, "name": "Snow Beast", "statsFrozen": "2026-12-18", ... }`, followed by the fields of [Creature profiles](#creature-profiles).

### Essence powers

<a id="essence-powers"></a>A campaign with Essences describes each one in its Essence note (`Handouts/Essence.md`): a heading `### 1. Essence of ...`, a `Buff:` line (the words the hero's player reads) and a `Visual Effect:` line. Add a `Power:` line beside the `Buff:` and the table plays the power by itself for the hero who absorbed that Essence, for as long as the hero has it:

```markdown
### 3. Essence of Embers

Buff: Fire hurts you less, and once per day one of your hits burns.

Power: `{"resist":["fire"],"button":{"kind":"damage","dice":"2d6","type":"fire","per":"day"}}`

Visual Effect: Your breath smokes.
```

The line holds one JSON object (in a code span or not). Every part is optional:

| Part | What the table does |
|---|---|
| `advantage` | `{ "checks": [...], "saves": [...], "deathSaves": true }`. `checks`: skills by name (`"Sleight of Hand"`) or abilities (`"str"`: every check of that ability). `saves`: conditions (`"frightened"`): saving throws against getting that condition. Applied wherever the server rolls for the hero, and to a roll sent from the sheet whose label names the skill. |
| `resist` | Damage types the hero takes half of. |
| `immune` | Conditions the hero cannot get. |
| `proficient` | Skills written on the hero's sheet as proficient while it has the power (left alone when the hero already was). |
| `damage` | `{ "dice": "1d4", "type": "necrotic" }`: added to every attack roll of the hero that hits. |
| `critDice` | How many more of the attack's own damage die a critical hit rolls (1 to 4). |
| `button` | One thing the hero's player chooses to do, offered on the hero's own moves and counted until a long rest (`"per": "day"`). `kind` is one of: `reroll` (the next attack roll that misses is rolled once more), `spell` with `spell` (the id of a spell the table has an outcome for, such as `"fear"` or `"invisibility"`), `stabilize` with `feet` (a dying hero within reach is safe, as a reaction), `condition` with `cond`, `rounds` and `feet` (an enemy within reach has the condition), `damage` with `dice` and `type` (added to the next attack that hits), `regen` with `dice` and `rounds` (health back at the start of each turn, a bonus action), `learn` with `maxLevel` (the player picks one spell of that level or lower in the Campaign box, once). `label` and `hint` replace the button's own words. |

The hero's player reads on the Essence's card and in the Campaign box what is applied by itself and what the button does, with whether it is ready or used. An Essence without a `Power:` line keeps its words and the table applies nothing for it. Describe a power in your own words; do not copy rulebook text into the note.

To publish a campaign from a private vault without its private parts, see [Publishing a campaign from a private vault](campaign-publication.md).

A new campaign needs no change to the program: maps, heights, creatures and their profiles, events, goals, rules, themes and feature switches are all campaign files, and a campaign made only through the [Campaign Creator](campaign-creator.md) plays (a test proves it). Halloween's own mechanics (the Devil's Die, candy, Essences, the clock) are switched on by its `campaign.json` and off in a campaign that does not use them. A mechanic the engine does not have yet is built as an engine feature for every campaign, never inside a pack.

Keep creative campaign changes and application changes independent so both can evolve, be tested and contributed separately. See the repository license and SRD license for the applicable terms; original campaign material is licensed CC BY-NC 4.0, not an unrestricted commercial-use grant. Check the rights for any new third-party content and assets.

## Save your work and get later updates

```sh
git add -A
git commit -m "Start my campaign"
git push
```

To bring in new maps, fixes and tabletop features from the original project:

```sh
git remote add upstream https://github.com/D14b0l1c/diabolic-vtt.git
git fetch upstream
git merge upstream/main
```

A campaign kept in its own directory is not touched by those updates.

## Keep private things out of the repository

- **Rulebooks you bought:** keep the PDFs in `Reference Materials/Rulebooks/` (git-ignored, so they stay on your computer) or any folder outside the repository, and point `DVTT_BOOKS` at it in a local `.env` file; they then appear for your table under **Rulebooks** (the Characters tab for the DM, My hero for players; in protected mode the DM's alone unless `AUTH_PLAYER_BOOKS=1`). `.env`, `books/` and `Reference Materials/Rulebooks/` are git-ignored. Never commit them.
- **Rules text:** only text from the D&D 5E SRD 5.1 may be copied (CC BY 4.0, see `LICENSE-SRD.md`). Describe anything else in your own words.
- **Your players:** no real names, character sheets, join links or home network addresses in a public fork.
- **Your vault:** publish from a private vault with `tools/export_public.py`, which exports only what a publication profile allows, cuts out `<!-- private:start -->` ... `<!-- private:end -->` blocks and refuses to replace the public folder when a check fails. See [campaign publication](campaign-publication.md).
- **Your network:** in trusted-table mode (the default) joining is on the honor system, guarded only by a `DM_PASSPHRASE` and each game's codes. For a game others could reach, turn on [protected mode](security-model.md) (`AUTH_MODE=protected`: sign-in for the DM and every player), and still do not expose the tabletop directly to the internet.

Once configured, your campaign can run on your own computer or trusted local network, without an external service for ordinary play.

## Things on maps and NPC cards

`content/map-things.json` (optional, the DM's file) places a campaign's own books, papers and items, and says what an NPC card shows.

```json
{ "version": 1,
  "maps": { "02 Study": [ { "item": "Old Map", "col": 4, "row": 7 }, { "book": "Library book title", "col": 9, "row": 3, "hidden": true } ] },
  "npcs": { "Keeper": { "about": "Words every player may read.", "languages": ["Elvish"], "animal": false, "options": [ { "skill": "Insight" } ] } } }
```

`col` and `row` count squares from 1. A thing is `item` (a name; `itemCards` in `room-materials.json` gives its words and picture), `book` (a Library title), `handout` (a note listed for the players) or `picture` (a picture kept for the DM). `hidden` things wait until the DM shows them: use it for anything behind a search, roll or trap. A hero reads or takes a thing from within 5 ft. Every player may read `about`; put nothing secret there. A game keeps the campaign files it was started with, so a new file reaches games started afterwards; in an older game the DM uses "Put on map".

A `story` step that ends with the players' questions says its `doneNow` words when they are ready to go. Where those words send the heroes to take something, add `"held": { "item": "Old Map", "line": "{name} has the Old Map. Go on." }`: once a hero holds that item, `line` is said instead, with `{name}` as that hero's name.

### With no DM

The game runs itself when no DM screen is open, or the open one has done nothing for a minute. These keys tell it what a DM would otherwise decide.

| Key | Where | What it does |
|---|---|---|
| `find`: `{ "dc": 12, "skill": "Investigation" }` | a hidden thing | a search beside it turns it up; it opens on the finder's screen only |
| `party`: `true` | a thing | taken by one hero, readable by all |
| `reveal`: `"victory"` | a hidden thing | appears when the room's fight is won |
| `at`: `"fallen"` | with `reveal` | it lies where the strongest foe fell |
| `opens`: `[x, y]` | with `reveal` | the door at that point of the same map opens |
| `gives`: `"<book title>"` | an NPC choice | every hero is given that Library book |
| `after`: `"met:<creature>"` | an NPC choice | offered once a fight with that creature has started |
| `shelves`: `{ "maps": [name], "restricted": { "map": name, "until": event } }` | top level | a search in those rooms rolls a d20 and a d10 against the books' `discovery` numbers; books are the `book` things placed on maps; restricted ones are only located until the event |
| `guardians`: `[{ "map": name, "names": [creature], "until": [event], "say": line }]` | top level | those creatures neither fight nor can be attacked until every event has happened |
| `search`: `false` | a check in `content/room-checks.json` | no action of a hero rolls it with no DM (use for checks that something else works, such as a ward on a door). Every other check is rolled by the action of its skill: one roll settles all the room's checks of that skill, once for each hero |
| `say`: `"<line>"` | a check in `content/room-checks.json` | what a success tells the players, in their words; without it the row's `success` text is told |
| `ground`: `"outdoors"` or `"cave"` | a room in `content/room-scenes.json` | with no DM, heroes there are offered Look for tracks (a room with a Survival check offers it whatever its ground) |

Otherwise a search also rolls each of the room's `check` entries once for that hero, and a success is told to everybody. A difficulty of `easy`, `medium` or `hard` is the number the DM's check list shows for the heroes' level; a row whose difficulty is `monster` is not rolled.

House rules: a falling hero may try an Acrobatics check (15 or more) to halve the damage, and a plain locked door gives way to 15 or more when picked or forced.

### Resting and hard fights

`content/rest-rules.json` (optional) says where the heroes may rest and which fights the players are warned of. It works with a DM and without one. A campaign without the file lets heroes rest anywhere outside a fight.

```json
{ "version": 1, "cleared": "stay",
  "places": [
    { "maps": ["00 Hall"], "short": true, "long": true },
    { "maps": ["03 Study"], "short": true, "long": { "cleared": ["02 Corridor"] } },
    { "maps": ["09 Crypt"], "short": false, "long": false, "say": "Nobody sleeps here. Go back to the Hall." } ],
  "elsewhere": { "short": false, "long": false, "say": "The road is no place to rest." },
  "major": [
    { "map": "05 Great Forge", "say": "A hard fight waits in the Forge." },
    { "guardian": "07 Bell Tower" },
    { "ending": "call" } ] }
```

- **Places.** `short` and `long` are `true`, `false`, or `{ "cleared": [maps] }` for a place that is safe only once those maps are cleared too. A place can be used once nothing hostile is left on its map; a guardian that still sleeps does not count. `elsewhere` is for every map that is in no place. `say` tells the players why not, and is best used to name where they can go.
- **Players choose.** Nothing heals a hero by itself. **Long rest** and **Short rest** are on My hero, and the question after a fight offers the rests that can be had there. The DM's **Everyone rests** and **Offer a long rest** keep to the same places and tell the DM who was left out and why. A DM can still rest one hero on its own sheet.
- **Hard fights.** The hero who leads the way is asked **Go on**, **Rest first** (where that can be done) or **Not yet**, with who is hurt: before a `map` whose fight is still to come, before the last job that wakes a map's sleeping `guardian` (`guardians` in `content/map-things.json`), and before a step of the `ending`. After **Go on** the same warning does not come again, unless the party is beaten.
- **Cleared stays cleared.** With `"cleared": "stay"` a map whose monsters were beaten is not filled again by the table's dice when a DM is there. With no DM that is always so.

### An ending that plays itself

`ending` in `content/map-things.json` carries a campaign to its last page when no DM is there. With a DM nothing in it happens.

```json
"ending": { "map": "00 Hall", "npc": "Keeper", "boss": "The Shadow", "spot": [0.5, 0.5], "stand": [[0.5, 0.7]],
  "steps": [
    { "id": "found", "items": ["Silver Key"], "next": "Take the key to the Keeper in the Hall." },
    { "id": "door", "items": ["Silver Key"], "here": true, "tell": "A stair has opened.", "next": "Go down the stair." },
    { "id": "call", "press": "Call the Shadow", "here": true, "summon": true, "next": "Stop it!", "again": "Rest, then call it again." },
    { "id": "won", "defeated": "The Shadow", "next": "You did it." } ] }
```

Steps play in order. Each waits for what it names: `items` the heroes hold, a creature `defeated`, everybody `here` on `map`, or a player choosing `press` on the card of `npc` (who also answers "What do we do now?"). A step with `"optional": true` is passed over while a later one is ready. When it plays, `events` (their read-aloud) and `tell` (the words of `npc`) are given to every hero, `pin` puts a shown note (`x`, `y`, `title`, `note`) on `map`, and `next` is shown to the players as what to do. `summon` brings `boss` out at `spot`, moves heroes standing there to `stand`, and starts the fight; if the party is beaten, the boss leaves and the choice is offered again with the words of `again`. `becomes` (`name`, `art`) turns the boss token into a friendly character. A [map exit](map-exits.md) with `after` opens with its step.

## Encounters, books, villains and nights

Four more optional files in `content/`, each with `"version": 1`. A campaign without the file has nothing of it. Players are never sent the files. A file that cannot be used is left out, and the server's log says why.

The two campaigns that come with the application also have a `collection.json`: people and relics for their [collection in the database](engineering/sqlite-foundation.md#the-applications-own-collections). It is read for those two only, and a campaign of your own does not need it.

### Random encounters: `encounters.json`

The server rolls when a group sets out for a map and puts the creatures down as it arrives.

```json
{ "version": 1, "level": "campaign",
  "tables": [ {
    "name": "Forest roads", "creature": "Goblin", "token": "/content/Monsters/images/Goblin.webp",
    "dice": { "encounter": 20, "count": 4, "behaviour": 2 },
    "outcomes": [ { "from": 1, "to": 15, "kind": "patrol" }, { "from": 16, "to": 20, "kind": "ambush" } ],
    "behaviours": [ { "text": "Wandering", "group": "moving" }, { "text": "Keeping watch", "group": "guarding" } ],
    "maps": {
      "01 Forest Road": { "grid": [20, 15], "guarding": [[10, 5]], "moving": [[8, 7]], "ambush": [[4, 3]] },
      "02 Old Hall": { "once": true, "grid": [16, 16] } } } ] }
```

Something always comes; the first die says only how: a `patrol` in sight or an `ambush` in hiding. Every hero of the group rolls the `count` die for how many. Squares count from 1. A map with `once` is a room, rolled the first time the group comes in; with `one` as well it holds exactly one creature, and `area` (`[first column, first row, last column, last row]`) keeps a creature to one part of it. When several tables name one map, its group is a mix. `level` `campaign` takes the monsters' level from all the campaign's heroes, `map` from those on the map.

### What books teach: `lore-boosts.json`

A hero who studies a Library book gains something from it.

```json
{ "version": 1, "title": "Lore",
  "ready": { "books": 2, "more": [ { "level": 9, "books": 3 } ] }, "practice": { "dc": 12 }, "mastery": { "dc": 15 },
  "limits": { "abilityPoints": 4, "abilityScore": 20, "skills": 2 },
  "books": [ { "book": "The Old Songs", "boost": "Singer of the Deep", "study": { "skills": ["History", "Performance"], "dc": 14 },
    "stages": [
      { "stage": "understood", "name": "Listener", "words": "You know the old songs.", "gives": [ { "kind": "skill", "skill": "History" } ] },
      { "stage": "practiced", "name": "Singer", "words": "Your voice carries.", "gives": [ { "kind": "ability", "choose": ["int", "cha"] } ] },
      { "stage": "mastered", "name": "Keeper", "words": "The deep answers.", "gives": [ { "kind": "advantage", "on": "one Performance check", "uses": 1 } ] } ] } ] }
```

The stages are earned in this order: the first by the book's own study roll, the next two against `practice` and `mastery`, each after another long rest. A failed roll succeeds without a roll after the next long rest. A book with the single stage `read` needs no roll. A boost is a `skill`, an `ability` point, a `spell`, an `attack`, a `power` or an `advantage`; the first two are kept for good, and `ready` says how many books a hero may have the others of at a time. The head of `app/engine/lore-boosts.js` lists every field.

### A villain made of Essences: `villain-powers.json`

For a campaign whose villain is called up with [Essences](#essence-powers): what each one gives in a fight the table runs by itself.

```json
{ "version": 1, "shape": "{name} takes shape from the Essences:",
  "powers": { "Essence of Dread": { "power": "Aura of Dread", "form": "a cloak of mist",
    "move": { "save": "wis", "cond": "frightened", "feet": [10, 20, 30], "area": true } } } }
```

A number may be one value or three, for levels 1 to 4, 5 to 10 and 11 to 20. In dice, `H` is half the villain's level and `L` the level. What an entry does not say, the table does not play. The head of `app/engine/villain-powers.js` lists every power.

### A night that plays itself: `no-dm-night.json`

For a campaign with a Devil's Die, when no DM is there: who speaks, where the heroes gather, and the words for each hour and ending.

```json
{ "version": 1, "host": "The Keeper", "hall": "00 Hall",
  "die": { "x": 0.5, "y": 0.5, "title": "The die", "note": "Gather here to roll." },
  "bottle": { "ability": "wis", "dc": 15 },
  "opening": "Welcome.", "clues": ["The first clue."], "hours": { "2": "The candles burn low." },
  "endings": { "victory": "You are free.", "midnight": "It is too late.", "dawn": "The sun is up.", "defeat": "Rest now." } }
```

`x` and `y` are fractions of the hall's picture. Without `bottle` an Essence is bottled without a save. Words left out are the table's own.

### Levels for what the party achieves

There is no file for this. With no DM, everything a quest in `map-things.json` counts gives each hero one level when the party holds it, and so does every creature a step of the `ending` waits to see `defeated`. Each is given once.
