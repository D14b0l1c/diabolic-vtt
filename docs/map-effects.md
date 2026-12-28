# Lighting and surface effects on the map

**Settings > Lighting and surfaces on this screen** adds light, shadow and surface detail to the map. Each screen chooses for itself; the choice is kept in that browser, changes nothing in the game and is sent to nobody. It is **Off** until somebody turns it on.

| Choice | What it draws |
|---|---|
| Off | The map picture as it is |
| Light | Normal mapping, roughness, ambient occlusion, soft shadows, bloom. Nothing moves |
| Full | Everything below except clouds |
| My own choice | Any mix, under **Choose each effect** |

## The effects

The map is one flat picture seen from above. The app has no height picture for it, so it reads the paint: dark lines become joints, bright faces are raised, blue is water, pale is snow or ice, green is grass or leaves. That is a guess and it can be wrong: a glossy blue carpet may be taken for water.

| Effect | On a flat map |
|---|---|
| Displacement | Raised parts shift a little against the view as the map slides (parallax) |
| Normal mapping | Every bump catches the light of the room and of each lamp |
| Roughness | Water and ice shine, stone and cloth stay dull |
| Ambient occlusion | Joints, and the ground beside walls and tokens, are darker |
| Soft shadows | Tokens throw shadows with soft edges; walls and shut doors do too on the DM's screen |
| Subsurface scattering | Snow, ice and leaves glow a little near a lamp |
| Volumetric fog | A thin layer of drifting fog that lamps light up |
| Depth of field | The map far from the token whose turn it is gets softer. Tokens and the grid stay sharp |
| Motion blur | The map blurs along its slide; a token that moved glides to its new square |
| HDR bloom | What is brighter than paper glows |
| Procedural noise | Fine grain when the map is seen from close by |
| Instanced grass | Swaying blades on green ground, when zoomed in far enough to see them |
| Reflections | Water ripples and mirrors a sky and the bright things along its shore. It is not a true mirror of the scene: from straight above there is nothing standing up to mirror |
| Rim light | A lit edge on every token |
| Volumetric clouds | Clouds and their shadows pass over. For open-air maps, so it is never on by itself |
| ACES tone mapping | Colours roll off like film |

Cascaded shadow maps solve a problem of long views toward a horizon. A map seen from above has one distance, so the soft shadows above do the whole job.

## What a player's screen may show

The effects use only what the screen already has. A player's screen has the lights its hero can see and the lights heroes carry. It is never sent walls, so walls throw no shadow there. The darkness and the areas the DM hid are drawn above the effects, as before. The DM's screen also has the room's saved lights and walls; a light that was put out gives no light.

## Slow devices and old browsers

The effects need WebGL 2. Without it the map is shown as it is and Settings says so. The canvas never has more than about 2.2 million pixels. When frames keep coming late, it is drawn with fewer pixels and at last stands still. **Reduce motion** stops everything that moves by itself, the slide blur and the glide.

While the DM edits walls or lights, the plain picture is shown.

## For developers

- `app/client/map-effects-core.js`: the stored choice, lights and walls, the view, the blurs, the pace. Pure and tested.
- `app/client/map-effects-shaders.js`: the programs for the graphics chip.
- `app/client/map-effects.js`: the canvas `#mapEffects`, directly over `#map` and under everything else of the board.
- `app.js` calls `viewChanged` when the map is moved or zoomed, and `token` and `tokensDrawn` when it draws the tokens. `map-configuration.js` hands over the DM's room setup.
- Passes: surface and hollows (once for a picture), lit (when the view, a light, a wall or a token changes), glow, fog and grass (while they move), screen.
- Tests: `node --test app/tests/map-effects.test.js`.
