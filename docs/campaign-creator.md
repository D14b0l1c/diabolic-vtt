# Campaign Creator

The Campaign Creator makes a campaign inside the running Diabolic VTT: no files to edit by hand, no program changes. It is for the DM. See [DM dashboard](dm-dashboard.md) for the library and games, [campaign authoring](campaign-authoring.md) for writing a pack by hand, and the [security model](security-model.md#campaign-creator) for who may do what.

## The way through

1. **Join as DM**, then **Create**. The wizard has four steps: title and description; rules (Fifth edition 2014) and look (colours); features (the ten switches a campaign can turn on or off); a review. **Create session** starts a working game on a new draft campaign.
2. In the session the DM's menu shows **Creator** and **Save to library**. The Creator panel has seven tabs:
   - **Campaign:** title, description, rules, colours, features, vision at the start.
   - **Maps:** upload a map picture (20 MB at most), open it in the Map Builder to set the grid, walls, doors, lights and vision, or remove it.
   - **Monsters and NPCs:** a form for armor class, hit points, attack bonus, save DC, abilities, up to three attacks and a power; a token picture. A creature with an attack gets a creature profile, so its attack buttons roll in the tabletop with its numbers at levels 1 to 20.
   - **Encounter:** put a group of one creature, hidden, on a map. A new game of the campaign starts with it there.
   - **Handouts:** text handouts and picture handouts, shown to players by the DM.
   - **Events:** the area events the DM's Events panel offers in play: trigger, read-aloud, what to do, a check, a reward.
   - **Check and export:** checks the whole campaign and lists what is wrong or worth a look.
3. **Save to library** writes the campaign to the library (`templateVersion` goes up). It then appears under **Start** with the shipped campaigns. A game started from it keeps its own copy and its own saves; saving the campaign later never changes a started game.
4. **Export** (on the dashboard, beside each campaign) downloads a ZIP; **Import** loads one, checked first, under a new id when needed.

## What the Creator writes

Everything is the ordinary campaign format, so a campaign made here and one written by hand are the same thing:

| What | Where in the campaign |
|---|---|
| settings | `campaign.json` (title, description, ruleset, features, theme, visionAtStart, extraNotes) |
| monster, NPC | a note in `Monsters/` or `NPCs/`, a token in `images/` beside it, and `content/monster-profiles/<Name>.json` |
| text handout | `Handout Notes/<Name>.md`, listed in `extraNotes` as a DM handout |
| picture handout | `Handouts/<Name>.<ext>` |
| area events | `content/area-events.json` |
| maps and their setups | the lair notes and map pictures, and the saved map setups |
| the encounter | the tokens of `content/game-start.json` |

No script, no code and no program change is part of a campaign. `app/tests/campaign-creator.test.js` checks that the engine names no shipped campaign and that a campaign made through the routes plays (a started game rolls the made monster's attack).

## Limits

A campaign is 300 MB at most, with up to 200 creatures, 100 handouts, 400 pictures, 60 areas and 200 events an area. A picture is 5 MB, a handout note 20000 characters. A ZIP is 200 MB, 5000 entries, and only notes, JSON, text and PNG, JPEG, WebP or GIF pictures are kept.

## Checks

`GET /api/creator/validate` (in a session) and `GET /api/library/validate?ref=` (any campaign) report `ok`, the `errors` that stop a start, the `warnings`, and a count of maps, monsters, NPCs, handouts and events. They check the manifest, the theme, links, files that look like programs, map setups, creature profiles, tokens placed at the start, extra notes and area events. A ZIP import runs the same checks.

## Feature switches

A campaign that switches a feature off (essence, candy, the clock, the final progression) has the matching actions refused by the server with 409 `FEATURE_OFF`. Actions of other features, such as the expedition and the Devil's Die, are not tied to a switch yet.

## The routes

See [the API](api.md#campaign-creator-and-campaign-packages-json) and `app/openapi.json`.

## The Starter Campaign

`VTT Engine/Starter Campaign/` is a complete small campaign that passes every check: one cottage map, a goblin scout with a profile, an innkeeper, a welcome letter, area events and a rules entry. The Compose file mounts it so it is in the Start list; copy it as the beginning of your own.
