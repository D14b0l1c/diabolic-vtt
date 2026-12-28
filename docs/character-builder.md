# Character Builder without a game

The guided builder on a page of its own: `/characters.html`, linked from the first screen (**Character Builder: make a hero without a game**). No game has to be running, and no name, code or DM is needed.

## Using it

- **Make a new hero** opens the same guided builder as in a game: race, class and levels, abilities, background, equipment, spells. **Save** puts the hero in **Your heroes**.
- Each hero has **Open** (go on building), **Save as file**, **Picture**, **Copy** and **Delete**.
- **Bring in a hero file or sheet PDF** reads a [hero file](hero-files.md) or a filled-in [character sheet PDF](sheet-pdf.md). You see who it is, and what is missing, before it is added. Nothing is replaced: a different hero with the same identity comes in as a copy.

To play a hero: join a game on the same device and browser, choose **Load a saved hero**, then **From the Character Builder**. The server checks the hero like any hero file and adds it to its saved heroes. From then on the hero in the game and the one on this page are two: a change to one does not reach the other. On another device, use the file.

The same page can be made into [one file that needs no server](character-builder-file.md).

## Where the heroes are

In this browser, on this device. Nothing is sent to the server until you bring a hero into a game. Clearing the browser's data deletes them, so save each hero as a file too. A browser that lets the page keep nothing (some private windows) says so, and the hero is gone when the page closes unless you save the file.

Anyone who uses the same browser sees the same heroes.

## What it offers

The free rules (SRD 5.1), and what you add yourself under **Add your own...**. Your own entries stay in this browser and go along with a hero that uses them. The options of a campaign or of a table are known only in that game.

## For developers

- `app/client/characters.html` and `characters.js`: the page and its list.
- `app/client/characters-host.js`: the few names `builder.js` expects from a game, and the option lists worked out in the browser from `/srd/` with the server's own `rules-catalog.js`.
- `app/client/hero-shelf.js`: the heroes in IndexedDB (`diabolic-vtt-heroes`; stores `heroes` and `lists`). The game's page reads the same store. It is not a copy of the server's data and holds nothing of a game.
- `app/client/hero-file-card.js`: what a file holds, shown before it is taken in; shared with **Load a saved hero**.

`builder.js` asks `BuilderLists` for its lists when it is there, and the server when it is not.
