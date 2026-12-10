# Shared UI acceptance plan (Phase 2)

How each Phase 2 item of the [roadmap](roadmap.md) is checked, where it stands, and the work that closes it. The design it
checks against is [ui-design-system.md](ui-design-system.md); the audit findings (P1, K1, L1 ...) are listed there.

An item is ticked in the roadmap only when every criterion below passes: the automated tests pass and the browser check was
done in a disposable game with a DM and two players, on a desktop, a tablet and a phone.

## Criteria and status

| Roadmap item | Acceptance criteria | Status on main (2026-12-10) | Work |
| --- | --- | --- | --- |
| The map is the primary workspace | The map fills what the panels leave; no banner, card or pop-up covers a token for more than a moment without a way to close or move it; both panels can be tucked away. | Mostly met: dock above the map, cards at its edge, panels hide and resize. `#mpanel` can cover most of the map on a tablet (D2). | Step 6 |
| The DM and player interfaces share one consistent design | Both roles use the same tokens and components (design system); nothing is restyled per role. | Shared style sheet, but 69 hard-coded colours and eight button looks (C5, B1). | Steps 1, 2 |
| Category panels expand and collapse | Every category opens and closes the same way: a fold-out, or a hide/show button with `aria-expanded` and a name in words. The DM's Scene sections remember open/closed on that screen. | Three mechanisms, no `aria-expanded`, nothing remembered (P1-P3). | Step 4 |
| Side panels can be resized | Scene panel and menu resize by drag and by keyboard (arrows, Home for normal width); width clamped and remembered; phones use drawers. | Drag, arrows and double-click work and are tested; no Home, no value for screen readers (P4). | Step 4 |
| Controls are context-sensitive | DM-only controls never reach a player's screen; the Map tab's Play/Build modes and the Characters filter show one context at a time; fight controls show when a fight is on. | Not met: the DM's Characters filter shows on a player's screen (X1). Otherwise met in code (`map-tab-mode`, `character-filter`, `combat-tab` tests). | Step 2 |
| Global search | One Find box reachable from every tab and by a key; covers the scopes in the design system's table; a player can never find what the server did not send to them, and the click re-checks. | Scope correct but only in one tab, no key, no notes or journal (S1, S3). | Step 5 |
| Keyboard shortcuts | Tab order follows the screen; focus always visible; tabs, dialogs, cards and drawers fully usable by keyboard; Escape closes in a fixed order; keys listed on screen; no key while typing. | Alt+number tabs, token arrows, editor keys and ruler exist and are tested; dialogs, tabs, palette and focus ring fall short (K1-K6). | Steps 3, 4, 6 |
| Drag-and-drop interactions | Tokens drag on mouse and touch with a click/tap alternative; panel edges drag with a keyboard alternative; editor items drag with arrow alternatives. | Met in code; keyboard alternative for placing a token from the palette missing (K4). | Step 6 |
| Tooltips and beginner guidance | Every control's purpose is in its label or a `title`; the player's "New to the game?" guide and the DM's "Start here" line are present; no information exists only in a tooltip on touch. | Largely met; long-press for the token menu has no hint (D3). | Step 6 |
| Desktop, tablet and mobile layouts | Each layout checked at 1440x900 (mouse), 1024x768 and 1366x1024 (touch), 390x844 (phone): nothing overlaps, every control reachable, targets meet the size rule. | Tablet never checked (D1); `.mini` below 24px on desktop (B2). | Steps 1, 7 |
| Consistent icons, buttons, typography and colours | Tokens used for every colour; one look per button kind; toggles have `aria-pressed`; type scale followed; control edges 3:1. | Not met (C2, C5, B1, B3, L3). | Steps 1, 2 |
| Interface settings and preferences | Text size, reduce motion and grid look per screen, kept in the browser, applied at once, survive a reload; panel widths, tab, Map mode, Characters filter and open sections remembered. | Met except open sections (P3); tested in `ui-settings`, `panel-resize`, `map-tab-mode`, `character-filter`. | Step 4 |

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

1. **Tokens and sizes** (`style.css`). Add `--control`, `--control-edge`, `--on-accent`, `--ok`, `--warn`, `--bad`,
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
