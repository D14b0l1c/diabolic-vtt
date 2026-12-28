# Character Builder

A tool of its own at `/characters.html`, linked from the first screen (**Character Builder: make a hero without a game**). Make, change, save and export heroes with no game running. A hero stays on its own, or goes into a campaign or a game when you choose.

## Using it

- **Make a new hero** opens the same guided builder as in a game: race, class and levels, abilities, background, equipment, spells. **Save** puts the hero in **Your heroes**.
- **Bring in a hero file or sheet PDF** reads a [hero file](hero-files.md) or a filled-in [character sheet PDF](sheet-pdf.md). You see who it is, and what is missing, before it is added. Nothing is replaced: a different hero with the same identity comes in as a copy.

Each hero has these buttons:

| Button | What it does |
|---|---|
| **Open** | Change anything: class and level, abilities, equipment, spells, story and notes. A hero of the guided builder opens there. A hand-filled one, or one from a PDF, opens as a sheet with every box open; its hit points and attacks follow a new level. |
| **Rename**, **Copy**, **Picture** | A copy is a hero of its own. |
| **Save as file** | The whole hero, for another server or to keep. |
| **Add to a campaign or game** | See below. |
| **Delete** | Asks first. A hero in a game, in a campaign or in a file stays there. |

The same page can be made into [one file that needs no server](character-builder-file.md).

## Where the heroes are

**On this server**, with the [saved heroes](saved-heroes.md): the heroes you make here and the heroes that are played are one list, and **Load a saved hero** in every game offers them. A player whose game asks for a join code types it once on the page. Where the DM dashboard has a passphrase, open the dashboard in the same tab first to use the page as the DM.

**In this browser**, when the server cannot keep them for you: no join code yet, not signed in, or no server at all. They are on this device only, and clearing the browser's data deletes them. **Keep on the server** moves one over. The page says where new heroes go.

## Into a game or a campaign

- **The open game** has the hero at once, rested, with its token on the map.
- **A closed game** is not touched. The hero goes in when that game is opened, and its row says so until then.
- **A campaign you made** gets the hero as a ready-made one: a hero file in its `heroes` folder, exported with the campaign. In a new game of it, **Load a saved hero** offers it under **Ready-made heroes of this campaign**, and everybody who takes it gets a hero of their own. The file holds the whole sheet, notes included. A campaign holds 24. Built-in campaigns stay as they are.

## Changing a hero that is in a game

Such heroes are listed under **In the game now**, or say which games they are in. When you save, the page asks:

- **Change it in the game too**: the open game has the change at once, a closed one when it is opened. Hit points lost, used spell slots, conditions, coins and things from the party stay as they are.
- **Save as a new hero**: the hero in the game stays as it is.

If the hero was changed in the game while it was open here, the page says so and offers to save yours as a new hero. Nothing is overwritten.

## What it offers

The free rules (SRD 5.1), and what you add yourself under **Add your own...**. Your own entries are listed in this browser only, and go along with a hero that uses them. The options of a campaign or of a table are known only in that game.

## For developers

- `app/client/characters.html` and `characters.js`: the page and its list.
- `app/client/characters-host.js`: the few names `builder.js` expects from a game, and the option lists worked out in the browser from `/srd/` with the server's own `rules-catalog.js`.
- `app/client/hero-server.js`: the server's saved heroes, asked for without joining a game (`/api/saved-heroes`, [API](api.md)).
- `app/client/hero-editor.js`: the open sheet of a hand-filled hero.
- `app/client/add-to.js` and `add-to.css`: **Add to a campaign or game**, the same question for every builder page. `AddTo.open({ name, kinds, player, note, onPick })`.
- `app/engine/saved-heroes.js` (`change`, `wait`, `waitingFor`, `settle`): the store. `waiting` on a hero's record holds what goes into a closed game.
- `app/engine/campaign-heroes.js`: the ready-made heroes of a campaign.
- `app/client/hero-shelf.js`: the heroes in IndexedDB (`diabolic-vtt-heroes`; stores `heroes` and `lists`). The game's page reads the same store. It is not a copy of the server's data and holds nothing of a game.
- `app/client/hero-file-card.js`: what a file holds, shown before it is taken in; shared with **Load a saved hero**.

`builder.js` asks `BuilderLists` for its lists when it is there, and the server when it is not.
