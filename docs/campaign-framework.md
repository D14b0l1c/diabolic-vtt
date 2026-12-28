# Campaign framework (stage 1)

The optional campaign.json manifest is the first step toward campaign-independent runtime configuration. The standalone loader returns null for legacy packs and rejects invalid manifests. Three of the ten feature flags (`dynamicLighting`, `individualFog`, `dynamicScaling`) are declarations only and change nothing.

Example for a future custom campaign:

```json
{"version":1,"ruleset":"5e-2014","id":"custom-dungeon","title":"Custom Dungeon","features":{"dynamicLighting":true,"individualFog":true,"interactiveDoors":true}}
```

## What the switches change today

The server reads campaign.json from the root of the running game's campaign pack (CONTENT_DIR for the root game, the game's pinned copy otherwise) when it starts and whenever it changes game, and sends its `features` to every screen with the catalog. The screens hide what is switched off (client/campaign-features.js):

- `campaignClock`: the clock box in the DM's campaign tracker and the clock after the room's name; on a player's screen the clock line of the Campaign block and the expedition round above the hero's group.
- `devilsDie`: the tracker's "Roll the Devil's Die" and "Send them in" steps, and the monster card's "Build from the Devil's Die" button (the encounter is built by hand instead); the wording that tells the DM to roll it or a player to wait for it (groups are sent in by hand).
- `essence`: the tracker's Essences count, the list of bottled Essences and the Clues list; on a player's screen the Essences and Clues lines of the Campaign block.
- `splitParty`: the group numbers in the tracker, the hand-made lair group and the group on a player's screen.
- `finalProgression`: the secret Trust slider.
- `interactiveDoors`: a player sees doors but gets nothing to open them with.
- `tricksOrTreats`: the "candy modifiers" wording of Monster combat. With `tricksOrTreats` and `essence` both off, a player's Campaign block has no Treats count per hero.

A player's Campaign block with nothing left to show is hidden whole. "Reset the campaign" names only the parts the campaign has.

The server refuses the actions of a switched-off feature too (409 `FEATURE_OFF`, see [Campaign Creator](campaign-creator.md#feature-switches)). A pack without campaign.json (the Halloween pack) sends no switches and everything shows as before; a campaign.json that cannot be read is reported once in the server log and treated the same way.

Omitted features default to false for explicit manifests. Legacy packs remain unchanged. Future integration must preserve existing saves and verify runtime capability before enabling any feature. The manifest alone does not make a custom pack playable.

## Campaign library

A pack is also a template in the campaign library ([DM dashboard](dm-dashboard.md)): the mounted `CONTENT_DIR` pack, `data/campaigns/prebuilt/<id>/` and `data/campaigns/custom/<id>/` all use this layout. campaign.json may add `description`, `schemaVersion`, `templateVersion`, `status`, `theme`, `extraNotes`, `navigationMaps`, `library`, `creatureForms` and `collections`, and `content/game-start.json` holds what a new game starts with. Each game reads a pinned copy of its campaign, so the switches above are read for the running game's pack whenever the server changes game.

## Runtime paths and authoring folders

The tabletop reads a campaign pack by fixed paths: `Lairs/` (with `Lairs/images`), `Monsters/`, `NPCs/`, `Villain/`, `Handouts/` (the door table `Monster-List.md` and the cover) and `content/` (room scenes, room checks, the rules catalog pack). These names do not change with the layout of the vault.

Everything else is an authoring folder the author may organise freely. The one exception is the guides of the DM's reference menu, which are found in either supported layout:

| Layout | Guides | Housekeeping notes (hidden from the menu, open by link) |
|---|---|---|
| Folders (Halloween, Winter Wonderland) | notes directly in `Player Guide/` and `DM Secrets/` | `Campaign Release Review`, `Campaign Search Index`, `Vault Validation` in `Planning/` |
| Original (older campaigns) | Markdown notes at the campaign root, except `README.md` | the same three notes at the root |

A campaign.json may also list notes kept in other folders for the DM's menu (`extraNotes`) and mark maps that are drawn without a grid (`navigationMaps`); see [campaign authoring](campaign-authoring.md#runtime-paths-and-authoring-folders). An extra note is the DM's unless the list says `audience: "players"` and its own front matter already says `visibility: player-open`. A campaign.json may also give the DM a Library of book covers (`library`): see [campaign authoring](campaign-authoring.md#runtime-paths-and-authoring-folders). A pack without campaign.json reads exactly the folders above. A campaign.json may also name creatures with forms (`creatureForms`), which change form when they cross regions the DM tags on a map; see [campaign authoring](campaign-authoring.md#creatures-with-forms).

Both layouts can be mixed. The bundled campaigns are packs inside the repository's master vault, each also usable as a vault on its own, and both follow the same vault layout: guides in `Player Guide/` and `DM Secrets/`, private and housekeeping material in `Planning/` (the notes vault's saved views in `Planning/Views/`), heroes in `Characters/Heroes/`. Nothing else is read from `Planning/`, and nothing from `Characters/Heroes/`, `Planning/Sessions/` or a raw-sources folder. Wiki links with a folder path (`[[DM Secrets/DM Guide]]`) and relative Markdown links between nested guides resolve in the app. Publication from a private vault is described in [campaign publication](campaign-publication.md).

## Delivery order

1. Manifest and loader contract, with tests.
2. Campaign-neutral vision geometry, lighting, movement and cover; server-authoritative visibility with per-character exploration.
3. Visual map editor and validation; preserve original artwork; use normalized image coordinates with calibrated distances.
4. Campaign creator with versioned import/export, isolated saves, safe asset paths and declarative triggers (no executable imported scripts).
5. Integrate existing campaign on a separate campaign branch, inspect every original map, preserve existing mechanics, validate all rooms and final encounter.
6. Regression tests and custom campaign smoke test before merge.

No campaign assets or runtime behavior are changed in this stage.
