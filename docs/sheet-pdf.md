# A hero from a character sheet PDF

Two kinds of PDF can be brought in as a hero:

- the fillable 5e character sheet (the publisher's three-page form, 2014), when its boxes were filled in on a computer;
- a character sheet PDF exported from another tool, when its boxes have the names listed under [For developers](#for-developers).

## Using it

**Bring in a hero file or sheet PDF** is under **Load a saved hero** in a game, and on the [Character Builder](character-builder.md) page. It goes in three steps:

1. **Choose** the PDF.
2. **Check**. The hero is marked **Ready**, or with the number of spots to fill in or skip. A spot is something the sheet leaves empty or that could not be read for certain: a missing ability score, Armor Class, hit points, or a name that only looks like a weapon or spell the game knows. Each has a box and says what is used when you leave it empty. What can be worked out from the rest of the sheet is already in the box. Tap **Save answers**, or **Skip all of these**. An answer that cannot be used keeps its box and says why. Standard parts a hero can do without, such as race or alignment, are folded away at the end.
3. **Add** the hero. Nothing is kept before this. **Change answers** goes back to the boxes.

What you skipped is listed, and written in the hero's notes. The PDF is read in your browser and is not sent to the server; the hero is.

The same PDF brought in twice is one hero. A PDF that was changed in between comes in as a second one.

## What comes in

- Name, class and level, race, background, alignment, experience points.
- Ability scores (the score in the large box or in the small one), trained saves and skills, doubled skills, Armor Class, hit points, speed, hit dice.
- The three attack rows, with a saving throw when the row says one ("DC 14 Con").
- Personality, features, looks, backstory, allies, treasure, equipment and proficiencies, each in its own box.
- Spells by level, as text, and also as spells the hero can cast when the class is known. Prepared ones are those the sheet marks (on an exported sheet), or all of them on a sheet without marks. The slots are those of the class and level; a sheet with other numbers is named.
- A spell that is not in the game's lists keeps its name and level: its button spends the slot, and you say what happens. A spell that a staff or another item gives stays text.
- Weapons in the equipment that have no attack row get one, with the hero's own numbers, up to twelve rows. Other equipment stays text.

The hero has the numbers on the sheet, like one filled in by hand. The guided builder can rebuild it. Text that has no box, such as a subclass or the coins, goes to the notes or the equipment. A skill or save bonus that differs from what the table works out is named and written in the notes.

From an exported sheet also: up to six attacks, equipment with its amounts and what is attuned, and the features of all pages (they go on in the second features box when the first is full). Actions, defenses, senses and additional notes go to the hero's notes. Half proficiency has no dot here, so those bonuses are named.

Left behind: the player's name, current and temporary hit points, death saves, used slots, inspiration and the pictures.

## What cannot be read

A scan, a photo or a printed copy (it has no boxes), a PDF locked with a password, an empty sheet, and any other form. Each is refused with the reason.

## For developers

- `app/client/pdf-form.js` reads the form fields of any PDF: `{ fields: { name: text or true/false } }`. It has no dependency, looks at nothing but the form, runs nothing in the file, and stops at fixed limits for size, unpacked size, objects and nesting.
- `app/client/sheet-pdf.js` knows the box names of the two forms and makes a hero file of them. The exported form is known by boxes such as `MaxHP`, `StrProf`, `FeaturesTraits1` and `Eq Name0` (the layout as of late 2024); such a file has no form list, so the boxes are found on the pages. From there it is the import of [hero files](hero-files.md): the server checks everything again.
- `gaps(raw)` answers the open spots and `fill(raw, answers)` takes the answers; `raw` is what was read once plus the answers, so the hero is worked out afresh each time. `answer()` is what the buttons do. `app/client/import-gaps.js` draws the boxes, the same on every import screen.
- `app/client/sheet-match.js` finds the spells, weapons and armor in the game's lists. Only the same name counts; a similar one is offered as a choice and never taken by itself.
- Neither form is in this repository, and nor is anybody's character. The tests make their own small PDFs with the same box names and invented heroes.
