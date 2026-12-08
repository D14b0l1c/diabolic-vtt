# Shared map grid geometry

Pure module only; not connected to live maps yet. CommonJS require("./app/engine/map-grid") or plain browser script global MapGrid.

createGrid(width, height, squaresAcross, calibration?) accepts image pixel dimensions, the existing integer legacy columns (5–120), and optional {squareSizePx, offsetXPx, offsetYPx}. Calibration values are decimal image pixels, never rounded. Square size is positive (1–100000); offsets are in [0, square size). Both axes use the same square size. Legacy size is width / columns, origin (0,0); legacy row count is columns * height / width. Effective calibrated columns and rows can be fractional.

API on the returned immutable grid:
- squareSizePx, offsetXPx, offsetYPx, cols, rows, lastCol, lastRow; last indices identify full squares for arrival.
- squareOf({x,y}): zero-based column/row of a pixel point (can be negative at the image margin).
- squareCenter(col,row): image pixel centre.
- snapPoint({x,y},size=1): pixel result, odd token sizes at centres and even sizes at intersections, preserving the existing token-size parity logic.
- snapNormalized(pixelPoint,size): normalized coordinates clamped to the image, as the existing client does.
- tokenSize(size): token width/height in pixels.
- distanceFeet(a,b): Euclidean pixel distance divided by square size times five; not a diagonal movement-cost rule. The existing client has no separate distance-measuring UI.
- arrivalSquare(normalizedPoint,preferredColumn=false): full-square indices; legacy authored preferred columns retain the original unclamped calculation. Calibrated arrivals clamp both axes to full squares.
- arrivalSquareToPoint(col,row): normalized image centre, with the same arithmetic order as existing server placement on legacy grids.
- arrivalCandidates({x:[preferred normalized columns],y:[first,last normalized rows]}): original row order, up to twelve columns per row. No complete square throws rather than inventing an arrival. isFree(point,taken): original 0.9-square occupancy rule.

No server, client, state or campaign changes. Integration, UI and Vision.validateGrid changes are separate review gates. Existing legacy edge behavior is retained, including authored x=1 producing an out-of-map centre; future campaign arrival validation must flag it, not silently change legacy placement.
