# The screens

The screens are organized by what somebody wants to do: Home, with a button for each thing to do, the sections Play, Create,
Library and Settings, and a table with more room for the map, with a screen of its own for the DM, a player and a TV. They are
the only screens: there is no switch for a server (`NEW_UI` and `DVTT_NEW_UI` are read no more) and none for a browser
(**Back to the old screens**, `?ui=old` and what a browser had kept about it do nothing).

## How it is built

- **The pages say it themselves.** `index.html` and the five builder pages carry `ui-new` on their `<body>`, name
  `shell/shell.css` in their head and the scripts of `app/client/shell/` as their last scripts (`engine/new-ui.js` lists them, and a
  test holds the pages to the list). No script adds or takes away that class.
- **Nothing is painted half made.** Until `shell/shell.js`, the last script, has built the screen and marked the page
  `ui-ready`, the page shows nothing (`body.ui-new:not(.ui-ready) > *` is not visible). So the first thing anybody sees after a
  load, a reload or coming back from a builder's page is the finished screen. The mark is set also when the building fails, so
  that a page is never left blank.
- **`shell/places.js`** says where every present panel goes, for the DM and for a player. Panels move whole, with their ids, so
  the scripts that find a control by its id keep working.
- **`shell/parts.js`** has the [shared parts](ui-design-system.md#parts-of-the-new-screens) every screen is made of.
  `/shell/parts.html` shows them with made-up things: a list, an editor, the DM's and a player's table and a TV.
- **`shell/sections.js`** builds Home and the sections of the first screen (see below).
- **`shell/shell.js`** is the frame. It starts the sections and the table, and marks the page ready.
- **`shell/shell.css`** holds the frame's styles. Every rule begins with `body.ui-new` and uses the tokens of the
  [design system](ui-design-system.md).

## The first screen in sections

The join card, the DM dashboard and the links to the builders are the same elements as on the present screen, moved into the
page frame with their ids. `app.js` and `dashboard.js` still do everything; `shell/sections.js` only decides what shows where.

| Section | What it shows |
|---|---|
| **Home** | One block that fills the window: the whole banner, never cut (as wide as the window where it is high enough, else smaller as a whole), and under it a button of one size for each thing to do (Play, Create, Campaigns, Maps, Characters, Monsters, Homebrew, Library; a builder that is switched off has none). A small gear in the corner opens Settings. Home has no name box and no join buttons: they are in Play, its first button, and a link that carries a join code (`?code=`) or a tab that joined with one opens Play at once, with the keyboard in the name box. Under them, when there is a game to go back to, the game that is open, with **Continue**, and the games played last; with no game yet this part is not there, and the Play button is the way in (sessions in which a campaign is made are left out). On the screen of the open game's DM (the browser that holds its DM key, or was its DM's screen last) **Continue** goes straight into the game; on any other screen it leads to Play. |
| **Play** | The join card: the name box, which has the keyboard when Play opens, **Join as Player** and **Join as DM**. **Join as DM** opens the dashboard's **Start a game** and **Your games** together: start, resume, rename, duplicate and delete a game, its codes under More. A link opens a screen that only watches, for a TV. |
| **Create** | Six entries: Campaigns (the dashboard's create and import part, and where the server has it the link to the campaigns' own page `/campaign.html`, beside the open game), Maps, Characters, Monsters, Encounters and Homebrew. Each builder's entry holds the present link to its page, and says so when the server has that builder switched off. Encounters says where they are made today. |
| **Library** | Four lists, each with a search and the filters its data allows. **Rules**: the free rules by kind (spells, weapons, armor, items, magic items, conditions, feats), with the homebrew of the open game, each row with its source; the link to the SRD 5.1 PDF and its license. **Campaigns**: every campaign of the server, ready-made or one's own, draft or published; opening one leads to Create. **Made here**: the monsters, homebrew and maps of the builders' library, each with its source and license where the data has them; opening one leads to its builder. It reads only (`shell/library.js`). **Homebrew**: [homebrew by creator](homebrew-builder.md#homebrew-by-creator), what is installed and what was made here under the name of who made it, each entry as a card to read; nothing there leads outside the server. |
| **Settings** | **This screen**: text size and reduce motion, kept in this browser. **People and access**: whether people sign in, who may open the DM's dashboard, one code for everybody. **The server**: version, how long it runs, saving, tools, builders, the API description. What is about the server is shown only, with the name of the `.env` line that changes it (`shell/about.js`). |

There is no menu at the side: Home's buttons lead to every screen, and every other screen has **Back** at its top left, which
goes one step back (out of the campaigns to Create, from a section to Home); Esc and the browser's Back do the same. The version
stands at the foot of Home.

The four builder pages get the same frame round them, with **Back**, which goes one step back to the screen the page was opened from (Home or Create) and otherwise to Home; the page itself is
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
and the DM's screen is never a TV. 

The link for a TV on Play opens the game with `screen=tv` in the address, and that screen only watches (`shell/table.js`):
the map takes the whole screen; in a fight the turn strip stands above it, large, with whose turn it is; a story card that a
hero's player is being told opens large, without its OK, and goes away by itself after the time it takes to read it aloud
(between 10 and 90 seconds), which changes nothing for the players. Nothing to press shows. A move of the mouse, a touch or a
key shows **Leave** for four seconds. The page's own parts do the work: its **Just watch on this screen** is pressed for it,
and the DM's screen is never a TV. 

Starting another game asks first, as before. Who is in a game and a game's backups need the DM's connection to that game, so
they are in the game: who is online under Characters, the backups under Settings. On the screen of the open game's DM, Play has **Back up or restore the open game**: it goes into the game as Continue does and opens the Settings tab at the backups (the server gives them only to the DM's connection, so they cannot be listed on the first screen itself). The address names the section (`#play`), so a section can be linked.

## When you add a panel or a control

Put it in the present page as always, and give it a row in `shell/places.js`: who sees it, where it goes, its id. Something
inside a panel that is listed goes with that panel and needs no row. A new script that draws controls needs a name in
`SCRIPTS`, a new page one in `PAGES`. `tests/new-interface.test.js` names what is missing.
