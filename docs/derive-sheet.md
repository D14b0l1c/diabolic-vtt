# Derived sheet engine

`app/engine/derive-sheet.js` turns a build record into a full 2014 character sheet. It is pure: no I/O, no clock, no randomness, and it never changes its inputs. The server runs it for every sheet that carries a build record (see "Sheets with a build" below).

```js
const { deriveSheet, deriveLevelUp, toLegacySheet, effectTemplates } = require("./engine/derive-sheet");
const sheet = deriveSheet(build, catalogs);
```

Rules numbers follow the SRD 5.1 (`app/catalogs/srd-5.1/SRD_CC_v5.1.pdf`, see `LICENSE-SRD.md`). The module stores numbers, ids and short names only.

## Inputs

`catalogs` is a plain object of arrays; every key is optional: `weapons`, `armor`, `gear`, `tools`, `packs`, `magicItems`, `spells`, `feats`, `conditions` (the JSON files in `app/catalogs/srd-5.1/`), plus `subclasses` and `backgrounds` (local definitions in the shapes `subclasses-2014.js` and `backgrounds-2014.js` accept) and `languages`.

## Build record

The record is the version 1 record of `character-build.js` with more optional fields. `normalizeBuild` still accepts it unchanged (it ignores the fields it does not know), and `deriveSheet` calls `normalizeBuild` first, so a record that fails there fails here.

| Field | Meaning |
|---|---|
| `version`, `ruleset`, `baseAbilities`, `backgroundId`, `subclasses` | As in `character-build.js` |
| `race` | `{id, subraceId}` as before, plus `choices: {ability, skill, language, tool, ancestry, wizardCantrip}` (arrays, the keys `races-2014.js` uses) or `custom: {name, size, speed, darkvision, bonuses, languages, skills, tools, weapons, resistances, traits, hpPerLevel, innateSpells: [{id, level, slotLevel, uses, recovery}], spellAbility}` for a campaign race. `custom` is read through `cleanRaceCustom`: the ranges of a rules-catalog race, whole numbers only, bounded lists; what does not fit is left out |
| `advancement[]` | `{classId, hpRoll}` as before, plus `asi: {str: 2}` or `{str: 1, dex: 1}`, or `feat: "id"` or an inline feat, at that class level |
| `background` | `{skillReplacements, toolReplacements, tools, languages}`: the picks for `backgroundId` |
| `choices.skills` | `{classId: [skill names]}`: class skill picks (first class: its full count; later classes: the multiclass grant) |
| `choices.tools` | `{classId: [tool ids]}`: instrument or tool picks |
| `choices.languages` | Extra languages |
| `choices.options` | `{classId: {kind: [ids]}}`. `kind` is a kind from `optionsDueAt` in `class-options-2014.js`: `fighting-style`, `expertise`, `skill`, `language`, `metamagic`, `eldritch-invocation`, `pact-boon`, `land`, `hunters-prey`, `defensive-tactics`, `multiattack`, `superior-hunters-defense`, `favored-enemy`, `favored-terrain`, `dragon-ancestor` |
| `equipment[]` | An id, or `{id, name, equipped, attuned, quantity, bonus, baseItemId, offHand}` plus inline numbers. `equipped` defaults to true; for a weapon it means in hand, for armour or a shield worn. `bonus` picks +1, +2 or +3 for a catalog item that offers it; `baseItemId` names the weapon or armour a generic magic item is made of |
| `spells[]` | An id, or `{id, classId, prepared, source, arcanum, anyList}` plus inline spell fields. Only entries with no `source` (or `"class"`) count against known, prepared and cantrip limits |
| `feats[]`, `features[]` | Ids (looked up in `custom`) or inline entries |
| `effects` | An array of effect definitions (at most 32). Each is checked by `normalizeDefinition` in `effects.js`; one that fails is ignored with a warning. A ready-made ledger is not read |
| `conditions[]` | Condition ids, or `{id: "exhaustion", level: 3}` |
| `custom` | Campaign entries looked up before the SRD catalogs: `{weapons, armor, items, spells, feats, features, subclasses, backgrounds}`. `classes` holds the hero's own copy of a [homebrew class](workshop.md#classes), one at most |
| `origins[]` | Where the entries in the build come from ([hero files](hero-files.md#where-entries-come-from)). Checked and kept; no number is worked out from it |
| `overrides` | `{field: value}`, see below |

### Inline and campaign entries

They use the catalog field names, so a campaign item behaves like an SRD one.

- Weapon: `damage`, `damageType`, `properties`, `category` (`simple` or `martial`), `kind` (`melee` or `ranged`), `range: [normal, long]`, `versatile`, `attackBonus`, `damageBonus`, `proficient`.
- Armour: `baseAc`, `dex` (`full`, `none`, `max2`, `maxN` or a number), `category` (`light`, `medium`, `heavy`, `shield`), `strength`, `stealthDisadvantage`, `acBonus`.
- Any item, feat or feature: `acBonus`, `attackBonus`, `damageBonus` (with `damageBonusWeapons: [ids]` to limit it), `saveBonus`, `abilityCheckBonus`, `initiativeBonus`, `speedBonus`, `hpMaxBonus`, `hpPerLevel`, `spellAttackBonus`, `spellDcBonus`, `abilityBonus: {con: 2}`, `abilitySet: {str: 19}`, `resistances`, `immunities`, `vulnerabilities`, `proficiencies: {armor, weapons, tools, skills, saves, languages}`, `expertise`, `senses`, `speeds`, `unarmoredAc: {base, abilities, allowShield}`, `spells`, `uses: {max, recharge}`, `attunement`, `attunementBy`.
- Spell: catalog fields, plus for a damage cantrip `damage`, `damageType`, `attack` (`ranged` or `melee`) or `save` (ability key), `beams`.

- `effects`: what the entry gives, as data ([the list](import-formats.md#what-a-thing-does)). `item-effects.js` reads what holds by itself into the fields above; a field the entry has itself wins, so nothing counts twice. What helps on a die (advantage, immunity to a condition) comes back in `lasting`, one entry for each thing.

On a weapon, `attackBonus` and `damageBonus` belong to that weapon. On any other item they apply to every weapon attack. An item that needs attunement applies its numbers only while `attuned`.

## Output

| Field | Contents |
|---|---|
| `level`, `proficiencyBonus`, `classes[]`, `race`, `background`, `size` | Identity |
| `abilities.<key>` | `{score, mod, permanent}`. `permanent` is base + race + improvements + the ability increases of feats (neither goes above 20); `score` adds items and effects |
| `hp` | `{max, hitDice: {die: count}, hitDiceText, sources[]}` |
| `ac` | `{value, formula, sources[]}` |
| `speed`, `speeds`, `senses`, `passive`, `initiative`, `checks`, `languages` | `checks`: plain ability checks by ability |
| `proficiencies` | `{armor[], weapons[], tools[{id, expertise}], saves.<key>{proficient, bonus}, skills.<name>{ability, proficient, expertise, bonus, sources}}` |
| `attacks[]` | `{name, itemId, kind, ability, proficient, toHit, damage, damageType, properties, range, notes}`; spell lines add `spellId`, `save`, `saveDc` |
| `attacksPerAction`, `criticalRange` | |
| `spellcasting` | `{classes.<id>{ability, saveDc, attackBonus, mode, cantripsKnown, spellsKnown, prepared, spellbook, maxSpellLevel, listSource}, racial, table, casterLevel, slots[], pact}` |
| `spells[]` | `{id, name, level, school, classId, ability, source, prepared, alwaysPrepared, uses, ...}` |
| `features[]` | `{id, name, source, level, uses: {max, recharge}, values, choices}` |
| `resources.<classId>` | The `classResources` numbers for that class level |
| `resistances`, `immunities`, `vulnerabilities`, `conditions[]`, `rollNotes[]` | `rollNotes` entries are `{roll, mode, source}` |
| `attunement` | `{used, max: 3, items[], warnings[]}` |
| `equipment[]`, `grants`, `limitedEffects` | |
| `pending[]` | Choices not yet made: `{source, kind, count}` |
| `warnings[]` | `{code, message, ...}`. Warnings never stop the derivation |
| `overridden[]` | `{field, derived, value}` |

## Rules covered

- Hit points: full die at level 1, then the recorded roll or the average; Constitution applies to every level; hill dwarf and Draconic Resilience add 1 per level.
- Armor Class: the best single base that applies (armour, 10 + Dex, either Unarmored Defense, Draconic Resilience, Mage Armor), then shield, item bonuses, Defense style, effects.
- Hands: a hero has two. A worn shield takes one, a weapon in hand one, a weapon with the two-handed property both (a bow or crossbow counts as two hands while it is held ready: a table simplification of "two hands when you attack with it"). A counted row (five javelins) is one weapon in one hand; ammunition, armour and other items take none. When a build marks more as held than fits, worn shields keep their hand first (so Armor Class does not change), then weapons in list order; the rest are treated as carried, not held: they get no attack line, the inventory says "(carried: no free hand)", the derived item has `handsFull: true`, and a `hands-full` warning names them. Nothing is removed from the build. `derived.hands` is `{used, max}`; `heldHands(equipment, catalogs, custom)` gives the same count per entry. Not modelled: a lance's one hand when mounted, a free hand to load a hand crossbow or sling, wands and spellcasting focuses in hand.
- Attacks: only for weapons in hand. Strength or Dexterity by weapon, proficiency only when proficient, a two-handed line for a versatile weapon while the other hand is empty, magic bonuses, Archery, Dueling, Two-Weapon Fighting, Martial Arts, rage damage, notes for Great Weapon Fighting, Sneak Attack, Improved Divine Smite, Divine Strike and the critical range; damage cantrips by total level; Eldritch Blast beams and Agonizing Blast.
- Saves from the first class only; later classes give the `multiclassGrant` subset. Expertise, Jack of All Trades, Remarkable Athlete, Diamond Soul, Slippery Mind, Aura of Protection.
- Speed: race, heavy armour below its Strength score, Fast Movement, Unarmored Movement, exhaustion, grappled and restrained.
- Spell slots (single class, multiclass, pact), limits per class, always-prepared subclass spells, racial spells by level.

## Effects and conditions

Effect operations are read through `summarizeEffects`: `add`, then `set`, then `minimum` and `maximum`, on ability scores, `ac`, `speed`, `attack`, `damage`, `criticalThreshold`, `saves`, `abilityChecks`, `spellAttack`, `spellDc`, `hpMax` and `initiative`. `attack` applies to weapon and spell attacks. Roll modes and defences are passed through.

Two states are recognised by a `grant` operation: id `rage` (rage damage on melee Strength attacks, by barbarian level) and id `mage-armor` (13 + Dex without armour). `effectTemplates.rage()` and `effectTemplates.mageArmor()` return ready definitions.

## Overrides

`overrides` keys are the numbers the sheet and the builder let a player type over, each a whole number in its range (`OVERRIDES` in `derive-sheet.js`): `ac` 0 to 40, `hpMax` 1 to 999, `speed` 0 to 200, `abilities.<key>` 1 to 30. An `abilities.<key>` override is applied early, so everything that depends on the score follows. The others replace the final value only. Any other key, and a value that is not a whole number in range, is not applied (warning `override-unknown` or `override-invalid`) and `cleanBuild` leaves it out of what is stored.

Every number the derived sheet hands on (hit points, Armor Class, speeds, senses, initiative, passive scores, check, save and skill bonuses) is a finite whole number in a fixed range, whatever the build held: numbers read from a build are kept within ±100000 before they are summed, and `toLegacySheet` keeps `level` within 1 to 20 and each ability score within 1 to 30.

## Level up and the current sheet

`deriveLevelUp(build, classId, catalogs)` returns `{classId, classLevel, characterLevel, newClass, proficiencyBonus, features, choices[], slots, pact, warnings}` for one more level of `classId`. `choices` holds, in order: `hp`, `multiclass` with its grant (new class only), `asi-or-feat`, `subclass`, `cantrip`, `spell`, `spell-swap`, `prepared-spells`, then the entries from `optionsDueAt`.

`toLegacySheet(derived, build)` returns the flat fields `cleanSheet` in `app/server.js` stores: `cls`, `race`, `level`, `ac`, `hpMax`, `speed`, `hitDice`, `abil`, `saves`, `skills` (0, 1 or 2), `spellAbil`, `attacks` (at most 12 of `{name, hit, dmg}`), `rolls`, `features`, `spells`, `inventory`.

An attack row for a spell that calls for a saving throw has no attack roll: it also carries `save: {dc, abil}`, `hit` is 0 and `dmg` holds only the dice and the damage type (`"2d8 radiant"`).

`rolls` is `rollBonuses(derived)`: the bonus of every d20 roll the play screens offer, `{init, saves: {str..cha}, checks: {str..cha}, skills: {name: n}, spell?}`. `checks` are plain ability checks (`derived.checks`), which include half proficiency where a feature grants it (Jack of All Trades, Remarkable Athlete), as `init` does. The sheet, the hero panel and the initiative tracker all read these through `derivedBonus` in `app/client/hero-cues.js`; a sheet without a build has no `rolls` and keeps its own sums.

## Browser

The file is a plain script as well as a CommonJS module. In a page it reads its ten dependencies from `globalThis.DiabolicEngine` (`races`, `classes`, `subclasses`, `backgrounds`, `multiclass`, `build`, `options`, `spellcasting`, `effects`, `itemEffects`) and puts its API on `globalThis.DeriveSheet`. Those nine files are CommonJS and cannot be plain scripts as they stand, so the page has to wrap each one (with `rulesets.js` and `homebrew-class.js`, which some of them require, among the sources):

```js
const cache = {};
function load(name, sources) {            // sources: {name: file text}
  if (!cache[name]) {
    const module = cache[name] = { exports: {} };
    new Function("module", "exports", "require", sources[name])(module, module.exports, r => load(r.slice(2), sources));
  }
  return cache[name].exports;
}
```

`abilities-2014.js` is not needed (it requires `node:crypto`).

## Sheets with a build

A sheet may carry an optional `build` record. `app/engine/build-sheet.js` connects the two, for the server and for the browser:

- `cleanBuild(raw)` keeps the known build fields as plain data, runs `normalizeBuild`, and refuses a build over 30000 characters of JSON. A refused build fails the whole `sheet` action with status 400 and the reason `Character build not saved: ...`; nothing is stored. Inside the known fields it keeps only what is on its lists (`PARTS`, `ITEM`, `FEAT`, `FEATURE`, `SPELL`, `BAG` in `build-sheet.js`): every inline number of an item, feat, feature or campaign entry is a whole number in the range the rules catalog gives that field, texts and lists have a length, an improvement is one or two whole points on known abilities, `effects` are definitions `effects.js` accepts, `conditions` are known ids, `race.custom` goes through `cleanRaceCustom` and `overrides` through `cleanOverrides`. A field or value that does not fit is left out, not refused, so a sheet stored under older rules still saves.
- `repairStored(sheet, catalogs)` runs once per stored sheet when the server starts: the build is cleaned as above and, when that changed it, a stored number is not usable, or the build holds more than two hands (a hero saved before that rule), the sheet is derived again. The build is kept as saved.
- `overHands(build, catalogs)` names the weapons and shields a build marks as held that two hands cannot hold. The server refuses a whole-sheet save (`sheet`) whose build has any, unless its equipment is exactly what the stored sheet already has; the guided builder never sends one: taking something in hand puts away the first other held items, a new weapon or shield with no free hand starts carried, and saving marks anything still over as carried.
- `catalogsFor(srdFiles, extras)` gives `deriveSheet` its catalogs: the SRD files as they are, plus the campaign's and the table's own weapons, armour, items, magic items, spells and feats from the rules catalog. Those keep their full id (`custom:weapon:moon-blade-k3x9q1`); SRD entries are named by the file's own id (`longsword`).
- `applyBuild(sheet, catalogs)` derives and writes the flat fields with `toLegacySheet`, plus `classes`. It runs on every save or patch of such a sheet, on the party-wide level up (one more level of the starting class) and when the class editor changes its class levels.

Play state is never reset by derivation. `hp` is only brought down to the new maximum; `temp`, `death`, `conditions`, `insp`, `notes` and `token` are untouched. `sheet.play` is `{ used: { key: count } }` with one key per thing that runs out, from `trackers(derived)`: `slot:<level>`, `pact`, `f:<feature source>:<feature id>` and `s:<spell id>`. Counts are clamped to the derived maximum, unknown keys are dropped. `restPlay(play, derived, "short" | "long")` clears what a rest gives back.

Manual changes go in `build.overrides`. Two more optional build fields are stored for the builder: `abilityMethod` (`standard`, `point-buy` or `manual`) and `inventoryNotes` (free text added to the inventory).

A sheet with no build is never converted: it stays the hand-filled sheet it was (see "Level changes" for what a level up does to it). Sending a built sheet back without its `build` makes it a hand-filled sheet again, with the numbers it had.

`GET /engine/bundle.js` serves the engine to the browser: one generated script that wraps the modules as described under "Browser" and sets `globalThis.DiabolicEngine` (`rulesets`, `races`, `classes`, `subclasses`, `backgrounds`, `homebrewClass`, `multiclass`, `build`, `options`, `spellcasting`, `effects`, `abilities`, `derive`, `buildSheet`) and `globalThis.DeriveSheet`. It is sent with an `ETag` and `Cache-Control: no-cache`, so a browser keeps its copy and asks once per load whether it is still current (304).

Test: `node --test app/tests/character-builder-server.test.js`.

## Saving a sheet from several screens

Several people have the same sheet open. So that one screen never undoes what another did, a screen sends only what its user changed. `app/client/sheet-sync.js` holds the shared rules (browser, server and tests); the actions are in `app/server.js`. Honour system as before: none of these check who sends them, except that only the DM sets who a sheet is for.

| Action | Body | What the server does |
|---|---|---|
| `sheetPatch` | `{ id, patch: { path: value }, owner? }` | Puts the named fields into the sheet as it is now, then cleans (and, with a build, derives) it like a whole sheet. An unknown path or sheet is refused with status 400 and nothing is stored. |
| `sheetHp` | `{ id, mode: "damage" \| "heal", amount }` | `amount` is a whole number from 1 to 999. Damage takes temporary hit points first; healing starts from 0, stops at the maximum and clears the death saves. Worked out from the stored sheet, so two taps at once both count. |
| `sheetRest` | `{ id }` | Long rest: full hit points, no temporary ones, death saves cleared, counters of a built sheet cleared. |
| `sheetClasses` | `{ id, classes: [{ classId, level }], text?: { field: "features" \| "notes", value } }` | The class editor: see "Level changes" below. |
| `sheet` | `{ sheet, owner? }` | The whole sheet: a new sheet, the guided builder's save, and clients from before patches. |

Patch paths: `name`, `cls`, `race`, `level`, `ac`, `hp`, `hpMax`, `temp`, `speed`, `hitDice`, `conditions`, `insp`, `spellAbil`, `features`, `spells`, `inventory`, `notes`, `token`; `abil.<key>`, `saves.<key>`, `death.s`, `death.f`, `skills.<name>`; `attacks` (the whole list of rows); on a built sheet `override.<key>` (a number, or `null` to remove the override) and `play.used.<tracker key>` (the new count, 0 to clear); `role` and `companionOf` (DM only, `""` to remove; ignored from anyone else). On a built sheet the flat numbers are derived again after the patch, so a patch cannot set them.

Every stored sheet has a revision number, `rev`, sent to every screen with the sheet. It starts at 1 and goes up by one with every change the server makes to the sheet (any of the actions above, the DM's damage and healing tools, a level up, a campaign reset). The client never sets it. A whole-sheet save carries the revision its sender last received in `sheet.rev`:

- `sheet.rev` equal to the stored revision, or no `sheet.rev` at all (a new sheet, an older client): saved whole, answered `204`.
- `sheet.rev` lower than the stored revision: the play state `hp`, `temp`, `death`, `conditions`, `insp` and `play` stays as the server has it, the rest of the sheet is saved, and the answer is `200` with `{ "stale": true, "id": "...", "rev": <new revision>, "kept": ["hp", "temp", "death", "conditions", "insp", "play"] }`. The sender then shows the sheet from the state update.

While a sheet is open, a state update is merged into it (`mergeOpen`): the field with the cursor in it, and fields changed on that screen that the server has not answered for yet, keep the screen's value; every other field takes the server's. The form is redrawn only when its shape changed (`structKey`: attack rows, class list, build, assignment).

Test: `node --test app/tests/sheet-sync.test.js`.

## Level changes

"+1 level to all" (`levelUp`) and the class editor (`sheetClasses`) tell the hero's player in one private chat line, shown as a pop-up too (`levelNote: true`), and the DM in one DM-only line: `Test Hero A is now level 3: HP 12 → 28, proficiency +2`.

- A sheet with a build gains the level in `build.advancement` (the starting class for `levelUp`; `setClassLevels` in `build-sheet.js` for `sheetClasses`) and is derived again. On screen, "Edit classes" on such a sheet opens the guided builder at its class step; a builder save that changes the level sends the same line.
- A sheet without a build (`app/engine/legacy-level.js`): the hit point maximum moves by the difference `baseMaxHp` (multiclass-2014) gives between the old and the new class list, which is the quick builder's rule: the average of the hit die plus the Constitution modifier per level, at least 1. The difference is added to the stored maximum, so a maximum typed by hand keeps its extra. Current hit points rise by the same amount (a hero at 0 stays at 0); when levels are taken away they are only brought down to the new maximum. An attack line is given the new proficiency bonus only when it is one the quick builder writes (by name) and its bonus still equals the old proficiency bonus plus the ability modifier; any other number is left alone. The proficiency bonus, spell save DC and spell attack are not stored on such a sheet. A class the engine does not know leaves the hit points alone and the line says so, unless the hit dice text is a plain `3d10`.
- A level typed into the Level box of a hand-filled sheet is a hand edit: nothing else changes.

Test: `node --test app/tests/legacy-level.test.js`.

## Spells of a quick-made hero

A hero made with the three questions has no build. When one of its classes casts, its sheet has `casting: { spells: [{ id, classId, prepared? }] }` and `play: { used }`, and nothing else is different. `app/engine/hero-spells.js` reads its classes, levels and ability scores as a build record (`buildOf`, never stored), so the slots, the limits and the save DC come from the derived sheet, and the picker on the sheet is the builder's own (`client/builder-spells.js`).

- `casting: { auto: true }` (the quick wizard, and "Add spell slots and spell buttons" on the sheet of an older hero) asks the server for the starter spells. Every save cleans `casting` by the rules a build's spells follow.
- A quick-made hero saved before this has no `casting`: no slots, no spell buttons, its free-text spells as they were, until somebody taps that button.
- `list` gives the spells under My hero (`client/spell-buttons.js`, also for a hero with a build) and the action `castSpell` spends the slot. The dice of a spell are read from its own text, where it has one roll; a spell that names dice for something else has no dice button.

Test: `node --test app/tests/hero-spells.test.js`.

## Not covered

See the test file for what is checked. Not derived: druid metal armour, magic ammunition, encumbrance, item numbers that the catalog holds only in prose (other than the five in `ITEM_NUMBERS`), spell attack lines above cantrip level, Thirsting Blade, tool check bonuses.

Test: `node --test app/tests/derive-sheet.test.js`.

## The guided builder (client)

The screen that writes a build lives in four plain-script files, loaded after `/engine/bundle.js`:

| File | Global | What it holds |
|---|---|---|
| `app/client/builder-core.js` | `BuilderCore` | Pure helpers: the steps, the option list of every choice (`groups`), writing a choice into the build (`setChoice`, `toggle`, `addLevel`, `setAbility`, `setImprovement`, `setHpRoll`, `setOverride`), and the "Add your own" form fields and entries (`formFields`, `customEntry`). |
| `app/client/builder-spells.js` | `BuilderSpells` | Pure helpers: per class, the spells that may be taken and the limits (`casting`, `toggleSpell`, `toggleBonus`), and the slot and feature counters (`counters`, `useCounter`, `rest`). |
| `app/client/builder-equipment.js` | `BuilderEquipment` | Pure helpers: the item pickers, the rows of what is carried with their equipped, off hand and attuned toggles (two hands at most: see Hands above), and starting equipment. |
| `app/client/builder.js` | `Builder` | The screen. It fetches `/srd/*.json` and `GET /api/rules-catalog?kind=...`, derives the draft in the page after every choice, and saves with the ordinary `sheet` action. |

The three helper files also load under Node (`require`) and are tested in `app/tests/character-builder-client.test.js`;
`app/tests/character-builder-e2e.test.js` builds a level 5 hero through them against a running server.

Nothing is written until "Save character". "New character" asks Quick (the earlier flow, unchanged) or Guided. A sheet
without a build shows "Rebuild with the guided builder"; it changes nothing until the builder is saved and the question
it asks is confirmed, and the old class, race, attack rows, features, spells and inventory text is then copied into the notes
(`rebuildNotes` in `builder-core.js`). When that does not fit in the 6000 characters of Notes the question says so, the notes
already there are kept whole and the copy ends with `(cut: too long)`.
On a built sheet the fields the build fills in are read-only, numbers typed into Armor Class, Max HP, Speed or an
ability score are stored as `build.overrides`, and the counters under the hit points write `sheet.play`.
