# Content catalog and extension contract

The shared registry in app/engine/content-catalog.js accepts bounded declarative JSON objects using version 1 and ruleset 5e-2014. It distinguishes three source types:

- core: redistributable SRD 5.1 content in the reserved srd-5-1 namespace; see LICENSE-SRD.md.
- local: privately supplied or custom material, disabled by default.
- campaign: original content associated with a particular campaign identifier, enabled only for the selected campaign.

Each pack has a unique namespace. Every entry uses namespace:kind:id as its stable identity, so same-name weapons or abilities from different sources do not overwrite one another. The registry rejects duplicate active entries and duplicate pack namespaces, validates explicit cross-pack references, and filters DM-only entries from player views. Default entry visibility is dm. This filtering is not authentication or a complete spoiler boundary: arbitrary data may contain spoilers or implicit references. The server must enforce access, sanitize rendering, and validate payloads independently.

Supported kinds: race, subrace, class, subclass, background, feat, spell, weapon, armor, item, ability, effect, creature, companion and condition. The registry checks the envelope and bounded JSON structure. Trusted application validators may reject kind-specific data by throwing; without such a validator the entry is marked structural-only. Structural-only entries must not drive gameplay automatically. License labels are descriptive metadata, not proof of permission.

## Example original campaign item

```json
{
  "version": 1,
  "ruleset": "5e-2014",
  "namespace": "lantern-quest",
  "source": "campaign",
  "campaignId": "lantern-quest",
  "entries": [
    {
      "kind": "item",
      "id": "moonlit-lantern",
      "name": "Moonlit Lantern",
      "visibility": "player",
      "data": { "description": "A silver lantern with a pale blue flame." }
    }
  ]
}
```

This example is original illustrative metadata, not an existing campaign item or an executable definition. References may be declared as objects with namespace, kind and id. Every reference must resolve in the active catalog; a player-visible entry cannot explicitly reference a DM-only entry. Circular references are not evaluated or prevented at this layer.

## Integration and authoring

Proposed paths: app/catalogs/srd-5.1/ for distributable core data, local-content/ for private packs, and campaigns/<campaign-id>/content/ for campaign-specific packs. These are conventions for future loaders, not working file discovery. The registry currently accepts in-memory objects only. It does not read files, parse PDFs, execute content, or expose HTTP endpoints. The existing books/ ignore rule is retained and /local-content/ is now ignored. Git ignore does not protect previously tracked files; do not force-add private material. Only distribute material for which redistribution is permitted.

The 2014 Player's Handbook chapters 2–6 and 10–11 cover character options, equipment and spells. The Dungeon Master's Guide chapters 7–9 covers treasure, magic items and custom mechanics. The Monster Manual introduction covers creature statistics, natural attacks and innate casting. Use the supplied rulebooks as private reference; the public rules baseline is the official SRD 5.1 download at https://www.dndbeyond.com/srd and https://www.dndbeyond.com/sources/dnd/basic-rules-2014. Player interface reference: https://www.dndbeyond.com/play/characters/build.

The next background, spell, weapon, armor, magic-item and companion modules should supply kind-specific validation and catalog adapters. The effects ledger should consume validated definitions only. Campaign rules remain independent: Halloween candy, Essence abilities and Shadeclaw are integration targets, not new definitions or approved rules in this branch.

Earlier foundation branches are not yet merged into the inspected main. No live server, Docker, campaign or existing character data is changed. The registry must be connected after foundations merge. Nine regression tests are authored; run node --test app/tests/content-catalog.test.js. Execution was not verified during branch creation.
