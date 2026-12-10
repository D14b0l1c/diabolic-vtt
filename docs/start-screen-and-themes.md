# Start screen and colour themes

## The join screen

The first screen is one framed panel in the middle of the screen, like the cover of a game box:

- **The banner** (`app/client/diabolic-vtt-cover.webp`, the same picture as `assets/diabolic-vtt-cover.webp` at the top of the README) is shown whole and sharp. It is never drawn larger than its own 2172 x 724 pixels. On a big screen it takes up to 92% of the width, and less on a short screen so that the whole panel fits. On a phone (640 pixels wide or less) it spans the full width.
- **The login strip** is joined under the banner inside the same gold frame: the name box, a crimson **Join as Player** and a gold-outlined **Join as DM**. On a wide screen they sit in one row, 56 pixels tall. On a phone the name box sits above the two buttons, which are 64 pixels tall.
- **The backdrop** is drawn in CSS from the banner's colours. A deep crimson glow in the middle fades to near-black at the edges, and one faint layer of embers drifts upward. The embers move with `transform` only, so they are cheap on old tablets, and they stay still when the device asks for reduced motion. No picture is stretched behind the panel.
- The game's title is in the page as a heading for screen readers only, because the banner already shows it. The campaign's cover is not shown on the join screen.

A link such as `http://<IP>:30001/?join=player&name=Hero` (or `join=dm`) still skips the join screen.

### Where it lives

| Piece | File |
|---|---|
| Markup: `#join.banner-bg > .card > h1#title, img.join-banner, .join-strip` | `app/client/index.html` |
| Layout and colours | `app/client/style.css`, the block that starts with `.banner-bg` |
| The banner picture | `app/client/diabolic-vtt-cover.webp`; the image build copies `app/client`, so it ships in the container |
| Checks | `app/tests/join-banner.test.js` |

`.banner-bg` holds everything about the backdrop: the banner's colours as CSS variables, the glow and the embers. Any other start screen (for example a DM dashboard) can put the class on its own full-screen element and get the same look.

| Rule | What it sets |
|---|---|
| `.banner-bg` | the start-screen colours (`--bg`, `--panel`, `--line`, `--ink`, `--dim`, `--accent`, `--accent-ink`, `--gold`) and the crimson-to-charcoal glow |
| `.banner-bg::before` | the ember layer and its `ember-rise` animation (still under `prefers-reduced-motion: reduce`) |
| `#join .card` | the framed panel: `width: min(92vw, 2172px, calc((100vh - 4vh - 110px) * 3))`, so it is never wider than the picture and always fits the screen's height; gold border, rounded corners |
| `.join-banner` | the banner, `width: 100%; height: auto` |
| `.join-strip` | the name box and buttons; a column on a phone |

### Swapping in new art

1. Save the new banner as WebP in `app/client/` (keep `assets/` in step if it is also the README's cover).
2. Put its file name and its real pixel size in the `<img class="join-banner">` tag (`width` and `height`), so the page keeps the right shape while it loads.
3. In `#join .card`, change `2172px` to the new width, and change the `* 3` to the new picture's width divided by its height.
4. Run `node --test app/tests/join-banner.test.js` and update the test where it names the picture.

Use a picture at least as wide as the largest screen it will be shown on. The panel never enlarges the picture, so a small picture gives a small panel.

## Colour themes

The page draws all of its colours from CSS variables. `:root` in `app/client/style.css` holds the app's own colours. A campaign can give its own colours, which the page puts on `<body>` once a screen has joined that game. The join screen always keeps the app's banner colours.

| Name | Used for |
|---|---|
| `bg` | the page behind everything |
| `panel` | side panels, cards and dialogs |
| `line` | borders and dividers |
| `ink` | text |
| `dim` | hints and secondary text |
| `accent` | the main highlight: the main buttons, selected tabs, a chosen option |
| `accent-ink` | text on an `accent` background |
| `accent-soft`, `accent-faint` | see-through tints of the accent behind selected rows (with an alpha, for example `#ff7a1a22`) |
| `gold` | the second highlight |
| `blood` | errors and danger |
| `control` | buttons, inputs and chips at rest |
| `overlay`, `overlay-soft` | the see-through dark behind labels and floating boxes on the map |

Colours with a fixed meaning are not theme colours and stay the same in every campaign: green for "your turn", the light red of damage and a downed hero, the orange of another hero's cue, and the map editor's wall, door, window and light colours.

### A campaign's theme file

Put `content/theme.json` in the campaign folder:

```json
{
  "version": 1,
  "name": "Halloween",
  "colors": {
    "bg": "#120d16",
    "panel": "#1d1624",
    "line": "#3a2c44",
    "ink": "#eee6d8",
    "dim": "#a898b4",
    "accent": "#ff7a1a",
    "accent-ink": "#1a0d00",
    "accent-soft": "#ff7a1a22",
    "accent-faint": "#ff7a1a14",
    "gold": "#ffb020",
    "blood": "#b3122e",
    "control": "#2a2033",
    "overlay": "#120d16f2",
    "overlay-soft": "#120d16e6"
  }
}
```

- `version` must be `1`. `name` is optional and at most 60 characters.
- `colors` may name any of the names above, each as `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`. A name that is left out keeps the app's colour. An unknown name or any other kind of value makes the server ignore the whole file. It writes `content/theme.json was not used: <reason>` to its log, and the app's colours show.
- The same object may instead be the `"theme"` field of the campaign's `campaign.json`. If both exist, `content/theme.json` is used.
- The server reads the theme when it starts (`loadTheme(contentDir)` in `app/engine/campaign-theme.js`) and sends it in the catalog as `theme: {colors}` (see the [HTTP API](api.md)). `app/client/campaign-theme.js` applies it.
- Check that text stays readable: `ink` on `panel` and `accent-ink` on `accent` should have a contrast of at least 4.5:1 (WCAG AA).

The Halloween Haunted Mansion ships with the theme above. Without a theme file, a campaign gets the app's own colours.
