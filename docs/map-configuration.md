# Map configuration — Stage 4

Configuration persistence only. No player state changes, visibility rendering, collision, grid calibration application or fog. The DM toggle records a preference; runtimeActive is always false. Existing maps and saves remain unchanged apart from the additive visionEnabled object.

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

Open items: calibration application, runtime authority and editor; safe recovery from disk failures across multiple files; configuration changes while preference enabled; arrival validation when real campaign maps are authored. No authentication is added.
