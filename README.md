# Diabolic VTT

![Diabolic VTT: Your World. Your Rules. Your Table.](assets/diabolic-vtt-cover.webp)

**Play Dungeons & Dragons with your friends, at home or online.**

Diabolic VTT is a virtual tabletop: a game board on your screen. Move your hero, explore maps, roll dice and fight monsters. The Dungeon Master (DM) tells the story and runs the game.

Run a ready-made adventure or build your own. Only the person hosting the game needs to install anything.

## Start here

| I want to… | Where to go |
| --- | --- |
| Join my friends' game | [Join as a player](#join-as-a-player) |
| Run a game | [Start a game](#start-a-game) |
| Pick an adventure | [Campaigns](#campaigns) |
| Make my own adventure | [Create a campaign](#create-a-campaign) |

## Join as a player

1. Ask your DM for the game link and join code (if needed).
2. Open the link on your computer, tablet or phone.
3. Enter your name and choose **Join as Player**.
4. Pick or create your hero. Follow your DM's story!

No download needed. You can move your hero, roll dice and check your health right on the screen.

## Start a game

Only the host needs to do this. Ask an adult for help installing software if needed.

1. Install and open [Docker](https://www.docker.com/get-started/).
2. [Download Diabolic VTT](https://github.com/D14b0l1c/diabolic-vtt/archive/refs/heads/main.zip) and unzip the folder.
3. Open a terminal in the unzipped folder (the one with `docker-compose.yml`). [Show me how](docs/getting-started.md#step-3-open-a-terminal-in-the-project-folder).
4. Copy this command, paste it into the terminal and press Enter:

   ```sh
   docker compose --profile halloween up -d --build
   ```

5. Open [http://localhost:30001](http://localhost:30001), choose **Join as DM**, then **Start** and pick a campaign.
6. Share your computer's game address and the game's join code with your friends. [Find your game address](docs/getting-started.md#step-4-start-the-game).

[Full setup guide for Windows, Mac and Linux](docs/getting-started.md) · [Play with friends far away](docs/networking.md)

Keep your game on a trusted private network. For games others can reach, read [protected mode](docs/security-model.md) first. The first installation needs internet; local play can work offline afterward.

## Campaigns

| Adventure | Status |
| --- | --- |
| [🎃 Halloween Haunted Mansion](campaigns/halloween-haunted-mansion/README.md) — Explore 20 spooky lairs and find a way out. | Playable preview · D&D 5e (2014) |
| [🎄 Winter Wonderland: A Not So Silent Night](campaigns/winter-wonderland/) — Help save Christmas. | In development · Not yet playable |

Players: read the [Halloween Player's Guide](campaigns/halloween-haunted-mansion/Player%20Guide/Player%27s%20Guide.md) or [Winter Wonderland Player's Guide (draft)](campaigns/winter-wonderland/Player%20Guide/Player%20Guide.md). Avoid DM-only files to keep the surprises!

## Create a campaign

In the DM dashboard, choose **Create**. Upload a map, make characters and tokens, and build your adventure. Choose **Save to library** to keep it for later.

- [DM dashboard guide](docs/dm-dashboard.md)
- [Map Builder guide](docs/map-builder-guide.md)
- [Build and share your own campaign](docs/campaign-authoring.md)

The full Campaign Creator and some map tools are still in development.

## Need help?

| Guide | What it covers |
| --- | --- |
| [Getting started](docs/getting-started.md) | Install, update, stop or troubleshoot the game |
| [DM and player reference](docs/tabletop-reference.md) | Gameplay tools, rules, campaigns and optional extras |
| [Obsidian vault](00%20Diabolic%20VTT%20Home.md) | Read and prepare adventures |
| [Roadmap](docs/roadmap.md) | What's ready and what's coming |
| [Contributing](CONTRIBUTING.md) | Help build Diabolic VTT |

**Status:** Playable preview. See the [changelog](CHANGELOG.md) and [releases](https://github.com/D14b0l1c/diabolic-vtt/tags).

## License

Software: [MIT](LICENSE). Original campaign writing, maps and art: [CC BY-NC 4.0](LICENSE-CONTENT). D&D SRD 5.1 material: [CC BY 4.0](LICENSE-SRD.md). Rulebook PDFs are not included. Not affiliated with or endorsed by Wizards of the Coast.
