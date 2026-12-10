# Shared UI acceptance plan (Phase 2)

How each Phase 2 item of the [roadmap](roadmap.md) is checked, where it stands, and the work that closes it. The design it
checks against is [ui-design-system.md](ui-design-system.md); the audit findings (P1, K1, L1 ...) are listed there.

An item is ticked in the roadmap only when every criterion below passes: the automated tests pass and the browser check was
done in a disposable game with a DM and two players, on a desktop, a tablet and a phone.

## Criteria and status

| Roadmap item | Acceptance criteria | Before (main `5d6a09a`) | Now (this branch) |
| --- | --- | --- | --- |
| The map is the primary workspace | The map fills what the panels leave; no banner, card or pop-up covers a token for more than a moment without a way to close or move it; both panels can be tucked away. | Mostly met; `#mpanel` could cover most of the map on a tablet (D2). | Met in code: the monster card is narrower between 901 and 1400px; every card closes with Escape. Touch tablet not checked. |
| The DM and player interfaces share one consistent design | Both roles use the same tokens and components; nothing is restyled per role. | 69 hard-coded colours, eight button looks (C5, B1). | Tokens added and used for the control fill, success, warning, error and on-accent colours; control outlines and focus shared. Remaining hard-coded shades listed under Open. |
| Category panels expand and collapse | One way per kind: a fold-out, or a hide/show button with `aria-expanded` and a name in words; Scene sections remembered. | No `aria-expanded`, nothing remembered (P1-P3). | Met: every hide/show button names its panel (`aria-controls`) and says if it is open; Scene fold-outs remembered in the browser. |
| Side panels can be resized | Drag and keyboard (arrows, Home); clamped and remembered; phones use drawers. | No Home, no value (P4). | Met: Home resets; the edge reports its width (`aria-valuenow`, min, max). |
| Controls are context-sensitive | DM-only controls never reach a player's screen; one context at a time in the Map tab and Characters filter. | The Characters filter showed on players' screens (X1). | Met: hiding by role wins over any id rule; checked on two player screens (no DM control visible). |
| Global search | One Find box reachable from every tab and by a key; covers the scope table; a player never finds what the server did not send; the click re-checks. | One tab only, no key, no guides or journal (S1, S3). | Met: Find above the tabs, Find button and `/`; guides for the DM, journal for players; a player's search never reads the catalog's maps, monsters or guides (checked in the browser). |
| Keyboard shortcuts | Visible focus; tabs, windows, cards and drawers by keyboard; one Escape order; keys listed; nothing while typing. | Windows, tabs, palette and focus ring fell short (K1-K6). | Met: tabs pattern, windows as dialogs (focus in, Tab kept inside, Escape, focus back), palette tokens are buttons, one focus ring, one Escape order. Map pan and zoom by keyboard still open (K7). |
| Drag-and-drop interactions | Every drag has a click or key alternative. | Palette had none (K4). | Met: a palette token is placed with Enter or Space; tokens move with the arrows; panel edges with the arrows. |
| Tooltips and beginner guidance | Every control's purpose is in its label or `title`; beginner guides present; nothing only in a tooltip on touch. | Long-press had no hint (D3). | Met in code: a touch-only hint in the Tokens tab. Touch device not checked. |
| Desktop, tablet and mobile layouts | Checked at 1440x900 or wider, 1024x768 and 1366x1024 touch, 390x844 phone. | Tablet never checked (D1), `.mini` under 24px (B2). | Desktop checked; 1024x768 and 390x844 checked as frames in a desktop browser (layout only, no touch input). Real tablet and phone still to check. |
| Consistent icons, buttons, typography and colours | Tokens for colours; toggles with `aria-pressed`; control edges 3:1; type scale. | Not met (C2, C5, B1, B3, L3). | Mostly met: edges 3.2:1 or more, toggles marked, buttons 24px or more. Type sizes not yet reduced to the scale (B3). |
| Interface settings and preferences | Text size, motion, grid look, widths, tab, Map mode, filter and open sections kept per screen. | Open sections not kept (P3). | Met. |

## Open after this branch

- B3: the DM's panels still use 11-13px text in places, outside the type scale.
- C5: about 40 hard-coded shades remain in `style.css` (turn banners, map markers, builder badges).
- K7: the map cannot be panned or zoomed by keyboard.
- L5, L6, B4, B5: token picture alt text on the map, native `prompt`/`confirm`, inline styles in scripts, page zoom on phones.
- S4: a player's catalog still carries map, monster and guide names (an API task: `catalogFor` in `app/server.js`).
- The browser check on a real touch tablet and phone with two players, and the full keyboard-only pass on each layout.

## Decisions (2026-12-10)

1. The side panel tabs become WAI-ARIA tabs (one Tab stop; Left, Right, Home and End); Alt+1 to Alt+5 stay.
2. Find is a box always shown at the top of the side menu, above the tabs, with a Find button beside Measure and Dice and
   the `/` key. DM search adds campaign guides and room notes; player search adds the player's own journal (pins shown to
   them, unlocked clues), and never maps, monsters, other players' sheets or anything undiscovered.
3. Escape in the builder and the new-hero wizard asks first, as their Close button does. One Escape order for the page:
   dialog, card, active map tool, token selection, phone drawer. Focus returns to the control that opened a dialog.
4. Open sections of the DM's Scene panel are remembered in that browser only.
5. Every control is at least 24 by 24 CSS pixels on a desktop, 38 on touch, 44 on the player's hero panel.
6. Control outlines in `--control-edge` (3:1 against every background they sit on) and one global 2px focus ring.
7. The DM's Characters filter on a player's screen (X1) is fixed in this branch, with a regression test. Hiding by role is
   presentation only: what a player must not know is also left out of what the server sends.

No key (`/`, arrows, Alt+number) acts while typing in a field.

## Work plan

Implementation starts after `dev/vtt-phase-1-recheck` merges, on `dev/vtt-shared-ui-acceptance`, so that the Phase 1 browser
recheck runs against an unchanged screen. `active-effects.js` and the files the recheck changes are left alone. Each step is
one commit.

1. **Tokens and sizes** (`style.css`). Add `--control`, `--control-edge`, `--accent-ink`, `--ok`, `--warn`, `--bad`,
   `--focus`; use `--control-edge` for button and field outlines; a global `:focus-visible` ring; `.mini` at least 24px; the
   most repeated hard-coded colours replaced by tokens.
2. **Names, labels and states** (`index.html`, `app.js`, `player.js`, `sheet-sections.js`). Labels for the fields in L1;
   names for the icon buttons in L2; `aria-pressed` wherever `.on` marks a choice (L3); `role="log"` on Chat; the roll pop-up
   echoed to a polite status line; role hiding (`.dm-only`, `.player-only`) made to win over any id rule, so the
   Characters filter leaves the player's screen (X1).
3. **Tabs** (`index.html`, `app.js` `showTab`, `ui-navigation.js`). The tablist pattern; arrow keys, Home and End; Alt+number
   unchanged.
4. **Shared panels and dialogs** (new `ui-panels.js`, new `ui-dialogs.js`, `panel-resize.js`). `aria-expanded` and
   `aria-controls` on every hide/show button, kept in step by `sceneOpen`, `menuOpen` and `drawer`; open Scene sections
   remembered by id; resize grip with Home and `aria-valuenow`; one dialog helper giving each modal its role, name, focus
   move, Tab trap, Escape and focus return; one Escape order (dialog, card, map tool, selection, drawer).
5. **Global search** (`index.html`, `lookup.js`, `lookup-index.js`, `ui-navigation.js`). The Find box above the tabs, a Find
   button in the dock and the `/` key; guides and room notes for the DM, the journal for a player; the scope table enforced
   in `lookup-index.js`.
6. **Map and palette** (`app.js`, `index.html`). Palette entries become buttons with the token's name; the token card's
   close button named; `#mpanel` kept clear of the map on a tablet; a one-line hint for long-press on touch screens.
7. **Docs and check.** Update this file's Status column, the [roadmap](roadmap.md), `README.md`; run the browser check
   below; tick only what passed.

## Automated tests

| Test file | Proves |
| --- | --- |
| `ui-accessibility.test.js` (new) | Every field in `index.html` has a label or name; every icon-only button has a name; hide/show buttons carry `aria-expanded`; the tab bar is a tablist; token contrasts (text 4.5:1, control edge and focus ring 3:1) computed from `style.css`; `.mini` and touch sizes meet the minimum; no `outline: none` without a replacement. |
| `shared-panel-behavior.test.js` (new) | `ui-panels.js` and `ui-dialogs.js` in a stand-in page: `aria-expanded` follows open/close; open sections remembered and restored; a dialog moves focus in, traps Tab, closes on Escape (asking first where work is lost) and returns focus; the Escape order. |
| `global-search-scope.test.js` (new) | For the DM and for a player: exactly the rows the scope table allows; nothing from a player's catalog maps, monsters or guide names; hidden tokens and other players' sheets never found by a player; the click re-check refuses a stale row. |
| `ui-settings.test.js` (extended) | Open sections kept with the other preferences and survive a reload. |
| `panel-resize.test.js` (extended) | Home resets the width; `aria-valuenow` follows the width. |
| `tab-keys.test.js` (extended) | Arrow keys, Home and End on the tablist; `/` focuses Find; neither acts while typing. |

## Browser check

In a disposable game only: a test server on its own port with a temporary data folder, never the running game. One DM
screen and two player screens (one of them on a touch device or touch emulation).

| Layout | Size and input | Check |
| --- | --- | --- |
| Desktop | 1440x900, mouse and keyboard | Every criterion above; a full keyboard-only pass: join, open each tab, open and close each dialog and card, place and move a token, find a spell, a sheet and a token. |
| Tablet | 1024x768 and 1366x1024, touch | Panels, drawers, cards and the monster panel leave the map usable; targets at least 38px; long-press menu. |
| Phone | 390x844, touch | Drawers, Find, the player's hero panel and the turn banner; nothing overlaps. |
| Player alone | phone, Large text | A new player makes a hero, finds a spell, rolls when asked and ends a turn without help. |

Results are recorded in this file under a dated heading, with the commit, browser, screen sizes and what failed.

## Browser results, 2026-12-10

Disposable game: a test server on its own port with an empty temporary data folder, the shipped Halloween campaign, desktop
Chrome on Windows at 1920 wide. One DM screen and two player screens (one at 390x844, one at 1024x768, both as frames in the
desktop browser, mouse and keyboard only). Branch `dev/vtt-shared-ui-acceptance` on main `b747aa9`.

| Check | Result |
| --- | --- |
| Controls outlined, focus ring on `/`, Find above the tabs, Find button above the map | Pass |
| `/` from the map puts the cursor in Find; a guide name finds the guide and opens it under Reference | Pass |
| Tabs: roles set, one Tab stop; Left from Chat opens Combat; Home opens Characters | Pass |
| New character question and hero wizard: named dialogs, focus on the first control, Escape closes the question; Quick then the sheet: focus in the sheet, Escape closes it | Pass |
| Palette token placed with Enter from the keyboard; token card close named, condition chips report pressed | Pass |
| Escape with the focus in the token card closes it and lets go of the token; focus to the first button above the map | Pass |
| A Scene fold-out opened, page reloaded: still open | Pass |
| Phone frame: Find opens the drawer with the cursor in Find; Escape closes the drawer and focus goes to the Menu button; `aria-expanded` follows | Pass |
| Phone frame, new player makes a hero alone: every hero panel button 44px high; focus returns to the hero panel | Pass |
| Both player frames: no DM-only element visible (X1 fixed) | Pass |
| Player Find: own hero and token found; a guide, a map and a monster name find nothing | Pass |
| Controls under 24px on the player frames | Only map markers (door, light), which scale with the map |
| Real touch input (long-press hint, 38px touch sizes) | Not tested: no touch device |
