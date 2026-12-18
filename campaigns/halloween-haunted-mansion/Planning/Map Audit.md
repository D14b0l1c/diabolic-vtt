---
campaign: "[00 Campaign Home](../00%20Campaign%20Home.md)"
type: "planning"
audience: dm
---
# Map Audit

**DM only.** A check of every room of the campaign: who and what the notes say belongs there, what the game puts there for the DM and for the players, whether a party split into groups works there, and what was wrong. December 2026.

## How it was checked

- **Files.** Each lair note against its monster note, the Monster List door table, the Essence handout, the Location notes, `content/room-scenes.json`, `content/room-checks.json`, `content/counterplay.json`, the shipped room setup in `content/map-configs`, the monster profiles and token pictures, the storyline clue table and the DM Walkthrough.
- **On a running game.** The app's tests run the shipped campaign on a test server:
  - `campaign-play-through` plays every room once with the whole party.
  - `halloween-split-play-through` checks two things. First, for every room, what the DM is given and what a player may load before and after the game reveals it. Second, a split party: two groups go through two doors of the Devil's Die at once and then rejoin in the hall.

## What holds in every room

- **Monster.** Each lair has exactly one monster. Its note, token picture, profile and Essence all agree. The door with the lair's number leads to it. The game places a d4 of that monster per group, hidden, at the locked level.
- **Hall.** No monster lives in the hall. The villain is placed there, hidden, only at the summoning.
- **Notes and data.** Each room has its note, its scene (the players' line, the DM's summary and the arrival squares) and its room setup. Each lair has its checks.
- **Essences.** Twenty lairs give twenty different Essences, and each has its card picture.
- **What a player can load.** Until the game reveals it, a player can load nothing of a lair:
  - not its map, its note, its monster's note or picture, or its Essence card;
  - never the campaign's data files (scenes, checks, counterplay, candy).
- **After a reveal.** Once a group is sent into a lair, its players can load that map. Once a monster is shown, they can load its picture. Notes and the Essence card stay the DM's.
- **Leaving.** Every lair has sealed exits. Nobody leaves until that lair's monsters are down.
- **People.** The game never places Alistair Drevan or Shadeclaw. The DM drags their tokens (NPC tokens) into the hall. Their pictures reach the players only once shown, and their notes stay the DM's.
- **The lair's "clue".** It is its Essence. The five storyline clues come from bottled-Essence milestones, not from a particular lair.

## The split party

Tested on a running server:

1. The DM puts Hero A (with a companion) in group 1 and Heroes B and C in group 2.
2. The Devil's Die sends the two groups through two different doors: in the test, the Demon Inferno Pit and the Mummy Cursed Tomb.
3. Each door's group is sent in, and the companion goes with its hero.
4. Opening a lair group accepts only that door's complete group and that lair's monster.
5. Each lair gets its own group's d4, hidden.

What each side is sent:

- **The groups are separate.** With vision on, each group's players get only their own room: its tokens, their sight and their explored squares. They never get the other group's room, even a monster revealed there, and never a hidden monster.
- **Initiative.** Each room has its own fight. A player rolls in their own room's fight, and a full round in one room leaves the other untouched.
- **Sealed exits.** They hold for each group separately. The first group to win can go back to the hall while the second is still held. Moving the whole party is refused while any group is held.
- **Rejoining.** Once both lairs are cleared, the party is moved to the hall and is one room and one fight again.

**Engine fix.** Opening a lair group after its heroes had already gone through their door refused the companion's token as "unrelated". This is fixed in the app, with its own test.

**Vision (fixed in the app, ruling 2026-12-17).** With vision off, a player's screen used to be sent the shown tokens of every revealed room, the other group's included; only the drawing kept them out of view. Now a screen playing a hero is sent only the rooms its player's heroes are in, whatever the vision setting. A screen with no hero chosen (the table view) still gets every revealed room. A new game of this campaign now starts with vision on, and the DM's Guide has a section, "Vision and a split party", on using it.

## Room by room

In every lair the game places the lair's monster for the DM, hidden, with its profile, token, checks and scene. A player gets the scene line from the DM, the map once sent in, and a monster's picture once it is shown. Unless a room says otherwise, a split group works there as tested above, because every lair has sealed exits and its own fight.

### 00 Start (the hall)

- **The notes say:** Alistair Drevan, Shadeclaw, the candy bowl, the handless clock, the altar and the Devil's Die. Umbraeth appears only at midnight.
- **What the game puts here:**
  - For the DM: the hall's scene and the villain's place. No monster and no checks.
  - For players: the hall's map from the start.
- **Split group:** this is where groups come back and rejoin. It worked.
- **Fixed:**
  - The note said a lair's door locks "until the Essence is taken". It now says "until every monster there is defeated", as everywhere else.
  - The token table had seven blank rows. It now lists Alistair, Shadeclaw, the altar, the Devil's Die, and Umbraeth (placed hidden by the game: do not add a second token).
- **Fixed (ruling 2026-12-17):** Umbraeth's squares. The hall note and the Final Encounter note said columns 14–15, rows 12–13, over the altar. They now say columns 14–15, rows 11–12, immediately north of the altar, where the game places him.
- **Open:**
  - The scene's DM line lists "candy roll, vials", but the note has vials before the candy roll.
  - The notes do not say what an early group does while the other group is still out. Only Campaign Clock and Progression says it.

### 01 Banshee Phantom Courtyard

- **The notes say:** Banshees. The voices, the wailing spirits and the statues are scenery.
- **Essence:** in the funeral urn.
- **Fixed:**
  - The reward now follows the cleared lair. Releasing the Essence is not a separate condition, per the 15 December ruling.
  - The blank token rows now list the haunted lantern, the locket (twist only) and the cracked lantern (repeat visits only).
- **Open:** the scene says "lanterns go dark", but the note has one haunted lantern.

### 02 Vampire Lair

- **The notes say:** Vampires, including the hostess. The banquet guests, dancers and bats are scenery.
- **Essence:** the goblet in the north-west coffin, behind two doors that appear only in darkness.
- **Fixed:**
  - The reward rule, as in 01.
  - The Dawn draught twist spoke of a cracked window, but the room has none. It is now a crack in the wall.
- **Open:**
  - Say the banquet guests are scenery.
  - When more than one Vampire is rolled, say the first one is the hostess.

### 03 Werewolf Hunting Grounds

- **The notes say:** Werewolves. The wolves and the "something breathing" are scenery.
- **Essence:** the ember in the X-braced crate.
- **Fixed:**
  - The reward rule.
  - The scene said every hero chooses in the Hunt. It now says the group chooses one action and one lead hero rolls, as the note does.
  - An empty skill in the Hunt trap check was removed.
- **Open:**
  - The repeat snare (Hunter's Revenge) has no check row.
  - The note says neither path has a door, but the room setup has a closed door on the north-east path.
  - The read-aloud mentions a mitten that exists only in one twist.

### 04 Mummy Cursed Tomb

- **The notes say:** Mummies. The painted mummy, scarabs and voice are scenery.
- **Essence:** amber dust in the west canopic jar.
- **Fixed:**
  - The reward rule.
  - The blank token rows now list the relic, the bag (scenery, not the storyline's clue bag) and the repeat-visit burial vessel.
- **Open:**
  - The scene puts the sand blast "beside the south-east seal"; the note puts it on the burial vessel.
  - The check is named "Consecrated altar", but the note says there is no altar.

### 05 Zombie Graveyard

- **The notes say:** Zombies. The costumed zombie is one of the rolled ones; the grasping hands are scenery.
- **Essence:** the grey heart under the north-east sarcophagus lid.
- **Fixed:** the reward rule.
- **Open:**
  - "Gravedigger variant" is never explained.
  - The loose-soil terrain covers one square, but the text gives a larger area.

### 06 Ghost Haunting Chamber

- **The notes say:** Ghosts. The child's voice is one of them; the painted spirits are scenery.
- **Essence:** the snow globe in the toy crate, behind a door that appears only in darkness.
- **Fixed:** the reward rule.
- **Open:**
  - Say which Ghost speaks when several are rolled.
  - The token table lacks the haunted toy and the repeat jack-in-the-box.

### 07 Witch Ritual Chamber

- **The notes say:** Witches. The hand, toad and brooms are scenery; the voodoo doll is an object.
- **Essence:** the jar inside the crystal globe.
- **Fixed:** the reward rule.
- **Open:**
  - The seal text speaks of a hero dropping through the trapdoor early, but the trapdoor appears only at the end.
  - The shrine gate rows differ in two places.
  - The scene gives "near" places where the note has exact squares.

### 08 Grim Reaper Crossroad

- **The notes say:** Grim Reapers (Large). The friendly lost soul (one twist) only talks; the souls and voices are scenery.
- **Essence:** the black grain in the lone north-west urn.
- **Fixed:**
  - The reward rule.
  - The blank token rows now list the hourglass, the three seals and the consecrated stones.
  - The storyline clue table put the clue at the hourglass. It now says the south-east headstone, as the note does.
- **Open:**
  - The clue headstone is given as row 18 in some places and rows 16–18 in others.
  - The players' line says the hourglass whispers names, but it is inert without its twist.

### 09 Haunted Doll House

- **The notes say:** Haunted Dolls. The empty vessels are objects; the voice is the Dolls'. "Ghost" is used only as a comparison.
- **Essence:** the heart in the teapot.
- **Fixed:**
  - The reward rule.
  - Step 4 told the players about the tether before they had found the threads, and at every level. It now waits for the threads and says the tether is dormant below level 7.
  - The clue table now says the east cabinet.
- **Open:** the note has no token table, and the vessels have no picture.

### 10 Headless Horseman Haunted Stable

- **The notes say:** Headless Horsemen. The ghost horses are scenery; the steed is part of the rider.
- **Essence:** the spur in the tangled harness.
- **Fixed:** the reward rule; the clue table now says the tack room.
- **Open:** the counterplay steps could use the horses' names.

### 11 Demon Inferno Pit

- **The notes say:** Demons only.
- **Essence:** the coal in the large fire bowl.
- **Fixed:** the reward rule; the stale "Essence artwork is not yet present" line is now the card picture.
- **Open:**
  - The scene ties the lava-fall rescue to a twist, but the note applies it always.
  - Notes from past review rounds are left in the text.

### 12 Skeleton Bone Crypt

- **The notes say:** Skeletons. The seated skeleton behind the altar holds the Essence and is not a monster. "Zombies" is used only as a comparison.
- **Essence:** the bone key.
- **Fixed:**
  - The reward rule, the art line, and the clue table (now the altar slab).
  - The scene placed Skeletons in the wall niches, which cannot be entered, and "circling" the north door, which is a solid wall. It now uses the note's aisle, bone banks and altar square.
  - The bone rain area now uses the aisle squares the note gives.
- **Open:** the exit is called the "bone-key arch", but the bone key is the Essence.

### 13 Frankenstein Lab

- **The notes say:** Frankenstein's Monsters.
- **Essence:** the copper heart in the north-west tank.
- **Fixed:**
  - The reward rule and the art line.
  - The read-aloud and the players' line showed the giant rising toward the mask. The note keeps it out of sight behind the console, and in one twist it stays dormant. They now say "straps creak and something heavy stirs".
- **Open:**
  - Only three starting squares are given, for up to four Monsters.
  - One start square overlaps the east cot.

### 14 Ghoul Cold Storage

- **The notes say:** Ghouls.
- **Essence:** the silver fork under the frozen sheet.
- **Fixed:**
  - The reward rule and the art line.
  - The scene said "printed bodies are inert", but the note says no bodies are drawn. The phrase is removed.
  - The clue table now says the south station.
- **Open:** the healing rations of Savage Hunger are not in the scene.

### 15 Goblin Barracks

- **The notes say:** Goblins. The talking goblin is a rolled one: reveal that token when it speaks.
- **Essence:** the pouch in the hidden south-west room.
- **Fixed:**
  - The reward rule and the art line.
  - The scene put a tripwire by "broken stairs". It now uses the note's two squares, the second by the broken ladder.
  - The repeat chest trap shared the name "The Last Laugh" with room 17's puzzle. It is now the Prank Chest.
- **Open:** the scene does not say how the hidden door is found: put out the light near it.

### 16 Scarecrow Field

- **The notes say:** Scarecrows. "Witch" and "Black Cat" are only the masks of the painted scarecrows. Do not use those tokens here.
- **Essence:** the black button in the straw sacks of the hidden shed.
- **Fixed:** the reward rule, the art line, and the clue table (now the shed porch).
- **Open:**
  - The room setup has no lights, so lighting the lanterns is narration only.
  - The burning-field squares differ between the scene and the note.

### 17 Sinister Clown Tent

- **The notes say:** Sinister Clowns; the announcer is one of them. The balloon animal is a prop.
- **Essence:** in the giant mask.
- **Fixed:** the reward rule, the art line, and the clue table (now the south-east prize booth).
- **Open:**
  - An internal "flag for audit" remark is left in the text.
  - The laughing gas timing is missing from the scene.

### 18 Black Cat Library

- **The notes say:** Black Cats. The cats in the players' line, the shadows and the reflection are scenery.
- **Essence:** in the bookcase sticking out from the west wall.
- **Fixed:** the reward rule and the art line.
- **Open:** the scene's "northern bookcase on the west wall" should give the squares.

### 19 Pumpkin-Headed Monster Patch

- **The notes say:** Pumpkin-Headed Monsters. The scarecrow on the post is scenery, not the Scarecrow monster.
- **Essence:** the glowing seed inside the inner south-east jack-o'-lantern.
- **Fixed:**
  - The read-aloud and the players' line showed the figure lifting the glowing seed, which is the Essence. That gave it away. They now say "something tall shifts among the tangled vines".
  - The clue table said "beside a glowing seed". It now says the west crate.
  - The reward rule and the art line.
- **Open:** the monster's start square sits inside the scarecrow's area.

### 20 Troll Cave

- **The notes say:** Trolls; the speaker is one of them.
- **Essence:** the self-repairing stone in the small clay pot.
- **Fixed:**
  - The reward rule and the art line.
  - The scene listed the sour tip and the hot-stew tip as two uses. It now says one pot, one tip, and acid once the three jars are in, as the note does.
- **Open:** one jar square and the Troll's start square sit on blocked squares (the log pile and the big boulder).

## For every lair (open)

- **Summoned allies (fixed, ruling 2026-12-17).** Lair Scaling now has one shared stat block for every summoned ally (levels 13 and up), with its values at L13, L16 and L20, how it acts, when it disappears, and its stand-in token: the game's plain minion token or any spare marker. No art was made. Every lair, monster note and stat block that said "normal summoned-ally stats" links to it. Lair level caps are unchanged.
- **Release checks (fixed, ruling 2026-12-17).** `room-checks.json` has a "Release the Essence" row for the 15 lairs whose note gives a check (and the fire bowl backlash save in 11). The other five (12, 13, 15, 16, 20) release their Essence with a plain action and no roll (ruling, design review 2026-12-17).
- **Scaled twist saves (fixed, ruling 2026-12-17).** The app's `monster` difficulty works the DC out from the lair monster's profile at L, so `room-checks.json` now holds the twist rolls that use it: 20 saves in 04, 05, 06, 07, 09, 10, 11 (with the lava fall), 12, 13, 15, 16, 17, 18 and 19, and three checks (the 05 grave and 15 net escapes, and the 16 Investigation that finds the Scarecrows). Left out: the Troll Stew and Sour Stew saves in 20 (the Troll saves, not a hero), Freezer burn in 14 (already an easy row), and twists with no roll.
- **Props.** No prop has a picture. Say once, in the DM's Guide, to use any marker.
- **Jargon.** A first-time DM meets terms that are never explained: committed group, sum matching destinations, highest unique bottled milestone, reunion fallback, and the "existing" in "existing medium check". A short glossary would help.
