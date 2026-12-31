# Community Homebrew

Homebrew for Diabolic VTT by creators who share their work with the 5e community: magic items, spells, creatures and more, ready to add to your game. Each creator has said yes to their work being part of Diabolic VTT. If you like something, follow the person who made it.

## Creators

### Icearrow Games

D&D 5e homebrew: magic items with a story of their own, posted as item cards with art.

**In the collection:** 63 magic items, among them 11 rings, shields, cursed armor, blades and a poison.

- [Instagram](https://www.instagram.com/icearrowgames/)
- TikTok: @icearrowgames
- [Patreon](https://www.patreon.com/Adventurers)
- [Kickstarter: No More Random Magic Items](https://www.kickstarter.com/projects/maci/no-more-random-magic-items)
- [Threads](https://www.threads.com/@icearrowgames)
- [X (Twitter)](https://x.com/foreverDnD)
- [All their links](https://allmylinks.com/icearrow-games)

If you like their work, support them on [Patreon](https://www.patreon.com/Adventurers).

### Dungeon Masters Lair

Magic items, spells and monsters for 5e, posted as finished cards and stat blocks, and adventures and supplements on DMs Guild.

**In the collection:** 158 magic items, 79 spells from cantrips to 9th level, and 99 creatures up to challenge rating 18.

- [Instagram](https://www.instagram.com/dungeonmasterslair/)
- [DMs Guild](https://www.dmsguild.com/en/browse?author=%22dungeonmasters%20lair%22)
- [Threads](https://www.threads.com/@dungeonmasterslair)
- [All their links](https://linktr.ee/dungeonmasterslair)

If you like their work, support them on [DMs Guild](https://www.dmsguild.com/en/browse?author=%22dungeonmasters%20lair%22).

### The Forgotten Guild

A Dungeon Master of 25 years who shares epic builds, magic gear and wild lore, with boss fights that come in phases.

**In the collection:** 7 magic items (potions, a hat and more), 4 spells of 3rd to 6th level, 20 creatures up to challenge rating 17, 2 species (Arcanid and Mothkin), 2 subclasses (Slayer and Oath of the Void) and an encounter hook, The Black Pipes.

- [Instagram](https://www.instagram.com/theforgottenguild/)

If you like their work, support them by following and sharing their posts on [Instagram](https://www.instagram.com/theforgottenguild/).

## Available collections

| Creator | What is in it | Version | File | SHA-256 |
| :--- | :--- | :--- | :--- | :--- |
| Icearrow Games | 63 magic items | 1.0.0 | [collection.json](icearrowgames/collection.json) | `adde093110d4046413f65cff3fe04a537f9279a9323570a0cf75367cab99a250` |
| Dungeon Masters Lair | 158 magic items, 79 spells, 99 creatures | 1.0.0 | [collection.json](dungeonmasterslair/collection.json) | `3377449ede14397588e82dcc61d42dc4f25c6df8a27ae057c82bca8a8177ea0e` |
| The Forgotten Guild | 7 magic items, 4 spells, 20 creatures, 2 species, 2 subclasses, 1 encounter hook | 1.0.0 | [collection.json](theforgottenguild/collection.json) | `aa835c30ae0046fbe8fb97bcdd9993e118e235636bf73426130bdcd08efdc462` |

They are written for the 2014 rules of the fifth edition. Some newer posts use words of the 2024 rules; those are left as the creator wrote them. The original cards and art are in each creator's folder as smaller web copies ([Icearrow Games](icearrowgames/original-cards/README.md), [Dungeon Masters Lair](dungeonmasterslair/original-cards/README.md), [The Forgotten Guild](theforgottenguild/original-cards/README.md)), with the creator and the original post beside each. The game shows them under each entry, with the creator's name and the post ([how](../docs/workshop.md#the-creators-pictures)).

## Add homebrew to your game

1. Switch on the Workshop: put `DVTT_WORKSHOP=1` and `DVTT_WORKSHOP_STORE=1` in `.env` and run `docker compose up -d` ([more](../docs/workshop.md)).
2. Open a creator's **collection.json** in the table above and press **Download raw file**. If you downloaded Diabolic VTT as a whole, you already have it in the `homebrew` folder.
3. In your game, as the DM, open the **Characters** tab, then **Homebrew**, and choose the file.
4. Look through what is in it, untick what you don't want, and press **Install**.
5. It is in every game now, under the creator's name. **Browse by creator** in the same panel shows everything in it.

Bonuses that always count, such as +1 to attack and damage, are filled in for you. Everything else an item, spell or creature does is in its text, for the table to read and play.

## Who owns it

Third-party homebrew remains the intellectual property of its respective rights holders, is included with permission, is not covered by Diabolic VTT's MIT or CC BY-NC 4.0 licenses, and will be withdrawn from official distribution at the creator's request, although historical Git copies, forks and previous downloads may remain. Each folder has a `LICENSE.md` that says so for its creator.

Every entry names its creator and links to the original post. Things that belong to another game, book or brand are left out.

## Share your own

Do you make 5e homebrew and want it here? [Open an issue](https://github.com/D14b0l1c/diabolic-vtt/issues) and say where your work can be seen. Only the creator can say yes to their own work, and you keep all your rights. The [homebrew guide](../docs/homebrew-guide.md) shows the file format, if you want to make the collection yourself.
