# A hero from a character sheet PDF

Two kinds of PDF can be brought in as a hero:

- the fillable 5e character sheet (the publisher's three-page form, 2014), when its boxes were filled in on a computer;
- a character exported from D&D Beyond: open the character there, **Manage**, then **Export to PDF**.

## Using it

**Bring in a hero file or sheet PDF** is under **Load a saved hero** in a game, and on the [Character Builder](character-builder.md) page. Choose the PDF. You see the hero's name, class and level, and what you should check; nothing is kept until you tap the button to add it. The PDF is read in your browser and is not sent to the server; the hero is.

The same PDF brought in twice is one hero. A PDF that was changed in between comes in as a second one.

## What comes in

- Name, class and level, race, background, alignment, experience points.
- Ability scores (the score in the large box or in the small one), trained saves and skills, doubled skills, Armor Class, hit points, speed, hit dice.
- The three attack rows, with a saving throw when the row says one ("DC 14 Con").
- Personality, features, looks, backstory, allies, treasure, equipment and proficiencies, each in its own box.
- Spells by level, with the number of slots, as text.

The hero has the numbers on the sheet, like one filled in by hand. The guided builder can rebuild it. Text that has no box, such as a subclass or the coins, goes to the notes or the equipment. A skill or save bonus that differs from what the table works out is named and written in the notes.

From a D&D Beyond export also: up to six attacks, equipment with its amounts and what is attuned, and the features of all pages (they go on in the second features box when the first is full). Actions, defenses, senses and additional notes go to the hero's notes. Half proficiency has no dot here, so those bonuses are named.

Left behind: the player's name, current and temporary hit points, death saves, used slots, inspiration and the pictures.

## What cannot be read

A scan, a photo or a printed copy (it has no boxes), a PDF locked with a password, an empty sheet, and any other form. Each is refused with the reason.

## For developers

- `app/client/pdf-form.js` reads the form fields of any PDF: `{ fields: { name: text or true/false } }`. It has no dependency, looks at nothing but the form, runs nothing in the file, and stops at fixed limits for size, unpacked size, objects and nesting.
- `app/client/sheet-pdf.js` knows the box names of the two forms and makes a hero file of them. D&D Beyond's boxes are those of its exports from late 2024; its files have no form list, so the boxes are found on the pages. From there it is the import of [hero files](hero-files.md): the server checks everything again.
- Neither form is in this repository, and nor is anybody's character. The tests make their own small PDFs with the same box names and invented heroes.
