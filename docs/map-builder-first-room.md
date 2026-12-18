# Map Builder — your first room

Setting up a building or a clearing? Follow [two real lair layouts](map-builder-real-lairs.md).

For a first-time DM. Work in a disposable game or an unused map so you can practise without changing a room already in play. This example is a plain cellar with one door and one fixed torch. Imagine a picture with a drawn square grid, an enclosed storage corner and an accessible entrance. The optional window and ledge exercises are demonstrations: undo them if the picture has neither. Nothing here requires a new story, a special encounter or a particular character.

The picture is the artwork; the setup is the information you add over it. You will not paint on or replace the picture. Keep vision off until you have saved and checked the setup. One square represents five feet. This walkthrough assumes you have a hero token available for the later preview; you do not need one to draw the room.

## 1. Choose the cellar

*Click:* Open the **Map** tab and select your practice picture in the list under **Map (what you are viewing)**. If you need to upload it, use **Upload battle map**: enter **Map name**, use **Choose map image** to select a PNG, JPEG or WebP up to 20 MB, then select **Upload map**. Select the uploaded map in the list.

*See:* The picture loads. For a new map, the status reads `Vision: not set up for this map`. The party stays where it was.

*Mistake and recovery:* Selecting a room is not the same as sending the party there. Do not use **Send all heroes here** just to look at a picture. If you chose the wrong map, select the intended one before drawing. In the editor's **Room** group, **Previous room** and **Next room** follow map-list order without moving heroes. They close a clean editor, stop at the ends, and refuse navigation while edits, conflicts, recovery drafts or saves need attention. If you moved the party accidentally, select its former room and send the party back; check individual positions afterward.

## 2. Line up the grid

*Click:* Tick **Grid**. If the picture has no drawn squares, enter the desired number in **Squares across** (5–120). If it does have a drawn grid, open **Line the grid up with the map art**. There are two ways to align it:

- *Click two crossings:* Count several squares between two crossings on the same horizontal or vertical drawn line. Enter the count in **Squares between the two clicks**, select **Click two crossings**, then click both crossings in order.
- *Type the values:* Enter the original image-pixel size of one square in **Square size (image pixels)** and the offsets in **Horizontal offset (pixels)** and **Vertical offset (pixels)**. For instance, if the picture has 50-pixel squares starting at its top-left corner, enter 50, 0 and 0. Use the actual measurements of your picture. Offsets must be smaller than one square.

Use the arrows under **Move the grid** for one-pixel adjustments (Shift for a quarter pixel), and **Smaller** or **Bigger** for quarter-pixel size adjustments. Select **Save alignment** when the preview matches.

*See:* The blue preview lines match the drawn crossings before saving. After saving the other screens share the alignment, and tokens snap to the saved squares. Calculated fields may display only two decimals; the preview and save retain the underlying precision until you edit a field.

*Mistake and recovery:* Counting crossings instead of spaces makes the new squares too small. Use **Cancel** or Escape during the two-click operation, then count the spaces and try again. If already saved, realign and save, or use **Reset alignment** to restore the original alignment. Do not use **Clear override** as a grid correction; it removes the saved configuration override, including vision changes.

## 3. Give the picture a perimeter

*Click:* In **Room**, choose **Edit walls and lights**. In **Trace**, choose **Walls around the whole picture**. Use this when the picture edges really are the cellar's boundaries. If the picture has a margin around the building, draw the building's own outer wall with **Room (R)** instead of **Walls around the whole picture**.

*See:* Four red walls run along the picture edges, including any incomplete grid strip. The button becomes greyed when all four are present. Players do not see the setup lines.

*Mistake and recovery:* A picture edge may contain a real opening. Do not seal it simply because the perimeter button is convenient. Use **Undo (Ctrl+Z)** to remove the outline if it is unsuitable, then draw the actual boundary with **Wall (W)**. Use **Redo (Ctrl+Y)** if you undo the right outline accidentally.

## 4. Draw the inner walls

*Click:* In **Trace**, set **Snap to** to **Grid crossings**. Expand **Keyboard and mouse** for the shortcuts. Choose **Room (R)**, press one corner of the enclosed storage area, drag to its opposite corner and release. Two clicks also work. Choose **Wall (W)** for any separate partition that follows the artwork: click the first endpoint and then each corner. Press Escape to finish an open wall chain. For an irregular closed outline, choose **Close wall chain** after at least two segments to connect the last corner to the first in one undo step, subject to minimum length and room limits. Hold Space and drag to pan the picture.

*See:* A dashed rectangle previews the room, then four red walls appear together on release. Existing shared walls are not doubled. A single-wall chain follows your clicked corners. The closed storage room has no door yet, so **Check this room** shows `Advice: A closed room has no door. Nobody can see into it or walk in.` until step 5 gives it a door. Use **Select / Move (V)** to inspect or adjust an endpoint.

*Mistake and recovery:* Drawing over a decorative shelf as though it were an opaque partition hides more than intended. Undo the last edit, or select the unwanted line and choose **Delete (Del)**. Undo removes a whole room in one step. Leave paths open where the artwork shows them. A zero-width or zero-height room adds nothing. In **View**, enable **Show unconnected wall ends** to mark unattached endpoints; intentional loose ends are not errors. Use **Show drawing geometry** to hide clutter and **Show all** before inspection. Hidden items cannot be picked or box-selected but still count for snapping, checks and budgets. In **Find and edit**, select walls or windows (Shift+click adds or removes items) and choose **Split at crossings** when separate pieces are needed. It preserves properties, never splits doors, skips short pieces and is one undo step.

## 5. Make the one door

*Click:* In Trace, set **Opening width** (one square by default). Use **Select / Move (V)** and click the wall where the cellar's storage entrance belongs. In Find and edit, select **Put a door here**. The editor cuts the configured width where possible, removing overlapping wall portions; it may widen the cut to avoid short remnants, and a very short wall becomes the door. Alternatively, if you already left a gap with two wall ends, use **Door (D)** and click those ends. Use **Open this door** and **Close this door** to inspect its states. For a painted window in an existing wall, use **Put a window here** in the same way instead of drawing a window over an unbroken wall.

For the practice exercise, close the door and select it. Tick **Locked**, then **Secret (players see a wall)**. Observe the flags, then clear whichever flags the ordinary cellar door does not need. Opening a secret door clears its secret flag, so close it again before setting that flag.

*See:* The orange door joins the adjacent red walls; a secret door has a dotted line. Later, outside the editor, the round marker opens or closes the door. Shift+click locks or unlocks it; a locked marker has a red ring and a secret marker a white centre. Players can operate eligible doors in play; the DM's lock and secret controls remain DM-only.

*Mistake and recovery:* Drawing an orange door over an unbroken red wall leaves the red wall blocking sight even when the door opens. Undo the overlapping door and use **Put a door here** instead. Undo also reverses individual flag edits. Locked is a DM marker, not a prohibition on the DM opening the door.

## 6. Try a window (optional)

*Click:* For a real window opening, use **Window (N)** and click its two ends in a gap, or select an existing segment that represents the window and choose **Make it a window**. In this plain cellar without a window, practise on a temporary separate segment, then undo the exercise before saving.

*See:* The line turns blue. Sight and light pass through a window. It stops player movement when the room's movement checks are active; DM moves remain unrestricted. In Trace, **Wall kind** offers ordinary walls, movement-only fences and sight-only curtains. In Find and edit, **Stops sight** and **Stops movement** control selected walls.

*Mistake and recovery:* Leaving an ordinary wall behind a new window stops sight. Undo the extra line, or convert the actual segment with **Make it a window**. If there is no window on the art, undo the practice window; do not invent one.

## 7. Try a one-way ledge (optional)

*Click:* If the picture has a ledge from which someone can see down but not up, select the corresponding wall with **Select / Move (V)**, tick **One-way wall**, then use **Flip side** if needed. The side with the tick is the blocked side. For practice, use a temporary interior line and remove it again if the cellar is flat.

*See:* A short tick appears in the middle of the wall. A viewer or light on that side is blocked; from the other side the line is transparent. This is a sight and light setting, not a new height or movement rule.

*Mistake and recovery:* The tick is on the side that ought to see through. Choose **Flip side**. Clear **One-way wall** to restore an ordinary wall, or use Undo for the last change. Do not leave a one-way barrier in the example if it has no ledge.

## 8. Place the fixed torch

*Click:* In **Lighting**, under **Next light:** select **Torch** in **Kind of light** to set **Bright (feet)** to 20 and **Dim (feet)** to 40. Choose **Light (L)** and click the torch position just inside the cellar, not on a wall. Use **Select / Move (V)** to adjust its position or distances.

*See:* A yellow light marker with a solid bright circle and a dashed outer dim circle. The source reaches 20 feet in bright light and 40 feet in total; it is not a 60-foot light. Barriers will clip the actual illumination in play.

*Mistake and recovery:* Putting the light exactly on a wall can give a misleading result. Select it and drag it a little into the room, or undo and place it again. The dim distance must be at least the bright distance.

## 9. Set the room light, check and save

*Click:* In Lighting, under **Light in the room**, choose **Dark** for this torch-lit cellar. Bright and Dim are also available for rooms that already have ambient light. In **Review**, read **Check this room** before saving. Click a Fix or Advice line to locate the affected geometry where possible. In Find and edit, use **Find item** for a numbered reference such as `Wall 3`. Correct problems, then in **Save** choose **Save and keep editing** to continue tracing or **Save walls and lights** to finish.

*See:* The checker updates as you edit and the counts describe your walls, door and light. With the storage door added in step 5, its doorless-room advice is gone, and a clean check can read `Ready to switch vision on, with 0 pieces of advice.` Both save actions publish the setup without turning vision on; only Save walls and lights closes the editor.

*Mistake and recovery:* Leaving the ambient setting at Bright makes the torch unnecessary for visibility. Reopen **Edit walls and lights**, choose Dark and save again. Before a save, Undo reverses an edit, and **Cancel** discards unsaved edits after confirmation. Completed edits are retained locally when browser storage is available. After a reload, reopen the editor; in **Recovery**, choose **Restore local draft** (one undo step), **Copy local draft** (JSON text), or **Discard local draft** after confirmation. Restoration refuses changed saved geometry. If a conflict occurs during editing, **Copy my drawing** preserves JSON text before closing and reopening. Save copied text to a JSON file for later import; importing replaces the saved setup rather than merging it. Do not share secret-door details. Successful saves clear drafts. Save and keep editing retains session history; closing does not.

## 10. Turn vision on

*Click:* In the Map tab read `Room check:` for the saved setup and tick **Switch vision on for this map**. If the check asks whether to switch on anyway, choose Cancel and fix the problems first. Advice alone does not ask.

*See:* The setting applies to this map. The normal DM view remains fully visible; a player view now has darkness and remembered squares, and unseen enemies are withheld.

*Mistake and recovery:* Saving the geometry is not the same as enabling it. If the checkbox is unavailable, verify that the picture has loaded and a valid setup has been saved. If the result is wrong, untick the checkbox and reopen the editor. Unticking keeps the setup; **Clear override** is not the off switch.

## 11. Look through a hero's eyes

*Click:* With permission to move the party in your disposable game, place a visible hero token in the cellar on a clear square, or use **Send all heroes here** if moving the whole practice party is intended. Choose that hero from **See the map as:**. Click the round door marker to open it, then close it; with Measure off, move the hero between safe squares on each side of the barrier as appropriate.

*See:* The preview darkens unseen picture squares and dims unseen tokens. Previously seen squares stay under a lighter shade. The fixed torch illuminates visible areas; the closed door and walls stop sight and light. The preview follows moves and door changes. Players are not affected by your choice of preview.

*Mistake and recovery:* Testing in the ordinary DM view makes a good setup appear to have no darkness. Choose a visible hero in this room, preferably one without darkvision for the first test. If the result is unexpected, check the door state, torch and ambient setting. Select **Back to DM view**, press Escape or choose **Everyone (DM view)** to leave. Preview does not enforce collision, so avoid dragging through walls when testing.

## 12. Give a hero a carried light

*Click:* Select the hero token. In its card find `Carrying a light:` and choose **Torch**. Return to the hero preview and move the token to a safe square beyond the fixed torch's reach. If a second hero is available, check that hero's view of the newly lit area too.

*See:* The carried light moves with the token and gives bright light out to 20 feet and dim light out to 40 feet. Others can benefit when they have line of sight. A hidden carrier gives no light. The choice is saved.

*Mistake and recovery:* Expecting a second circle on the normal DM map, or expecting a change in a Bright room, makes it look as though the choice failed. Test in the Dark cellar with vision on using **See the map as:**. To undo the practice light, select `None` on the token card.

## 13. Add a pin

*Click:* Return to **Everyone (DM view)**. In the Map tab select **Add a pin** and click near the fixed torch. Enter a **Title** such as Torch and an optional **Note**. Leave **Show to players** unticked for a private reminder, or tick it if players may read it. Choose **Save**.

*See:* A small round marker remains on the map. A private marker has a dashed ring. A shown pin becomes available to a player when its square is known, or immediately if vision is off. DM preview still shows all pins; use an actual player screen to verify privacy.

*Mistake and recovery:* Putting secret information in a shown note exposes it once the square is known. Open the marker, untick **Show to players**, and choose **Save**. `Discard` removes an unsaved pin; **Close** leaves the saved pin as it was. **Delete** removes a saved pin after confirmation. Drag its marker to correct its position.

## 14. Hide or reveal a rectangle

*Click:* Choose **Hide an area** beside the reveal controls (not **Forget what heroes explored here**) and drag across a few clear storage squares. Release. Next try **Reveal an area** over a different unexplored patch. Use **See the map as:** to inspect the result.

*See:* The DM gets dashed outlines marked `Hidden` and `Revealed`, and the `Hand-made areas:` count increases. A hide darkens those squares and withholds tokens there, except the player's own hero and companions; a reveal shows remembered art, not current sight of unseen tokens. These overrides only apply with vision on.

*Mistake and recovery:* Using Reveal as a way to expose an unseen monster does not work. A hero must actually see it. Use **Remove last** in the hand-made areas block to undo the latest rectangle, or **Clear all** there to remove all after confirmation. Press Escape before finishing a drag to cancel. Remove both practice rectangles so the cellar starts with ordinary vision.

## 15. Make the grid readable

*Click:* In **Grid lines**, choose **White** and **Normal** for dark stone, or whichever colour and strength best contrasts with your picture. The lists offer White, Black, Cyan, Orange, Blue and Green, and Faint, Normal and Strong.

*See:* The style changes at once for screens viewing this map, without changing its alignment or token snapping. It is saved per map. Each screen's **Grid** checkbox still controls its own grid visibility.

*Mistake and recovery:* Trying to fix misplaced crossings by changing line colour does not realign them. Restore the old style by selecting its colour and strength again; use the alignment controls from step 2 if the geometry is wrong.

## 16. Sketch during play

*Click:* In **Sketch on the map**, choose **Colour** and tick **Show to players** if the sketch is public. Choose **Arrow**, press at the entrance and drag toward the torch, then release. Try **Line**, **Box**, **Circle** or **Freehand** similarly. To write a short label, choose **Label**, click its location, type up to 40 characters and choose **Add label**. Press Escape or click the active tool again to stop drawing.

*See:* The arrow points toward the release position. A private sketch is dashed on the DM screen. With vision on, a shown sketch becomes available when at least one of its anchor points is known to the viewer; unseen parts remain under the darkness. The tools stay selected until stopped.

*Mistake and recovery:* Trying to drag a token with the sketch tool still active draws another sketch. Press Escape to stop, then choose **Remove last** in the sketch block if necessary. To remove an older sketch, stop the tool, clear any token selection and click the sketch; choose **Remove selected**. A sketch cannot be dragged to move it: remove and redraw it. The sketch block's **Clear all** removes all sketches on that map after confirmation, not the hand-made areas.

## 17. Back up the room setups

*Click:* Return to the full DM view and make sure all alignment and wall/light edits are saved. Under **Room setups** choose **Save all room setups to a file**. Keep the downloaded `map-setups.json` somewhere safe.

*See:* One file contains every saved room setup in the game, not just the cellar: the map address, walls, doors, windows, lights, ambient light, terrain areas and alignment. It does not contain the picture files, pins, hand-made areas, sketches, grid line style, carried-light choices or the vision switch.

*Mistake and recovery:* Treating this export as a complete game backup or exporting before saving misses important data. Save the geometry and alignment and export again. To restore room setups, choose the file under **Load room setups from a file**, read the summary and choose **Load these setups** only if the listed replacements are intended. Cancel the replacement confirmation if unsure. A newly uploaded copy of a picture has a different address and will not match the old setup automatically. Loading leaves vision switches unchanged. Keep your original game and picture files separately.

Before moving on, choose **Check room setups** under **Room setups**. Expand saved findings and use the numbered find-in-editor button, for example `Find wall 3 in editor`, to recheck the finding and select the referenced geometry in a clean editor. It does not repair anything automatically. Recheck after saving. Use **Next room** or **Previous room**, wait for the picture and reopen **Edit walls and lights**.

## 18. Try heights (optional)

Heights are extra information over the flat picture, like walls: nothing is painted. Every place is at 0 ft until you draw an area with a height. A height changes what a move costs, what a creature sees and where light reaches; it never stops a move. For the big picture see [Elevation in five minutes](map-builder-guide.md#elevation-in-five-minutes). This worked example turns the cellar into a room with a loading platform; undo it afterwards if your picture has no platform.

The example room, along the top edge of the picture:

| Piece | How you draw it | What it does |
|---|---|---|
| Loading platform, two squares deep along the top wall | **Raised or sunken ground (ledge, balcony, pit)**, **Height (feet)** 10, **Underside (feet)** empty | Solid ground 10 ft up. Its front edge is a 10 ft step: climbing it costs extra, stepping off it is a fall |
| Stair, one square wide and two long, below the platform and touching it | **Stairs or ramp**, **Height (feet)** 10, rises toward the top, **Low end (feet)** 0 | Ground that runs from 0 ft at the bottom to 10 ft at the platform: walking it is ordinary movement |
| Row of crates on the floor, two squares in front of the platform | A **Wall (W)** with **Wall height (feet)** 6 | Stops the sight of anyone whose eyes are at 6 ft or lower; a Medium hero's eyes are 5 ft above the ground they stand on |
| The torch from step 8, moved onto the platform | The same light | Shines from the platform, 10 ft up |
| A bat | Any monster token, with a flying height of 15 ft | Flies above the floor: it neither climbs nor falls |

*Click:*

1. Open **Edit walls and lights** and choose **Area (A)**. In **Area kind** choose **Raised or sunken ground (ledge, balcony, pit)**. Click the four corners of the platform strip and click the first corner again to close it. With the area selected, check **Height (feet)** reads 10 and leave **Underside (feet)** empty.
2. In **Area kind** choose **Stairs or ramp** and draw the stair under the platform, its top edge on the platform's front edge. Select it, set **Height (feet)** to 10, in **Stairs or ramp** choose **Rises toward the top**, and set **Low end (feet)** to 0.
3. Choose **Wall (W)** and draw the row of crates: one short wall on the floor, away from the stair. Choose **Select / Move (V)**, click the wall and type 6 in **Wall height (feet)**.
4. With **Select / Move (V)**, drag the torch onto the platform. Choose **Save and keep editing**.
5. Close the editor. Put a monster token on the floor for the bat; on its token card type 15 in the flying height box beside `Fly` and choose `Fly`.
6. Move a hero up the stair onto the platform, then back down. Move it from the floor straight onto the platform's front edge, then off the edge onto the floor.
7. With **See the map as:**, look through a hero standing on the floor behind the crates, then through a hero on the platform.

*See:*

- The editor writes `10 ft` in the middle of the platform, `ramp 0 to 10 ft (rises up)` on the stair and `6 ft` on the crates. The torch keeps its circles; it now shines from 10 ft.
- Up the stair: an ordinary move, and the hero's line says the ground there is 10 ft. Straight up the front edge: a climb, and each foot climbed costs one extra foot, so the 10 ft step adds 10 feet of movement (a creature with a climbing speed pays nothing extra). Off the edge: a 10 ft drop, and your log gets a fall request; `Apply` rolls 1d6 bludgeoning and lays the hero prone, `Dismiss` changes nothing (it climbed down, say).
- From the floor behind the crates the hero's eyes (5 ft) are below their top (6 ft): what is behind them is hidden. From the platform (eyes at 15 ft) the hero looks over the crates and down onto the floor.
- The bat shows a yellow `Fly` badge with its height. Heroes who can see it see its height; it does not fall while it can fly. Players see the ground under their own tokens only, never the heights you drew.

A balcony over a hall, or a bridge over a path, is one more kind of raised area: a level surface, with **Underside (feet)** set to how high the open space under it reaches, so creatures can stand under it or on it. It needs a stair or a landing at its own height to walk onto; see [Several levels on one map](map-builder-guide.md#several-levels-on-one-map-bridges-and-balconies-phase-16f) before you build one.

*Mistake and recovery:* A stair drawn rising the wrong way makes its top a sheer step: select it and change **Stairs or ramp**. A gap between the stair's top and the platform is a short drop and climb; move the stair's corners onto the platform's edge. To put the cellar back, reopen the editor and use **Undo (Ctrl+Z)**, or select each practice area, the crate wall and the moved torch and use **Delete (Del)** (drag the torch back instead of deleting it), then save. Land the bat with `Land` on its card, or remove its token.

## Ready to play — ten checks

- [ ] The intended map is selected and the party is where it should be.
- [ ] Grid size and alignment match the art and are saved.
- [ ] Outer and inner walls follow actual barriers, leaving accessible routes.
- [ ] The door works; its Locked and Secret flags match the intended state.
- [ ] Windows and one-way walls are present only where needed; their directions are checked.
- [ ] The fixed torch and Light in the room setting are correct.
- [ ] Room check problems are resolved, the setup is saved and vision is on.
- [ ] Hero preview agrees with the intended sight, including any carried light.
- [ ] Pins, hand-made areas, grid style and sketches are intentional; drawing tools are off.
- [ ] The room setups file has been exported after the last saved edit.

Only for a room with heights:

- [ ] Raised and sunken areas, stairs and ramps have the intended heights, and walking, climbing and dropping behave as intended.
- [ ] Seen through a hero's eyes, wall heights, lights, flying tokens and falls behave as intended.
