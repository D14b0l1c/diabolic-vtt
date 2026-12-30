# The content contract

One file format, one way to name things and one way to name an exact version of them, for everything people make for the tabletop: weapons, spells, monsters, maps and whole collections. The code is `app/engine/content-contract.js`; its tests are `app/tests/content-contract.test.js`, with example packs in `app/tests/fixtures/content-contract/`.

**Status.** The module exists and is tested. The server uses it to read [the collections a campaign names](#the-collections-a-campaign-names), and its pinned references and license check for [hero files](../hero-files.md#where-entries-come-from). The [Workshop](../workshop.md) reads, installs and exports homebrew with it. The [database](sqlite-foundation.md#content) keeps packs, the application's own collections among them, on a server where it is switched on; it is off by default. Parts marked *(not built)* describe what is planned.

## A pack

A pack is one JSON file that holds one collection.

```json
{
  "format": "diabolic-vtt-homebrew",
  "schemaVersion": 1,
  "source": { "id": "pier-nights", "name": "Pier Nights", "author": "Harbor Lab", "url": "https://example.org/pier-nights", "sharing": "private" },
  "packVersion": "1.1.0",
  "ruleset": "5e-2014",
  "license": { "id": "CC-BY-4.0", "url": "https://creativecommons.org/licenses/by/4.0/", "attribution": "Pier Nights by Harbor Lab", "redistribution": "with-attribution" },
  "dependencies": [ { "source": "harbor-lab", "versions": ["1.0.0", "1.0.1"], "required": true } ],
  "assets": [
    { "digest": "sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08", "mime": "image/webp", "bytes": 48213, "width": 1400, "height": 1050,
      "license": { "attribution": "Drawn by Harbor Lab", "redistribution": "with-attribution" } }
  ],
  "entries": [
    { "kind": "item", "id": "signal-lens", "name": "Signal Lens", "data": { "weight": 1, "charges": 3, "text": "Flash a signal across the harbor." } },
    { "kind": "encounter", "id": "low-tide", "name": "Low Tide", "dmOnly": true, "data": { "creatures": [ { "ref": "hb-harbor-lab:monster:mud-crab", "count": 3 } ] } }
  ]
}
```

| Field | Rule |
|---|---|
| `format`, `schemaVersion` | Exactly as above. Another version is refused, not guessed at. |
| `source.id` | Required. Lower-case letters, digits and hyphens, at most 77 characters, not a reserved name. |
| `source.name`, `author`, `url`, `uid` | Optional. `uid` is a UUID that stays with the collection when its other details change. |
| `source.sharing` | `private` (what it means when missing) or `shared`. It is the author's wish and grants nothing: on a server the collection is private until the DM who keeps it [shares it](../shared-homebrew.md). |
| `packVersion` | Required. Your label for this version, such as `1.0.0`: letters, digits, `.`, `-`, `+`, `_`, at most 40. |
| `ruleset` | Required. Files are written with `5e-2014`; `dnd-5e-2014` is read as the same. Any other is refused. |
| `license` | Optional, see [Licenses](#licenses). |
| `dependencies` | Optional: the collections this one needs. `versions` is one exact label or a list; ranges such as `^1.0` are not read. `required` is true unless you say false. Both sides must be for the same ruleset; that and whether they are there are checked at installation. |
| `assets` | Optional: a record of each picture or other file. Digest, type and size in bytes always; width and height for `image/...`. The record is a claim: whoever stores the file checks it, and decides which types are allowed *(not built)*. |
| `entries` | Required, may be empty: `kind`, `id` (at most 60 characters), `name` (at most 120), `data` (an object), and optionally `dmOnly`. Leaving `dmOnly` out means the author does not ask to hide the entry; a kind may still be shown to the DM only. |

**Kinds:** `item`, `weapon`, `armor`, `spell`, `ability`, `feat`, `class`, `subclass`, `race`, `background`, `condition`, `monster`, `companion`, `map`, `encounter`, `handout`, `magic-item`, `subrace`, `effect`, `npc`, `poison`, `disease`, `trap`, `madness`, `mechanic`, `lore`. The engine's own word for a monster, `creature`, is read as `monster`. A kind in this list is one a pack may hold; whether the tabletop can play it is up to its builder.

**Limits:** 2000 entries, 20 levels of nesting in the whole file, 2000 rows in a list, 500 fields in an object, 16000 characters in a text, 120 in a field name, 20000 values in an entry, 400000 values and 10 million characters in a pack. The nesting, list, field and text limits are those of the [content catalog](../content-catalog.md). The character lists show names of up to 80 characters.

**Which kind.** A thing goes where the SRD 5.1 has it, whatever campaign it is from; `mechanic` and `lore` are for what has no place there. The list is in [Where a thing belongs](../import-formats.md#where-a-thing-belongs).

A field the contract does not know is kept and reported as a warning. `null` in an optional field is the same as leaving it out.

## Monsters

The `data` of a `monster` entry has one of three forms. The contract carries all three unchanged; the check for monsters reads them.

| `data` | What it is |
|---|---|
| no `form` | A stat block: one set of numbers for every level. |
| `{ "form": "levels", "profile": { ... } }` | Numbers that grow with the party. `profile` is a whole [creature profile](../campaign-authoring.md#creature-profiles), as a campaign keeps in `content/monster-profiles/`: stat lines by level, numbers by the count of heroes, powers, pools and forms. `CreatureProfiles.check` reads it. |
| `{ "form": "formula", "profile": { ... } }` | A profile as in `app/monster-profiles/`, which `app/client/scaling.js` builds for a level. Only for collections that come with the application. |

- `profile` is the file as it is. Nothing is worked out, rounded or left out, so a creature taken from a pack plays exactly like the one in the campaign.
- `profile.name` and the entry's `name` are the same.
- A `form` a reader does not know is an error, never read as a stat block.
- A picture is an asset of the pack. A path inside `profile`, such as `token`, still means a file of the campaign and is a hint, as `file` is.
- Lore, loot, encounters and the names of a creature's forms stay with the campaign, which [names the collection](#the-collections-a-campaign-names) as something it needs.

The Workshop and the builders play a monster of the first form. The other two are only for the application's own collections; the monster builder does not check them.

Some monsters also have a class. A stat block may say it in `class` ("wizard") and `classLevel` (1 to 20, only beside `class`); a profile says it beside `profile`, in the same two fields. Nearly all have none.

## People

A hero or an NPC has a **name** of their own and a **race**, and may have a class. A monster has only its race, which is what it is: "a ghoul". So somebody with a name is an entry of the kind `npc`. The name is the entry's `name`; `app/engine/npc.js` checks the rest of `data`:

| Field | What it is |
|---|---|
| `race` | "Human", in a line of text |
| `class`, `level`, `subclass` | The class by its id, such as `warlock`, or the key of a homebrew class; the level is 1 to 20 and needs a class |
| `role` | What they are in the story, in a few words |
| `size`, `type`, `alignment` | As in a stat block |
| `text` | What is told of them |
| `dmNotes` | What only the DM may know. The game keeps it apart from the sheet and sends it to no player |
| `picture` | A picture that the table serves, such as `/uploads/lamp-keeper.png` |
| `statBlock`, `sheet` or `monster` | Their numbers, at most one of the three: a stat block; a sheet as a campaign's `game-start.json` has it; or the key of the monster that has them |

- What the notes do not say is left out, never guessed. Only the name is needed here; a homebrew file needs the race too, and may not have a `sheet`.
- An NPC whom the players do not know, or whose text gives something away, has `dmOnly`: true for the whole entry. The one secret field inside an entry that players may see is `dmNotes`.
- A pack without the kind is read exactly as before, with the same digest. How the Workshop takes one, and what the table does with it: [NPCs](../workshop.md#npcs).

## The collections a campaign names

A campaign owns no collection and needs none. In `campaign.json` it may name those it needs or suggests:

```json
"collections": [
  { "source": "srd-5-1" },
  { "source": "pier-nights", "versions": ["1.0.0", "1.1.0"] },
  { "source": "harbor-lab", "versions": "2.0.0", "required": false }
]
```

- A row is written as in `dependencies`, with the same rules and codes, except that `versions` may be left out: any version will do. `required` is true unless you say false; false means suggested. At most 200 rows, each collection once. The collection is for the campaign's own ruleset.
- `checkCollections(list)` answers `{ collections, findings }`. An error leaves out its row and never refuses the campaign. `campaign-manifest.js` passes the findings on as plain warnings; a campaign without the field reads as it always did, and an older server ignores the field.
- `resolve(collections, ruleset, available)` of `app/engine/campaign-collections.js` compares the rows with what there is and answers `{ collections, findings }`. Each row has a `state`: `met`, `missing`, `other-version` or `other-ruleset`. A later version of a shipped collection that holds the one you name whole is `met` too. A required one that is not met is a warning: `DEPENDENCY_MISSING`, `DEPENDENCY_VERSION` or `DEPENDENCY_RULESET`. A suggested one only has its state.
- `available` is handed in. The server gives `builtIn()`, the collections that come with the application: `winter-wonderland` only where its campaign came with the server, because its files lie there. What `listCollections` of the database answers has the same shape *(not built: the server does not ask the database here, so a homebrew collection always counts as missing)*.
- `setCampaignFromManifest(manifest, { principal, creatorId, choose })` of `app/storage/repositories/content.js` writes the list to the database: the newest accepted release for a collection named with versions, none for one named without. What is not met is left out with a finding, and so is an id that two people chose, unless `choose` says which is meant (`DEPENDENCY_AMBIGUOUS`). `campaign.json` stays the record of what the campaign asks for *(not used by the server yet)*.

Nothing is refused when a collection is missing, because a campaign is played from its folder. On a server that plays from the database each game also points at [the collections it uses](sqlite-foundation.md#in-the-games-of-a-server).
## Effects and links

An entry of any kind may say in `data` what it does, and which entries it goes with. `app/engine/content-effects.js` checks these fields; [their words](../import-formats.md#what-a-thing-does) are the same for every kind.

| Field | What it is |
|---|---|
| `effects` | What it gives or takes: each a `kind`, what it is about, how much, for how long, whether it is used up and whether it stacks. In a `condition` the name is taken: there it is words, and `does` is the data |
| `partOf` | The key of the entry it belongs to, or a list: a power of a relic, a trick of a person |
| `replaces` | The key of an entry of the same collection whose kind was wrong in an earlier version. That one stays as it was, so games and files that name it go on; lists leave it out |
| `from` | The file of the campaign that says it |

- A feat that has `stages` with `gives`, and an `effect` with its `operations`, need no `effects`: both are read as such.
- A key never changes its kind. To put a thing in another kind, add an entry with the same id under the right one, and name the earlier one in `replaces`.

## Checking a pack

`checkPack(value, { validators })` answers `{ pack, findings }`. `pack` is a normal copy, or null when there is an error; the input is never changed. In the normal copy the defaults are filled in, texts of the envelope are trimmed, the ruleset and kinds have one spelling, and entries, dependencies, assets and `versions` are sorted by their identity. Lists inside `data` keep their order.

What is inside `data` is the builder's business. It passes a function per kind, which gets a copy of `{ key, kind, id, name, ruleset, dmOnly, data }` and answers a list of findings with its own codes. Without one, only the safety of `data` is checked: a pack that passes is well formed, not playable.

A finding is `{ severity, code, path, message }`. `severity` is `error` (no pack) or `warning`. `path` is a JSON Pointer (`~` is written `~0` and `/` is written `~1`). For a finding in an entry, `index` is the entry's place in the file, counted from 0, `entry` is its key when it has a valid one, and `path` starts inside the entry: `/data/actions/0/name`. Without `index` the path starts at the top of the file. `filePath(finding)` gives the path from the top for both. An importer adds `file`, `row` and `column` when it knows them. At most 100 errors and 100 warnings are listed.

| Code | Meaning |
|---|---|
| `FORMAT_UNSUPPORTED` | The file is not a content pack. |
| `VERSION_UNSUPPORTED` | The pack was made for another version of the format. |
| `RULESET_UNSUPPORTED` | The pack names no ruleset this version plays. |
| `FIELD_MISSING` | A required field is not there. |
| `BAD_VALUE` | A field has the wrong type, length or value. |
| `BAD_ID` | An id is not written as ids are. |
| `RESERVED_ID` | The id belongs to the application. |
| `KIND_UNKNOWN` | The kind is not one a pack can hold. |
| `DUPLICATE_ENTRY` | Two entries have the same kind and id. |
| `DUPLICATE_ASSET` | Two asset records have the same digest. |
| `DUPLICATE_DEPENDENCY` | The same collection is named twice. |
| `SELF_DEPENDENCY` | The pack depends on itself. |
| `UNSAFE_KEY` | A field name that JavaScript treats specially. |
| `UNSAFE_VALUE` | A value that JSON cannot carry exactly. |
| `TOO_DEEP` | The data is nested too deeply. |
| `TOO_LARGE` | A text, list, object, entry or the whole pack is over its limit. |
| `VALIDATOR_FAILED` | The check for this kind of entry did not finish. |
| `UNKNOWN_FIELD` | Warning. A field this version does not know. It is kept. |
| `LICENSE_UNKNOWN` | Warning. Nothing says whether this may be passed on. |
| `ATTRIBUTION_MISSING` | Warning. The license asks for a credit and none is given. |
| `MORE_FINDINGS` | There are more findings of this severity than are listed. |

## Names

A **key** is `<namespace>:<kind>:<id>`, the same as in the [rules catalog](../rules-catalog.md): `hb-pier-nights:item:signal-lens`. The namespace of a pack is `hb-` and its source id. A display name is never an identity.

Reserved: `srd-5-1`, `halloween-haunted-mansion` and `winter-wonderland` are collections that come with the application. A dependency may name them, and their namespace is the id itself, without `hb-`. `campaign`, `custom`, `system` and `core` name no collection. A pack that claims any of these is refused.

Two people can choose the same source id. The id in a file is a claim; the server gives each collection a key of its own, and that key keeps them apart.

A **pinned reference** still means the same thing later. Use one for anything in play:

- `{ "ref": "hb-harbor-lab:item:rope", "release": "rel_...", "digest": "sha256:..." }`
- Every campaign has a `campaign:` namespace and every game a `custom:` one, so those keys name theirs beside them: `{ "ref": "custom:weapon:moon-blade", "game": "main" }`, `{ "ref": "campaign:item:key", "campaign": "test-keep" }`. They may leave out `release` and `digest` together.

`release` only means something on the server that made it. Between servers, match by `digest`.

## Releases

A release is one version of one collection for one ruleset, and never changes.

- **Digest:** `sha256:` and the SHA-256 of the canonical JSON of the normal pack, as UTF-8. It covers everything in the pack: version label, license, dependencies, asset digests and fields the contract does not know. Four fields that say where a file was or when it moved are kept in the copy but not counted: `exportedAt`, `uploadedAt`, `importedAt` and `file` at the top, and `file` in an asset. `file` is a hint for people; never open a path because a pack names it.
- **Release id:** `rel_` and the first 32 hexadecimal digits of the SHA-256 of the canonical JSON of `[source key, ruleset, digest]`, with the ruleset as files write it.
- The same digest again is the same release: nothing new is stored. The same version label with a different digest is refused; give it a new label.
- A game uses one release of a collection at a time. Heroes and monsters in play keep the release they were made from *(not built)*.

**Canonical JSON** (`canonicalJson`) is one text for each value:

| Value | Rule |
|---|---|
| Objects, lists | No spaces. Keys sorted by UTF-16 code unit. Lists in their own order. |
| Numbers | As JavaScript writes them: `1.0` is `1`, `-0` is `0`. A number beyond 9007199254740991 either way is refused, because JSON readers disagree about it: write it as text. |
| Text | As `JSON.stringify` writes it. Half a surrogate pair is refused, because it has no UTF-8 form. |
| Unicode | Not normalised: an accented letter written as one character and as two are different texts. Normalising depends on the Unicode version, which changes with the runtime. An editor should save text in NFC. |
| Anything else | `undefined`, a gap in a list, dates, functions and the like are refused. |

The tests hold the digests of the example packs. If one changes, every release made before would get another id: that needs a new `schemaVersion`.

## Licenses

`license`, for the pack and for each asset: `id` (a short name, such as `CC-BY-4.0`), `url`, `attribution` (the credit to show) and `redistribution`:

| `redistribution` | Private use | In something shared |
|---|---|---|
| `allowed` | yes | yes |
| `with-attribution` | yes | yes, with the `attribution` text; without that text, no |
| `not-allowed` | yes | no |
| `unknown`, or missing | yes | no |

An asset does not take over the pack's license. `mayRedistribute(license)` answers the last column. Packs, exports and shared campaigns must ask it for the pack and each asset. Exports of homebrew and hero files do; exports of a campaign do not yet. The record is what the author says, not proof of a right. A pack may not hold text from a rulebook outside the System Reference Document unless its owner allows it.

## In the database

The tables are there but switched off: [SQLite foundation](sqlite-foundation.md#content). The database writes the ruleset as `dnd-5e-2014`; `Rulesets.fromAnySpelling` reads both.

| Part of a pack | Table |
|---|---|
| `ruleset` | `rulesets` |
| `source.author` | `creators` |
| `source`, with the server's own source key | `content_sources` |
| `packVersion`, the digest and the release id | `releases` |
| `license` | `content_licenses` |
| `entries`: key, kind, name, `data` | `definitions` |
| references inside `data`, as each builder reads them | `definition_edges` |
| `dependencies`, and the release each was matched with | `release_dependencies` |
| `assets` | `asset_blobs` (the file, once per digest), `asset_refs` (who may reach it, and its license) |
| the release a game uses, and the one behind each key | `game_releases`, `game_bindings` |
| the collections a campaign names | `campaigns`, `campaign_sources` |
| the fields of `data` that lists search and sort by | [the detail tables](sqlite-foundation.md#a-table-for-each-kind), one or more for each kind |

To export a release with the same digest, the database must keep the whole normal pack: also `dmOnly`, `sharing`, and the fields the contract does not know. Keeping its canonical JSON beside the rows is enough. Knowing a digest gives no access to a file.

## Functions

| Function | Answers |
|---|---|
| `checkPack(value, { validators, builtIn })` | `{ pack, findings }`. `builtIn: true` is only for the collections that come with the application. |
| `checkCollections(list)` | `{ collections, findings }`: the collections a campaign names, without the rows that have an error |
| `filePath(finding)`, `pointer(segments)` | A path from the top of the file; an escaped JSON Pointer |
| `parseKey(text)`, `formatKey({ namespace, kind, id })` | The parts or null; the key, or a `TypeError` |
| `parsePin(value)`, `formatPin(value)` | A pinned reference in its normal form or null; one text to compare by, or a `TypeError` |
| `namespaceOf(sourceId)` | The namespace, or null |
| `publicKind(kind)`, `engineKind(kind)` | `creature` to `monster`, and back |
| `canonicalJson(value)` | The text, or a `TypeError` with `code` and `path` |
| `packDigest(value)`, `digestOf(bytes)`, `releaseId(sourceKey, ruleset, digest)` | Digests and ids. Node only: a page gets an error. |
| `isDigest(value)`, `mayRedistribute(license)` | true or false |

A page can load `rulesets.js` and then this file, and use `ContentContract`. The rules engine bundle carries it as `DiabolicEngine.contentContract`; digests are made on the server only.
