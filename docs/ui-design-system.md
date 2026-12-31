# UI design system

This is the shared design of the DM and player screens: the colours, type, controls, panels and interaction rules every part
of `app/client/` follows. It is the reference for Phase 2 of the [roadmap](roadmap.md) ("Complete the shared UI architecture
and design"); the checks that prove it are in [ui-acceptance-plan.md](ui-acceptance-plan.md).

The design has one hard constraint above all others: **a young reader must be able to play alone.** The player's screen
uses plain words, one obvious button per job, big targets, and never shows a DM control. The DM's screen may be denser, but it
uses the same colours, controls and keys.

## Principles

1. **The map is the workspace.** Nothing covers a token for long: turn banners sit in the dock above the map, cards sit at
   the map's edge, and every overlay can be closed or tucked away.
2. **One design for both roles.** The DM and a player see the same kind of button, fold-out, card and status line. A control
   is hidden from a role (`.dm-only`, `.player-only`), never restyled for it.
3. **Show tools when they are needed.** Tools are grouped by category (side panel tabs, Scene panel sections, the DM's Play,
   Build and Combat modes, the Map tab's Play and Build modes, the Characters filter) and open on demand.
4. **Plain words first.** Labels say what happens ("Ask the player to roll", "End my turn"). Icons never stand alone: an
   icon-only button has an accessible name.
5. **The server decides.** The UI only shows what the server sent to that screen. Search, lists and cards never widen it.

## Tokens

Every colour, text size, radius and target size is a CSS custom property on `:root` in `style.css`, used alike by the DM's and
the players' screens (`app/client/creator.css` too). New styles use the variables, never a hex value or a pixel text size of
their own; `shared-ui-finish.test.js` fails on a colour or a text size that is not a token (a short list of fixed colours on the
map and on campaign cards is named in the test, each with its meaning).

### Colours

The app's own colours are the Diabolic VTT banner's: charcoal, crimson, gold and silver-grey (since 2026-12-17; before that
the default was the Halloween campaign's purple and orange, which is now that campaign's own theme). A campaign's
`content/theme.json` still replaces every themeable colour ([start-screen-and-themes.md](start-screen-and-themes.md)); the
join screen keeps the banner's own crimson (`.banner-bg`).

| Token | Value | Use | Contrast on `--panel` |
| --- | --- | --- | --- |
| `--bg` | `#0e0c0d` charcoal | page and dock background | |
| `--panel` | `#1a1617` charcoal | side panels, cards, dialogs | |
| `--control` | `#231d1f` | button, field and list background | |
| `--line` | `#3a3234` | dividers between sections (decorative) | 1.4:1 |
| `--control-edge` | `#8f878a` silver-grey | the outline of a button or field (not themeable) | 5.1:1 (4.7:1 on `--control`) |
| `--ink` | `#ece6dc` | text | 14.5:1 |
| `--dim` | `#b4aca3` silver-grey | secondary text, hints | 8.0:1 |
| `--accent` | `#e8566a` light crimson | the chosen thing, primary actions, focus | 5.1:1 (4.7:1 on `--control`) |
| `--accent-ink` | `#120a0b` | text on an accent background | 5.6:1 on accent |
| `--gold` | `#d4a24c` | the second highlight | 7.8:1 |
| `--blood` | `#b3122e` the banner's crimson | danger fills and badges (never text on dark) | 2.6:1 |
| `--blood-ink` | `#ffffff` | text on a `--blood` fill | 6.9:1 on blood |
| `--ok` | `#6fe08a` | success text (not themeable) | 10.9:1 |
| `--warn` | `#ffb070` | warnings, things still to do (not themeable) | 10.0:1 |
| `--bad` | `#ff7b6b` | errors, danger text (not themeable) | 7.1:1 |
| `--focus` | the accent | the focus ring (unset: `--accent`, so a campaign theme's accent is also its focus ring) | 5.1:1 |

Fixed meanings, the same in every campaign: `--good` `#3fbf5f` (your turn, health) with `--good-ink`, `--hurt` `#ff6b6b`
(damage, a downed hero) with `--hurt-ink`, `--other` `#ffb347` (another hero's turn) with `--other-ink` (dark text on each,
6.1:1 or more), `--crit` (a natural 20), `--whisper` and `--whisper-edge` (a private message), `--warn-soft` and `--warn-edge`
(a warning box). Shades and tints: `--shade`, `--shade-strong`, `--scrim` (behind a window), `--shadow`, `--tint` (hover),
`--tint-line` (fine rules).

The banner's crimson `#b3122e` is only 2.6:1 as text on charcoal, so the accent is a lighter crimson that is readable both as
text and as a fill (owner-approved recommendation, 2026-12-17). The control outline is silver-grey because it is not
themeable: the old purple `#7d6a8c` was 2.5:1 on Winter Wonderland's buttons; `#8f878a` is 3.5:1 or more on every shipped
campaign's backgrounds. `ui-accessibility.test.js` computes every pair for the default and `shared-ui-finish.test.js` for the
default and both shipped campaign themes.

### Type

One family (`--font`, the system face) for everything, `--font-book` (Georgia) only for names and titles that are meant to
look like a book. Every text size is one of these tokens:

| Token | Size | Use |
| --- | --- | --- |
| `--fs-small` | 12px | hints, captions, badges, the DM's dense tables; `small`, `h5` and `h6` never go below it |
| `--fs-compact` | 13px | section headings (upper case, letter-spaced), small buttons on touch, notes in the hero panel |
| `--fs-body` | 14px | panel text, the DM's controls |
| `--fs-player` | 15px | the player's hero panel, the builder, the token menu on touch |
| `--fs-field` | 16px | any field on a touch screen (stops phones zooming in), turn banners, the hero wizard |
| `--fs-large` | 18px | big numbers (hit points, scores), the join screen's buttons |
| `--fs-title` | 20px | a hero's or monster's name |
| `--fs-display` | 22px | the roll pop-up and card titles; larger display sizes are only the pop-ups' own |

Text smaller than 12px is used only for labels drawn on the map (token names, condition and height badges), which scale
with the map and also appear in full on the token card. Settings → Text size → Large scales every panel by 1.15.

### Spacing, shape and size

- Gaps 4, 6, 8 or 12px; radius 6px for controls (`--radius`), 10-12px for cards and dialogs (`--radius-card`).
- **Target size.** Every control is at least 24 by 24 CSS pixels (WCAG 2.2, 2.5.8; `--target`). On a touch screen
  (`pointer: coarse` or a width of 900px or less) a control is at least 38px high and a small one 32px. The player's hero panel,
  the builder and the new-hero wizard use 44px for every button.
- Markers drawn on the map (door and light markers, pins) scale with the map's zoom and are not held to the minimum; each also
  has another way in (the door and light lists, the Journal).

## Components

| Component | Markup | Rules |
| --- | --- | --- |
| Button | `<button type="button">` | Text label. Default look: `--control` fill, `--control-edge` outline. |
| Small button | `.mini` | The DM's dense controls. Still 24px high at least. |
| Primary button | `.go` | The one main action of a box ("Start playing", "Roll"). At most one per box. |
| Accent button | `.enc` | A step the DM is expected to take next. |
| Danger button | `.danger` | Removes or damages something. Asks before an action that cannot be undone. |
| Toggle button | `aria-pressed` + `.on` | Both together, always: the class is the look, the attribute is what a screen reader hears. |
| Segmented choice | `role="group"` with toggle buttons | Map tab Play/Build, Characters filter, sheet sections. One is pressed. |
| Side panel tabs | `#tabs` | See [Tabs](#tabs). |
| Fold-out | `<details><summary>` | The way to expand and collapse a category. The summary is the heading. |
| Panel | `<aside>` | The Scene panel (DM, left) and the menu (right). Can be hidden and resized. Drawers on a phone. |
| Card | `#tokCard`, `#mapCard`, `#pinCard`, `#mpanel` | Non-modal, at the map's edge, with a labelled Close button. Escape closes it when focus is inside. The token card and the DM's door, light and area card (`#mapCard`) share one place and one look; one is open at a time ([dm-ui-modes.md](dm-ui-modes.md)). |
| Dialog | `#sheet`, `#bd`, `#wiz`, `#tmaker`, `#bdForm` | Modal. See [Dialogs](#dialogs). |
| Status line | `role="status"` | The result of the control above it. Polite, short, plain words. |
| Alert | `role="alert"` | Only for a refusal or an error the person must act on. |
| Turn banner | `.cue` in `#turn` | Docked above the map; one per hero whose turn it is. |
| Pop-up | `#toast` | Visual echo of a roll or an HP change. The same text is always in Chat as well. |

### Parts of the new screens

The [new screens](new-interface.md) are put together from the parts in `client/shell/parts.js`; no screen makes its own. They
use the tokens, sizes and keys of this page. Unless it runs with `NEW_UI=0`, the server shows them all with made-up things at
`/shell/parts.html`.

| Part | What it is | Rules |
| --- | --- | --- |
| `pageFrame` | The five sections, a title, the page's main action, messages | Sections at the left; a row at the bottom up to 900px. The chosen one has `aria-current="page"`. A skip link comes first. |
| `tableFrame` | Top bar, tools, strip, map, panel, bottom bar | What is not given takes no room. Up to 900px the tools are a row under the map. A TV has the map and the strip only. |
| `panel` | The table's one panel, with tabs | Hidden and shown with one button, resized at its edge (the width of the menu, same key), split into two halves. Closed at first below 1280px. Up to 900px it slides up over at most 60% of the map; Escape puts it down. |
| `itemList` | Search, filters and rows of things | A press on the name opens it. **More** has the rest, always in this order: Rename, Copy, Save as file, Add to a campaign or game, Delete. |
| `editorFrame` | Name, saved or not, what is to be put right, preview | Save tells what is wrong and goes there. A failed save says so and loses nothing. Close asks when something is not saved. |
| `card` | A thing on the map | Not modal. Escape closes it while the focus is in it and gives the focus back. |
| `ask` | A question over the page | Escape means No. For what cannot be undone the focus begins on No. |
| `message` | What came of something | Read out; an error at once (`role="alert"`). |

### Tabs

The side panel tabs (`#tabs`) follow the WAI-ARIA tabs pattern: `role="tablist"` on the bar, `role="tab"` with
`aria-selected` and `aria-controls` on each button, `role="tabpanel"` with `aria-labelledby` on each `.tab`. The chosen tab is
in the Tab order; Left and Right (and Home and End) move between tabs and open them. Alt+1 to Alt+5 still open a tab from
anywhere. A player has three tabs (My hero, Tokens, Chat); the DM five.

### Dialogs

Every modal (`#sheet`, the builder `#bd`, the new-hero wizard and the New character question `#wiz`, the token maker
`#tmaker`, the builder's small forms `#bdForm`) has, from `ui-dialogs.js`:

- `role="dialog"`, `aria-modal="true"` and an accessible name (`aria-labelledby` its title, or `aria-label`);
- focus moved into it when it opens (its first field, or its title) and back to the control that opened it when it closes;
- Tab and Shift+Tab kept inside it;
- Escape to close. Where closing loses work (the builder, the wizard), Escape asks first, as the Close button already does.

A card (`#tokCard`, `#pinCard`, `#mpanel`) is not modal: Tab can leave it, and Escape closes it only while focus is in it.

### Expand, collapse and resize

- A category opens and closes with a `<details>` fold-out or with a hide/show button. A hide/show button has
  `aria-expanded` and `aria-controls`, and an accessible name in words ("Hide the Scene panel"), never only an arrow.
- The Scene panel and the menu can be resized by dragging their inner edge or with the arrow keys on it
  (`panel-resize.js`); the width is between 240px and 45% of the window and is remembered on this screen. A double-click or
  Home puts it back. Phones use drawers instead.
- Which fold-outs are open is remembered on the screen for the DM's Scene panel sections (by the fold-out's id, or its
  section's id and place, `monsterCombat/0`), so a reload keeps the DM's layout (`ui-panels.js`).

### Keyboard

| Keys | Where | Does |
| --- | --- | --- |
| Tab, Shift+Tab | everywhere | Moves through controls in reading order. The focus ring is always visible. |
| Alt+1 ... Alt+5 | anywhere but a field | Opens a side panel tab (Option on a Mac). |
| Left, Right, Home, End | on a tab | Moves between tabs. |
| / | anywhere but a field | Puts the cursor in Find (global search). |
| Arrow keys | a token is selected | Moves it one square. |
| Arrow keys, + and -, 0 | the map has the focus, no token selected | Looks around the map (80 px a press), zooms about the middle, fits the whole map (`map-keys.js`). |
| Escape | | Closes the open dialog or card, stops the current map tool, or lets go of the selected token, in that order. |
| M | map | Measure (ruler). |
| V W R D N L A X O, Ctrl+Z, Ctrl+Y | map editor | Editor tools (see the editor's own key list). |

No key acts while typing in a field. Keys are listed on screen (`#tabKeysHelp`, the editor's key list) for the role that has
them.

### Focus

- Focus is shown by a 2px `--focus` outline (the accent unless set) with a 2px offset on every focusable element (`:focus-visible`). No style removes
  it without a replacement of the same strength.
- When a window closes, focus goes back to the control that opened it; if that control was redrawn away meanwhile (the hero
  panel after a new hero), to the first control of the panel it was in. When a card closes with Escape, focus goes to the
  first button above the map.

### Labels and announcements

- Every field has a visible `<label>`, or an `aria-label` when the label would only repeat a heading right beside it.
- An image that carries meaning has `alt` text (a token's picture: its name); a decorative one has `alt=""`.
- What changes on its own (a roll result, a turn starting, a refusal) is announced through a `role="status"` or
  `role="log"` region, never only by colour or a pop-up.
- Chat (`#log`) is `role="log"`.

### Motion

The turn pulse and the drawer slide are the only animations. Settings → Reduce motion (or the system's own setting) stops
both.

## Global search

"Find" is one search box for the whole screen. It looks in:

| What | DM | Player |
| --- | --- | --- |
| Free rules (spells, conditions, equipment, magic items, feats) | yes | yes |
| Free-rules monsters | yes | no |
| Character sheets | every sheet | only the player's own heroes and their companions |
| Maps | every map | no |
| Tokens on the map on screen | every token, hidden ones marked | only the tokens of the player's own sheets that the server sent |
| Campaign guides and room notes | yes | no |
| Journal (pins shown to players, unlocked clues) | no (the DM has the notes) | only what the server sent to that player |

Find sits at the top of the menu above the tabs, so it is in every tab; the Find button above the map and the `/` key put
the cursor in it (opening the menu or the phone's drawer first). A map row says it carries the room notes: choosing it
switches to the map, whose notes are under This room. A guide opens under Reference in the Scene panel. A journal row opens
the Journal under My hero.

Search runs only over what the server has already sent to that screen and filters it again by role, and the click handler
checks again before acting, so a result can never open something the screen was not sent. A player's catalog still carries
map, monster and guide names for other parts of the page; player search never reads them.

## Current state (audit, 2026-12-10)

The audit of `app/client/` on main at `5d6a09a`, before the Phase 2 work. What the work changed is in the Status column
of [ui-acceptance-plan.md](ui-acceptance-plan.md); findings left open are listed there under Open. Severity: **A** blocks a Phase 2 item, **B** should be fixed in Phase 2,
**C** later or optional. The fix for each is planned in [ui-acceptance-plan.md](ui-acceptance-plan.md).

### Panels, expand and collapse

| # | Finding | Sev |
| --- | --- | --- |
| P1 | Scene panel and menu hide/show buttons (`#sceneHide` "◀", `#menuHide` "▶", `#sceneShow`, `#menuShow`, `#drawerBtn` "☰") have no `aria-expanded` or `aria-controls`; the arrow-only buttons rely on `title` for a name. | A |
| P2 | Expand/collapse is done three ways: `<details>` (25 in `index.html`, plus many drawn by scripts), hide/show buttons, and `hidden` toggled by scripts (`#newGroup`, `#mapManage`). Defaults differ (`<details open>` vs closed) with no rule. | B |
| P3 | Open/closed state of fold-outs is not remembered, except a few drawn by scripts (`story.js`, `active-effects.js`, `player-journal.js`). A reload closes the DM's working sections. | B |
| P4 | Panel resize works by drag, arrow keys and double-click (`panel-resize.js`, tested); there is no keyboard way back to the normal width and the grip has no `aria-valuenow`. | B |
| P5 | Phone layout: the menu is a bottom drawer and the Scene panel a left drawer; both work, but the drawer has no Escape and focus is not moved into it. | B |

### Context

| # | Finding | Sev |
| --- | --- | --- |
| X1 | The DM's Characters filter (Players / NPCs / Monsters, `#charFilter`) shows on a player's My hero tab. `#charFilter { display: flex }` outranks `body:not(.dm) .dm-only { display: none }` (an id beats two classes). The buttons do nothing for a player, but they are a DM control on the player's screen. Any `.dm-only` element with an id rule that sets `display` has the same problem; `#charFilter` is the only one visible today. | A |

### Keyboard and focus

| # | Finding | Sev |
| --- | --- | --- |
| K1 | No modal has `role="dialog"`, `aria-modal`, a focus move on open, a focus return on close, a Tab trap or Escape (`#sheet`, `#bd`, `#wiz`, `#tmaker`, `#bdForm`). `hero-preview-panel.js` already defers Escape "to the open character sheet", which has no handler. | A |
| K2 | Side panel tabs are buttons with `aria-pressed`, not a tablist: no arrow keys, every tab in the Tab order, panels not labelled. | B |
| K3 | Tokens are `<div>`s: a keyboard user cannot select one except through Look it up. The selected one moves with the arrows. | B |
| K4 | Token palette entries are `<img onclick>`: not focusable, so a token cannot be placed by keyboard; no `alt`. | A |
| K5 | No global `:focus-visible` rule: the browser default ring is used; a few places set their own (`#mapEditor`, light chooser, pins, hero preview) and `.panel-grip` replaces it with a fill. | B |
| K6 | Escape is handled separately by the ruler, reveal areas, pins, sketches, grid alignment, hero preview and token selection, each with its own order; no shared rule for which closes first. | B |
| K7 | The map cannot be zoomed or panned by keyboard (wheel, drag and pinch only). | C |

### Labels, names and announcements

| # | Finding | Sev |
| --- | --- | --- |
| L1 | Fields with no label: `#name` (join), `#maps`, `#refPick`, `#charPick`, `#monsters`, `#chan`, `#msg`, `#lookupQ`, `#groupName`. Placeholders and nearby headings stand in. Drawn by scripts: the task checkboxes in room notes (21 unlabelled on the start room's DM screen) and the campaign tracker's range slider. | A |
| L2 | Icon-only buttons with no accessible name: the token card's "✕", the hide/show arrows (P1). | A |
| L3 | Toggle state shown only by `.on` without `aria-pressed`: condition chips on the token card, the sheet section buttons, the builder steps, `#roomJump` rooms, `#lairGroupTabs`. | B |
| L4 | Chat `#log` is not a live region; the roll pop-up `#toast` is not announced (its text is also in Chat, so a screen reader user hears nothing until they open Chat). | B |
| L5 | `#map` has `alt="map"`; token pictures have no `alt` (the name is beside them in a span). | C |
| L6 | 46 uses of `prompt()`/`confirm()`; they are accessible but break the look and cannot be styled for touch. Kept for Phase 2. | C |

### Contrast and colour

| # | Finding | Sev |
| --- | --- | --- |
| C1 | Text contrast passes AA everywhere measured: ink 14.2:1, dim 6.6:1 (5.8:1 on a button), accent 6.8:1, accent text on its fill 7.3:1. | ok |
| C2 | A control's edge (`--line` on `--panel` 1.4:1, on a button 1.2:1) and a button's fill against the panel are far below the 3:1 asked of a component's boundary: buttons and fields are hard to tell from text. | A |
| C3 | `--blood` (2.6:1) is used as a border for danger buttons and errors; the meaning is also in words, but the edge alone is too faint. | B |
| C4 | A disabled control is shown at 40% opacity (3.2:1 for ink); fine for disabled (exempt), but it is the only cue: the control also needs `disabled` or `aria-disabled`, which it has. | ok |
| C5 | 69 different hard-coded colours in `style.css` beside the 7 variables; greens, reds and oranges each appear in three or four shades. | B |

### Buttons and typography

| # | Finding | Sev |
| --- | --- | --- |
| B1 | Six button looks (`default`, `.mini`, `.enc`, `.go`, `.btn`, `.danger`, `.ghost`, `.chip`) and four "chosen" looks (accent fill, accent border, accent text with tinted fill, underline). | B |
| B2 | `.mini` on a desktop is about 19px high (11px text, 1px padding): below the 24px minimum. On touch it is 32px. Measured on the DM's first screen at 1920 wide: 79 of 197 visible controls are under 24px in one direction (small buttons, note links, checkboxes). On a new player's first screen: 8 of 24, among them Measure, Dice and Leave. | A |
| B3 | 15 font sizes (9 to 64px); the DM's panels mostly 11-13px. | B |
| B4 | Inline styles in scripts (door and light markers in `app.js`, palette hint, sheet bits) bypass the tokens. | C |
| B5 | `<meta name="viewport" ... maximum-scale=1>` stops page zoom on some phones; the map has its own pinch, and Settings has Large text. | C |

### Global search

| # | Finding | Sev |
| --- | --- | --- |
| S1 | "Look it up" lives at the bottom of the Characters / My hero tab: not reachable from the other tabs or by a key, so it is not global. | A |
| S2 | Scope is correct for what it covers (`lookup-index.js`, tested): the DM finds every sheet, map and token on screen; a player only their own sheets and their own visible tokens; free-rules monsters are the DM's. The click handler re-checks. | ok |
| S3 | It does not cover campaign guides and room notes (DM) or the player's journal (shown pins, unlocked clues). | B |
| S4 | A player's catalog (`catalogFor`) still carries every map name, the monster list and the guide note names (in the shipped campaign: 21 maps, 21 monsters, 27 guide notes). Search must never read them for a player; removing them from the player's catalog is an API task, not a UI one. | B |

### Desktop, tablet and touch

| # | Finding | Sev |
| --- | --- | --- |
| D1 | Three layouts exist: desktop (two side panels and the map), narrow (900px or less: drawers and a Menu button) and touch (bigger targets on `pointer: coarse`). A tablet in landscape (1024-1366px, coarse) gets the desktop layout with touch sizes; it has never been checked. | A |
| D2 | `#mpanel` is placed from the menu's width; on a tablet with both panels open it can cover most of the map. | B |
| D3 | Long-press opens the token menu on touch; there is no visible hint that it exists. | C |
