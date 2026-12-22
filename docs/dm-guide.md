# The DM's step-by-step guide

A campaign pack may bring `content/dm-guide.json`. With it, the DM's left panel shows one short step at a time, in the campaign's order: where it happens, what to read aloud, what to do, and the fight if there is one. **Back** and **Next step** move through it, the list at the top jumps to any step, and **More** shows every other tool of the panel. Each group keeps its own place, saved with the game. Without the file the panel is as before. Players are sent none of it.

Each button goes to the feature it names (the map, the travel map, an event with its read-aloud and checks, the monsters, initiative, monster attacks, a roll, giving a thing or a picture to chosen heroes, a note), marks it for a moment and leaves **Back to the guide** on screen. Feature names written in a line (Combat, Map, Tokens, Characters, Chat, Dice, Travel map, initiative, Monster combat, Ask a hero to roll, Events, Notes, Groups) and the fight's creature names are links that do the same. Buttons and links only take the DM there; what is sent or rolled is still the DM's own press.

In a fight the step lists the monsters standing on its map, offers to show the hidden ones, and says what each named creature does on its turn, from the pack's creature profiles.

The file's shape and button types are described at the top of `app/engine/dm-guide.js`. Read-aloud text is taken from the campaign's room lines, events or notes, so it is written once. A game reads its own pinned copy of the campaign.
