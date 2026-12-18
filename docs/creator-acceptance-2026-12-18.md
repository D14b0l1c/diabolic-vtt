# Campaign Creator acceptance, 2026-12-18 (Phase 10)

The evidence for the ten open Phase 10 (Campaign Creator) items of the [roadmap](roadmap.md). Branch
`dev/creator-complete`, built on main `e0fd0bd4`. The roadmap is ticked separately, after review. The design is in
[campaign-creator.md](campaign-creator.md), [dm-dashboard.md](dm-dashboard.md) and [security-model.md](security-model.md).

## Summary

| # | Item | State | Evidence |
| --- | --- | --- | --- |
| 1 | Configurable rules: races, classes, backgrounds | Done (new forms) | Creator test "races, subclasses and backgrounds"; browser: a race made in the Rules tab, saved, pinned into a started game |
| 2 | Goals that open and resolve by themselves | Done (new engine concept) | `goal-rules.test.js` (4 tests, one a server play-through); browser: a goal with both conditions made in the Goals tab, saved, pinned |
| 3 | Start a game of any library campaign | Verified, tests added | `dashboard-library.test.js` "Start"; browser: Start of a mounted and of a custom campaign |
| 4 | Join by list, id or join code; DM authority needed | Verified, tests added | `dashboard-library.test.js` "Join" (two tests); browser: all three ways, and the key prompt |
| 5 | Create: draft, tabletop builders, Save to library | Verified end to end | existing Creator "whole path" and game-instances "Create" tests; browser: wizard, Creator, Map Builder, Save to library, Start |
| 6 | Template versions | Verified, test added | `dashboard-library.test.js` "template versions" |
| 7 | Migration and rollback | Verified | rollback check below (19 checks, all pass) |
| 8 | Campaign colour themes per game | Verified | browser: Winter Wonderland and a Creator theme in game, the dashboard keeps the default |
| 9 | Real DM sessions in protected mode | Done (gaps closed) | `dashboard-library.test.js` "DM sessions" and the dashboard page test; browser: sign-in, Start, Games, sign-out |
| 10 | Concurrent games | Decided: after 1.0 | [dm-dashboard.md](dm-dashboard.md), Decision 3 |

## 1. Races, subclasses and backgrounds

The Creator's Rules tab had forms for magic items, weapons, spells and feats; the hero builder already read campaign
races, subclasses and backgrounds from `rules-catalog.json`, but nothing made them. New forms, one per kind, with the
fields the builder and the sheet use:

- **Race**: size, speed, darkvision, ability score bonuses (one box an ability), languages, skills (checked against the
  skill list), tools, weapons, resistances, traits, extra hit points a level.
- **Subclass** (the catalog's `class` kind): the class it belongs to (required, one of the twelve), features by level as
  `3: Name` lines.
- **Background**: exactly two skills, tools, tool choices, language choices, feature.

A whole new class is not offered: a class needs hit dice, spell slots, proficiencies and a level table the builder
takes from the free rules; a subclass is what a campaign adds in practice.

Test (`campaign-creator.test.js`): a race, a subclass and a background made through `putRule` with the form's own
fields; `raceOptions`, `subclassOptions` and `backgroundOptions` of the hero builder offer them; a hero built with
them gets speed 25 and the race's Stealth proficiency on the derived sheet. Wrong input is refused (unknown skill, a
background with one skill, a subclass without its class).

Browser: "Bog Folk" (speed 25, +2 DEX, Common and Sylvan, Stealth) added in the Rules tab, saved ("Bog Folk saved."),
and present in the started game's pinned `rules-catalog.json`.

## 2. Goals that open and resolve by themselves

New engine concept, `app/engine/goal-rules.js`. A goal may carry two lists:

- `opensWhen`: the goal is told to the players (it opens) when all of them hold;
- `doneWhen`: the goal is resolved when all of them hold, and only once the players have been told of it.

Five condition kinds, one a line in the Creator: `map: Cottage` (the party has been there), `goal: <title>` (resolved),
`event: <title>` (resolved), `defeated: Goblin Scout` or `defeated: Goblin Scout on Cottage`, `item: Silver Key` (the
party or a hero has it). All of a list must hold; an empty list never fires. The server checks after each change of the
game state; each goal opens and resolves at most once a game (history in `state.goalAuto`), and never against a status
the DM set by hand. The DM can undo either in the Events panel. Players see the goal's words when it opens, never the
conditions. A creature counts as defeated at 0 hit points, not when its token is removed or hidden.

The Creator refuses a goal that waits on itself and a ring of goals waiting on each other (409); the campaign check
lists a ring as an error and a condition naming a map, goal, event or creature that is not in the campaign as a
warning. Campaigns without the lists behave exactly as before.

Tests (`goal-rules.test.js`, 4): the five kinds and the bad-entry rule; one pass opens then resolves, never resolves an
untold goal, never overrides the DM; the Creator's lines in and out by title, rings and self-waits refused; a server
play-through: a hero reaching the map opens the goal (chat line to the players), the creature falling at 0 hit points
resolves it, once, and the state survives a restart.

Design review (owner approved recommendation, 2026-12-18): approved with conditions: both lists, all five kinds, all
must hold, stable ids, empty lists never fire, opened before resolved, defeat distinct from removal, rings refused,
history kept, the DM's hand never reversed, conditions hidden from players, old campaigns unchanged. All are in.

Browser: goal "Clear the reed hut" with "map: Reed Hut" and "defeated: Bog Rat" added in the Goals tab; the list shows
"opens by itself, done by itself"; the pinned `area-events.json` of the started game holds
`opensWhen [{kind: map, map: Reed Hut}]` and `doneWhen [{kind: defeated, creature: Bog Rat}]`.

## 3. Start

Test "Start": games of a mounted, a prebuilt and a custom campaign, each with its own id, join code, DM key, folder and
pinned copy with fingerprint; a draft and a campaign of a later schema are not offered; `content/game-start.json`
seeds the fresh state; the game autosaves to its own folder.

Browser (trusted table, own server): Start of "Winter Wonderland" as "Friday snow table": confirm dialog, join code and
DM key shown once, the key kept in this browser; Open the game shows the campaign's map and its code in the header.
Start of the custom "Marsh of Reeds" as "Marsh night one" (below).

## 4. Join

Tests "Join" and "Join with a deployment passphrase": resume by the list, by id and by join code; each needs the game's
DM key (403 without, the running game unchanged); with a passphrase deployment the passphrase resumes every game; a
join code alone never makes anyone the DM.

Browser: Join by code `3LG6BB` resumed the Winter game; Resume on the list resumed the Marsh game; Join by a game id
whose key this browser did not hold asked "DM key needed", and the typed key resumed it. A resume without a key from the
page answered 403.

## 5. Create, end to end

Existing tests: Creator "whole path" and game-instances "Create" (draft, publish, start).

Browser: Create wizard (title, Frost colours, features) → Create session → Campaign Creator: map uploaded and opened in
the Map Builder (grid 10 squares, walls around the picture saved), monster "Bog Rat" with an attack and a token picture,
an encounter of 2 hidden Bog Rats on the map, a race, a goal → Check the campaign ("It passes.") → Save to library
("Saved to the library as version 1: 1 uploaded map(s), 2 placed token(s). It is now under Start.") → Start offers
"Marsh of Reeds (version 1)" → the started game opens on "Reed Hut" with both Bog Rats hidden.

## 6. Template versions

Test "template versions": a custom campaign at version 3 is started; the template is then changed and raised to version
4 (as Save to library does) with a new map. The started game keeps its pinned maps and its record keeps version 3 and its
fingerprint; a new game of the campaign takes version 4, with the new map and another fingerprint.

## 7. Migration and rollback

Check run on a copy of the 0.6.0 data fixture (`app/tests/fixtures`), with the 0.7.0 release and this branch, each on
its own test port:

1. 0.7.0 opens the data: lists the packs, the root game `main` holds the fixture's heroes, starts a game.
2. The branch: the root game opens whole (heroes, map, tokens), the 0.7.0 game is listed and needs its DM key, resumes
   with it, a Winter game starts; the root `state.json` stays at the root.
3. Back to 0.7.0: it opens the root game, lists both games and resumes the game the branch started.

19 checks, all pass; the root `state.json` did not change between step 1 and the end. Nothing is moved.

## 8. Colour themes

Browser: the dashboard in the default palette (accent `#e8566a`); the Winter game themed (accent `#b6dff5`, background
`#101827`); the Creator's game with the "Frost" choice (accent `#5aa9e6`, background `#0e1620`); back on the dashboard
the default again.

## 9. DM sessions (protected mode)

In protected mode the HTTP-only `SameSite=Strict` session is the DM of every game:

- Start and Duplicate no longer return a DM key; the dashboard shows none and keeps none in the browser.
- `/api/games/running` says `session: true`; More shows that players join with their own sign-in codes.
- A signed-in DM's Games button opens the dashboard (it was hidden in protected mode); the start screen reopens the
  dashboard after sign-in when the DM was in it.
- The one-game hint no longer asks for a DM key when the DM is signed in.
- `dmKeyHash` stays in every game record, so the same data runs as a trusted table again.

The trusted table is unchanged: a per-game DM key, kept in the browser.

Tests "DM sessions" and the dashboard page test: the cookie is HTTP-only and `SameSite=Strict`; no `dmKey` in Start or
Duplicate; the session resumes every game; a player session gets 403 and nobody 401; sign-out ends it.

Browser (own server, protected mode, a test passphrase): sign in as the DM → the dashboard; the cookie is not readable
from the page, nothing in local or session storage; Start of the Starter campaign goes straight into the game (code in
the header), no key shown or kept; Games → the dashboard, the game "open now", More shows the session note; sign-out →
`/api/games` and resume answer 401.

## 10. Concurrent games

Design review (owner approved recommendation, 2026-12-18): deferred after 1.0. One running game per deployment stays;
two tables at once are two deployments, each with its own port, data volume and project name; a later roadmap item
covers authorisation, routing, event streams, caching, storage and migration together, with no partial version
before. Recorded in [dm-dashboard.md](dm-dashboard.md), Decision 3.

## Automated

`node --test app/tests/*.test.js` on the branch: 2566 tests, 2561 pass, 3 fail, 2 skipped. One failure was this branch's
(a fallback colour in the Creator's new ability box, against the design tokens); it is fixed and
`shared-ui-finish.test.js` passes alone (11 of 11). The other two are one test file,
`winter-wonderland-first-session.test.js` (the test and its played opening: a move answers "the ground here is -5 ft."
where the test expects no answer). It fails the same way on the base commit `e0fd0bd4` (5 tests, 3 pass, 2 fail), so it
is not from this branch.

New tests: `goal-rules.test.js` (4), `dashboard-library.test.js` (6), one in `campaign-creator.test.js`.
