# Map Builder guide

For the DM. Open the **Map** tab and choose the room in the map list. These controls work on the map you are viewing. Choosing a map does not send the party there. Use **Send all heroes here** only if you want to move them.

You can also upload your own battle map. Enter a name, choose a PNG, JPEG or WebP image, and select **Upload map**. The limit is 20 MB. The original artwork is preserved.

## Line up the grid

A square represents five feet. The **Grid** checkbox shows or hides the grid. **Squares across** sets the ordinary grid size.

For a picture with its own drawn grid, open **Line the grid up with the map art**.

### Type the values

- **Square size (image pixels):** the width of one square in the original picture.
- **Horizontal offset (pixels):** how far the grid is shifted to the right.
- **Vertical offset (pixels):** how far the grid is shifted down.

Decimals are allowed. Each offset must be zero or greater, but smaller than one square. The picture must contain at least one complete square.

### Click two crossings

1. Find two places where the drawn grid lines cross. Choose points on the same horizontal or vertical line.
2. Count the squares between them. Enter that number in **Squares between the two clicks**. The default is one. Several squares can give a more accurate result.
3. Select **Click two crossings**. Click the first crossing, then the second.
4. Check the blue preview lines against the artwork.

The clicks must be inside the picture and at least four picture pixels apart along the main direction. This method accepts between 5 and 120 squares across. If the clicks are rejected, try again. Use **Cancel** or Escape to leave the clicking mode without accepting the changes.

### Make small adjustments

The four arrow buttons move the grid by one picture pixel. Hold Shift while clicking an arrow to move it by a quarter pixel. **Smaller** and **Bigger** change the square size by a quarter pixel.

### Save or reset

Until you choose **Save alignment**, the preview is visible only to you. It does not change where tokens snap during play.

Saving shares the alignment with the other screens. It also sets the square size used for token snapping and distances. It preserves the saved vision setup.

**Reset alignment** restores the campaign's original alignment, if there is one. Otherwise it returns to the ordinary grid. It preserves changes to the vision setup.

Do not confuse this with **Clear override**. That button removes the saved map configuration override, including its vision and grid changes, and returns to any campaign defaults.

## What a vision setup is

A vision setup tells the game how to work out what a hero can see. It is separate from the map picture. Lines and lights in the picture alone do not tell the game where sight is blocked.

| Feature | What it does |
| --- | --- |
| Wall | Blocks sight and light. |
| Closed door | Blocks sight and light like a wall. |
| Open door | Allows sight and light through the opening. |
| Window | Allows sight and light through. The vision engine treats it as a movement barrier, but movement enforcement is not yet in play. |
| Light | Illuminates an area around a point, unless a wall or closed door blocks the light. |
| Ambient light | Sets the normal lighting for the whole room. |

Ambient light can be bright, dim or dark. In a bright or dim room, heroes can see anything in their line of sight. In a dark room, they need light or darkvision.

Each light has a bright radius and a dim radius, measured in feet from the same source. The dim radius is the total outer reach, not extra distance added to the bright radius. For example, bright 20 feet and dim 40 feet means bright out to 20 feet and dim from there to 40 feet.

Darkvision lets a hero see in darkness within its range. It also improves dim light. It does not let a hero see through walls. The game reads darkvision from the hero's built character sheet. If it cannot determine the range, it uses zero.

Place walls on grid lines and tokens on square centres. A token exactly on a wall or closed door can see and be seen from either side, unless another barrier or lighting prevents it.

At this version, a vision setup can be supplied in the saved map configuration. There is not yet a drawing panel for making these walls, doors, windows and lights in the browser.

## Limits

These are the limits described in [Vision engine](vision-engine.md).

| Setting | Limit |
| --- | --- |
| Walls, doors and windows combined | 500 lines |
| Lights | 64 |
| Proper crossings of walls and doors | 128 |
| Combined sight calculation budget | 4,500,000 ray/line tests |
| Ordinary grid | 5–120 squares across |
| Calibrated square size | 1–100,000 picture pixels |
| Light radius | 0–100,000 feet |

The line and light limits work together. A room with many walls cannot always use all 64 lights. The game counts doors as closed when checking the budget.

| Walls and doors | Lights allowed with no crossings | Lights allowed with 128 crossings |
| ---: | ---: | ---: |
| 100 | 45 | 35 |
| 200 | 10 | 9 |
| 300 | 3 | 3 |
| 500 | 0 | 0 |

Keep the setup simple. Do not draw every decorative detail as a wall.

## Switch vision on or off

Vision starts off unless the DM has saved an enabled preference for that room. Saving an alignment or a vision setup does not switch vision on.

Select the room in the **Map** tab. If a vision setup exists, the vision checkbox becomes available. Check it to switch vision on for that room. Uncheck it to switch vision off.

The current checkbox still says **Switch vision on for this map (not active in play yet)**. That wording is out of date: the server already filters tokens when vision is enabled, the setup is valid and the picture dimensions are known.

With vision on:

- Each player screen sees the tokens its selected hero can see, plus its own hero and companions if not hidden.
- A screen with no selected hero sees what the heroes in the room can see together.
- A selected hero with no visible token in the room does not gain a view of the whole room.
- Unseen enemies are omitted from the player's token list and initiative order. A hidden enemy's turn is shown without its identity.
- The DM still sees every token.
- The map picture itself is not covered by darkness yet.

With vision off, the usual public token and initiative lists return. Tokens hidden by the DM remain hidden. The setting affects only that room. Other rooms keep their own settings.

Use a player screen to check the result. The DM screen is not a preview of the hero's restricted view.

## What is not built yet

As of this version:

- The interactive drawing panel for walls, doors, windows and lights is not connected.
- Doors cannot yet be opened or closed using that editor panel.
- Darkness drawing code exists, but the player map does not yet use it to cover unseen parts of the picture.
- Exploration history calculations exist, but persistent exploration and fog display are not connected to play.
- Walls and windows do not yet prevent a token from being dragged through them.
- The room setup checker is not yet connected.

The map builder does not automatically trace the artwork or create vision setups for every campaign room. Aligning the grid alone does not create walls or lights.

These features are separate from the token visibility filtering already in play.
