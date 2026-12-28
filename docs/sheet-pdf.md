# A hero from a character sheet PDF

The fillable 5e character sheet (the publisher's three-page form, 2014) can be brought in as a hero, when its boxes were filled in on a computer.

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

Left behind: the player's name, current and temporary hit points, death saves, used slots, inspiration and the pictures.

## What cannot be read

A scan, a photo or a printed copy (it has no boxes), a PDF locked with a password, an empty sheet, and a form other than this one. Each is refused with the reason.

## For developers

- `app/client/pdf-form.js` reads the form fields of any PDF: `{ fields: { name: text or true/false } }`. It has no dependency, looks at nothing but the form, runs nothing in the file, and stops at fixed limits for size, unpacked size, objects and nesting.
- `app/client/sheet-pdf.js` knows this one form's box names and makes a hero file of them. From there it is the import of [hero files](hero-files.md): the server checks everything again.
- The form is its publisher's document and is not in this repository. The tests make their own small PDFs with the same box names.
