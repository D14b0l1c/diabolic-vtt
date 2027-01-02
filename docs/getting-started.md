# Getting started: download and run Diabolic VTT

This guide is for someone who has never used GitHub. It shows how to get Diabolic VTT onto your computer and start a game, on Windows, macOS or Linux. You only need to do it once; after that, starting the game is one command.

## What you need

| Software | Needed? | Why |
|---|---|---|
| **Docker** | Yes (recommended way) | Runs the tabletop in a container, so you install nothing else. On Windows and macOS this is **Docker Desktop**; on Linux it is **Docker Engine** with the **Compose plugin**. |
| **Git** | Optional | Only if you want to download with `git clone` and update with `git pull`. Downloading a ZIP works without it. |
| **Node.js 22, 24 or 26** | Only without Docker | Lets you run the server directly. The app has no other libraries or packages to install. |
| A web browser | Yes | Any current browser on any device: computers, tablets and phones. Players install nothing. |

Your computer needs about 1 GB of free disk space for Docker and the image, and a home network if players join from their own devices.

## Step 1: install Docker

Install Docker from its official site, then start it once so it finishes setting up.

### Windows

1. Download **Docker Desktop for Windows** from [docs.docker.com/desktop/setup/install/windows-install](https://docs.docker.com/desktop/setup/install/windows-install/) and run the installer.
2. Keep **Use WSL 2** ticked. If Windows asks to install or update WSL, accept, then restart.
3. Open **Docker Desktop** from the Start menu and wait until it says **Engine running**.
4. Open **PowerShell** (Start menu, type `PowerShell`) and check it works:

   ```
   docker --version
   docker compose version
   ```

### macOS

1. Download **Docker Desktop for Mac** from [docs.docker.com/desktop/setup/install/mac-install](https://docs.docker.com/desktop/setup/install/mac-install/). Choose **Apple silicon** for M-series Macs or **Intel chip** for older ones (Apple menu > About This Mac shows which).
2. Open the downloaded `.dmg`, drag Docker to Applications, then open Docker from Applications and accept the prompts.
3. Open **Terminal** (Applications > Utilities) and check:

   ```
   docker --version
   docker compose version
   ```

### Linux

1. Install **Docker Engine** for your distribution from [docs.docker.com/engine/install](https://docs.docker.com/engine/install/) (Ubuntu, Debian, Fedora and others each have a page). The official instructions include the **Compose plugin** (`docker-compose-plugin`).
2. Optional, so you don't need `sudo` before every command: follow [Manage Docker as a non-root user](https://docs.docker.com/engine/install/linux-postinstall/), then log out and back in.
3. Check:

   ```
   docker --version
   docker compose version
   ```

   You need `docker compose` (two words, Compose v2), version 2.17 or later: the build reads the licence notices through `additional_contexts`. The old `docker-compose` command is not used here.

## Step 2: download Diabolic VTT

The project lives at [github.com/D14b0l1c/diabolic-vtt](https://github.com/D14b0l1c/diabolic-vtt). Pick **one** of the three ways below. You don't need a GitHub account for A or B.

### A. Download a ZIP (easiest, no Git)

1. Open [github.com/D14b0l1c/diabolic-vtt](https://github.com/D14b0l1c/diabolic-vtt).
2. Click the green **Code** button, then **Download ZIP**.
   - For a fixed release instead of the latest work, open the **Tags** list (or go to [github.com/D14b0l1c/diabolic-vtt/tags](https://github.com/D14b0l1c/diabolic-vtt/tags)), pick a version such as `v1.0.0` and download its ZIP.
3. Unzip it somewhere easy to find, for example your Documents folder:
   - **Windows:** right-click the ZIP > **Extract All**.
   - **macOS:** double-click the ZIP.
   - **Linux:** `unzip diabolic-vtt-main.zip`
4. The unzipped folder (for example `diabolic-vtt-main`) is the project folder.

To update later, download a new ZIP and unzip it over a fresh folder. Your games are not in the folder (they live in Docker, see Step 4), so they are kept.

### B. Clone with Git over HTTPS

Install Git first if you don't have it:

- **Windows:** [git-scm.com/downloads/win](https://git-scm.com/downloads/win), keep the default options.
- **macOS:** run `xcode-select --install` in Terminal, or use [git-scm.com/downloads/mac](https://git-scm.com/downloads/mac).
- **Linux:** your package manager, for example `sudo apt install git` (Debian, Ubuntu) or `sudo dnf install git` (Fedora).

Then, in PowerShell or Terminal:

```
git clone https://github.com/D14b0l1c/diabolic-vtt.git
cd diabolic-vtt
```

To update later: `git pull` inside that folder.

### C. Clone with Git over SSH (if you use a GitHub account with an SSH key)

SSH needs a GitHub account and a key on your computer. It is only worth it if you plan to push changes (for example to your own fork); otherwise use A or B.

1. Make a key (press Enter to accept the defaults; a passphrase is recommended):

   ```
   ssh-keygen -t ed25519 -C "your-github-email@example.com"
   ```

2. Show the public key and copy all of it:
   - **Windows (PowerShell):** `Get-Content $HOME\.ssh\id_ed25519.pub`
   - **macOS and Linux:** `cat ~/.ssh/id_ed25519.pub`
3. On GitHub: your profile picture > **Settings** > **SSH and GPG keys** > **New SSH key**, paste it and save. GitHub's own guide: [Connecting to GitHub with SSH](https://docs.github.com/en/authentication/connecting-to-github-with-ssh).
4. Test, answer `yes` the first time, and look for "You've successfully authenticated":

   ```
   ssh -T git@github.com
   ```

5. Clone:

   ```
   git clone git@github.com:D14b0l1c/diabolic-vtt.git
   cd diabolic-vtt
   ```

Never share the private key (`id_ed25519` without `.pub`).

## Step 3: open a terminal in the project folder

All commands below run **inside the project folder** (the one containing `docker-compose.yml`).

- **Windows:** open the folder in File Explorer, click the address bar, type `powershell` and press Enter.
- **macOS:** in Terminal type `cd ` (with a space), drag the folder onto the Terminal window and press Enter.
- **Linux:** `cd` to the folder, for example `cd ~/diabolic-vtt`.

Check you are in the right place: `ls` (macOS, Linux) or `dir` (Windows) should list `docker-compose.yml`, `app` and `campaigns`.

## Step 4: start Diabolic VTT

Make sure Docker is running, then run this one command:

```
docker compose up -d --build
```

The first start downloads the base image and builds the tabletop; it takes a few minutes. Later starts take seconds.

- **You (the DM):** open [http://localhost:30000](http://localhost:30000) on the same computer, choose **Join as DM**, then **Start**, and pick a campaign from the list: Halloween Haunted Mansion, Winter Wonderland, the small Starter Campaign, or any campaign you made under **Create** and saved. Give the game a name, press **Start new game**, and press **Start new game** again in the box that asks you to confirm. Write down the players' join code and your DM key it shows (the key is shown only then; this browser keeps it, and you need it to be the DM from another device or browser), then press **Open the game**.
- **Players:** open `http://<your computer's IP address>:30000` on their own device, on the same network, type their name, choose **Join as Player**, then **Join a game**, type the join code and press **Join**. Find your IP address:
  - **Windows:** `ipconfig` (the IPv4 Address of your Wi-Fi or Ethernet adapter, for example `192.168.1.20`).
  - **macOS:** System Settings > Wi-Fi > Details, or `ipconfig getifaddr en0` in Terminal.
  - **Linux:** `hostname -I` (the first address).

If players can't connect, allow port 30000 through your computer's firewall (Windows usually asks the first time; accept for private networks).

Everything is in one container, `diabolic-vtt`, and every game, and every campaign you make, is saved in one Docker volume named `diabolic-vtt-data`, so they survive restarts, rebuilds and updates. A new installation starts with no saved games.

### In the game

Above the map the DM switches between **Play**, **Build** and **Combat**; clicking a door, a light or a marked area on the map opens its card ([the DM's modes and map cards](dm-ui-modes.md)). At the top of **My hero** players read the line the campaign wrote for the room their hero is in, and any roll the DM asks of them. Everything else is in the [tabletop reference](tabletop-reference.md); heights, stairs and flying are in the [Map Builder guide](map-builder-guide.md#elevation-in-five-minutes).

### One game at a time

One Diabolic VTT plays **one game at a time**. You can keep as many saved games as you like (different campaigns or different groups): they are all listed under **Join**, and each keeps its own saves. When you start or resume another game while one is being played, the current game is **saved first**, every screen of it is told the game changed and goes back to the join screen, and the other game opens. Nothing of the first game is lost; resume it from **Join** whenever you want it back. To play two tables at the same hour you need two separate installations.

### Playing with no DM

A player can start a game too. On the join screen choose **Join as Player**, then **Start a campaign**, and pick one from the list. The game runs it, so nobody has to be the DM. The screen then shows the game's code: the other players choose **Join as Player**, then **Join a game**, and type it. Under **Join a game** a player can also type the code of a saved game to open it again.

Both work only while nobody else is connected to the game being played; otherwise the player is told to join that game with its code, or to wait. When the server asks for a DM passphrase, or runs in protected mode, only the DM starts games.

### Making your own campaign

Under **Create or import**, **Create a campaign** asks for a title, the look and the features, then goes step by step through maps, monsters and the story to a running game. **Import a campaign** brings in a campaign file. See [the Campaign Creator guide](campaign-creator.md).

### Protecting the DM dashboard

Anyone on your network who opens the address can choose **Join as DM**. To ask for a passphrase first, create a file named `.env` next to `docker-compose.yml` containing `DVTT_PASSPHRASE=` followed by a passphrase of 8 or more characters, then run `docker compose up -d` again. See the [security model](security-model.md).

### Only the table, without the building tools

A server can offer only what a game needs: add `DVTT_TOOLS=play` to `.env` and run `docker compose up -d` again. The Campaign Creator, map editing and the guided character builder are then switched off; players still make quick heroes, and everything already made stays and plays. Leave it out for the complete application. See [Choosing the tools](dm-dashboard.md#choosing-the-tools).

### One code for everybody

For a home table where everybody trusts each other, add `DVTT_ONE_CODE=1` to `.env` and run `docker compose up -d` again. Each game then has one code for its players and its DM, there is no DM key to keep, and one person is the DM at a time. It is off unless you set it, and it does nothing in protected mode. Every player who has the code can become the DM when nobody is. See [One code for everybody](dm-dashboard.md#one-code-for-everybody).

### Protected mode: sign-in for everybody

When people you did not invite could reach the game (over the internet, or on a shared network), use protected mode instead of the honor system. Add `AUTH_MODE: protected` to the `environment:` of the `diabolic-vtt` service in `docker-compose.yml`, set `DVTT_PASSPHRASE` as above (it is then the DM's sign-in), and run `docker compose up -d` again.

- **You (the DM)** sign in with the passphrase. Your browser keeps the sign-in, and it is the DM of every game: no DM key is shown or asked for, and **Games** in the menu brings you back to the list of games without signing in again.
- **Players** need a code of their own: open **Sign-ins (players and join codes)** in the menu, type a player's name and choose **Make a join code**. Each player signs in with their name and their code, and plays only their own heroes.

The [security model](security-model.md#turning-protected-mode-on) has every setting, the time a sign-in lasts and how to end one.

### An address without a port number

Prefer typing just `http://localhost`, or just your IP address for players? Start the game with one more file: `docker compose -f docker-compose.yml -f docker-compose.port-80.yml up -d --build`. The game then also answers on the standard web port, and the address with `:30000` still works. If the start fails with `port is already allocated`, another program on your computer already uses port 80; leave the extra file out. Players may need port 80 allowed through your firewall, as for port 30000.

### Advanced: one container for one campaign

You don't need this. The Compose file runs everything in one container. To run a single campaign on its own, without the others, see [Without Docker](#without-docker-run-it-with-nodejs) and set `CONTENT_DIR` to that campaign's folder.

## Everyday commands

| What | Command |
|---|---|
| Stop it | `docker compose down` |
| Start it again | `docker compose up -d` |
| Update after downloading a new version | `docker compose up -d --build` |
| See whether it is running | `docker ps` |
| See its log | `docker logs diabolic-vtt` |
| Back up every game, hero and campaign, or get them back | [Back up everything, and get it back](backup-and-restore.md) |
| Erase every saved game and every campaign you made, and start fresh | `docker compose down -v` (this cannot be undone) |

Optional extras (rulebook PDFs, protected mode for games others can reach, local AI, playing over the internet) are in the [README](../README.md), the [security model](security-model.md), the [local AI walkthrough](local-ai-walkthrough.md) and [networking](networking.md).

## Without Docker: run it with Node.js

Use this if you can't install Docker. Install **Node.js 24 LTS** (22 and 26 also work) from [nodejs.org](https://nodejs.org/), or on Linux with your package manager or [nvm](https://github.com/nvm-sh/nvm). Check with `node --version`. There is no `npm install` step: the app has no other packages.

From the project folder:

**macOS and Linux:**

```
CONTENT_DIR=campaigns/halloween-haunted-mansion DATA_DIR=./vtt-data GAME_TITLE="Halloween Haunted Mansion" node app/server.js
```

**Windows (PowerShell):**

```
$env:CONTENT_DIR = "campaigns/halloween-haunted-mansion"
$env:DATA_DIR = "./vtt-data"
$env:GAME_TITLE = "Halloween Haunted Mansion"
node app/server.js
```

Then open [http://localhost:3000](http://localhost:3000) (players use `http://<your IP>:3000`). Press **Ctrl+C** in that window to stop. Games are saved in the `vtt-data` folder; keep it when you update. To use another port, set `PORT` the same way (for example `PORT=30000`).

Without Docker the settings have the server's own names: `WORKSHOP`, `WORKSHOP_STORE`, `MAP_BUILDER`, `SERVER_TOOLS`, `ONE_CODE` and `DM_PASSPHRASE` instead of `DVTT_WORKSHOP` and so on, and `BOOKS_DIR` names a folder with your own rulebook PDFs.

## Troubleshooting

| Problem | Fix |
|---|---|
| `docker: command not found` or `'docker' is not recognized` | Docker isn't installed or the terminal was opened before installing. Install it, then open a new terminal. |
| `Cannot connect to the Docker daemon` / `error during connect` | Docker isn't running. Start Docker Desktop (Windows, macOS) or `sudo systemctl start docker` (Linux). |
| `no configuration file provided` | You are not in the project folder. Go to the folder that has `docker-compose.yml` (Step 3). |
| `port is already allocated` / `address already in use` | Something else uses port 30000 (or 3000). Stop it, or change the left number in `ports: ["30000:3000"]` in `docker-compose.yml`. |
| `permission denied` on Linux | Put `sudo` before the command, or follow the non-root step in Step 1. |
| Windows: WSL 2 errors when starting Docker Desktop | Run `wsl --update` in PowerShell as administrator, restart, and make sure virtualization is enabled in the BIOS. |
| Players see nothing at your address | Same network? Right IP? Firewall allowing port 30000? Try the address on your own computer first. |
| Node: `Unsupported engine` or syntax errors | Use Node.js 22, 24 or 26 (`node --version`). |
