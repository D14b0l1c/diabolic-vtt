# The new interface beside the present one

The screens are being reorganized: five sections (Home, Play, Create, Library, Settings) and a table with more room for the
map. It is built in steps, and until it is finished the present screens stay the ones everybody gets. **So far there are
the switch, the plan of places and the shared parts; the new screens still look like the old ones.**

## Trying it

It is off unless the server is started with `NEW_UI=1` (`DVTT_NEW_UI=1` in `.env` with Docker Compose). Then the first screen,
**Settings** in a game and the end of each builder's page have **Try the new screens**. The choice is kept in that browser
alone: one person can try them while everybody else plays on the old ones. **Back to the old screens** is in the same places,
and `?ui=old` after the address leads back as well, also when a new screen does not work. Changing loads the page again; in a
game, join it again as after any reload.

Nothing about a game depends on the choice. The server's addresses, the rights and the saved games are the same.

## How it is built

- **Without the switch nothing of it is there.** Every page is sent byte for byte as it is in `app/client/`, and the files in
  `app/client/shell/` answer 404. With it, `engine/new-ui.js` adds one script, `shell/choice.js`, as the last of the five pages.
- **`shell/choice.js`** offers the choice, and loads the rest only in a browser that chose the new screens.
- **`shell/places.js`** says where every present panel goes, for the DM and for a player. Panels move whole, with their ids, so
  the scripts that find a control by its id keep working.
- **`shell/parts.js`** has the [shared parts](ui-design-system.md#parts-of-the-new-screens) every new screen is made of. With the switch on,
  `/shell/parts.html` shows them with made-up things: a list, an editor, the DM's and a player's table and a TV.
- **`shell/shell.js`** is the frame that will move them. It only marks the page (`body.ui-new`) so far.
- **`shell/shell.css`** holds the new frame's styles. Every rule begins with `body.ui-new` and uses the tokens of the
  [design system](ui-design-system.md).

## When you add a panel or a control

Put it in the present page as always, and give it a row in `shell/places.js`: who sees it, where it goes, its id. Something
inside a panel that is listed goes with that panel and needs no row. A new script that draws controls needs a name in
`SCRIPTS`, a new page one in `PAGES`. `tests/new-interface.test.js` names what is missing.
