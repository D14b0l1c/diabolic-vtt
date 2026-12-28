# Bring in a map

The DM brings in a map from the file they have. In a **Create** session, open the **Map** tab, press **Build**, and choose
the file under **Bring in a map**. In a game being played there is no **Build**: with the [Workshop](workshop.md) on, choose the map in the Homebrew panel. No ZIP is needed.

| File | What is read |
|---|---|
| A picture: PNG, JPG, WebP | The picture. A name such as `Old Mill 24x18.jpg` also says how many squares it has |
| Another picture your browser opens, such as BMP, GIF or AVIF | The same. It is saved as WebP |
| A PDF with the map as a picture | Each picture of each page, the largest first. You pick one |
| Universal VTT: `.dd2vtt`, `.uvtt`, `.df2vtt` | The picture, its squares, walls, doors, windows and lights. Dungeondraft and other map programs write these |

A file may have 150 MB. A picture of more than 20 MB is made smaller for you, and the page says so.

## Three steps

1. **Choose** the file. It is read on your screen and not sent anywhere yet.
2. **Check** the small picture. Its lines show the squares. What the file does not say is asked for, and every box can stay empty:

   | Asked | When | Empty means |
   |---|---|---|
   | Name | Always | The name of the file |
   | How many squares wide | When nothing says it | 30, until you set **Squares across** on the Map tab. A square is 5 feet |
   | How light it is | Usual for a map with lights | Bright |
   | Whether to use the walls, doors and lights | Universal VTT | They are used |
   | Whether players see only what their heroes see | Maps with a setup | Yes |

3. **Add this map.** It is a map of this game. Players see it when you go there. If its walls and lights cannot be saved, the picture is not added either.

## What a Universal VTT file does not carry over

- An open portal in the file becomes a window: it stops a hero and not a look. A closed one becomes a door.
- Walls of objects, such as furniture, stop a hero and can be looked over.
- A light is bright for the first half of its range and dim for the rest. Its color is not used.
- A room holds up to 500 pieces of wall and 64 lights. Walls with more are made simpler, or the longest are taken, and the page says so.

Everything can be changed afterwards with the [Map Builder and the setup editor](map-builder-guide.md).

## Not read

- A map that a PDF draws with lines instead of holding as a picture. Take a screenshot of the page and choose that.
- Pictures in a PDF in JPEG 2000 or fax format, or in print colors that are not a JPEG.
- Files of other tabletop programs, apart from Universal VTT.
- A ZIP here. [Rooms in a ZIP](workshop.md#rooms) go through the Homebrew panel, and a file of room setups through **Room setups**.

Bring in only maps you may use, and keep the maker's name with them.

## For developers

`app/client/map-import.js` reads the file, asks and adds; `pictures(n)` in `app/client/pdf-text.js` takes the pictures out of a PDF page. No route is new: the picture goes through
`/api/map-upload`, the setup through [`/api/map-configuration`](map-configuration.md). The tests are in `app/tests/map-import.test.js`.
