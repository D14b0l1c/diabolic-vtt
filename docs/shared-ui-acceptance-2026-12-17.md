# Shared UI acceptance, 2026-12-17 (Phase 2, last items)

The evidence for the six Phase 2 items of the [roadmap](roadmap.md) that were still open after the second pass of
[ui-acceptance-plan.md](ui-acceptance-plan.md): the map as the primary workspace, one design for the DM and the players,
tooltips and beginner guidance, desktop, tablet and phone layouts, consistent icons, buttons, type and colours, and the
banner's colours as the app's own default. The design itself is in [ui-design-system.md](ui-design-system.md) (Tokens).
Branch `dev/shared-ui-finish`, built on main `207ff0ac`. The roadmap is ticked separately, after review.

## What changed

| Item | Change | Where |
| --- | --- | --- |
| The banner's colours as the app's default | `:root` holds the banner's charcoal (`--bg #0e0c0d`, `--panel #1a1617`), silver-grey (`--dim #b4aca3`, `--control-edge #8f878a`), gold (`--gold #d4a24c`) and crimson (`--blood #b3122e`, the accent a lighter crimson `#e8566a` with dark text `#120a0b` on it). The old purple and orange stay as the Halloween campaign's own theme, which sets them all. | `app/client/style.css` |
| One consistent design | One token set for both roles: colours (themeable, fixed meanings, shades and tints), type (`--font`, `--font-book`, eight sizes), shape and target size. Hard-coded colours outside the tokens and the start screen: 135 uses of 75 values before, 54 uses of 39 values after, each of those 39 named with its meaning in the test (map markers, height and condition badges on tokens, campaign card art, tints). Text sizes in pixels: 168 before, 7 after (map labels and the big pop-ups); 161 are tokens. The Campaign Creator's sheet uses the tokens too. | `style.css`, `creator.css` |
| Consistent type | Eight steps (12, 13, 14, 15, 16, 18, 20, 22px). Every text size off the map is a step; `small`, `h5` and `h6` never go below 12px (they were 10px inside hints and room notes). | `style.css` |
| Consistent outlines | Button and field outlines are silver-grey in every campaign: 3.5:1 or more on every background of the default, Halloween and Winter Wonderland palettes. The old purple was 2.5:1 on Winter Wonderland's buttons (under the 3:1 WCAG asks of a control's edge). | `style.css` |
| Tooltips and beginner guidance | Each side panel tab says what it holds (the Combat tab gets its own back after a fight); every die button says what it rolls; the dice row says **Quantity** and **Modifier** in words, each with a tooltip; monster and trap damage dice buttons (`1d6`, ...) say what they roll. The player's "New to the game? Start here", the DM's "Start here" line and the touch-only long-press hint stay. | `index.html`, `ui-navigation.js`, `combat-tab.js`, `monsters.js`, `encounter-controls.js` |
| Desktop, tablet and phone | Between 901 and 1279 pixels wide both side panels are narrower (menu 272px, Scene 280px; a width the DM dragged to is kept), so on a 1024 tablet with both open the DM's map is 460px wide instead of 352px. The monster card follows the narrower menu. The dice row wraps in a narrow panel. Phone layout (900px and less: drawers) unchanged. | `style.css` |
| The map as the primary workspace | The map keeps the biggest share of the screen on every layout measured below; nothing new is drawn over it. | |

Campaign themes override the default exactly as before: the same 14 names, set on `<body>` once a screen joins.

## Design decisions

Owner-approved recommendation, 2026-12-17, asked as five rulings:

1. Default accent: a lighter crimson `#e8566a` for text and fills, dark text `#120a0b` on it, `#b3122e` for danger fills; campaign themes still override. (Option a.)
2. Control outlines in silver-grey `#8f878a` in every campaign, at least 3:1 against every theme. Yes.
3. One type scale as tokens with a 12px minimum off the map, respecting browser zoom. Yes.
4. The dice row: **Quantity** and **Modifier** with tooltips, not "How many" and "Plus" ("Plus" is misleading because a modifier can be negative). Applied.
5. Landscape tablet panels of 272 and 280px, keeping resize, collapse and touch sizes. Yes.

## Automated

`node --test app/tests/*.test.js` on the branch: 2535 tests, 2533 pass, 0 fail, 2 skipped (main before: 2524, 2522 pass, 0 fail, 2 skipped). New: `shared-ui-finish.test.js` (11 tests):

- the default is the banner's colours, the old Halloween values are gone from `:root`, the outline is a grey;
- each shipped theme's colours are still set on `<body>`, and no theme clears them again;
- text 4.5:1 and outline and focus ring 3:1 on `bg`, `panel` and `control` for the default, Halloween and Winter Wonderland,
  text on the accent 4.5:1, and the dark text on each fixed fill;
- no hex colour outside the tokens and the start screen except the named fixed ones; none in `creator.css`; no token falls
  back to a colour of its own;
- every text size is a token, except map labels and display sizes; the book face is a token;
- target and shape tokens; touch sizes unchanged;
- tab, dice and roll-field tooltips; the Combat tab's tooltip comes back; dice buttons drawn by scripts have one;
- every button with no plain word has a tooltip or a name;
- beginner guidance on both screens; the tablet rule gives the map at least 45% of a 1024 width; the phone rules.

Existing tests updated for the tokens (the same rule, written with the token): `ui-accessibility` (`.mini` size),
`ui-usability` (two font sizes), `dice-button` (the labels and tooltips), `panel-resize` (the monster card's offset),
`grid-style` (the grid's orange is now the Halloween theme's, not the app default's).

## Browser checks

### Measured in Chrome at fixed sizes

Headless Chrome 159 on Windows, driven through its DevTools protocol with device-size emulation (and touch emulation at 1024
and below), against a test server on port 30678 with an empty temporary data folder each time. For each campaign: a DM
screen at each width (one at a time) and four player screens at once. Measured on each screen: the map's size and share of the
window, the side panels' widths, controls under 24px, text under 12px off the map, DM-only controls visible to a player,
sideways scrolling, buttons with no plain word and no tooltip, and the colours in use.

| Screen | Map (share of window) | Panels | Halloween | Winter Wonderland | App default (no theme) |
| --- | --- | --- | --- | --- | --- |
| DM 1440x900 | 768x867 (51%) | Scene 340, menu 320 | pass | pass | pass |
| DM 1024x768, touch | 460x728 (43%) | Scene 280, menu 272 | pass | pass (second run; see below) | pass |
| DM 390x844, touch | 390x804 (95%), menu in a drawer | drawer | pass | pass | pass |
| Player 1440x900 | 1114x867 (75%) | menu 320 | pass | pass | pass |
| Player 1024x768, touch | 746x728 (69%) | menu 272 | pass | pass | pass |
| Player 390x844, touch | 390x804 (95%) | drawer | pass | pass | pass |
| Player 360x740, touch | 360x700 (95%) | drawer | pass | pass | pass |

"Pass": no control under 24px, no text under 12px off the map, no DM-only control on a player's screen, no sideways
scrolling, no unexplained short button, and the campaign's colours in use (Halloween `#ff7a1a`, Winter Wonderland `#b6dff5`,
default `#e8566a`) with the silver-grey outline `#8f878a`. Before the `small`/`h5` floor, the DM's Scene panel had text at
10px (room-note sub-headings, the loot table's rarity lines, "(highest hero)"); after it, none.

In the first full Winter Wonderland run the DM screen at 1024 did not join and showed the old stylesheet's colours; run again
twice on a fresh server it passed both times. The cause was not found (another test server answering on the same port at that
moment is the likely one).

### In the desktop browser

The same test server, opened in the desktop Chrome window (1920 wide): the DM and a player screen of Halloween and of Winter
Wonderland, and the join screen. The campaigns keep their own colours (orange and purple, ice blue); the join screen keeps the
banner's crimson and gold. One measurement script ran on the Halloween DM screen (1920x855): the map 1248px wide between the
Scene panel (340) and the menu (320), no control under 24px, no sideways scrolling, the tab and dice tooltips present, the
dice row reading "Quantity Modifier". It also found the Combat tab without its tooltip (the fight marker cleared it); fixed
in `combat-tab.js` and covered by the test. Later scripts in that window were refused by the browser tooling, so the other screens
there were checked by eye from screenshots, and the fixed sizes above come from the headless runs only.

### Not checked

- A real touch tablet and phone (touch input): sizes were emulated, not touched.
- A full keyboard-only pass on each layout (unchanged code paths; the keyboard tests pass).
- The API reference page (`api-docs.html`) keeps its own colours; it is not a DM or player screen.
