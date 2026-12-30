# The DM's modes and map cards

The DM's screen has three ways of working: **Play**, **Build** and **Combat**. They change what comes first on the screen,
nothing else: switching sends nothing to the server, so no game, encounter, token, hidden thing or player changes with it.
The switch sits above the map beside Measure, Dice and Find. Players never see it (`dm-modes.js`).

| Mode | Opens | Comes first in the Scene panel |
| --- | --- | --- |
| **Play**: run the campaign and talk to the players | the Chat tab | Start here, Groups and lairs, the Campaign tracker, This room, Events, Library, Party, Reference |
| **Build**: maps, tokens, characters and encounters | the Map tab in Build (the Map Builder) | the Campaign tracker (where an encounter is built), Groups and lairs, This room, Reference |
| **Combat**: initiative, turns, attacks and rolls | the Combat tab | Run this encounter, Monster combat, Ask a hero to roll, Dice and Checks, This room |

- The Scene panel's other sections sit below a divider. **Show the other tools** and **Fold the other tools** open and
  close them; a button that opens the Scene panel at a folded section (This room notes, an event, a reference note, the
  Combat tab's Scene panel buttons, an area card's roll) unfolds them first.
- The Map tab's own **Play | Build** follows the switch, and the switch follows it: Build is Build in both; Play or Combat is
  Play in the Map tab. Opening the Map Builder in any way turns the switch to Build.
- A Create session always has Build. A game being played has it after the DM presses **Change this room** in the Map tab, until
  **Back to playing** or until the page is loaded again ([how](map-builder-guide.md#in-a-game-being-played)).
- The mode and the fold are remembered on this screen. Tokens, sheets and characters stay where they were (the Tokens and
  Characters tabs).

## Combat by itself

When initiative starts in the room on screen (Ask players to roll initiative, Roll initiative for everyone here, or a
fight's own start), the screen turns to **Combat**. When that fight ends, or the DM goes to a room without a fight, it goes
back to the mode the DM had. A mode the DM chooses during the fight stands. A fight that was already on in a room the DM
goes to does not switch anything.

Settings → **Turn to Combat when a fight starts in the room on screen** switches this off. On or off, the **Combat** button
is marked in gold while a fight is on in the room on screen, as the Combat tab is.

## The encounter workspace follows the room

The Scene panel names the room on screen and its lair at the top. When the room on screen or its lair changes, what was
prepared for the old room and not sent is cleared: the roll request's purpose, DC, skill, kind, ability and mode, the
amount for damage and healing, a chosen room check, the Dice and Checks purpose and the status lines under them. Requests
that were sent and their results, the fight, hit points and conditions, the roll history and the campaign's records are
the server's and stay.

## Map cards: a door, a light, a terrain area

Click a thing on the map and its card opens where the token card opens, in the same look. One card is open at a time:
choosing a token closes it, and going to another room closes it. Opening a card changes nothing; only its buttons act.
Escape or ✕ closes it.

| Thing | On the map | Card |
| --- | --- | --- |
| Token | the token | the token card, as before |
| Door | the round door marker | Open or Close, Lock or Unlock, and for a secret door **Reveal secret door** (players see it as a door from then on). Shift+click on the marker still locks or unlocks at once, and Enter or Space on it still opens or closes it. |
| Light | the numbered light marker | Put out or Relight, and **Reset room lighting** (asks first) |
| Terrain area | a small marker in the middle of each saved area (! for a hazard) | what it is (hazard, difficult ground, obscured, raised or sunken ground, stairs or ramp), the rolls that fit it, and **Edit in the Map Builder** |

The rolls an area offers are only those that apply: a hazard a Dexterity saving throw, obscured ground a Wisdom
(Perception) check, a sheer drop or rise of 10 feet or more a Strength (Athletics) check. Difficult ground, stairs and
ramps offer none. Choosing one fills in **Ask a hero to roll** in the Scene panel; the DM chooses the hero and the DC and
sends it. **Edit in the Map Builder** turns to Build and opens the Map Builder with that area selected.

The area markers sit under the tokens, so a token standing on one is still picked up and moved as usual. The markers are
the DM's alone, like the door and light markers; they are hidden while the Map Builder is open, while measuring or placing
a pin, and while the DM sees the map as a hero.

The buttons use the requests the Map tab already uses: a door through the room setup save (the same as Shift+click), a
light through the room lighting request, a roll through the roll request form. No new server action was added.
