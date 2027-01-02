# The new interface beside the present one

The screens are organized by what somebody wants to do: five sections (Home, Play, Create, Library, Settings) and a table
with more room for the map, with a screen of its own for the DM, a player and a TV. They are the screens everybody gets. The
old screens stay in the program beside them, for a browser or a whole server that wants them.

## Old or new

Every browser gets the new screens straight away. A server started with `NEW_UI=0` (`DVTT_NEW_UI=0` in `.env` with Docker
Compose) has the old screens only. The first screen's **Settings**, **Settings** in a game and the end of each builder's page have
**Back to the old screens**. That choice is kept in that browser alone, so one person can stay on the old screens while
everybody else uses the new ones; **Try the new screens** in the same places undoes it. `?ui=old` after the address leads back
as well, also when a new screen does not work. Changing loads the page again; in a game, join it again as after any reload.

Nothing about a game depends on the choice. The server's addresses, the rights and the saved games are the same.

## How it is built

- **Without the switch nothing of it is there.** Every page is sent byte for byte as it is in `app/client/`, and the files in
  `app/client/shell/` answer 404. With it, `engine/new-ui.js` adds one script, `shell/choice.js`, as the last of the five pages.
- **`shell/choice.js`** loads the rest, unless this browser went back to the old screens, and offers the way back and forth.
- **`shell/places.js`** says where every present panel goes, for the DM and for a player. Panels move whole, with their ids, so
  the scripts that find a control by its id keep working.
- **`shell/parts.js`** has the [shared parts](ui-design-system.md#parts-of-the-new-screens) every new screen is made of. With the switch on,
  `/shell/parts.html` shows them with made-up things: a list, an editor, the DM's and a player's table and a TV.
- **`shell/sections.js`** puts the five sections round the first screen (see below).
- **`shell/shell.js`** is the frame. It marks the page (`body.ui-new`) and starts the sections; the table comes later.
- **`shell/shell.css`** holds the new frame's styles. Every rule begins with `body.ui-new` and uses the tokens of the
  [design system](ui-design-system.md).

## The first screen in sections

The join card, the DM dashboard and the links to the builders are the same elements as on the present screen, moved into the
page frame with their ids. `app.js` and `dashboard.js` still do everything; `shell/sections.js` only decides what shows where.

| Section | What it shows |
|---|---|
| **Home** | One block that fills the window: the banner across its whole width, the name box and **Join as Player** and **Join as DM** as today, so joining takes no more presses, and a button of one size for each thing to do (Play, Create, Campaigns, Maps, Characters, Monsters, Homebrew, Library; a builder that is switched off has none). A small gear in the corner opens Settings. Under them the game that is open, with **Continue**, and the games played last (sessions in which a campaign is made are left out). On the screen of the open game's DM (the browser that holds its DM key, or was its DM's screen last) **Continue** goes straight into the game; on any other screen it leads to Play. |
| **Play** | The same join card. **Join as DM** opens the dashboard's **Start a game** and **Your games** together: start, resume, rename, duplicate and delete a game, its codes under More. A link opens a screen that only watches, for a TV. |
| **Create** | Six entries: Campaigns (the dashboard's create and import part, and where the server has it the link to the campaigns' own page `/campaign.html`, beside the open game), Maps, Characters, Monsters, Encounters and Homebrew. Each builder's entry holds the present link to its page, and says so when the server has that builder switched off. Encounters says where they are made today. |
| **Library** | Three lists, each with a search and the filters its data allows. **Rules**: the free rules by kind (spells, weapons, armor, items, magic items, conditions, feats), with the homebrew of the open game, each row with its source; the link to the SRD 5.1 PDF and its license. **Campaigns**: every campaign of the server, ready-made or one's own, draft or published; opening one leads to Create. **Made here**: the monsters, homebrew and maps of the builders' library, each with its source and license where the data has them; opening one leads to its builder. It reads only (`shell/library.js`). |
| **Settings** | **This screen**: text size, reduce motion and **Back to the old screens**, kept in this browser. **People and access**: whether people sign in, who may open the DM's dashboard, one code for everybody. **The server**: version, how long it runs, saving, tools, builders, the API description. What is about the server is shown only, with the name of the `.env` line that changes it (`shell/about.js`). |

There is no menu at the side: Home's buttons lead to every screen, and every other screen has **Back** at its top left, which
goes one step back (out of the campaigns to Create, from a section to Home); Esc and the browser's Back do the same. The version
stands at the foot of Home.

The four builder pages get the same frame round them, with **Back to Create**; the page itself is
moved whole and works as before. Their lists get one look, a row for each thing with its buttons at
the right, and one **Search by name** over the heroes, maps and monsters (Homebrew keeps the search it has). The editors
are the present forms; in the monster and homebrew editors the buttons that save or leave stay at the foot of the screen
while the form scrolls, as the hero builder's already do.

In the saved games the open one is marked and every game shows its join code beside its name, so two games of one campaign
can be told apart. While the DM's games are open the name box is not shown again above them. Links are gold, and every
button of the first screen has one height, with the one main step of each part filled.

In a game the DM's menu gets two more tabs (`shell/table.js`). **Library** takes the rulebooks and the Workshop's homebrew
files and collections; **Settings** takes the settings of this screen, the game's backups, the sign-ins and the local AI. The
panels are moved whole, with their ids, so nothing about the library or the server is left under Characters.

The DM's table (`shell/table.js`): the map has the tools on its left and one panel on its right. The tools are the
page's own, in a column (Play, Build and Combat, Measure, Dice, Find), with **Library** and **Settings** at its foot; on a
phone they stay in a row above the map. The panel's tabs are **Scene**, **Characters**, **Map**, **Combat** and **Chat**.
Scene is the Scene panel that stood left of the map, moved whole: whatever opened that panel (the guide, a rule that is
looked up, a room's notes, a key) now opens the Scene tab, with the menu brought out; choosing Combat keeps the Combat tab.
The tokens are folded into the Map tab, and what asked for the Tokens tab opens them there. In a fight the turn strip stands
above the map as before. Play, Build and Combat do what they did. The map gets the room the Scene panel took: at 1280×800
it is 858 pixels wide, against 608 with the Scene panel open before.

A player's screen (`shell/table.js`): the side panel gets two more tabs. **Journal** takes the journal, the guide, the
first steps and the rulebooks; **Party** takes the party's things; **My hero** keeps the hero alone. While the screen plays a
hero, a bar stands under the map: **My hero**, **Fight**, **Spells** (where the hero has them), **Roll**, **Try something**,
**Items**, **Journal**, **Party** and **Chat**. A press brings the menu out (the drawer on a phone), opens the tab and the
part, and puts the keyboard there; the parts themselves are the page's own. On a phone the bar scrolls sideways and the
**Menu** button stands above it; an open drawer lies over the bar. A game without a DM has the same screen. A screen that
only watches has no bar.

The link for a TV on Play opens the game with `screen=tv` in the address, and that screen only watches (`shell/table.js`):
the map takes the whole screen; in a fight the turn strip stands above it, large, with whose turn it is; a story card that a
hero's player is being told opens large, without its OK, and goes away by itself after the time it takes to read it aloud
(between 10 and 90 seconds), which changes nothing for the players. Nothing to press shows. A move of the mouse, a touch or a
key shows **Leave** for four seconds. The page's own parts do the work: its **Just watch on this screen** is pressed for it,
and the DM's screen is never a TV. The old screens ignore `screen=tv`.

The link for a TV on Play opens the game with `screen=tv` in the address, and that screen only watches (`shell/table.js`):
the map takes the whole screen; in a fight the turn strip stands above it, large, with whose turn it is; a story card that a
hero's player is being told opens large, without its OK, and goes away by itself after the time it takes to read it aloud
(between 10 and 90 seconds), which changes nothing for the players. Nothing to press shows. A move of the mouse, a touch or a
key shows **Leave** for four seconds. The page's own parts do the work: its **Just watch on this screen** is pressed for it,
and the DM's screen is never a TV. The old screens ignore `screen=tv`.

Starting another game asks first, as before. Who is in a game and a game's backups need the DM's connection to that game, so
they are in the game: who is online under Characters, the backups under Settings. On the screen of the open game's DM, Play has **Back up or restore the open game**: it goes into the game as Continue does and opens the Settings tab at the backups (the server gives them only to the DM's connection, so they cannot be listed on the first screen itself). The address names the section (`#play`), so a section can be linked.

## When you add a panel or a control

Put it in the present page as always, and give it a row in `shell/places.js`: who sees it, where it goes, its id. Something
inside a panel that is listed goes with that panel and needs no row. A new script that draws controls needs a name in
`SCRIPTS`, a new page one in `PAGES`. `tests/new-interface.test.js` names what is missing.
