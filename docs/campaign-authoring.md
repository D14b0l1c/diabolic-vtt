# Fork Diabolic VTT and build your own campaign

Diabolic VTT is a self-hosted virtual tabletop with campaign packs that can also be used as Obsidian vaults. Use the Halloween Haunted Mansion campaign as a working reference for creating your own local adventure.

## What is a fork?

A [GitHub fork](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/about-forks) is a copy of a repository under your own account. You can create branches, change files, maintain your own version history and propose contributions to the original repository. Your changes do not modify the original repository unless its maintainer accepts them. You can also synchronize upstream changes, reviewing conflicts as necessary.

Forking does not itself install or run the tabletop. Clone your fork to your computer to work locally and run Docker. Public forks are public; do not commit private player details, credentials, personal rulebook PDFs or unpublished material you lack permission to distribute.

## Get started

1. Open [Diabolic VTT](https://github.com/D14b0l1c/diabolic-vtt) and click **Fork** in GitHub.
2. Clone your fork to your computer using Git. Replace YOUR-USERNAME with your GitHub username:

   ```sh
   git clone https://github.com/YOUR-USERNAME/diabolic-vtt.git
   cd diabolic-vtt
   ```
3. Open the cloned repository in your preferred coding assistant or editor. If using a repository-connected assistant, authorize access to your fork and select the correct repository. Capabilities vary: some can edit a checkout, while others can only review files or suggest changes.
4. Use the prompt below to start planning your campaign.
5. Keep the original campaign intact. Put your new campaign in its own directory under campaigns/.

## Copyable campaign-building prompt

Copy the following into your preferred development assistant and replace the placeholder with your fork URL.

```text
I have forked Diabolic VTT from:
https://github.com/D14b0l1c/diabolic-vtt

My fork: https://github.com/YOUR-USERNAME/diabolic-vtt

Review my fork, its documentation, the existing Halloween Haunted Mansion
campaign and the current VTT capabilities.

Help me design and build a D&D campaign that I can run locally using
Diabolic VTT. Ask me about my preferred theme, setting, rules edition,
party size, starting levels, difficulty and session length before making
major creative or mechanical decisions.

Guide me through developing:
- Campaign theme, setting, storyline and endings.
- Character creation and progression.
- NPCs, villains and monsters.
- Maps, tokens and artwork.
- Encounters, traps, puzzles and custom mechanics.
- Separate player-facing and Dungeon Master guides.

Use the existing campaign as a reference for directory structure, metadata,
asset naming and navigation. Create my campaign in a separate directory
under campaigns/ without overwriting the original.

Keep campaign content separate from VTT feature development. Use
dev/campaign-<topic> branches for campaign changes and dev/vtt-<topic>
branches for application features. Read the latest main before branching.
Commit changes to development branches, not directly to main. Report
changed files, commit identifiers, tests performed and known limitations.

Inspect the actual VTT implementation before claiming a mechanic is
supported. Identify any campaign-specific dependencies or missing features.
If additional application functionality is necessary, propose it separately
as reusable, configurable VTT functionality rather than hardcoding my
campaign into the engine.

Guide me through configuring a separate Docker service or profile, content
mount, port and persistent data volume for my campaign, then testing and
running it locally. Preserve the existing campaign and its saved games.

Work with me interactively. Do not invent successful tests, expose DM
spoilers to players, commit personal information or redistribute materials
without permission. Ask for approval before major rule changes or merges.
```

## Run the existing example locally

Install Git and Docker with the Compose plugin. From the root of your cloned repository:

```sh
docker compose --profile halloween up -d --build
```

Open http://localhost:30001 on the host. Other players on your trusted local network can use the host's LAN address on port 30001. Stop the example without deleting its data:

```sh
docker compose --profile halloween down
```

See the [root README](../README.md) and [networking guide](networking.md) for more details. The current preview is an honor-system tabletop, not an authenticated public multiplayer service.

## Build and run your own campaign

Use the existing campaign directory as a reference and create a separate pack with its own maps, tokens, notes, monster definitions and guides. The current Compose file mounts the Halloween pack at /content and keeps saved state in a separate data volume. For a custom campaign, use a distinct service/profile, title, content directory, host port and data volume. Do not reuse the Halloween data volume.

Campaign-independent configuration is an architectural goal still under development. Current monster profiles live under app/monster-profiles, and some encounter and story features are specific to Halloween. A new campaign may require configuration or separate VTT feature work before it is fully playable. Simply copying a campaign directory does not guarantee all custom mechanics are supported.

Keep creative campaign changes and application changes independent so both can evolve, be tested and contributed separately. See the repository license and SRD license for the applicable terms; original campaign material is licensed CC BY-NC 4.0, not an unrestricted commercial-use grant. Check the rights for any new third-party content and assets.

Once configured, your campaign can run on your own computer or trusted local network, without an external service for ordinary play.
