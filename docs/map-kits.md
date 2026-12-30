# Art kits for drawn rooms

A kit is a folder of pictures the [drawing page](map-builder-draw.md) offers: `app/client/map-kits/<id>/<version>/`, with a `kit.json` that describes each one. The server checks every kit when it starts (`app/engine/map-kits.js`) and leaves out one that is wrong, saying why in its log. Nothing is fetched from the network.

The **harbor kit** 1.0.0 has five grounds (grass, sand, earth, shallow and deep water), three floors, two walls, two doors, a window and 18 things to place. All of it is drawn by `tools/draw_map_kit.js` from its own shapes and noise.

The **expedition kit** 1.0.0 is for places away from the harbor: starry space, clouds, snow, ice, two sea beds, cave floor, glowing rock and moss, a metal deck, a rock wall and a ship's hull, a pressure hatch, a porthole and 14 things such as coral, a pine tree, an asteroid and a small shuttle. `tools/draw_expedition_kit.js` draws it in the same way. A room can use both kits. No two kits share the id of a picture.

## kit.json, format version 1

| Field | What it holds |
|---|---|
| `formatVersion`, `id`, `version` | `1`, and the names of the two folders. A version is exact, such as `1.0.0` |
| `name`, `creator` | Shown to people |
| `license` | `{ id, url?, attribution?, redistribution }`. `redistribution` is `allowed`, `with-attribution`, `not-allowed` or `unknown`; missing means `unknown`, which is private use only |
| `assets` | Each `{ id, name, kind, file, digest, mime, bytes, width, height, squares }` |

`kind` is `ground`, `floor`, `wall`, `door`, `window` or `prop`. `squares` is the width and height on the map: a ground, floor or wall repeats after that many squares. `digest` is `sha256:` and the hash of the file. Files are PNG or WebP, at most 5 MB and 4096 px a side.

A drawing names a kit once, with its version, and its pictures as `harbor-kit/planks`. A released version is therefore never changed; new art gets a new version beside the old one. A room whose kit is gone still opens and can be changed, with plain shapes in place of the art, but nothing new can be drawn with that kit.

## Drawing with your own pictures

Under **My pictures** on the drawing page the DM says what a picture is used as. A project's pictures of that sort are a kit of its own, `my-pictures` 1.0.0, and a drawing names one as `my-pictures/p<20 digits of its digest>`. So a name always means the same picture. Such a picture is at most 5 MB and 4096 px a side. While a room or template is drawn with it, its kind and size stay; add the picture under a new file to change them. It goes along in backups, copies of the game and exported campaigns, and an export is refused while nobody has said that it may be shared.

## The DM's own pictures

A picture put into a map project (to draw on) is kept once, by its digest, under `atlas/assets/` in the data folder. Only the DM of that project's game can fetch it, and knowing the digest gives no access. It is kept with what the DM said about who made it and whether it may be shared; unless they said so, that is `unknown`. Limits: 20 MB a picture, 100 in a project, 500 MB in all.
