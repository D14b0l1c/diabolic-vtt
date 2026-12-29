# Improvised actions: "Try Something Cool"

A player can try what no listed action covers: swing from a chandelier, kick an elf over a railing, throw snow in a snowman's eyes. It works in every campaign and needs no internet and no AI: rules and the DM decide, the server rolls.

| Part | What it is |
| --- | --- |
| Improvising an action | An official rule of the SRD 5.1 (page 93; contests as models for improvised ones, page 96) |
| "Rule of cool" | An optional way to play, never automatic: a good idea still needs its roll |
| The button **Try Something Cool** | Made for Diabolic VTT |
| Suggestions from things on a map | Made for Diabolic VTT, built on the rules named below |

## For a player

1. Press **Try Something Cool** under **My hero**, or on the card of a creature.
2. Choose to whom, and say what your hero does. Or pick one of the ideas.
3. Each idea shows its roll, its cost, what happens if it works and if it does not. **Do it** rolls.
4. Words nobody has a ruling for go to the DM with **Ask the DM**. The answer comes back to the same card, and you decide whether to go through with it.

The cost is spent whether it works or not. In a fight it needs your turn, your reach, a clear line and enough movement, as every action does. A push, an attack or anything that hurts starts a fight first when there is none.

## For the DM

A question opens a panel with a first proposal: the skill the words sound like, a medium difficulty, one action. **Approve**, **Change it**, or **No**, with a word to the player if you like. The panel says how likely it is to work for that hero, and [how strong it is](#how-strong-is-a-ruling). You can keep a ruling, so that every hero can choose it from then on.

What a ruling is made of:

| Part | Choices |
| --- | --- |
| Resolution | ability or skill check, contest, attack roll, saving throw, no roll |
| Difficulty | 5, 10, 15, 20, 25, 30 (very easy to nearly impossible, SRD page 77), or your own number |
| Dice | normal, advantage, disadvantage |
| Cost | action, bonus action, reaction, movement, one attack; and feet of movement beside it |
| Target | creature, object, terrain, the hero |
| If it works, if it fails | damage, pushing, getting there, a condition, a fall, a shaky or an easier next attack, a change to the thing, your own words |
| How often | once, once per encounter, repeatable |

### How strong is a ruling?

Under the numbers you read what one try does on average, beside what the same hero's own attack does to the same creature: "About as good as an attack: the hero's own Longsword (2 attacks) does 14.9." The hero's side is the best attack row of the sheet with all its attacks, critical hits counted, without extras such as Sneak Attack. The creature's side is its real armor class, saves, skills and resistances. With no creature chosen, armor class 14 and +2 stand in.

A condition is told beside the damage with its chance and its length, never turned into damage: what being prone is worth depends on the fight, so you judge that. A bonus action, a reaction or movement is marked, because it comes on top of the attack. It is one try against one creature: friends and enemies who stand near are not counted, and the [fight simulator](roadmap.md#improvised-actions) does not choose improvised actions.

**Combat tab, Improvised actions** holds the rest:

- **On this map**: things heroes can use here. Give one a kind, a name, its numbers and its place on the map. Marks with a star show where they are; a dashed one only you know of. Things drawn in a room are here by themselves (below); take one away, or put it back.
- **Rulings**: those built in and those of your homebrew, which you can take away, and your own. **Copy to my homebrew** puts one of your own into the [Homebrew Builder](homebrew-builder.md), for other games and campaigns.
- **Settings**: when you are asked, what happens without a DM, whether things are used up, the six difficulties, half successes, whether things drawn in a room can be used by themselves, and protection of class features.
- **What was tried**: each ruling with its roll and outcome. The chat has the same.

All of it is kept in the saved game. **Save it in the campaign** puts it into this game's copy of the campaign (`content/improvised-actions.json`); from there it can go [into the library](campaign-creator.md#into-the-library). The server's first game plays the mounted campaign itself, which cannot be changed.

## What is built in

| Ruling | How it is resolved | From |
| --- | --- | --- |
| Push it back | Athletics against Athletics or Acrobatics, for one attack; 5 feet away, at most one size larger | SRD page 96, shoving |
| Throw what is at hand | an attack for 1d4, 20 feet | SRD page 65, improvised weapons |
| Distract it | Deception against Insight; its next attack has disadvantage | Diabolic VTT |
| Throw dirt in its eyes | Dexterity save; its next attack has disadvantage; once per encounter | Diabolic VTT |

| Thing on a map | What it allows |
| --- | --- |
| Something to swing from | swing across (Acrobatics 15); swing at a creature and knock it prone (a contest) |
| A drop | push a creature over it: the shoving contest, then the fall, 1d6 for each 10 feet |
| Fire in something | knock it over (Athletics 12): damage to everyone within 5 feet, half on a Dexterity save; once |
| Something that can fall | bring it down on whoever is under it; once |
| A gap | leap it by the jumping rules (page 85): no roll within your hero's jump. Beyond it an Athletics check, harder by 1 for each foot, which is this table's own number |
| Something slippery, something to throw over a creature, something loud | falling over, a round without sight, a distraction |
| Something else | your own ruling |

Damage written as `setback`, `dangerous` or `deadly` follows the hero's level (SRD page 196).

### Things drawn in a room

A room made in the Map Builder brings its things along when it is published: a drawn chandelier or vine can be swung from, a brazier, torch, lantern or campfire knocked over, a bookcase or statue brought down, a barrel or rug made slippery, a net, curtain or tapestry thrown over a creature, a bell or gong sounded. The name of the piece decides, at most 60 for a room. A hero is offered those within 60 feet that they can see, and of several alike the nearest one that is not used up. The pieces that come with chosen surroundings count too, such as the barrels of a town. Small fires do 1d4. Change one and your version counts; the drawing stays as it is. Rooms published before this need publishing once more.

### Rulings from the Homebrew Builder

A **Campaign rule** has the field **Ruling for Try Something Cool**, one part on each line (or `|` between them):

```
Roll: Athletics, DC 15
Costs: 1 action
On: creature within 5 feet
Works: 1d6 bludgeoning damage; prone
Fails: hero prone
Often: once per encounter
```

**Roll** can also be `Athletics against Acrobatics`, `Dexterity save, DC 13`, `Strength attack` or `none`. Add the rule to a game or a campaign and every hero there is offered it. Imports from a file or PDF read the same lines ([import formats](import-formats.md)).

## Without a DM

Rulings that exist decide: the built-in ones, those of the things on the map, and those the campaign or the DM wrote. Words that fit none of them stay open until the player picks a ruling or a DM comes. The game never makes up an effect for them.

## What it never does

- Nothing succeeds because it sounds good.
- It does not give away class features or spells: stunning, charming, invisibility, an instant kill. A DM can allow it all the same and is told first.
- A thing that was used up stays used up, also after a restart, until the DM sets it back.
- Players are not told of a thing only the DM knows.
- A player is not offered an attack or direct damage against another hero or an ally. A push is, and a fire catches friends who stand near it. A DM can rule that it hurts a friend; the damage then goes to that hero's sheet.

## In code

| File | What it does |
| --- | --- |
| `app/engine/improvised-actions.js` | what a ruling is, reading and checking one, the kinds of things, matching words, chances |
| `app/engine/improvised-play.js` | the table: what can be done now, the questions, carrying a ruling out |
| `app/engine/improvised-simulate.js` | how strong a ruling is, counted exactly, beside the hero's own attack |
| `app/engine/scene-compile.js` | which drawn things of a room can be used (`usable` in its [room setup](map-configuration.md)) |
| `app/client/improvised.js`, `improvised.css` | the player's card, the DM's panel and dialog |

A campaign's file: `{ "version": 1, "settings": {}, "actions": [ruling], "things": { "<map name>": [thing] } }`. A ruling: `{ "name", "kind", "skill" or "ability", "vs", "dc", "mode", "cost", "feet", "target", "range", "success", "failure", "partial", "repeat", "words" }`. What cannot be read is left out, said in the server's log and named by the Campaign Creator's check.
