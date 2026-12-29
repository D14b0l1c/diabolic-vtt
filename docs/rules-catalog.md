# Rules catalog: the option lists for building and equipping characters

The rules catalog is one merged list of what a character can be given: weapons, armor, items, magic items, spells, feats, abilities and so on. It is built by `app/engine/rules-catalog.js` on top of the content catalog (`app/engine/content-catalog.js`, see [content-catalog.md](content-catalog.md)) from four sources:

| Source label | Namespace | Where it comes from |
|---|---|---|
| `srd` | `srd-5-1` | The System Reference Document 5.1 files in `app/catalogs/srd-5.1/` (CC BY 4.0) |
| `campaign` | `campaign` | The campaign pack's optional `content/rules-catalog.json` |
| `custom` | `custom` | Entries people add at the table, saved with the game state |
| `homebrew` | `hb-<collection>` | The [installed collections](workshop.md#installing-and-the-games-that-use-it) this game uses; none unless the Workshop can install |

The guided character builder fills its option lists from it, and a sheet with a build record is derived from it (see [derive-sheet.md](derive-sheet.md)). The hand-filled sheet still takes free text.

A campaign with a collection (`content/collection.json`) has its things in the same namespace: magic items, items, weapons, armor, feats and spells under their 5e kind, with their `effects`. An entry that `replaces` an item of `content/rules-catalog.json` takes its place in every list (Halloween's candy is a magic item, its Tricks are rules); the item keeps its id for whoever has it, and `?replaced=1` lists it too, marked `replaced`. A collection that cannot be read is left out with a word in the log, and the rest stays.

## Kinds and ids

Kinds: `race`, `class`, `background`, `feat`, `spell`, `weapon`, `armor`, `item`, `magic-item`, `ability` (an ability or feature) and `condition`.

Every option has the id `<namespace>:<kind>:<id>`, for example `srd-5-1:weapon:longsword`, `campaign:magic-item:candle-of-truth` or `custom:weapon:moon-blade-k3x9q1`. The SRD entries keep the ids of their files. SRD gear, tools, equipment packs and mounts and vehicles are all `item`: tools carry `tool: true`, packs `pack: true` with their `contents`, and everything from the mounts and vehicles tables `mountOrVehicle: true` (its `group` says which table: mounts and other animals; tack, harness and drawn vehicles; waterborne vehicles). Ordinary gear carries none of the three. Magic items are their own kind, so `srd-5-1:item:potion-of-healing` (the 50 gp entry of the gear table) and `srd-5-1:magic-item:potion-of-healing` are two entries. The SRD has no races, classes, backgrounds or abilities in these files, so those lists start empty.

## Campaign pack file: content/rules-catalog.json

Optional. It sits next to `room-checks.json` and `room-scenes.json` in the campaign pack's `content` folder.

```json
{
  "version": 1,
  "license": "Original work",
  "entries": [
    { "kind": "weapon", "id": "bone-club", "name": "Bone Club", "text": "A femur, mostly.",
      "damage": "1d6", "damageType": "bludgeoning", "properties": ["light"] },
    { "kind": "armor", "id": "pumpkin-shell", "name": "Pumpkin Shell", "category": "medium", "baseAc": 13, "dex": "max2" },
    { "kind": "magic-item", "id": "candle-of-truth", "name": "Candle of Truth", "text": "Its flame turns blue near a lie.",
      "rarity": ["uncommon"], "attunement": true, "saveBonus": 1 },
    { "kind": "spell", "id": "ghostlight", "name": "Ghostlight", "level": 1, "school": "illusion",
      "references": ["srd-5-1:spell:light"] },
    { "kind": "ability", "id": "essence-surge", "name": "Essence Surge", "text": "For the DM's eyes.", "dmOnly": true }
  ]
}
```

Top level: `version` (must be 1), `entries` (at most 1500) and an optional `license` label.

Every entry:

| Field | Meaning |
|---|---|
| `kind` | One of the kinds above. Required. |
| `id` | Lower-case letters, digits and hyphens, at most 60 characters, unique within its kind. Required. The namespace is added by the tabletop. |
| `name` | What the list shows, at most 80 characters. Required. |
| `text` | Free description, at most 16000 characters. Optional. |
| `dmOnly` | `true` hides the entry from players. Optional; entries are visible to everyone by default. |
| `references` | Optional list of up to 20 ids of other SRD or campaign entries this one relies on, each written in full (`srd-5-1:spell:light`). |

Optional structured fields, by kind. All are numbers or short text the sheet can later calculate with; leave out what does not apply.

| Kind | Fields |
|---|---|
| `weapon` | `category` (`simple`, `martial`), `weaponKind` (`melee`, `ranged`), `damage` and `versatile` (dice such as `1d8` or `2d6+1`), `damageType`, `properties` (list), `range` (`[normal, long]` in feet), `attackBonus`, `damageBonus`, `cost`, `weight` |
| `armor` | `category` (`light`, `medium`, `heavy`, `shield`), `baseAc` (0 to 30), `dex` (`full`, `max2`, `none`), `ac` (the rule as text), `strength`, `stealthDisadvantage`, `acBonus`, `cost`, `weight` |
| `item` | `group`, `tool`, `pack`, `mountOrVehicle`, `contents` (what a pack holds: a list of `{ "id": "srd-5-1:item:candle", "quantity": 5 }`, ids written in full), `speed` (`{ "amount": 40, "unit": "ft." }`, unit `ft.` or `mph`), `capacity` (pounds), `costMultiplier`, `weightMultiplier`, `acBonus`, `attackBonus`, `damageBonus`, `saveBonus`, `cost`, `weight`, `page` |
| `magic-item` | `category`, `type`, `rarity` (list), `attunement`, `attunementBy` (`kind` `class`, `race`, `alignment` or `spellcaster`, with `values`), `acBonus`, `attackBonus`, `damageBonus`, `saveBonus`, `abilityCheckBonus`, `spellAttackBonus`, `spellDcBonus`, `bonusChoices` with `bonusTo` and `bonusRarity` (an item that comes as +1, +2 or +3), `baseItem` (`kind` `weapon`, `armor`, `shield` or `ammunition`, with `ids`, `categories`, `exclude`, `restriction`), `charges` (`max` or `roll`, and `recharge`), `consumable`, `weight`, `page` |
| `spell` | `level` (0 to 9), `school`, `ritual`, `concentration`, `castingTime`, `range`, `components` (list of `V`, `S`, `M`), `material`, `duration`, `classes` (list), `page`; for a cantrip's attack line: `damage` (dice), `damageType`, and `attack` (`ranged`, `melee`) or `save` (an ability key) |
| `feat` | `prerequisite`, `benefits` (list of up to 12 sentences), `page`; numbers the sheet applies: `abilityBonus` (`{ "con": 1 }`, 0 to 2 each), `acBonus`, `saveBonus`, `initiativeBonus`, `speedBonus`, `hpPerLevel`, `hpMaxBonus` |
| `race` | `size` (`small`, `medium`, `large`), `speed`, `darkvision`, `abilityBonus` (`{ "dex": 2 }`), `languages`, `skills`, `tools`, `weapons`, `resistances`, `traits` (lists), `hpPerLevel` |
| `class` | `subclassOf` (a class id: the entry is then a subclass of that class) and `featuresByLevel` (list of `{ "level": 3, "name": "..." }`). Without `subclassOf` the entry is a note, except a [homebrew class](workshop.md#classes), which has fields of its own |
| `background` | `skills` (two), `tools`, `toolChoices`, `languageChoices` (tools and choices add up to two), `feature` (its name) |
| `ability`, `condition` | none: `name` and `text` only |

Bonuses are whole numbers from -10 to 10. The SRD magic-item file keeps an item's bonuses in one `bonus` object; the catalog gives each its own field (`ac` is `acBonus`, `attack` is `attackBonus`, `damage` is `damageBonus`, `saves` is `saveBonus`, `abilityChecks` is `abilityCheckBonus`, `spellAttack` is `spellAttackBonus`, `spellDc` is `spellDcBonus`), so SRD, campaign and custom items read the same way. The file's other structured fields are passed on as written. The ids in a pack's `contents` are not checked against the catalog unless they are also listed in `references`. `cost` is `{ "amount": 15, "unit": "gp" }` with unit `cp`, `sp`, `ep`, `gp` or `pp`. `weight` is in pounds.

The file is checked strictly. A campaign without the file simply has no pack. A file that is not valid JSON, has an unknown kind, a missing or malformed id or name, a duplicate id, a misspelt or wrongly typed field, a value out of range, a reference to an entry that does not exist, or a player-visible entry that references a `dmOnly` one is rejected whole: the server logs one warning naming the entry and the fault, starts anyway, and serves the SRD and custom entries without the pack. The file is read again within a few seconds of being changed, so no restart is needed after a correction.

`dmOnly` filtering follows the same honour system as the rest of the tabletop: it is not authentication, and the campaign folder itself is served to browsers under `/content/`.

## Reading the catalog

`GET /api/rules-catalog?kind=weapon` returns the options of one kind, sorted by name:

```json
{ "kind": "weapon", "options": [
  { "id": "srd-5-1:weapon:dagger", "kind": "weapon", "name": "Dagger", "source": "srd", "category": "simple", "weaponKind": "melee",
    "damage": "1d4", "damageType": "piercing", "properties": ["finesse", "light", "thrown"], "range": [20, 60],
    "cost": { "amount": 2, "unit": "gp" }, "weight": 1 }
] }
```

Each option has `id`, `kind`, `name`, `source` (`srd`, `campaign`, `custom` or `homebrew`) and the structured fields it has. Custom entries also carry `creator`, homebrew ones `collection` (`id`, `author`, `version`) and, when the app does not work out all of it, `manual` (a list of sentences to read at the table). A homebrew `item` may have the fields of a magic item; entries only the DM sees carry `dmOnly: true`. Descriptions are left out to keep the lists small.

- `&text=1` adds each option's `text` to the list.
- `&role=dm` includes the DM-only entries. Without it they are left out, as on the event stream. When the server has a `DM_PASSPHRASE`, or the game has a DM key, it counts only for the DM: the DM's screen (`x-connection`), the passphrase (`x-dm-key`) or the game's key (`x-game-key`); in protected mode, the DM's session. Anybody else gets the players' answer.
- Without `kind` the answer is `{ "kinds": [ { "kind", "label", "count", "custom" } ] }`: every kind, how many options this role sees, and whether people may add their own.
- An unknown kind answers 400 `{ "error": "Unknown kind" }`.

`GET /api/rules-catalog/entry?id=srd-5-1:spell:fireball` returns one option with its `text`, or 404 `{ "error": "No such entry" }` when there is none or the role may not see it.

Text comes from campaign authors and from people at the table: a screen that shows a name or description must escape it.

## Custom entries

People add their own options with three actions on `POST /api/action`, sent like every other action (`who` is the sender's name, `role: "dm"` marks the DM):

| Action | Body | Effect |
|---|---|---|
| `customAdd` | `{ "type": "customAdd", "entry": { "kind": "weapon", "name": "Moon Blade", "text": "...", "damage": "1d8" } }` | Adds the entry; the server gives it an id and records the sender as `creator`. |
| `customEdit` | `{ "type": "customEdit", "id": "custom:weapon:moon-blade-k3x9q1", "entry": { "name": "...", "text": "...", ... } }` | Replaces the entry's name, text and fields. Its id, kind and creator stay. |
| `customRemove` | `{ "type": "customRemove", "id": "custom:weapon:moon-blade-k3x9q1" }` | Removes the entry. |

The answer is 204 with no body, or 400 `{"error":{"code":"ACTION_REFUSED","message"}}` with the reason in `message`. After every change all open screens receive the event `{ "type": "rulesCatalog", "kind": "weapon" }` and should fetch that kind's list again; the event carries no entry details.

Custom kinds: every kind except `condition`. The structured fields are the ones in the table above; all are optional, so a `race`, `class` or `background` entry with only `name` and `text` is a free-text note.

What is typed is made safe rather than refused where possible: the name is cut to 80 characters and `text` to 6000, numbers are brought into range, and unknown or unusable fields are dropped. A missing name, an unknown kind, or a name another custom entry of that kind already has is refused. The list holds at most 400 entries, and at most 100 per player.

Who may change what is decided by one function, `mayChangeCustom` in `app/engine/rules-catalog.js`: the DM may add, edit and remove any entry; a player may add entries and may edit or remove only the ones they added. Only the DM can set `dmOnly` on a custom entry.

Custom entries are stored in the game state (`customContent` in `state.json`), so they are saved with the game, survive a restart and are kept by **Start the campaign over**.

## Tests

`node --test app/tests/rules-catalog.test.js`
