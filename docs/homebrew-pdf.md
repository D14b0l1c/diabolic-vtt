# Homebrew from a PDF

You have a homebrew PDF and want its spells, items, monsters or classes in your game. The **Homebrew** panel (Characters tab, as the DM) reads it,
shows you what it found, and asks only for what the PDF does not say. You need [the Workshop with both of its switches](workshop.md#switching-it-on).

## Three steps

1. **Choose.** Choose the PDF. You can also open **Or paste the text** and paste one thing or many, each with its name in the first line.
2. **Check.** Everything found is in a list, by kind, with a tick beside it.
   - **Ready** can be added as it is. **Spots to fill in or skip** need you: open the row, type what you know, and leave the rest empty.
     Each box says what happens when it is left empty.
   - **One answer for all** fills in what three or more things of a kind lack, such as the classes of a list of spells. **Skip every open spot** does the rest at once.
   - **What was found** in a row holds what was read. Put right whatever is wrong. **What the PDF says** has the text itself: correct it there, say what kind of
     thing it is, and have it read again.
   - **Something is missing**: paste the text of what was not found. **Read only these** reads some of the pages, for a long book.
   - Take the tick away from what you do not want.
3. **Add.** Give the collection a name and press **Add**. What is ticked is installed and is in this game at once. **Save them as a file** keeps the
   same things as a homebrew file, which can be sent here again.

Nothing is saved before you press **Add**, and closing the page before that loses your answers. The PDF is read in your browser and is never sent to the server. Only the things you check and add are.

A homebrew file or a table with mistakes opens the same step, with a box for each mistake that a box can put right. The file itself is not changed.

## What it looks for

The whole list, with a blank sheet for each kind, is in [Standard formats](import-formats.md). In short:

These are the standard fields of 5e, the same ones the game stores. A thing without a field it **must** have can still be kept: skip the spot, and it becomes the plainer thing on the right.

| Kind | Must have | Asked for, and may be left empty | Without a must |
|---|---|---|---|
| Spell | level | school, casting time, range, components, duration, classes, description | a rule to look up |
| Magic item | - | kind, rarity, attunement, description | - |
| Item | - | price, weight | - |
| Weapon | simple or martial, melee or ranged, damage, damage type | properties, price, weight | an item with no attack |
| Armor or shield | light, medium, heavy or shield; armor class | how much Dexterity counts, price, weight | an item that does not protect |
| Monster | size, kind, armor class, hit points, the six abilities | what it can do on its turn, speed, challenge and the rest of the stat block | stand-in numbers, named in the monster's traits |
| Feat | - | description | - |
| Background | two skills | tools and languages to choose, its feature, description | a rule to look up |
| Race | - | ability scores, size, speed, languages, traits, description | - |
| Path of a class | the class, features with their levels | description | a rule to look up |
| Effect | what it changes | how long it lasts, description. Only read from a sheet or a file | a rule to look up |
| Class | hit die, two saving throws, skills and how many, features with their levels | armor, weapons, description | a rule to look up |

Every kind has more fields, such as a spell's damage or an item's charges. They are filled in when the PDF has them, and are under **Not found, and not needed** when it does not.
A price or a weight that is nowhere in the text stays unknown; nothing is guessed.

## What it cannot read

- **Scanned pages.** They are pictures of text. The panel says so. Run the PDF through a program that recognizes text (OCR), or type the text in the paste box.
- **A PDF with a password.** Open it and save a copy without one, if you may.
- **Unusual layouts.** Things are found by the way 5e books are laid out, from 2014 or 2024: "2nd-level conjuration", "Wondrous item, rare", "Armor Class", "Hit Points". Something set out in its own way
  may be missed or run into its neighbor. Look through the list, and use **Something is missing**.
- **Pictures, and tables inside a description.** Pictures are left out. A long table in the middle of a text can cut it short.
- **What a feature does.** The game keeps the text and does not play it. That is so for [all homebrew](homebrew-guide.md#what-the-table-does-not-work-out).

A lair and its actions are left out, with a note. The twelve classes the game has are not made again; paths for them are read.

| Limit | |
|---|---|
| One PDF | 250 MB, 2,000 pages |
| Found in one go | 1,500 things. Of a longer book, read some pages at a time |

## Whose is it?

Use what you wrote, what its author lets you use, or a book you own at your own table. A collection made from a PDF says nothing about its license,
so it cannot be [passed on to another game](workshop.md#one-file-with-everything) from here.

## For programs

`app/client/pdf-text.js` turns a page into lines, in reading order. `app/engine/homebrew-text.js` finds things in lines. `app/engine/homebrew-fields.js` is the one list of the standard fields: their
names, how a typed answer is read, what is asked for and what skipping does. The table import uses the same readers. `app/client/homebrew-draft.js` is the Check step, and `app/client/import-gaps.js`
draws its boxes, for monsters in the Campaign Creator too.
