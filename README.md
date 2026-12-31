# Diabolic VTT

![Diabolic VTT — Your World. Your Rules. Your Table.](assets/diabolic-vtt-cover.webp)

<p align="center"><strong>Free to use · D&D 5E (2014) · Self-hosted · Offline or online</strong></p>

<p align="center">Follow Diabolic VTT: <a href="https://www.instagram.com/diabolicvtt/">@diabolicvtt (photos)</a> · <a href="https://www.tiktok.com/@diabolicvtt">@diabolicvtt (videos)</a></p>

## Your next adventure starts here

Play Dungeons & Dragons with your friends on a computer, tablet or phone. Explore magical worlds, roll dice, fight monsters and create your own adventures.

Diabolic VTT is a virtual tabletop — a game board on your screen. The Dungeon Master (DM) tells the story and runs the game. With no DM, a player can start a ready-made campaign and the game runs it. No subscription is required, and players don't need to install anything.

| 🎲 I'm a player | 📖 I'm a Dungeon Master |
| :--- | :--- |
| Create a hero and join your friends, or start a campaign yourself. | Start a game and lead an adventure. |
| [Join a game](#join-as-a-player) | [Start a game](#start-a-game) |

## What can I do?

| Play with friends | Build your world |
| :--- | :--- |
| 🗺️ Explore maps and hidden rooms | 🖼️ Upload your own maps |
| 🎲 Roll dice and battle monsters | 🧙 Create characters and tokens |
| ❤️ Track your hero's health | 🕯️ Add lights, walls and hidden areas |
| 🏠 Play at home or with distant friends | 📖 Run ready-made or custom adventures |
| 🪜 Climb stairs, cross bridges and fly | 🏰 Add ledges, stairs, balconies and bridges |
| 🏆 Know what wins each fight | 🎯 Write goals that open and finish by themselves |
| 🧾 Bring in a hero from a character sheet PDF | 🐉 Build whole monsters or paste their stat blocks |
| 📜 Carry your hero to another table in a file | 🧪 Add homebrew spells, items, classes and maps |

## Getting started

### Join as a player

1. Ask your DM for the game link and join code (if needed).
2. Open the link in your browser.
3. Enter your name and select **Join as Player**.
4. Choose **Join a game**, type the join code and press **Join**.
5. Pick or create your hero and start playing!

No DM tonight? After **Join as Player**, choose **Start a campaign** and pick one. It plays without a DM. The screen shows the game code for your friends, who use **Join a game**. This works when nobody else is playing a game on the server and it asks for no DM passphrase.

The built-in sheet follows the standard fifth-edition sheet layout. A printable, fillable copy of the standard sheet is available from its publisher: [printable character sheet](https://media.wizards.com/2016/dnd/downloads/5E_CharacterSheet_Fillable.pdf).

### Start a game

Only the host needs to install anything. Ask an adult for help if needed.

**Step 1 — Install Docker**

[Download Docker](https://www.docker.com/get-started/), install it and open it. Linux users can follow the [Linux setup guide](docs/getting-started.md#linux).

**Step 2 — Download Diabolic VTT**

[Download Diabolic VTT (ZIP)](https://github.com/D14b0l1c/diabolic-vtt/archive/refs/heads/main.zip) and unzip the folder.

**Step 3 — Start Diabolic VTT**

[Open a terminal in the downloaded folder](docs/getting-started.md#step-3-open-a-terminal-in-the-project-folder) (the folder containing `docker-compose.yml`). Copy this one command, paste it into the terminal and press Enter. The first start takes a few minutes.

```sh
docker compose up -d --build
```

**Step 4 — Open Diabolic VTT**

Open [http://localhost:30000](http://localhost:30000) on the host computer. Choose **Join as DM**, then **Start** and pick a campaign: Halloween Haunted Mansion, Winter Wonderland, the small Starter Campaign, or one you made yourself under **Create**. Players can also [start a campaign with no DM](#join-as-a-player). Everything runs from this one address, and every game you start is saved in the one place Docker keeps for it.

To stop it, run `docker compose down`. Your games stay saved.

**Step 5 — Invite your friends**

Share your computer's game address (the same address with port 30000) and the game's join code. [Find your game address](docs/getting-started.md#step-4-start-diabolic-vtt) or [connect friends who live far away](docs/networking.md).

[Full setup guide for Windows, Mac and Linux](docs/getting-started.md)

> Keep your game on a trusted private network. Read the [protected mode guide](docs/security-model.md) before allowing others to reach it. Internet is needed for the first Docker setup; local play can work offline afterward.

## Choose your adventure

### 🎃 Halloween Haunted Mansion

<img src="campaigns/halloween-haunted-mansion/Handouts/Mansion%20Cover.webp" alt="Halloween Haunted Mansion campaign artwork" width="480">

**Playable preview · D&D 5E (2014) · Starting levels 1–4**

Enter a mysterious mansion filled with monsters, magical candy, hidden secrets and 20 spooky lairs. Can you escape before dawn?

[Explore campaign](campaigns/halloween-haunted-mansion/README.md) · [Player's Guide](campaigns/halloween-haunted-mansion/Player%20Guide/Player%27s%20Guide.md) · [DM Guide (spoilers)](campaigns/halloween-haunted-mansion/DM%20Secrets/Dungeon%20Master%27s%20Guide.md)

### 🎄 Winter Wonderland: A Not So Silent Night

<img src="campaigns/winter-wonderland/Artwork/Village%20overview%20alternate.png" alt="Winter Wonderland village artwork" width="480">

**Playable preview · D&D 5E (2014)**

Santa is missing, the village is losing its magic, and Christmas needs saving. Explore the village and the Archives of Eternal Winter, discover lost manuscripts and choose how the story ends.

[Explore campaign (DM spoilers)](campaigns/winter-wonderland/) · [Player's Guide](campaigns/winter-wonderland/Player%20Guide/Player%20Guide.md)

## Create your own adventure

Have a story of your own? Choose **Create or import** in the DM dashboard. Upload maps, build rooms, make characters and monsters, write handouts, events, goals and house rules, and choose **Save to library** to keep your adventure.

[DM dashboard](docs/dm-dashboard.md) · [Campaign Creator](docs/campaign-creator.md) · [Map Builder](docs/map-builder-guide.md) · [Campaign authoring and sharing](docs/campaign-authoring.md)

The Map Builder draws walls, doors, lights and heights: ledges, pits, stairs, balconies and bridges. [Your first room](docs/map-builder-first-room.md) walks through one.

### Bring in what you already have

| You have | Where it goes |
| :--- | :--- |
| A character sheet PDF, or a hero file | [Load a saved hero](docs/sheet-pdf.md) in a game, or the [Character Builder](docs/character-builder.md) page, which needs no game |
| A monster's stat block, as text, a PDF or a filled in sheet | [Build or bring it in](docs/monster-builder.md) in the Campaign Creator |
| A map as a picture, a PDF or a Universal VTT file | [Bring in a map](docs/map-import.md) on the Map tab |
| Homebrew as a PDF, text or a table | [The Workshop](docs/workshop.md), after you switch it on. Each kind has [one standard format](docs/import-formats.md) and a blank sheet to fill in |

Nothing is saved before you have seen what was read and filled in what was missing.

### Build without a game

The builders are tools of their own. Make something, keep it on your server, save it as a file, or add a copy to a campaign or a game when you like.

| Builder | What it makes |
| :--- | :--- |
| [Character Builder](docs/character-builder.md) | Heroes. Always on |
| [Monster Builder](docs/monster-builder.md#the-monster-builder-page) | Whole stat blocks |
| [Homebrew Builder](docs/homebrew-builder.md) | Spells, items, races, classes, feats, NPCs, conditions, traps, poisons and more |
| [Map Builder](docs/map-library.md) | Maps with walls, doors and lights, and region maps |

`DVTT_BUILDERS=1` in `.env` switches on the last three, and keeps what you make in the server's SQLite database. When [several DMs](docs/shared-homebrew.md) sign in on one server, what each makes is private until they share it.

`DVTT_GAME_STORAGE=auto` keeps the games in SQLite too ([how](docs/engineering/switching-to-the-database.md)). The free rules (SRD 5.1), Halloween Haunted Mansion, Winter Wonderland and
the campaigns made on your server are then in the database as well, sorted by the categories of the 5e rules. It is off by default and still being tried out.

### Still being tried out

These work, and are off until you switch them on in `.env`: [the Workshop](docs/workshop.md) for homebrew, [drawing rooms](docs/map-builder-draw.md) from nothing with [region maps](docs/region-maps.md) and [maps the computer makes](docs/map-generators.md), and, for test installations only, [saving in a database](docs/engineering/switching-to-the-database.md), which the server can move your games into and out of by itself.

## Community homebrew

Magic items, spells, creatures and more by homebrew creators, included with their permission and ready to add to your game:

- **Icearrow Games**: magic items with a story of their own. [Instagram](https://www.instagram.com/icearrowgames/) · TikTok @icearrowgames · [Patreon](https://www.patreon.com/Adventurers)
- **Dungeon Masters Lair**: magic items, spells and creatures, and adventures and supplements of their own. [Instagram](https://www.instagram.com/dungeonmasterslair/) · [DMs Guild](https://www.dmsguild.com/en/browse?author=%22dungeonmasters%20lair%22)
- **The Forgotten Guild**: items, spells, creatures, species and subclasses by a Dungeon Master of 25 years. [Instagram](https://www.instagram.com/theforgottenguild/)

If you like their work, support the creators through these links.

[Meet the creators and get their collections](homebrew/README.md)

## Need help?

| Guide | What it covers |
| :--- | :--- |
| [Getting started](docs/getting-started.md) | Install, update, stop or fix the game |
| [Back up everything](docs/backup-and-restore.md) | Copy every game to a safe place, try the copy out, get it back ([with the ready-made image](docs/ready-made-backup.md)) |
| [Player's Guide](campaigns/halloween-haunted-mansion/Player%20Guide/Player%27s%20Guide.md) | Learn to play the Halloween adventure |
| [Dungeon Master's Guide (spoilers)](campaigns/halloween-haunted-mansion/DM%20Secrets/Dungeon%20Master%27s%20Guide.md) | Run the Halloween adventure |
| [DM's modes and map cards](docs/dm-ui-modes.md) | Play, Build and Combat, and the cards for doors, lights and areas |
| [Map Builder](docs/map-builder-guide.md) | Build maps and rooms, with heights |
| [Lighting and surfaces](docs/map-effects.md) | Shadows, fog, water and glow over the map, chosen for each screen |
| [Campaign Creator](docs/campaign-creator.md) | Make your own campaign in the app |
| [Character Builder](docs/character-builder.md) | Make a hero without a game, and take it along |
| [Monster builder](docs/monster-builder.md) | Whole stat blocks, built or brought in |
| [Homebrew guide](docs/homebrew-guide.md) | Write homebrew others can use, with samples |
| [Networking](docs/networking.md) | Connect with friends |
| [Protected mode](docs/security-model.md) | Sign-in for a game others could reach |
| [Tabletop reference](docs/tabletop-reference.md) | All gameplay tools and technical guides |
| [Notes vault](00%20Diabolic%20VTT%20Home.md) | Read and prepare adventures (plain Markdown notes) |
| [Architecture](docs/architecture.md) and [API](docs/api.md) | How the program is built, for developers |
| [Contributing](CONTRIBUTING.md) | Help improve Diabolic VTT |
| [Roadmap](docs/roadmap.md) | See what's coming next |

**Status:** Stable. The current version is 1.1.0, with API v1; what changed since 1.0.0 is in the changelog. [Releases](https://github.com/D14b0l1c/diabolic-vtt/tags) · [Changelog](CHANGELOG.md)

## Free and open source

Software: [MIT](LICENSE). Original campaign writing, maps, art and monsters: [CC BY-NC 4.0](LICENSE-CONTENT) (noncommercial). D&D SRD 5.1 material: [CC BY 4.0](LICENSE-SRD.md). The community homebrew in [homebrew](homebrew/README.md) belongs to its creators and is under none of these licenses. Rulebook PDFs are not included. Third-party notices are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and the source and license of every image in [ASSET-LICENSES.md](ASSET-LICENSES.md). Not affiliated with or endorsed by Wizards of the Coast.

*Built for adventurers, storytellers and world builders.*
