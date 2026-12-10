# Campaign framework (stage 1)

The optional campaign.json manifest is the first step toward campaign-independent runtime configuration. The standalone loader returns null for legacy packs and rejects invalid manifests. Feature flags are declarations, not evidence of implemented functionality.

Example for a future custom campaign:

```json
{"version":1,"ruleset":"5e-2014","id":"custom-dungeon","title":"Custom Dungeon","features":{"dynamicLighting":true,"individualFog":true,"interactiveDoors":true}}
```

## What the switches change today

The server reads campaign.json from the root of the campaign pack (CONTENT_DIR) once at start and sends its `features` to every screen with the catalog. The screens hide what is switched off (client/campaign-features.js):

- `campaignClock`: the clock box in the DM's campaign tracker and the clock after the room's name.
- `devilsDie`: the tracker's "Roll the Devil's Die" and "Send them in" steps, and the monster card's "Build from the Devil's Die" button (the encounter is built by hand instead).
- `essence`: the tracker's Essences count and the list of bottled Essences.

Only the screens change: the server still accepts every action. A pack without campaign.json (the Halloween pack) sends no switches and everything shows as before; a campaign.json that cannot be read is reported once in the server log and treated the same way.

Omitted features default to false for explicit manifests. Legacy packs remain unchanged. Future integration must preserve existing saves and verify runtime capability before enabling any feature. The manifest alone does not make a custom pack playable.

## Delivery order

1. Manifest and loader contract, with tests.
2. Campaign-neutral vision geometry, lighting, movement and cover; server-authoritative visibility with per-character exploration.
3. Visual map editor and validation; preserve original artwork; use normalized image coordinates with calibrated distances.
4. Campaign creator with versioned import/export, isolated saves, safe asset paths and declarative triggers (no executable imported scripts).
5. Integrate existing campaign on a separate campaign branch, inspect every original map, preserve existing mechanics, validate all rooms and final encounter.
6. Regression tests and custom campaign smoke test before merge.

No campaign assets or runtime behavior are changed in this stage.
