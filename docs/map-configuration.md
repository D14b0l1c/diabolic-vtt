# Map configuration — Stage 4

Configuration persistence only. No player state changes, visibility rendering, collision, grid calibration application or fog. The DM toggle records a preference; see Runtime vision below for what it does to players. Existing maps and saves remain unchanged apart from the additive visionEnabled object.

Campaign defaults: content/map-configs/<map-filename-slug>.json inside the campaign pack, e.g. 00-start.json. The exact existing catalog URL is authoritative. Overrides: DATA_DIR/map-configs/<SHA-256 of exact map URL>.json. Uploaded map rename does not change its URL or hash. Defaults are never written or deleted by the server. Valid override takes precedence over valid campaign default; invalid files are reported to DM and skipped. Missing configuration means off. Files bounded to 128 KiB. Save validates before atomic replacement.

Example envelope:
```json
{
  "version": 1,
  "map": "/content/Lairs/images/00%20Start%20map.jpg",
  "grid": {"squareSizePx": 50, "offsetXPx": 0, "offsetYPx": 0},
  "vision": {"ambient":"bright","walls":[],"doors":[],"windows":[],"lights":[]},
  "doorIds": [],
  "lightIds": []
}
```
Grid optional, recorded only; squareSizePx finite 1–100000, offsets finite >=0 and less than one square. No rounding and no changes to Vision.validateGrid. All other fields required. IDs are parallel arrays, one per corresponding segment/source, globally unique in envelope, lower-case letters/digits/hyphens, up to 60 chars. Vision passed directly to Vision.validateConfig; no extra fields added. No campaign configs supplied by this branch.

DM connected-role headers X-Role: dm and X-Name (same honor system as upload). GET /api/map-configuration?map=<encoded exact catalog URL> returns configuration, source, warnings, enabled and runtimeActive. POST same path: {type:"save",url,configuration}, {type:"clear",url}, {type:"toggle",url,enabled:boolean}. Save does not enable a map; clear removes override, falls back to campaign default or disables if none. Toggle requires valid resolved configuration when enabling. State stores only true entries in visionEnabled keyed by exact URL. Reset retains authored configuration and preferences. Uploaded deletion clears flag and override. No movement or expedition actions call the new engine. The UI provides status, preference toggle and clear; authoring/save UI comes later.

Runtime vision: on a map whose preference is on, that has a vision setup (anything but bright with no segments or lights) and whose picture size and grid are known, each player connection is sent only the tokens its hero can see (app/engine/vision-runtime.js): its own hero and companions always, a screen with no hero what all heroes see together. Initiative entries, limited NPC/monster sheets and the server's own chat lines about tokens follow the same filter. The DM is sent everything; other maps are unchanged. runtimeActive is true only while that filter is applied. If the stored configuration cannot be read or the engine fails, players get only their own tokens on that map (never everything) and runtimeActive is false. Door state lives only in the configuration; saving it takes effect on the next state message. Engines are kept in memory, one per map, and nothing new is saved.

Grid alignment by clicking (DM, Map tab, "Line the grid up with the map art"): "Click two crossings" takes two presses on the map picture where its grid lines cross and the number of squares between them, turns them into squareSizePx and the two offsets with app/client/grid-click-align.js, and puts them in the three fields as a preview. The small-step buttons move that preview by 1 picture pixel (a quarter with Shift) or change the square size by a quarter pixel. Nothing is sent or stored until Save alignment, which is the same save as above. Cancel or Esc puts the fields back.

Editor (app/client/map-editor.js, DM only): the Map tab's "Edit walls and lights" button opens an overlay on the map being shown. Tools: Select / Move (V), Wall (W), Door (D), Window (N), Light (L), Delete (X), Undo (Ctrl+Z), Redo (Ctrl+Y); snapping to grid crossings, half squares or square centres of the room's grid, and to existing wall ends within 8 screen pixels (Alt switches snapping off while held). Edits go through app/client/map-editor-core.js and are checked in the page by the same vision engine (served as /engine/vision.js), so the status line can say how many lights still fit. Save sends one {type:"save"} action with the whole envelope; the grid calibration in it is the one the server holds, never changed by the editor. Saving does not switch vision on. With the editor closed the DM sees each door of a set-up map as a round marker; a click sends the same save with that one door opened or closed. Players are sent and shown none of this.

Open items: calibration application, runtime authority and editor; safe recovery from disk failures across multiple files; configuration changes while preference enabled; arrival validation when real campaign maps are authored. No authentication is added.
