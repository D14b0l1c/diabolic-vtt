# Diabolic VTT official campaign authoring layout

Version 1. This project standard is based on Winter Wonderland's broader location-, chapter- and lore-driven authoring structure, while supporting Halloween's lair-centric adventure. It is not an official Wizards of the Coast format or a declaration of runtime support.

```text
campaigns/<slug>/
├── 00 Campaign Home.md
├── README.md
├── Player Guide/
├── DM Secrets/
├── Storyline/
├── Locations/
├── Maps/
├── Characters/
├── Monsters/
├── Mechanics/
├── Artwork/
├── Planning/
├── Templates/
├── Handouts/       # optional
├── Library/        # optional
├── Magic/          # optional
├── Relics/         # optional
├── Feats/          # optional
└── content/        # runtime data as supported
```

| Section | Ownership |
|---|---|
| Campaign Home | DM navigation, premise, status and entry points. |
| README | Public overview, edition, status, guides, licenses and runtime limitations. |
| Player Guide | Player-safe instructions and disclosed rules. |
| DM Secrets | Hidden truths, restricted references and DM procedures. |
| Storyline | Acts, chapters, openings, transitions, finales and endings. |
| Locations | Worlds, districts, rooms, lairs and environmental objectives. |
| Maps | Floor plans, map index, canonical asset and configuration references. |
| Characters | Named NPCs, allies, villains and character references. Private player sheets are excluded from publication. |
| Monsters | Stat blocks, scaling, encounter roles, bosses and signature powers. |
| Mechanics | Campaign-specific rules, progression, checks, resources and consequences. |
| Artwork | Art direction, gallery and references to canonical artwork. |
| Planning | Campaign-specific balance, development, validation and release checks. |
| Templates | Only campaign-specific templates; generic templates stay in VTT Engine/Templates. |
| Optional sections | Handouts, lore/library, magic, relics and feats when the campaign uses them. |
| content | Machine-readable runtime configuration. |

Use stable lowercase campaign slugs and unique titles. A campaign must work both as its own vault and inside the master vault: link only inside the campaign, by note name when the name is unique, by the campaign-relative folder path (no `campaigns/<slug>/` prefix) when two notes of the campaign share a name, and with relative Markdown links for names another campaign also uses (`00 Campaign Home`, `README`). Obsidian Bases filters list both forms of a folder, `file.inFolder("Lairs")` or `file.inFolder("campaigns/<slug>/Lairs")`, so a view shows only its own campaign either way. Folder names and metadata are not access controls. Keep private player records and commercial rulebook PDFs outside the public repository.

## Runtime compatibility

Preserve existing loader paths: `Lairs/`, `Lairs/images/`, `Monsters/`, `Monsters/images/`, `NPCs/`, `NPCs/images/`, `Villain/`, `Handouts/`, `Story & Rules/`, `content/`, and guide folders. Do not rename existing maps, room files, creature profiles or identifiers casually. Halloween lair files are numbered by their Devil's Die door (`01 Banshee Phantom Courtyard` is door 1). Standard sections can reference canonical notes in these compatibility folders. Do not add index notes inside loader-enumerated monster or room directories. No duplicate canonical content.

Winter Wonderland's broader authoring folders are not automatically runtime-readable. Runtime compilation or loader migration requires separate implementation and testing. No manifest, feature flag, mechanic or runtime path is changed here.

Both bundled campaigns use common authoring sections and campaign-local templates. New campaigns follow this standard, with optional sections and compatibility folders only as needed. Move canonical files only after auditing pending branches, links, loader, publication and saved-game dependencies. Verify navigation, privacy boundaries, maps, objectives and playability before release. This layout alone does not demonstrate playability.

See [campaign authoring](../docs/campaign-authoring.md), [runtime contract](../docs/campaign-framework.md) and [generic campaign template](../VTT%20Engine/Templates/Campaign.md).

## Location-centric operational dashboards

Each playable location has its own folder under `Locations/` with `00 Main.md`. Use canonical note embeds for a complete runbook, linked reusable monsters, artwork, tokens, map configuration and reward rules. Complex locations may have nested Rooms or Final Encounter dashboards; a central hub includes the introduction, recurring preparation/reunion mechanics, final ritual, boss and outcomes when they occur there. Do not impose Halloween-specific clocks, candy or Essences on other campaigns. Keep runtime paths intact until a tested loader migration. Mark incomplete designs explicitly. Embed and link with the campaign-relative rules above, never with `campaigns/<slug>/` paths.

## Location resource ownership

Main is the playable document. Embed the creature stat blocks, powers, available cards and tokens directly or through a location-local creature resource note. Keep location-specific rewards in their originating location folder. Central hubs own NPC reference notes and recurring procedures; finales own boss references. A shared index links rewards for campaign-wide progression. Reusable source files and artwork stay canonical at their existing runtime-compatible paths; local references are embeds, not duplicate stat blocks or images. A missing asset is never fabricated. Use distinctive resource filenames to avoid ambiguous short wiki links. In Halloween the entrance owns Alistair, Shadeclaw, candy, the Devil's Die and the final encounter; each lair owns its Essence. In Winter Wonderland the Sanctum owns Eldrivar and Solstice, each district its creatures and relic, and the Crown its Morvanna encounter. Rooms can reference their parent district resources without duplicating them.
