# Map Builder guide

New to the builder? Follow [your first room, from empty map to ready to play](map-builder-first-room.md).

Setting up a building or a clearing? Follow [two real lair layouts](map-builder-real-lairs.md).

For the DM. Open the **Map** tab and choose the room in the map list. These controls work on the map you are viewing. Choosing a map does not send the party there. Use **Send all heroes here** only if you want to move them.

When a lair's monster card covers part of the map, starting **Edit walls and lights**, **Click two crossings**, a **Sketch on the map** tool, **Add a pin**, **Reveal an area** or **Hide an area** puts it away. As with closing the card yourself, it stays closed when you return to that room in this session. Pick the monster from the **Monsters** list to open its card again.

You can also upload your own battle map. Enter a name, choose a PNG, JPEG or WebP image, and select **Upload map**. The limit is 20 MB. The original artwork is preserved.

## In a game being played

The building tools are always there in a Create session. In a game being played the Map tab is kept for play; press **Change this room** there to get them: the grid, **Edit walls and lights**, room setups and uploads. The game goes on meanwhile: a door that a hero opens while you draw stays open when you save. Save, then press **Back to playing**. The choice is for this screen only, and is gone when the page is loaded again.

## Line up the grid

A square represents five feet. The **Grid** checkbox shows or hides the grid. **Squares across** sets the ordinary grid size.

**Grid lines** sets how the grid looks on the map you are viewing: a colour (White, Black, Cyan, Orange, Blue or Green) and a strength (Faint, Normal or Strong). Pick whatever shows best against the map art, for example white lines on a dark cave. The change is applied at once, for you and for every player on that map, and it is saved with the game. Each map keeps its own choice. A map you have not changed keeps the usual black, normal lines.

For a picture with its own drawn grid, open **Line the grid up with the map art**.

### Type the values

- **Square size (image pixels):** the width of one square in the original picture.
- **Horizontal offset (pixels):** how far the grid is shifted to the right.
- **Vertical offset (pixels):** how far the grid is shifted down.

Decimals are allowed. Values filled by the two clicks or nudges show at most two decimals. The preview and save keep their full precision until you type a new value in that field. Each offset must be zero or greater, but smaller than one square. The picture must contain at least one complete square.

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

## Measure a distance

The DM and the players each have a **Measure** button above the map. Select it, or press M, then press and drag on the map. A line runs from the centre of the square you started in to the square under the pointer, with a label such as **30 ft (6 squares)**. Each square is five feet and a diagonal step counts as one square. The ruler uses the saved alignment of the room, not an unsaved preview. Letting go clears the line. Only you see it: nothing is sent to the other screens. While Measure is on, dragging does not move the map or a token; the mouse wheel still zooms. Select **Measure** again, or press M or Escape, to go back. Measure is not available while **Edit walls and lights** or **Click two crossings** is open.

On a room with heights (terrain areas with an elevation or a slope), each end of the line has a height: a token's flying height, or else the ground under it; on the DM's screen, an empty square has the ground there. When the two ends are at different heights the label shows four short rows, for example **40 ft flat (8 squares)**, **30 ft down**, **40 ft rules** and **50 ft geometric**. The rules distance is the longer of the flat distance and the height difference, the same rule as a diagonal step on the grid; it is the distance reach and range follow. The geometric distance is the straight line through the air, for information, to the nearest foot. Two ends at the same height show the plain flat label. A player's screen knows only the height of the player's own tokens and of any token that is flying, never the ground anywhere else: when one end is off the ground and the other end's height is not known to that screen, the label ends in **height unknown**. Reach with height: two tokens are within five feet of each other only when their heights are also at most five feet apart, and a door or a light can be worked only from within five feet of the ground at it.

## What a vision setup is

A vision setup tells the game how to work out what a hero can see. It is separate from the map picture. Lines and lights in the picture alone do not tell the game where sight is blocked.

| Feature | What it does |
| --- | --- |
| Wall | Blocks sight and light. |
| One-way wall | A wall that blocks sight and light from one side only: a balcony rail, a one-way mirror, a cliff edge. |
| Closed door | Blocks sight and light like a wall. |
| Open door | Allows sight and light through the opening. |
| Locked door | A door the DM has marked as locked. It blocks sight and light like any closed door. Only the DM opens, closes, locks and unlocks doors. |
| Secret door | A closed door the DM has marked as secret. It blocks sight and light like a wall, and players are sent nothing about it. Once opened it is an ordinary door. |
| Window | Allows sight and light through. Stops player tokens. |
| Light | Illuminates an area around a point, unless a wall or closed door blocks the light. |
| Ambient light | Sets the normal lighting for the whole room. |

Ambient light can be bright, dim or dark. In a bright or dim room, heroes can see anything in their line of sight. In a dark room, they need light or darkvision.

Each light has a bright radius and a dim radius, measured in feet from the same source. The dim radius is the total outer reach, not extra distance added to the bright radius. For example, bright 20 feet and dim 40 feet means bright out to 20 feet and dim from there to 40 feet.

A closed, non-secret door marked **Shows only in darkness** appears when the room is dark, no saved or carried light reaches the doorway, and a hero has line of sight (darkvision does not count as light); once opened it remains discovered in the saved game without changing the map setup.

Darkvision lets a hero see in darkness within its range. It also improves dim light. It does not let a hero see through walls. The game reads darkvision from the hero's built character sheet. If it cannot determine the range, it uses zero.

Place walls on grid lines and tokens on square centres. A token exactly on a wall or closed door can see and be seen from either side, unless another barrier or lighting prevents it.

## Edit walls and lights

Open the **Map** tab and select the room. Once the picture is loaded, choose **Edit walls and lights**. The editor loads the saved setup for that room. Line up the grid first so that light distances and drawing guides are accurate.

### Drawing tools

Choose a tool by clicking its button or pressing its letter key.

| Tool | Key | How to use it |
| --- | --- | --- |
| Select / Move | V | Select an item. Drag the whole line or one of its ends. Drag a light to move it. |
| Wall | W | Click the start, then click each corner in turn. |
| Room | R | Press at one corner and drag to the opposite corner. |
| Door | D | Click the two ends of a door. New doors start closed. |
| Window | N | Click the two ends of a window. |
| Light | L | Click where the light source belongs. |
| Delete | X | Click an item to remove it. |

Walls continue from the last corner you clicked. Double-click or press Escape to stop the chain. Doors and windows are drawn one at a time. Draw a door or window along an existing wall to cut the opening through it automatically, keeping the two ends you chose and removing any tiny leftover wall pieces. If another door or window is already in the way, the new opening is refused.

In Select / Move, press Delete or Backspace to remove the selected item. A click on a wall, door or window selects it as before; if the click touches nothing, a light whose centre dot is close by is selected, so a small light is easy to pick. Where two or more lights are that close, a small list opens beside the click instead, naming each light by number, kind and grid square: choose one (tap it, or use the arrow keys and Enter), or press Escape or Cancel to leave the selection as it was. A click on the light already selected still drags it; let go without moving and the list opens. Delete (X) uses only the ordinary picking distance, so a missed wall click does not remove a nearby light. Use the arrow keys to move it one step. Hold Space and drag to move the map instead of drawing.

Walls are red, doors orange and windows blue. Lights are yellow. Players never see these editor lines or the light outlines.

### Draw a whole room

Choose Room (R). Press at one corner of the room, drag to the opposite corner and let go. A dashed box follows the pointer, and the four walls are added when you let go. You can also click one corner and then click the other. Corners snap the same way as wall corners. Press Escape to cancel a box you have started.

A wall that is already there is not added a second time, so a room drawn against its neighbour shares the wall between them. Room and Walls around the whole picture add only the missing parts of each side, leaving existing walls, doors and windows untouched. One Undo removes the whole room. A box with no width or no height adds nothing.

Choose **Walls around the whole picture** to add a wall along each of the four edges of the map. The button is greyed once all four are there. A room that fills the whole picture and has no door on its edge is fine: **Check this room** does not count the walls around the whole picture as walls a hero is shut inside.

If the picture has a margin around the building, **Walls around the whole picture** follows the picture edge, not the building. Use **Room (R)** to draw the building's own outer wall instead.

If the walls of a room would not all fit within the limits, none of them is added and the editor shows a message.

To give a room a door, see "Put a door in a wall" below.

### Snap to the grid

Choose **Snap to** to control where points land:

- **Grid crossings:** where the grid lines meet.
- **Half squares:** points spaced half a square apart.
- **Square centres:** the middle of each square.
- **Off:** place points freely.

With Grid crossings or Square centres selected, lights placed or dragged snap to the middle of the square, including the visible part of a square cut off by the picture edge, while walls, doors, windows and rooms still snap as before. Nearby existing line ends also help you join lines exactly. When drawing a wall, door or window or dragging a line end, it can also join the middle of a nearby wall if no line end or grid point is close enough, unless Snap to is Off. Hold Alt to bypass snapping for a click or drag. Arrow keys move a selected item by one square, or half a square in Half squares mode. With Alt held or snapping off, each arrow step is one picture pixel.

### Set up lights

Choose **Light in the room** to set the ambient light to Bright, Dim or Dark.

Before placing a light, enter its two distances under **Next light**. Both are measured in feet from the source. The defaults are 20 feet of bright light and 40 feet of dim light. Dim must reach at least as far as bright.

Use **Kind of light** for the next light or a selected light: Candle (5/10 feet), Lamp (15/45), Torch (20/40) and Lantern (30/60), bright then total dim reach. Choose Custom to enter your own distances; numbers matching a preset show its kind again. Changing a selected light to a preset takes one undo step, and only its two distances are saved.

The browser remembers **Snap to**, **Opening width**, Wall Kind, Area Kind and the next light’s distances (which determine its kind) between rooms and visits; each editor session starts in Select / Move.

Choose Light (L) and click the map. The solid circle shows the bright reach. The dashed circle shows the outer dim reach. Select an existing light to change its two distances or move it.

### Put a door in a wall

Use Select / Move (V). Click the wall where the opening should go. Choose **Put a door here**. The editor splits the wall and makes a door using **Opening width** (half a square, 1, 2 or 3 squares, default 1) where space permits; this choice also applies to the window button and is not saved with the room. If the line is too short, the whole line becomes a door. The new door starts closed. Choose **Put a window here** instead to cut a window of the same size into the wall, or turn the whole wall into a window if it is too short.

You can also select a line and choose **Make it a wall**, **Make it a door** or **Make it a window**. This changes its type without moving its ends. Use **Open this door** or **Close this door** to set a selected door's state in the editor.

A selected door also has two boxes: **Locked** and **Secret (players see a wall)**. Tick or clear them as you like; Undo and Redo cover them. A door must be closed before it can be made secret, and opening a secret door clears the box. In the editor a secret door is drawn as a dotted line.

### Make a wall one-way

A one-way wall can be seen through from one side and not from the other. Use it for a balcony rail, a cliff edge or a one-way mirror: the heroes on the balcony look down into the hall, and the heroes in the hall do not see up onto it.

Use Select / Move (V) and click the wall. Tick **One-way wall**. A short tick appears at the middle of the wall. Heroes on the side with the tick cannot see through; heroes on the other side can. Choose **Flip side** to move the tick to the other side. Clear the box to make it an ordinary wall again. Undo and Redo cover each of these.

Light follows the same rule from where the light stands. A lamp or a carried torch on the side with the tick is stopped by the wall; one on the other side shines through. A hero standing exactly on the line of the wall is not blocked by it.

A one-way wall counts as one wall in the room's limits, and a room can have at most 100 of them. Only walls can be one-way. Making the line a door or a window removes the setting. The room check treats a one-way wall as a wall.

### Undo, redo and check the status

Use **Undo** (Ctrl+Z) to reverse an edit. Use **Redo** (Ctrl+Y or Ctrl+Shift+Z) to restore it. On a Mac, use Command instead of Ctrl. Up to 100 editing steps are kept. Undo and Redo keep the selected item when it can still be identified safely, including when changing a light's distances, and clear it if it no longer exists or might be a different item.

The status line counts walls, doors, windows and lights. It also shows how many more walls, doors or windows still fit (pieces up to the engine's limit; each edge of an obscured area counts as one), how many more lights still fit, and whether changes are unsaved. Both numbers come from the editor's budget, which reads the vision engine's own limits. If a change exceeds a limit, the editor refuses it and shows a message. Simplify the room or remove lights before trying again.

### Check this room

While the editor is open, **Check this room** looks at your drawing after every change, before you save. It checks the walls, doors, windows and lights, and the squares where heroes arrive in this room.

The first line is the result, for example **2 things to fix before switching vision on, with 1 piece of advice.** or **Ready to switch vision on, with 0 pieces of advice.**

Below it is a list. Lines starting with **Fix:** come first. They are mistakes that let heroes see or stand where they should not: a door that joins no wall, two wall ends that almost meet, a light on a wall, a hero arriving on a wall. Lines starting with **Advice:** are worth a look but may be what you want, such as a dark room with no light. A closed interior room without a door may give **Advice: A closed room has no door. Nobody can see into it or walk in.** A room closed by walls and windows can still trap arriving heroes, and without a door it may instead give **Advice: A closed room has windows but no door. Heroes can see in, but nobody can walk in.** If the same thing was found several times, the line says how often.

Click a line to select the wall, door, window or light it is about. For two lines that belong together, the first one is selected. The places are also marked on the map with dashed lines and rings, red for things to fix and amber for advice. Lines about arriving heroes have nothing to select.

When all valid arrival squares off walls and closed doors lie in the same innermost doorless region that is largest (or tied for largest) in its connected group and whose joined outline encloses at least half the picture, the check treats it as the main arrival area and reports neither a trapped arrival nor doorless-room advice for that region.

The check only advises. You can save at any time.

Check this room advises when sealed exits exist but none is an open, non-secret door through which a hero can be returned.

### Save or cancel

Choose **Save walls and lights** to publish the setup. Saving does not switch vision on automatically. Until saved, drawing changes stay in the editor.

Choose **Save and keep editing** or press Ctrl+S (Command+S on a Mac) to publish without closing the editor; the tool, selection, view and undo history stay in place.

Choose **Save and edit next room** to save and then view the next map in list order without moving heroes, opening its editor after its picture loads; a refused save or the last room leaves your drawing in place with an explanation.

Choose **Cancel** to leave without saving. If there are unsaved changes, the editor asks before discarding them. It also asks before leaving the room with unsaved changes. Closing or reloading the page may show a browser warning.

### Open and close doors during play

Outside the editor, the DM sees saved door lines and round door markers. Click a round marker to open that door's card at the map's edge: it says whether the door is open, locked or secret and has **Open** or **Close**, **Lock** or **Unlock** and, for a secret door, **Reveal secret door**. Opening the card changes nothing. You can also focus the marker and press Enter or Space to open or close the door at once. The marker and line change to show the door's state. Numbered light markers and the small markers of terrain areas open their own cards the same way ([dm-ui-modes.md](dm-ui-modes.md)).

Hold Shift and click a marker, or focus it and press L, to lock or unlock that door. A locked door's marker has a red ring. A secret door's marker has a white centre and its line is dotted. Opening a secret door makes it an ordinary door from then on. To make a door secret again, use the editor; **Reveal secret door** on its card clears **Secret** without opening it.

Door changes are saved. With room vision on, the server updates what heroes can see. Players never see the DM's door markers or setup lines.

Select a wall, window, light or terrain area and choose **Duplicate (Ctrl+D)** (Command+D on Mac). The copy is placed one grid square down and right, or as far as it fits without leaving the picture, and becomes the selection. Its properties, one-way side, light distances or area label are preserved; a light receives a new ID. Each copy is one undo step. Doors cannot be duplicated because their saved identities and states are used during play. The usual room limits still apply.

Shift+click in Select / Move adds or removes items from the selection. Click an item normally to select only it, or click empty ground or press Escape to clear the selection. Drag any selected item to move the group together, use arrow keys to nudge it, or Delete to remove the group. The offset snaps as a group and is limited by the picture edges. Each move or deletion takes one undo step; Undo restores the group and its selection. Doors keep their IDs and states. The panel shows the item count instead of single-item controls, and corner handles appear only for a single selection.

When every selected item is of the same kind, shared property controls appear. Walls offer Stops sight, Stops movement and Wall kind; terrain areas offer Difficult terrain, Obscured and Hazard; lights offer a common Kind of light; doors offer Locked, Secret and Seal exit until monsters are defeated, but not Open or Close. An indeterminate checkbox means values differ; clicking it applies the chosen value to every selected item. Mixed kinds offer no shared property controls. Each bulk edit is one undo step and is refused in full if any item would violate a property rule.

**Duplicate (Ctrl+D)** also works on a group. Walls, windows, lights and terrain areas are copied together by one grid square down and right, reduced as a group at picture edges. Doors are skipped and the number skipped is reported. The copies become the selection. Undo restores the original drawing and selection; Redo restores the copies. If any room limit would be exceeded, the whole duplication is refused.

### Saving a room changed elsewhere

The room setup read and successful save include a revision of the saved setup. An editor may send that revision with its next save; if another screen has changed the setup in the meantime (including a player opening a door), the server refuses the stale save with HTTP 409: This room was changed elsewhere. Reopen the editor before saving. Reopen before retrying. Older clients that omit the revision still save as before. The revision is not stored in room files and does not change the import or restore procedure.

Use **Find item** in the editor to locate numbered geometry, including a wall hidden underneath another wall. Enter its type and one-based number (for example Wall 3, Door 2, Window 1, Light 1 or Area 1), then choose Find item or press Enter. The selection shows its current number beside the usual name and highlights the item using the existing selection strokes and handles. Finding an item does not change the room or add an undo step. Numbers follow the order of each kind in the current drawing, so find a saved setup's lint reference before editing; after adding or removing items, save and check the findings again before using another saved number.

Saving first reads the latest room setup and reconciles live door states as before. On servers supporting setup revisions, the save carries the revision from that read. If the room changes again before the save reaches the server, it is refused with the server's message and the editor keeps your drawing open. Reopen the editor before saving again. Older servers without revisions use the previous save behavior.

In Select / Move, drag from empty ground to draw a dashed selection box. On release, walls, windows and doors are included only if both ends are inside, terrain areas only if every corner is inside, and lights if their positions are inside (not their light circles). Hold Shift when starting the drag to add to the existing selection without duplicates. A click on empty ground still clears selection. Ctrl+A (Command+A on Mac) selects every item in the current room when not typing in a field; Escape clears it. These selection actions do not change the room or its undo history.

Select one or more walls or windows and choose **Split at crossings** to cut them where another wall, window or door meets their interior. Both ends of a collinear overlap are considered if inside the selected line. Cuts too close to an end or a previous accepted cut are skipped using the editor's eight-screen-pixel snap distance; no short pieces or gaps are created. The original direction, blocking properties and one-way side stay on each piece. Doors, lights and their IDs are unchanged. The resulting pieces are selected, and the entire operation is one undo step; if the resulting drawing exceeds a room limit, nothing changes.

Select walls only and choose **Join endpoints** to move exactly one pair of distinct wall ends within one square to their midpoint in one Undo step, preserving both walls' properties and refusing ambiguous pairs, door or window ends in the way, or walls shorter than the snap-distance minimum.

In Check room setups, expand a room's Findings and choose **Find wall 3 in editor** (or the corresponding item name and number) beside a finding. The editor checks that the finding is still reported, views the named room without moving heroes and selects the referenced item in a clean drawing. Finish or close an unsaved or conflicted editor first; if the finding changed, check room setups again. Finding an item does not repair or delete it, change any IDs, or create an undo step. Review the highlighted item before deciding what to change.

Completed unsaved drawing edits are kept as a local recovery draft in this browser, separately for each DM name and room. After a reload, open the editor and choose **Restore local draft** to recover the drawing as one undo step, **Copy local draft** to keep it as room-setup JSON, or **Discard local draft** to remove it. A draft cannot be restored over a changed saved room; untouched live door states are reconciled. Restoration validates the room limits and preserves door and light IDs. Saving successfully or explicitly discarding edits clears the local draft. No draft is sent to the server; browser storage may be unavailable or cleared, and drafts may contain secret-door information, so use a trusted DM browser. Only completed edits are recovered, not an unfinished stroke or the earlier undo history.

Use **Show drawing geometry** to temporarily hide walls, doors, windows, lights (including their reach circles) or terrain areas while tracing crowded rooms. Hidden items cannot be picked, deleted by clicking, or included in box selection or Ctrl+A. Find item and the room check reveal the kind of item they select, and choosing a drawing tool reveals its own kind. Show all restores every category; a new editor starts with all categories visible. Snapping, room checks, intersection calculations, saved geometry and room budgets still use the entire drawing. These controls affect only the DM's editor view, not vision in play, saved data or undo history.

While tracing a wall chain with Wall (W), choose **Close wall chain** after at least two segments to connect the last corner to the first, using the current wall kind. Existing covered portions are kept, and the closing edit is one undo step; a short closing line or a room-limit violation is refused. Turn on **Show unconnected wall ends** to mark loose wall endpoints with amber rings and count them. Exact joins to another wall, door or window, including T junctions, count as connected. These are geometric clues, not errors: an outdoor wall may intentionally end in open ground. The markers respect the wall visibility filter and do not change the drawing, door or light IDs, saved configuration or player vision. The existing Check this room gap warnings still apply.

Use **Previous room** or **Next room** beside Edit walls and lights to step through every map in the campaign's map-list order, with the current position shown as Room 3 of 21, for example. These buttons do not wrap, move heroes, save drawings or depend on the setup report's filters or sort order. A clean editor closes before moving; open the next room's editor to continue tracing once its picture is ready. Finish or close a dirty or conflicted drawing, resolve a recovery draft, or let a pending save or alignment finish before using these buttons. Navigation changes no geometry, IDs or undo history and is available only to the DM.

For repeated openings, choose **Cut openings (O)** in Trace, set **Opening kind** to Door or Window and **Opening width** as needed, then click existing walls to cut using the same snapping and short-remnant rules as the selected-wall opening buttons; each cut is one undo step, misses change nothing, and Escape or another tool ends the mode.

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

The line and light limits work together. A room with many walls cannot always use all 64 lights. The game counts doors as closed when checking the budget. Every edge of an obscured terrain polygon also counts as a sight-blocking segment, exactly as in play; the editor's lights that still fit and edit/save validation include those edges.

| Walls and doors | Lights allowed with no crossings | Lights allowed with 128 crossings |
| ---: | ---: | ---: |
| 100 | 45 | 35 |
| 200 | 10 | 9 |
| 300 | 3 | 3 |
| 500 | 0 | 0 |

Keep the setup simple. Do not draw every decorative detail as a wall.

## Switch vision on or off

Vision starts off unless the DM has saved an enabled preference for that room, or the campaign asks for it: with `"visionAtStart": true` in its `campaign.json`, a new game starts with vision on for every map that ships with a vision setup (see [campaign authoring](campaign-authoring.md#vision-at-start)), and the checkbox below still switches each map. Saving an alignment or a vision setup does not switch vision on.

Select the room in the **Map** tab. If a vision setup exists, the vision checkbox becomes available. Check it to switch vision on for that room. Uncheck it to switch vision off.

The checkbox reads **Switch vision on for this map**. It takes effect in play at once, as long as the setup is valid and the picture dimensions are known.

Under the checkbox, a line starting with **Room check:** gives the result of the check for the saved setup. If it has things to fix, ticking the checkbox asks once: **This room has 2 things to fix. Switch vision on anyway?** Choose OK to switch vision on all the same, or Cancel to leave it off and open **Edit walls and lights**. Advice alone does not ask.

With vision on:

- Each player screen sees the tokens its selected hero can see, plus its own hero and companions if not hidden.
- A screen with no selected hero sees what the heroes in the room can see together.
- A selected hero with no visible token in the room does not gain a view of the whole room.
- Unseen enemies are omitted from the player's token list and initiative order. A hidden enemy's turn is shown without its identity.
- The DM still sees every token.
- On a player's screen the map picture is dark wherever that screen's hero (or, with no hero selected, the heroes in the room) cannot see right now. Squares a hero has seen before stay visible under a lighter shade, without the tokens that may be there now. The DM's screen shows the whole picture.
- What each hero has explored is saved with the game. **Forget what heroes explored here** in the Map tab clears it for the room being shown; heroes standing there keep what they see at that moment. It is also cleared when the grid of the room changes, when its vision setup is cleared, when the hero or an uploaded map is deleted, and by a campaign reset.

With vision off, the usual public token and initiative lists return. Tokens hidden by the DM remain hidden. The setting affects only that room. Other rooms keep their own settings.

To check the result without a player screen, use **See the map as** (next section).

## Moving tokens past walls

Players cannot move their tokens through saved walls, windows or closed doors, even with vision switched off. A one-way wall stops movement from either side. Open doors let tokens through; a closed door stops them whether locked, secret or ordinary.

The server checks the straight line to the dropped position, taking the token's size into account. It does not find a route around corners. If the move is blocked, the token returns to its starting position and only the player who moved it receives a message. Other screens see player drags when they are released. Tokens smaller than one square are checked as one square.

A token already on a wall can leave it. The DM can move any token freely, as before. Rooms without a readable saved setup or usable grid do not restrict movement.

When a door opens or closes elsewhere while the editor is open, its saved state updates without adding an undo step or losing your drawing. If any other room-setup change arrives, the editor keeps your drawing and displays: **This room was changed elsewhere; use Copy my drawing before you close and reopen the editor to save again.** Both Save and Save and keep editing are refused, including changes first detected by the pre-save read. Use **Copy my drawing** before closing to copy a one-room setup bundle as JSON text without contacting the server. Keep it in a JSON file for recovery using Load room setups from a file; loading replaces the saved setup, so review it first and do not share secret-door details with players. Close without saving and reopen to load the latest setup. A successfully saved or reset grid alignment from this same screen is not an external change: the editor keeps the newest calibration and your drawing. A grid change from another screen still requires reopening. Door-state-only changes continue to reconcile for doors whose state you have not edited.

## Walls that stop sight or movement

Ordinary walls stop both sight (including light) and player movement. A wall can instead stop just one: an iron fence or railing stops movement but lets heroes see through; a curtain or thick fog bank stops sight and light but lets heroes walk through. A wall must stop at least one of the two. One-way walls affect sight and light from one side only; if they stop movement, they stop it from both sides. Doors and windows work as before.

The room check and the room setup table use movement-blocking walls as physical room boundaries. Existing saved walls keep their usual behavior.

Select a wall and use **Stops sight** and **Stops movement** to choose what it stops; both are ticked for an ordinary wall and at least one must remain ticked. A wall can also be given a height (see [Sight, light and cover with height](#sight-light-and-cover-with-height)). A red long-dashed wall stops movement only, and a red dotted wall stops sight only. One-way controls apply only while sight is stopped. Undo and Redo cover these changes.

## Players opening and closing doors

Players see a small amber marker on a non-secret door they can currently see in their hero's room. A filled marker is closed and a dark centre is open. With vision off, ordinary doors in that room are shown. A marker can be used when the player's own hero or companion is within five feet of the door, measured from the token's edge. Click it to open or close the door.

Locked doors stay under the DM's control: trying one tells only the player that it is locked. Secret doors have no player marker and cannot be used by players. A player cannot close a door through the inside of a visible token's space. Touching the edge or corner of a token does not stop the door. Hidden or unseen tokens are left to the DM to manage. The DM's existing controls work as before. Door changes update sight, light and movement for the table.

When drawing with Wall or Room, choose **Kind**: Wall stops both sight and movement, Fence or railing stops movement only, and Curtain or fog bank stops sight only. This also applies to new perimeter walls, not to existing walls or remnants when cutting openings. Choose Area Kind (Difficult ground, Hazard or Obscured) before drawing an area to set its initial properties and editable label. A selection uses the matching preset name when the properties match exactly, or lists the combined terrain properties. The checkboxes remain editable; presets add no saved fields.

## Terrain areas

A saved room setup can contain up to 64 terrain areas. Each area is a shape drawn with 3 to 32 points inside the picture and can have a short label. It must be marked as difficult terrain, obscured, a hazard, or a combination of these.

When a player finishes a move in or passes through difficult terrain or a hazard, only that player receives a sentence in their log. The size of the token counts, even if only its corner touches the area. Leaving an area without entering another does not give the terrain contact notice, but difficult ground travelled through still counts toward the movement cost. The DM receives no notice. Movement is not slowed or stopped by terrain, and hazards do not deal damage automatically. A separate engine estimate can price a path in feet: ordinary ground costs its distance, difficult ground costs twice its distance, and overlapping difficult areas do not stack. It uses the continuous token-centre path and five feet per grid square, not the token footprint or a diagonal-square rule. After an accepted player move through difficult ground, or one that gives terrain advice, the mover alone receives one line giving the distance and, when difficult ground adds cost, the total movement cost, together with any existing terrain advice. Ordinary moves without terrain advice are silent, including all moves in rooms without terrain. For example: You moved 30 feet (40 feet of movement through difficult terrain). Numbers are rounded to two decimal places for display. A token can touch terrain with its footprint without its centre travelling through it, so a contact warning need not add movement cost. The estimate is not a turn budget: no speed limit is applied. The DM receives no movement report, a blocked move gives only the existing wall notice, and a move with no change in position gives no report. When the grid or saved setup cannot be read reliably, the move is still allowed under the existing rules but no estimate is given.

While room vision is on, obscured areas block heroes' sight into and through them. With room vision off, this sight restriction does not apply. The areas are not drawn or sent to players. They travel with exported and imported room setups.

Choose **Area (A)** in the map editor and click each corner of the ground you want to mark. Corners snap like wall corners. Double-click the last corner, press Enter, or click the first corner to close; Escape cancels the draft. Areas need 3 to 32 distinct corners and cannot cross or overlap their own edges. A room holds at most 64 areas.

The default Area Kind is Difficult ground. Select it to edit its optional Label (up to 60 characters) and the **Difficult terrain**, **Obscured (heroes cannot see in or through)** and **Hazard** boxes; at least one must remain ticked. Amber marks difficult terrain, dashed slate grey marks obscured ground and red marks hazards. Hazard takes priority over obscured, then difficult terrain, for the drawing colour; obscured areas have a dashed outline even when red. The selection names every active property. Drag the area or a corner, use arrow keys to move it, or Delete to remove it. Undo and Redo cover completed edits.

Save normally or use **Save and keep editing**. Areas are part of the room setup, not sketches, and deleting the last area removes the saved list. Players do not receive the editor drawing. Difficult terrain and hazards are reported by the movement engine; obscured is stored for a later rule.

### Hazard prompts for the DM

When an accepted player move ends in or crosses a hazard, every DM screen receives one private log line naming the moving hero or companion and the encountered hazard labels (or Unnamed hazard). Several hazards in one move are combined into one line, and repeated labels are not repeated. The line ends with: Call for a save if you wish. The mover still receives only the existing private movement advice; no save, damage or roll is automatic. DM moves, hidden tokens, blocked moves, stationary tokens and departures alone do not prompt. Starting a turn inside a hazard does not prompt by itself; an actual move ending inside it does, following the existing terrain contact rule.

### Movement during combat

While initiative is running, the server counts the active hero's accepted movement against the speed already on their sheet (30 feet if missing). Difficult ground counts twice, using the same centre-path estimate above. An owned companion on its own turn uses its own sheet speed; a companion without a usable speed is not tracked. Ordinary moves remain quiet until the allowance is exceeded. The mover alone then sees a warning such as: You have moved 35 of your 30 feet this turn. If there is also terrain advice, both appear in one line. Moves are not refused by this allowance. DM moves, blocked moves, moves outside combat or out of turn, and moves without a reliable cost estimate do not count. The total resets when the active turn or round changes, initiative ends, or the token leaves the room; it is held only in server memory and is lost on restart. No sheet field is added.

During the turn of the owned hero you are playing, or of that hero's owned companion with a usable speed, choose **Movement left?** beside the initiative controls to ask how much movement remains. Only your screen receives the answer in its log. It uses the same difficult-ground cost as the warning, rounds to two decimal places and reports zero when the allowance is exhausted. Asking does not spend movement, advance initiative or enforce a limit. The button is separate from **End my turn**. Choose **Dash** once on your turn (or have the DM declare it for the active token) to double that turn's movement allowance, including **Movement left?** and movement reminders; Dash is saved across a restart and resets on the next turn. A request for a different hero's turn, another room, a hidden token or a turn that has ended receives no answer.

### Elevation in five minutes

New to heights? This is the whole idea; the sections below give every detail, and [your first room](map-builder-first-room.md#18-try-heights-optional) has a worked example. A flat map needs none of it: without heights everything plays as before.

- **Heights.** The picture is flat, so you tell the tabletop where the ground is higher or lower. Draw a terrain area of the kind **Raised or sunken ground** and give it a **Height (feet)** above the map's ground: 10 for a ledge or platform, -10 for a pit. Everywhere else is 0 ft. It is solid ground: walking onto it from lower ground is a climb (each foot climbed costs one extra foot of movement), walking off it is a drop (10 ft or more asks you about fall damage). Nothing is refused; the tabletop tells the mover and you.
- **Stairs and ramps.** An area of the kind **Stairs or ramp** is ground that slopes from its **Low end** to its **Height**, rising toward the side you choose. Walking it is ordinary movement, so draw one wherever creatures are meant to walk up.
- **Wall heights.** A wall with a **Wall height (feet)** is low: crates, a parapet, a hedge. It stops sight only for eyes at or below its top. Eyes are 5 ft above the ground for a Medium or Small creature (1 ft Tiny, 10 ft Large, 15 ft Huge, 20 ft Gargantuan), so a 6 ft wall hides a hero on the floor and not one on a 10 ft ledge. The edge of a raised area works the same way. Leave the field empty for a wall that reaches the ceiling.
- **Light heights.** A light shines from the ground where it stands: a torch on a 10 ft platform shines from 10 ft, and a low wall throws a shadow behind it. A room setup file can also lift a light above its ground (`heightFt`, see [map configuration](map-configuration.md)); the editor has no field for it yet, so a light you place stands on the ground under it.
- **Level surfaces (bridges and balconies).** A raised area with an **Underside (feet)** has open space under it: a creature can stand on the bridge or under it, and the tabletop remembers which. Its floor stops sight and light between the levels. See [Several levels on one map](#several-levels-on-one-map-bridges-and-balconies-phase-16f).
- **Flying.** On a token card, type a height beside **Fly** to lift the token above the map's ground; **Land** puts it down. A flying creature neither climbs nor falls. A player can lift their own hero only when it has a flying speed; a creature's speed line such as `30 ft., fly 40 ft. (hover)` gives one, and `climb 20 ft.` lets it climb without the extra cost.
- **What players see.** Only the ground under their own tokens and the flying height of tokens they can see. Never the heights, stairs, undersides or wall heights you drew.

### Elevation: ledges, pits, stairs and ramps

A terrain area can also carry a height, so the flat picture gets raised and sunken ground (Phase 16A). Choose the Area Kind **Raised or sunken ground** (it starts at 10 ft) or **Stairs or ramp** (it starts rising 0 to 10 ft toward the right), draw the area, and set the selected area's fields:

- **Height (feet)**: a whole number from -500 to 500, above the map's ground level (negative for a pit or a cellar). Leave it empty for no height.
- **Stairs or ramp**: No keeps the area flat at its height. Rises toward the top, bottom, left or right makes it a ramp: its height runs in a straight line from the **Low end** on the opposite side of the area up to **Height** on the side it rises toward.

An area may have a height with no other property; difficult terrain, obscured and hazard still work as before on the same area. Each area's height is written in its middle in the editor. Where areas with a height overlap, the one drawn last (the highest number) decides the ground; areas without a height do not change it, and outside every area the ground is 0 ft. Rooms, saves and campaign packs without heights load unchanged: the ground is 0 ft everywhere.

In play (Phase 16B):

- Walking up or down stairs and ramps is ordinary movement. Crossing an area's edge where the ground jumps up is a climb: each foot climbed costs 1 extra foot, so climbing a 30 ft ledge costs 60 feet of movement on top of the distance walked. A player's line says it, for example: You moved 20 feet (80 feet of movement, climbing 30 ft); climbed 30 ft, the ground here is 30 ft. In combat the climb counts against the hero's speed. Like the speed check, a climb only warns; it never refuses the move. A creature with a climbing speed pays no extra (Phase 16E, below).
- Crossing an edge where the ground falls away is a drop. A drop of 10 ft or more posts a private line in the DM's log with **Apply** and **Dismiss**: Apply rolls 1d6 bludgeoning per full 10 ft (at most 20d6) on the server, takes it off the creature (a hero's player is told) and lays it prone; Dismiss (it climbed down, or you rule otherwise) changes nothing. A drop under 10 ft is only a note in the mover's line.
- The DM or a token's own player can set a flying height on the token card (**Fly**, **Land**). It is a height above the map's ground level. A flying token neither climbs nor falls; it lands where it moves onto ground at or above its height, and the mover is told when its line runs into higher ground.
- The DM sees every token's height on the map (a small blue badge with the ground under it, a yellow **Fly** badge when flying) and on its card. A player sees the ground under their own tokens only, never the heights of areas; anyone who sees a flying token sees its flying height.
- When the DM drags a token, its height is worked out once, from where the drag began to where it is let go, and the DM is told a climb's cost or a drop.

### Flying, climbing, falling and areas of effect (Phase 16E)

- **Flying speed.** A player can lift their hero or companion off the ground (**Fly** on the token card) only when it has a flying speed: a built hero's derived speeds (its race, items or features, such as an item with a fly speed), or for a campaign creature the speed line of its profile ("30 ft., fly 40 ft. (hover)"). A hand-filled sheet has no flying speed as far as the table knows; the DM sets its height. **Land** is always allowed. The DM can set any token's height.
- **Climbing speed.** A creature with a climbing speed climbs a sheer edge without the extra cost: climbing 30 ft costs 30 feet of movement, not 60. The line says "climbed 30 ft with its climbing speed".
- **Moving up and down is movement.** In a fight, on a hero's own turn, flying up or down uses the feet of the change from the turn's movement ("Hero flies at 25 ft (25 feet of movement)"), with the same warning as any move past the speed. The DM's changes are not counted.
- **Losing flight.** A flying creature that is prone, at speed 0 (grappled, restrained, paralyzed, stunned, unconscious, petrified, exhaustion 5, or an effect) or at 0 hit points falls, unless it hovers. Incapacitated alone does not make it fall. It lands on the ground under it at once; a fall of 10 ft or more posts the usual fall request in your log (**Apply** or **Dismiss**), a shorter one a note. Its player is told it falls. A creature with hover in its speed line stays up. To put up a creature that cannot fly at that moment (held up by magic, a rope or a grab), tick **Held aloft** beside **Fly** on its card; without the tick the height is refused. It is held aloft and does not fall until it lands or can fly on its own again (after that, losing its flight makes it fall as usual). A creature you set flying by hand is never held unless you tick it.
- **Areas of effect.** On the DM's token card, the fold **Area of effect from here** answers who a sphere, cylinder, cone or line touches: a sphere or cylinder centred on this token (at its height), a cone or line from it toward another token. Heights count: a fireball on the floor does not reach a hero on a 30 ft ledge, a cylinder reaches up its height, a cone aimed at a flyer passes over the creatures below. The shapes are true 3D shapes, not squares: a sphere reaches its radius in a straight line in any direction (so not the far corners of a square around it), a cone widens by half its distance on each side, a line is as thick as it is wide. A creature counts when part of its body is inside, not when it only touches the edge. Walls and cover are not considered; you decide. It is advice for you; nothing is rolled or applied, and players never see it.

### Several levels on one map: bridges and balconies (Phase 16F)

A bridge over a path or a balcony above a hall is one more kind of raised area: a **level surface**, with open space under it. Draw it as **Raised or sunken ground**, set its **Height (feet)** (the floor creatures stand on), then type its **Underside (feet)**: how high the open space under it reaches, a whole number below its height (a 10 ft bridge with a 2 ft thick deck has an underside of 8 ft). Leave Underside empty for solid ground. Only flat ground can be a level surface; a ramp or a staircase is always solid. The editor writes "10 ft level, open under it to 8 ft" on the area.

- **Where a creature stands.** Under a bridge and on it are both on the map at the same place. A token there stands either on the ground below or on the bridge, and the server remembers which. A token you put down there starts on the top level. The token card shows "On level 1 of 2 here, 0 ft" and a button for each level, so you can put it on another one (a hero who climbed a rope, say).
- **Walking.** A creature keeps to the level it is on. Walking along the path it passes under the bridge. It gets onto the bridge only from ground that meets the bridge at its height: draw a ramp or a stair up to the bridge's end, or a landing at the same height. Walking off the side of a bridge is a drop: 10 ft or more posts the usual fall request in your log. Reaching the bridge from below takes a climb, or you move the token and pick its level. A flying creature passes under a bridge when its body fits under the underside, and is told when its flight runs into the deck.
- **Sight and light.** The floor of a level surface stops sight and light between its underside and its height. A hero under a balcony does not see a creature standing on it, and the other way round, except along lines that pass over the balcony's open edge: from across the hall a creature at the railing is seen. A lamp in the hall below does not light the balcony through its floor. The shape a player is shown stays the flat picture; which creatures they are sent is worked out along the exact line, so the floor never gives one away.
- **Walls on a level.** A wall normally stands on the ground below every level, and a full-height wall stops every level. Select a wall that belongs to the balcony or bridge, a railing or the balcony's own wall, and choose its level in **Stands on** (the field appears once the room has a level surface). It then starts on that level's floor: a 3 ft railing on a 10 ft balcony reaches from 10 ft to 13 ft, does not stop anyone in the hall below it, and stops the creatures on the balcony. If you change the balcony's height, its walls move with it. Taking the underside off an area puts its walls back on the ground below.
- **Moving past walls.** On a map with level surfaces a hero is stopped only by walls that reach the height of its body: a hero on the balcony walks over a 4 ft partition in the hall below, and a hero in the hall walks under the railing above. On a map without level surfaces nothing changes.
- **Ruler, reach, cover and areas** use the level each creature stands on: a hero under a bridge is 10 ft below one standing on it, a fireball on the path does not reach the bridge, and the bridge's floor gives total cover against an attack through it ("from a floor between levels").
- Players see the ground under their own tokens and their own level only; never the heights, undersides or names of areas, nor another creature's level.

### Sight, light and cover with height

Walls can have a height too (Phase 16D). Select a wall and type its **Wall height (feet)**, a whole number from 1 to 500 above the ground under the wall's middle; leave it empty for a full-height wall, as every wall was before. A low wall's height is written at its middle in the editor and in the selection line ("Wall selected (5 ft high)"). A one-way wall is always full height: the height field is off while it is one-way, and One-way is off while it has a height. Fences and curtains may have a height as well; a height changes sight and light only, never movement.

How heights change sight:

- Every creature sees from its eyes: its own height (its flying height, else the ground under it) plus 1 ft for a Tiny token, 5 ft for a 1-square token (Medium or Small), 10 ft for a Large, 15 ft for a Huge and 20 ft for a Gargantuan one. It is seen at the same height, so if one creature sees another, the other sees it too.
- A wall with a height stops a line of sight only where the line passes at or below its top. A Medium hero on the floor cannot see past a 5 ft wall, but sees past a 4 ft one, and sees a creature flying above the wall.
- The edge of a raised or sunken area is a low wall whose top is the higher ground on either side. From the floor nobody sees onto a 30 ft ledge or past it; a creature standing near the edge, whose eyes rise above the edge, can be seen. A hero on the ledge looks down over the edge and over low walls on the floor below.
- The shape a player is shown on the map leaves out the walls and edges whose top is below that hero's eyes. Which tokens a player is sent is always worked out along the exact line between the two creatures' eyes, so a low wall left out of the shape never shows a creature it hides.
- A light a hero carries shines from that hero's eyes. A room's own lights shine from the ground where they stand, so a low wall throws a shadow behind it; a light on a ledge shines from the ledge.
- A room with no wall heights and no raised or sunken areas looks exactly as before. The edges of raised and sunken areas count toward the room's sight budget like walls; **Check this room** includes them.

Cover is the DM's advice and is never added to a roll. When a monster attacks a hero, the DM's private line for the attack says the cover the hero has from it, for example "Cover (advice): half cover, +2 AC and Dexterity saves, from walls". On the DM's token card, the selected token shows the cover it has from the token selected just before it ("Cover from Ghoul (advice): no cover"). Cover is worked out from the attacker's best corner at its eyes to the target's four corners at three heights of its body (low, middle and eyes), 12 lines: 6 to 8 blocked is half cover (+2), 9 to 11 three-quarters cover (+5), all 12 total cover. Walls that stop sight, closed doors and the edges of higher ground count; creatures do not. Players are never shown cover, wall heights or area heights.

## Regions for creature forms

A campaign can have creatures with several forms (`campaign.json` `creatureForms`, see [campaign authoring](campaign-authoring.md#creatures-with-forms)), such as the Corrupted Elf of Winter Wonderland. Regions tell the tabletop which form belongs where. They are part of the room setup, like walls and terrain areas, and players never see them.

Open the Map tab in **Build** and the **Regions** fold under the sketch tools. Type a **Name** (such as Hearth approach) and a **Tag** (the form's tag, such as `fire`; the list offers the campaign's tags), choose **Draw a region** and drag a rectangle on the map: it covers the whole squares from where you press to where you let go, and is saved at once. Escape cancels. The list names every region of the map with its tag; **Delete** takes one away. **Show on the map** draws them as dotted outlines on your screen only. A region that overlaps a region with another tag is flagged in the list: a creature standing in the overlap keeps its form. The map needs its grid lined up first.

In play, a token of a creature with forms that ends a move in a region, coming from outside it, takes the form of the region's tag when that is another of its forms; a new token put down in a region takes its form at once. A token placed from the monster list with the creature's own picture (no form) is the same creature, known by its name: on unmarked ground it stays in no form, and its **Form** choice reads **No form yet** until it enters a region or you pick a form. Moving inside one region, onto unmarked ground or onto a boundary line changes nothing. The token keeps its hit points, conditions, effects and initiative place. Its token card shows **Form** (choose one by hand; it holds until the creature next enters a region), **Change form by region** (untick to keep the form) and the form's powers. A road with a boundary across it is two regions side by side, each as tall as the map, so that a push off the road follows the same boundary.

## See the map as a hero

In the **Map** tab, under the vision checkbox, the list **See the map as** holds **Everyone (DM view)** and every hero with a token in the room you are viewing. A hero whose token is hidden or in another room is not listed.

Choose a hero. Your map now shows what that hero's player has on their screen:

- The picture is dark where the hero cannot see, with the lighter shade over squares the hero explored before.
- Tokens the hero cannot see are dimmed. They are still there: you can select and move every token as usual.
- A bar on the map reads **Preview: what Hero 1 sees. Players are not affected.** (with the hero's name).

The preview follows the game. It updates a moment after a token moves, a door opens or closes, the setup is saved or vision is switched on or off.

To leave, choose **Back to DM view** on the bar, press Escape, or pick **Everyone (DM view)** in the list. The preview also ends when you view another room, open **Edit walls and lights**, or the hero's token leaves the room.

If there is nothing to preview, the reason appears under the list and the map stays as it was. For example: **Vision is off for this room.** or **This room has no vision setup.**

The preview is only on your screen. Players are sent nothing, no hero is selected for anyone, and nothing in the game changes. Looking does not add to what a hero has explored.

## Heroes carrying a light

A hero can carry a light into a dark room. Select the hero's token on the map. On the card that opens, the list **Carrying a light:** offers **None**, **Candle**, **Torch**, **Lamp**, **Hooded lantern** and **Light spell**.

- The DM can choose for any hero. A player can choose for their own hero only. The list is not shown for monsters, NPCs or companions.
- The light is centred on the hero's token and moves with it, also into another room.
- In a room with vision on, everyone with a line of sight to the lit area sees it, not just the hero carrying the light. Walls and closed doors stop the light as they stop any other light.
- It makes a difference in dark and dim rooms. In a bright room, and in a room with vision off, nothing changes.
- A hero whose token is hidden by the DM gives no light.
- The choice is saved with the game. It stays until somebody sets it back to **None**, so put the torch out when it burns down.

| Light | Bright light | Dim light beyond that, out to |
| --- | --- | --- |
| Candle | 5 feet | 10 feet |
| Torch | 20 feet | 40 feet |
| Lamp | 15 feet | 45 feet |
| Hooded lantern | 30 feet | 60 feet |
| Light spell | 20 feet | 40 feet |

Nothing new is drawn on the DM's map, which shows the whole picture anyway. To check what a torch does, use **See the map as**.

A room can hold only so many lights (see Limits). If the heroes carry more than still fit beside the room's own lights, the extra ones are left out and the DM gets a private line in the log saying so.

## Reveal or hide an area by hand

Sometimes you want players to see less, or more, than the walls and lights give them: a room behind a curtain that should stay dark although a hero stands in front of it, or a corridor the heroes were told about and should have on their map. In the **Map** tab, under **Forget what heroes explored here**, there are two buttons for that.

1. Choose **Hide an area** or **Reveal an area**.
2. Press on the map and drag a rectangle. It snaps to whole grid squares. Let go to finish. Press Escape, or choose the button again, to cancel.

Each press of a button makes one rectangle. While you drag, the map does not move and no token is picked up; the mouse wheel still zooms.

- A **hidden** area is dark for every player in the room, even for a hero standing in it or looking straight at it. Tokens in it are not shown to players, and neither are their places in the initiative list. A player always keeps their own hero and its companions. While an area is hidden, heroes do not explore it.
- A **revealed** area is shown to every player in the room under the lighter shade, as if their hero had been there before. It shows the picture only: a token in it appears when a hero really sees it.
- Where areas overlap, the one you made later counts. A square that is under any hidden area is never shown as seen right now; a later revealed area over it shows it under the lighter shade.

The line **Hand-made areas: 3** counts the areas of the room you are viewing. **Remove last** takes away the newest one. **Clear all** takes them all away, after asking. Taking a hidden area away brings back what the heroes had explored there before. A room holds at most 200 areas.

On your screen each area has a dashed outline with the word **Hidden** or **Revealed**. You still see the whole map and every token. Players never see the outlines. To check what a player has, use **See the map as**.

The areas are saved with the game, for each room. They only work while vision is switched on for the room; with vision off they are kept and do nothing. They stay through a campaign reset and go when an uploaded map is deleted.

**Reveal an area** and **Hide an area** are not available while **Edit walls and lights** or **Click two crossings** is open. Choosing one switches **Measure** off, and choosing **Measure** cancels a rectangle you have not drawn yet.

## Map pins

A pin is a note you stick on a spot of the map: a trap, a clue, a name for a room. Each pin has a title, a note and a **Show to players** checkbox.

To add one, open the **Map** tab and select **Add a pin**. The next click on the map picture places it and opens its card. Type a title (up to 60 characters), a note if you want one (up to 2000 characters), tick **Show to players** if the players may read it, and select **Save**. **Discard** throws an unsaved pin away. Press Escape or select **Add a pin** again to stop without placing one.

Pins are small round markers on the map. A pin the players are not shown has a dashed ring on your screen.

- Click a marker to open its card. Change the title, the note or the checkbox and select **Save**, or select **Delete** to remove the pin. **Close** leaves it as it was.
- Drag a marker to move the pin.
- A map holds up to 100 pins. Pins are saved with the game and stay with their map. Starting the campaign over keeps them. Deleting an uploaded map deletes its pins.

What players get:

- A pin without **Show to players** is yours alone. Players are sent nothing about it.
- A pin with **Show to players** appears for a player once their hero has seen the square it is on, and stays after the hero walks away. In a room with vision off, players see every shown pin of the room at once.
- A screen with no hero selected shows the pins any hero has seen.
- An area you hide by hand hides the pins in it from players. An area you reveal by hand shows the shown pins in it.
- Players click a marker to read the title and the note. They cannot change or move a pin.
- Unticking **Show to players** takes the pin off the players' screens again.

A note is shown exactly as typed. It is plain text: no formatting, links or pictures.

**Add a pin** is not available while **Edit walls and lights** or **Click two crossings** is open. It switches **Measure** off and cancels **Reveal an area** or **Hide an area**, and choosing one of those cancels **Add a pin**. While the wall editor is open, the markers are dimmed and cannot be clicked. **See the map as** does not change which pins you see: you always see all of them.

## Sketch on the map

During play you can draw on the map: a line for a tripwire, an arrow for the way the patrol walks, a box round the part of the room that is on fire, a short label. Players see what you draw as you draw it.

Open the **Map** tab and find **Sketch on the map**. Choose a tool, then draw on the map picture:

- **Line**, **Arrow**, **Box** and **Circle**: press, drag and let go. An arrow points to where you let go. A box runs from corner to corner. A circle has its middle where you pressed.
- **Freehand**: press and draw with the pointer. The stroke is smoothed a little when you let go.
- **Label**: click the map where the label goes, type up to 40 characters in the field that appears in the panel and select **Add label**. **Cancel** throws it away.

The tool stays chosen, so you can draw several sketches one after another. While a tool is chosen, pressing on the map draws: it does not move the map or a token. Select the tool's button again or press Escape to stop. Escape in the middle of a stroke throws that stroke away.

**Colour** sets the colour of the next sketch: white, black, cyan, orange, blue or green. **Show to players** decides whether the next sketch is for the players too. A sketch the players are not shown is drawn dashed on your screen.

To change or remove a sketch, make sure no tool is chosen and no token is selected, then click the sketch: on its line, on the edge of a box or circle, or on a label. The selected sketch is drawn thicker (a label is underlined).

- **Remove selected** or the Delete key removes it.
- **Show to players** now belongs to the selected sketch: tick or untick it to show the sketch or stop showing it.
- Click an empty part of the map or press Escape to let go of it.

**Remove last** removes the newest sketch on this map. **Clear all** removes every sketch on this map after asking. A sketch cannot be moved or redrawn: remove it and draw it again.

A map holds up to 200 sketches. Sketches are saved with the game and stay with their map. Starting the campaign over keeps them. Deleting an uploaded map deletes its sketches.

What players get:

- A sketch without **Show to players** is yours alone. Players are sent nothing about it.
- In a room with vision off, players see every shown sketch of the room at once.
- In a room with vision on, a shown sketch appears for a player once their hero has seen a square it touches with one of its points: an end of a line or arrow, a corner of a box, a point along a freehand stroke, the middle of a circle, the place of a label. It then stays after the hero walks away. The player is shown the whole sketch, but the parts over squares their hero has never seen stay under the darkness.
- A screen with no hero selected shows the sketches any hero has seen.
- An area you hide by hand counts as never seen: a sketch in it is hidden from players unless one of its points is on a square they know outside the area. An area you reveal by hand shows the shown sketches with a point in it.
- Players cannot draw, select or remove sketches.

Sketches lie on the map picture, under the grid lines and the tokens. A label is shown exactly as typed. It is plain text on one line.

A sketch tool is not available while **Edit walls and lights** or **Click two crossings** is open. Choosing one switches **Measure** off and cancels **Reveal an area**, **Hide an area** and **Add a pin**, and choosing one of those stops sketching. **See the map as** does not change which sketches you see: you always see all of them.

## Carry room setups to another game

In the **Map** tab, under **Edit walls and lights**, the block **Room setups** takes the setups you saved for your rooms to another game: the walls, doors, windows, lights, light in the room and grid alignment of each room.

**Save all room setups to a file** downloads one file, **map-setups.json**, holding the saved setup of every room of this game that has one. Changes in an open wall editor that you have not saved are not in it. The file holds the setups and the address of each map picture, and nothing else: no heroes, players, tokens, pins or chat.

To load such a file, open the other game as DM and choose the file under **Load room setups from a file**. Nothing is changed yet. A line tells you what the file would do, for example: **3 rooms will be set up: Hall, Crypt, Attic · 1 of them already has a setup and will be replaced: Crypt · 2 are for maps this game does not have · 1 entry could not be read**. Then choose **Load these setups**. If a room already has a saved setup, you are asked first; Cancel leaves everything as it is. The line below then reads **Loaded: 3 rooms set up (Hall, Crypt, Attic). Vision was not switched on or off for any map.**

- Loading does not switch vision on or off. Each map keeps its own **Switch vision on for this map** setting; tick it yourself where you want it.
- A setup belongs to a map picture by its address. Rooms of the same campaign have the same address in every game. A map you uploaded yourself gets a new address each time it is uploaded, so its setup is counted under **maps this game does not have** in a game where the picture was uploaded again.
- A setup replaces the whole saved setup of its room. Rooms the file does not mention are left alone.
- Either every setup the line named is loaded or none is. If the server cannot write one of them, it puts the others back as they were and says so.
- A file may be 5 MB at most. A file that is not a room setup file is refused with one sentence.
- You cannot load a file while the wall editor is open. Save or cancel your changes first.

## Check room setups

In the same **Room setups** block, **Check room setups** shows how far the setup of every room is. Nothing is changed by it, and the table is made again only when you choose the button again.

The table has one row for each map, in the order of the map list, and one column for each step:

- **Grid**: the size of a square is known for this map, from the grid alignment you saved, the squares across you chose, or the size written in the room's note.
- **Outer walls**: how many of the four edges of the picture have a wall along them, for example **2 of 4**. A wall counts as an edge wall when both ends are within half a square of the edge and the line runs along it, within 45 degrees. A diagonal at exactly 45 degrees that fits two edges at a corner counts toward the horizontal edge only. Gaps for doors are fine. A building drawn inside a margin of the picture counts as well: when its outer wall, doors and windows included, closes all the way round at least half of the picture and all walls and windows are on or inside that outline (apart from the short inner-wall overshoots described below), the step is ticked and reads **4 of 4**. If none of the picture edges has a wall, a smaller enclosed outline, such as an island in lava, also counts if it covers at least a tenth of the picture and all walls and windows are on or inside it (with the same exception). If it contains other enclosed groups of rooms, its outline must cover at least twice as much of the picture as the next largest enclosed group. For either closed outline, an inner wall may run past the outline at either end by up to one grid square along the wall. A wall entirely outside, an extension of the outline itself, or a longer overshoot does not count. Windows must still be on or inside the outline. Separate rooms beside each other or a gap in a larger building do not count as a single closed outline.
- **Inner walls**, **Doors**, **Lights**, **One-way**: how many of each the saved setup holds; the Outer and Inner wall notes also count windows by the same boundary rule, and when a closed outline completes Outer, only walls and windows on that outline are outer. Walls and windows inside it are inner even if they are close to a picture edge. Only walls that stop movement count as physical walls. The notes identify movement-only walls and separately list sight-only walls (such as curtains), which do not complete an outline or count towards Inner. Sight-only walls on the selected outline, or near a picture edge when no outline is selected, are noted under Outer; the others are noted under Inner, even if they are outside the room.
- **Room light**: the saved setup says how light the room is.
- **Vision**: **Switch vision on for this map** is ticked.
- **Pins** and **Areas**: how many pins and hand-made areas the map has.
- **Terrain**: how many saved terrain areas there are, with a note counting difficult terrain, hazards and obscured areas. One area can have several properties. No terrain is marked **Not needed for this room**; an unreadable room setup leaves Terrain unchecked (**?**).

A tick means the step is done and a dash means it is not done or not needed; a number beside it is the count. Hold the pointer over a cell or select a step’s button with a keyboard, mouse or touch to read its state and note above the table. A **?** means the step could not be checked: walls cannot be told apart as outer or inner while the map has no usable grid. The last column, **Done**, counts the ticks, for example **7 of 10**, and leaves out the steps marked **?** or noted as **Not needed for this room**. One-way walls are not needed when the saved setup has no walls. The line under the table gives the total for all rooms.

Choose a room's name to view that map. The heroes stay where they are, as when you pick a map from the list. **Previous room needing work** and **Next room needing work** cycle through rooms matching Needs work in map-list order from the last check, regardless of the Show filter, without changing the players' views; check again after saving changes. Beside each room name, the table shows Set up, Not set up yet or Unreadable from the last check, also included in the reports, and marks the map you are currently viewing. Use the column heading buttons (including Setup state beside Room) to sort the table, with the order shown in words and kept when checking again; Room restores map order, which is always used by Previous, Next and the reports.

The **Findings** column counts likely mistakes in the saved setup: redundant walls with the same blocking properties and open doors still marked secret. **Check this room** in the editor gives fuller advice for one room, including things that may be intentional and are not counted as Findings. A dash means **No likely mistakes found**; a **?** means there is no readable setup to check. Select a count to open a row below that room with the messages, and select it again to close the row. These findings are for the DM only, do not affect Done or the overall total, and do not change anything. The check does not guess whether a small wall, detached opening or outdoor feature is a mistake. The DM-only Doors cell and reports count secret and locked doors in the effective setup, **Has hidden doors** filters to rooms with secret doors, and reports list their ids and the one-based columns and rows of the squares on either side, rounded to the nearest grid lines (or say when the grid location is unavailable). The DM-only reports also list each saved light under Lights with its id, one-based square (or unavailable location), bright and dim feet and the number currently put out in this game at the last check. Under Inner walls the DM-only reports count every low obstacle that blocks movement but not sight in the effective setup and list its wall number and the one-based squares containing both ends (or unavailable locations). Under Doors the DM-only reports also count sealed exits, list their ids and adjacent squares as for hidden doors, and show whether the DM has lifted the room’s exit seal at the last check (not whether the monsters have been defeated). Choose **Without sealed exits** to find readable rooms with no marked exit, including the start room, and see the number of readable rooms with sealed exits in the all-rooms report header; this is advisory and does not change work navigation. **Vision switched off** filters readable rooms by the game’s vision switch, which is also shown in each room report and counted in the all-rooms report header independently of whether sight works in play.

Use **Show** above the table to choose **All rooms** (the default), **Needs work**, **With findings**, **Unreadable**, or **Not set up yet**. Needs work shows rooms with an unfinished or unchecked basic setup step, excluding steps marked Not needed. With findings shows rooms with at least one likely mistake; Unreadable shows saved setups that could not be read, and Not set up yet shows rooms with nothing saved. Filtering only hides room rows; the overall totals and Report for every room still cover every room in the game. Open details close when their room is hidden. Your selected filter stays in place when you check again. If no rooms match, a message tells you so. Filtering changes nothing in the saved setup and does not contact the server. The coverage line above the table and at the top of Report for every room counts saved setups separately from Done, and its Set up, Not set up yet and Unreadable count buttons select the matching Show filter without checking again. **Step summary for every room** above the table and the combined report show how many rooms have each step done, not done, not needed or unknown, regardless of sorting or filtering. The readiness count and list in Overview and the combined report check saved setup readability, usable grid, vision and sight-blocking findings from the last check, with the first reason beside each not-ready room and a button in Overview to view it; readiness is not a guarantee that the room artwork or encounter is complete. Select the readiness total to filter to Not ready to play, use the corresponding Previous and Next buttons to visit those rooms in map order, or select a room’s Not ready to play label to read the reason in Step note.

Select **Report** in a room’s Done cell to open a read-only plain-text report of the last check, including every step, its note, the Done count and the findings. Select and copy the text using your browser’s normal copy command; select Report again to close it. Reports include a DM-only warning about secret-door information, so review them before sharing. Starting another check immediately removes the old table, including any open room reports and findings. This does not ask the server again or change the saved setup.

Select **Report** in a room’s Done cell to open a read-only plain-text report of the last check, including every step, its note, the Done count and the findings. Select and copy the text using your browser’s normal copy command; select Report again to close it. Reports are for the DM and may contain secret-door information, so review them before sharing. This does not ask the server again or change the saved setup.

Hold the pointer over **Done** or open **Report** to see **Next**, a suggested action for the first unfinished basic step in order: grid, outer walls, inner walls, doors, lights, room light and vision. An unchecked step suggests verifying its inputs first. This is guidance only: do not add partitions, doors or lights a room does not need, and leave vision off if that is your intention. Optional steps and findings are not part of this suggested sequence, and the suggestion does not change completion totals.

Choose **Report for every room** below the table to open one read-only text box for the whole game. It starts with the overall line and one DM-only warning about secret doors, then lists the room reports (including Next) in table order, separated by blank lines. A room without a readable setup is named on its own line. Copy the text with your usual copy command, or select the button again to close it. Starting another check clears the report immediately, even if the check fails. Nothing is fetched again when opening the report and no setup changes.

A few things to know:

- The check uses this game’s saved setup when readable, otherwise the campaign’s shipped setup when readable, and shows its source beside Set up, in reports and in the coverage counts and matching Show filters. If a room has no readable saved wall and light setup, Outer, Inner, Doors, Lights, Room light and One-way show a dash with the note **Not set up yet**. Grid, Vision, Pins and Areas are still checked from their own recorded information.
- Changes in an open wall editor that you have not saved are not counted.
- A dash is not a fault. Not every room needs doors, one-way walls, pins or hand-made areas.

## What is not built yet

As of this version:

- The room check runs on the DM's screen only. The server does not refuse a setup that has things to fix.
- Drawing in the editor needs a mouse or touch. There is no keyboard-only drawing mode yet.
- Two DMs editing the same room do not merge their changes. The last save wins.

The map builder does not automatically trace the artwork or create vision setups for every campaign room. Aligning the grid alone does not create walls or lights.

These features are separate from the token visibility filtering already in play.
