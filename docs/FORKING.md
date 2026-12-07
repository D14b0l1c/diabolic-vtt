# Make it your own: fork this repo and build a local campaign

You are welcome to take this project and turn it into your own game night. This page explains what a fork is, how to make one, and gives you a ready-made prompt to hand to an AI assistant so it can help you build your own campaign on top of it.

## What "forking" means

A **fork** is your own copy of this repository under your own GitHub account. It is yours to change: nothing you do in it affects this project, and nobody needs to approve anything. You keep a link back to the original, so you can pull in new maps, fixes and tabletop features later if you want them.

- **Fork** = your copy on GitHub (click **Fork** at the top right of the repo page).
- **Clone** = downloading your fork to your computer so you can run and edit it.
- **Upstream** = this original repo, where updates come from.

You do not need to fork just to play: download the code and run it. Fork when you want to keep your own changes.

## Step by step

1. **Fork it.** On the repo page click **Fork**, keep the defaults, and create it.
2. **Clone your fork** (replace `YOUR-NAME`):
   ```
   git clone https://github.com/YOUR-NAME/diabolic-vtt.git
   cd diabolic-vtt
   ```
3. **Run the tabletop** to check everything works before you change anything (needs Docker):
   ```
   docker compose --profile halloween up -d --build
   ```
   Open `http://localhost:30001`. Players on your network use `http://<your computer's IP>:30001`.
4. **Open the campaign as notes.** `campaigns/halloween-haunted-mansion` is an Obsidian vault: open that folder in Obsidian and start at `00 Campaign Home`. It is all plain Markdown, so any text editor works too.
5. **Make your campaign.** Either edit the Halloween campaign in place, or copy the folder to `campaigns/your-campaign-name` and change the copy. Keep the same folder layout (Lairs with their map images, Monsters, NPCs, Villain, Handouts, Story & Rules, Templates): the tabletop finds maps, monsters and notes by where they sit.
6. **Give your campaign its own tabletop.** In `docker-compose.yml`, copy the `diabolic-halloween` service, then change the name, the profile, the port, the title, the campaign folder and the data volume, for example:
   ```yaml
     diabolic-mygame:
       profiles: ["mygame"]
       build: ./app
       image: diabolic-vtt:0.4.0
       container_name: diabolic-mygame
       restart: unless-stopped
       ports: ["30002:3000"]
       environment:
         GAME_TITLE: "My Campaign"
       volumes:
         - ./campaigns/your-campaign-name:/content:ro
         - diabolic-mygame-data:/data
   ```
   Add `diabolic-mygame-data:` under `volumes:` at the bottom, then run `docker compose --profile mygame up -d --build`.
7. **Save your work** to your fork:
   ```
   git add -A
   git commit -m "Start my campaign"
   git push
   ```

### Getting updates later

```
git remote add upstream https://github.com/D14b0l1c/diabolic-vtt.git
git fetch upstream
git merge upstream/main
```

If you kept your campaign in its own folder, updates to the tabletop and to the Halloween campaign will not touch it.

## Keep it private where it matters

- **Never commit rulebook PDFs or other books you bought.** Put them in a folder outside the repo and point `DVTT_BOOKS` at it in a local `.env` file. `.env` and `books/` are already git-ignored.
- **Keep your players out of a public repo:** no real names, no character sheets, no join links, no home network addresses.
- **The tabletop is for a trusted group on your own network.** Joining as DM is on the honor system and there are no accounts, so do not expose it directly to the internet.

## The licence still applies

Original writing, maps and art here are **CC BY-NC 4.0**: play it, share it, remix it, credit the original, and do not sell it. Rules text from the D&D 5E SRD 5.1 is **CC BY 4.0**. Keep both licence files in your fork and say what you changed. Only use D&D rules text that is in the SRD; describe anything else in your own words.

## A prompt for your AI assistant

Paste this into an AI coding or writing assistant that can read your cloned folder. Fill in the bracketed parts first.

```
You are helping me build my own tabletop RPG campaign on top of my fork of the
"diabolic-vtt" repository, which is cloned in this folder. It contains a small
self-hosted virtual tabletop (app/) and one finished campaign
(campaigns/halloween-haunted-mansion) that we will use as the pattern.

My campaign:
- Name: [campaign name]
- Theme and tone: [e.g. pirate ghost story, light-hearted, for kids aged 9-13]
- System: D&D 5E (2014 rules), hero levels [1-10]
- Players: [number], session length [hours], number of sessions [n]
- Things I want in it: [villain idea, locations, monsters, a twist]
- Things to avoid: [anything too scary, etc.]

Before writing anything:
1. Read README.md, docs/FORKING.md and the Halloween campaign's
   "00 Campaign Home", "Dungeon Master's Guide", "Player's Guide" and one lair
   note with its monster note, so you understand the folder layout, the note
   format and the frontmatter.
2. Tell me, in a short list, the structure you found and the plan you propose.
   Wait for my OK.

Then build my campaign in campaigns/[my-campaign-folder], working in small
steps and showing me each step:
- Copy the folder layout and note templates, not the story. Write original
  text for my campaign; do not reuse the Halloween story, names or art.
- One lair note per location, each with a map image name, an encounter setup
  and a short read-aloud scene, plus one monster note per monster.
- A Campaign Home, a Player's Guide with no spoilers, and a DM guide.
- Keep every [[link]] pointing at a note that exists.
- Add a service for my campaign to docker-compose.yml on its own port and
  data volume, following docs/FORKING.md, and tell me the command to start it.

Rules:
- Use only rules text from the D&D 5E SRD 5.1. For anything else, write your
  own wording. Never copy text from published books.
- Keep the licence files, credit the original project, and note what changed.
- Do not put real names, character sheets, join links, IP addresses, passwords
  or purchased PDFs in the repo.
- Do not change files under app/ unless I ask.
- Do not commit or push until I say so. When I do, use plain commit messages
  that describe the change.
- If something is unclear or a file you expect is missing, ask me instead of
  guessing.

Start with step 1.
```
