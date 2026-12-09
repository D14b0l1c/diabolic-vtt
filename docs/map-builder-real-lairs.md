# Map Builder — two real lair layouts

For the DM. These two examples follow the artwork rather than the edges of the picture. Start with an aligned grid and vision off. If you have not lined up the grid yet, follow [your first room](map-builder-first-room.md).

In the **Map** tab, choose the lair you want to set up. Starting **Edit walls and lights**, **Click two crossings**, a **Sketch on the map** tool, **Add a pin**, **Reveal an area** or **Hide an area** puts the monster card away. It stays closed when you return to that lair in this session. Pick the monster from the **Monsters** list to bring it back.

## 1. A building lair inside a picture margin

### Draw the outside first

*Click:* In **Room**, choose **Edit walls and lights**. In **Trace**, under **Snap to**, choose **Grid crossings**. Choose **Room (R)**, press at one corner of the building's own outer wall, drag to the opposite corner and let go. Do not choose **Walls around the whole picture**: that would follow the picture edge instead of the building.

*See:* Four red walls enclose the building, leaving the picture margin outside. The corners snap to grid crossings, so a line may sit a little inside or outside the painted wall. Hold Alt to switch snapping off for a moment if a corner needs to land elsewhere. For irregular outlines use **Wall (W)** and **Close wall chain** after at least two segments. Expand **Keyboard and mouse** for shortcuts.

### Draw the rooms

*Click:* Keep **Room (R)** chosen. Drag each room from one corner to the opposite corner, starting on the outer wall or a wall already drawn. Make the corners meet the existing walls exactly. In **View**, enable **Show unconnected wall ends** to inspect loose ends and use **Show drawing geometry** to hide clutter. In **Find and edit**, use **Split at crossings** to cut selected walls or windows at interior intersections without splitting doors; short pieces are skipped. Use **Find item** for numbered geometry. Shift+click toggles selection, Ctrl+A selects all visible items, and a same-kind group offers shared property controls.

*See:* The rooms share their walls instead of getting two lines on top of each other. In this layout the whole party arrives in the largest area, away from the walls, and the building encloses at least half of the picture. **Check this room** shows no arrival Fix lines and one `Advice: A closed room has no door. Nobody can see into it or walk in.` line for each sealed interior room of at least one square. If there are no other problems, there are no Fix lines.

### Give each room its door

*Click:* In Trace, set **Opening width** to match the doorway (one square by default). Choose **Select / Move (V)** and click a wall where the picture shows a doorway. Choose **Put a door here**. Repeat for the other rooms, following their painted doorways. If you cannot tell which room still needs a door, click its Advice line under **Check this room**.

*See:* An orange closed door replaces part of the red wall, and the advice for that room goes away. A door on an unshared wall removes just that room's line; a shared doorway can serve both rooms. Clicking an Advice line selects a wall of its room and marks the corners in amber, so you can find the room that still needs a door.

### Cut the painted windows into the walls

*Click:* Choose **Select / Move (V)** and click the wall where the picture shows a window. Choose **Put a window here**. Repeat for the other painted windows.

*See:* A blue window replaces the configured opening width where space permits; the cut can widen to avoid short remnants. A short wall becomes the window itself. Sight and light can pass through the window, but it is not a doorway. After saving, **Check room setups** notes the windows in the Outer and Inner step notes. Hover or select the step button; a closed inset building can count as four outer walls.

### Save and check the building

*Click:* In **Review**, read **Check this room**. In **Save**, choose **Save walls and lights** (or **Save and keep editing** to continue). Under **Room setups**, choose **Check room setups** and find this lair's row. Expand saved findings and use the numbered find-in-editor button, for example `Find wall 3 in editor`, to select the item in a clean editor; recheck after fixing and saving.

*See:* The editor closes and the saved setup is counted. The Outer step can read `✓ 4 of 4`. Hover or select the step button to read its note about the closed inset boundary.

## 2. An outdoor lair with one hut

### Draw the clearing and the hut

*Click:* Choose **Edit walls and lights**. Use **Room (R)** to drag a rectangle along the tree line that forms the boundary the heroes cannot pass. Drag another room around the hut's walls. Keep the arrival squares in the clearing, away from the walls, and in **Lighting**, use **Bright** under **Light in the room** for this example.

*See:* The clearing has its own outer boundary and the hut has a separate enclosed room. The lines follow the barriers, not every tree or painted detail. Ordinary walls stop sight and movement; active player movement checks refuse crossing barriers, but DM moves remain unrestricted. Choose **Wall kind** to trace movement-only fences or sight-only curtains where appropriate.

### Give the hut a door and a light

*Click:* Choose **Select / Move (V)** and click the hut wall facing its steps. Choose **Put a door here**. Choose a **Kind of light** preset in Lighting, then **Light (L)** and click once inside the hut, away from its walls.

*See:* One closed door faces the steps, and a yellow light marker sits inside the hut with its two circles. In this layout **Check this room** reads `Ready to switch vision on, with 0 pieces of advice.`

### Save and check the clearing

*Click:* Choose **Save walls and lights**, then **Check room setups** under **Room setups**.

*See:* With the clearing boundary counted as outer walls, the hut counted as inner walls, a known grid, one door, one light and the room light set, those six basic steps should be complete. The total depends on applicable steps and saved data; this example needs no one-way walls, pins, hand-made areas or terrain areas, and vision is still off.

## 3. Repeat for the next lair

Use **Room**, **Previous room** or **Next room** after finishing the current drawing. Navigation follows map-list order, not the sorted setup report, and does not move heroes. A clean editor closes; reopen after the next picture loads. If interrupted, reopen the same map and use **Recovery**: **Restore local draft**, **Copy local draft** or **Discard local draft**. If the saved room changed, copy the draft instead of restoring it over newer geometry. During a conflicting session use **Copy my drawing** before closing. Copied JSON may contain secret details; import replaces saved setups rather than merging them. Save and recheck each room before continuing.

Nothing in either example switches vision on. Saving keeps the setup ready for use when you choose **Switch vision on for this map** yourself. For the rest of the controls, see the [Map Builder guide](map-builder-guide.md).
