# Homebrew of several DMs on one server

What a DM keeps on a server is private. Other DMs of the same server find and use it once its keeper has shared it, and never change or delete it. This holds for the installed collections of the [Homebrew panel](workshop.md) and for the things in the [builders' library](builder-library.md) (monsters, spells, items and the rest).

## Another DM

DMs can only be told apart where everybody signs in ([protected mode](security-model.md), `AUTH_MODE=protected`). At a trusted table everybody who is DM is the same DM: all of them see and change everything, and there is nothing to share.

The DM who runs the server, who signs in with `DM_PASSPHRASE`, opens **Sign-ins** on the DM's screen, types a name under **Other DMs** and presses **Make a sign-in code**. The code is shown once. The other DM types that name and code on the first screen and presses the DM's button. What was on the server before belongs to the DM who runs it.

- Only the DM who runs the server adds other DMs, gives them a new code and removes them.
- **Another DM is DM of every game on the server**, with its notes, backups and players. Give a code only to somebody you would hand your table to. Only the homebrew they keep is apart.
- Somebody who is removed is signed out at once. What they kept stays, what they shared stays shared, and adding the same name again gives it back to them. So give the name of somebody who left only to that person.

## Sharing

| | The DM who keeps it | Another DM, private | Another DM, shared |
|---|---|---|---|
| See it in the lists | yes | no | yes, with the name of its keeper |
| Use it in a game or a campaign | yes | no | yes |
| Make a copy of their own | yes | no | yes, from the builders' library |
| Change it, rename it, install a new version | yes | no | no |
| Share it, stop sharing it, delete it | yes | no | no |
| Save it as a file | yes | no | things of the builders' library, with the name of whose they are |

**A collection:** under **Installed collections**, **Share** and **Stop sharing** are beside each one you keep. **A thing in the library:** **Share with other DMs** is in its row, and above the list for all that are ticked.

- **Private is where everything starts**, also what is copied, brought in from a file or installed. A homebrew file may say `"sharing": "shared"`; that is its author's wish and opens nothing.
- **Shared ones are in the games.** An installed collection is [in every game by itself](workshop.md#in-every-game). While more than one DM signs in, that is so for shared ones only: sharing one puts it in the games that do not have it.
- **What it needs goes first.** A collection that needs a private one, or a pack with private things in it, is not shared silently: you are told what else that would show. The Homebrew Builder offers to share it along.
- **Versions.** Others see every version of a shared collection, and a new one of yours is shared as well. A game that has it stays on the version it uses until its DM chooses another. The library keeps one version of a thing; what was added to a game or a campaign is a copy and stays as it was.
- **Taking it back.** Nobody new can use it from then on. A game that uses the collection keeps the version it has, and copies that were made stay. The DM of such a game sees the collection there, so sharing cannot be undone for what is in use.
- **A copy is whole.** A copy of another DM's pack holds copies of that DM's things in it, so it does not change when they change theirs and goes on working when they stop sharing. A pack with a thing its owner keeps private cannot be copied.
- **Taking back a thing that a shared pack of yours holds** is asked about first: the other DMs could no longer use that pack.
- **Whose it is stays with it.** Author and license of a collection are shown and kept as before. A copy of another DM's thing in your library, and a file with it, says whose it was; a monster says so in a game too. Your own notes on a thing are never shown to others.
- **Installing the same file as another DM** makes a collection of your own beside theirs. Yours is compared with your own versions only.
- **Restoring a backup** gives a game back the collections that the DM who restores it may use. What another DM keeps private is named and left out, unless the game still uses it.

Not covered: drawn maps, saved heroes and campaigns are the server's, as before, and every DM of it sees them.

## For programs

Sign-ins of other DMs are under `/api/auth/dms`, a collection's mark under `/api/v1/workshop/sources/{sourceKey}/sharing` and that of library things under `/api/builder/sharing` ([API](api.md)). What a DM may not see answers like something that is not there; what they see and may not change answers 403 `NOT_YOURS`.

The server names each keeper itself, from the session: `dm` for the DM who runs it, `dm:<id>` for another. A request cannot name one. The mark of a collection is `content_sources.sharing`, that of a library thing `library_entries.shared` with its `owner`. `app/engine/workshop-library.js`, `app/engine/builder-library.js` and the queries in `app/storage/sqlite/content.js` hold to them.
