#!/usr/bin/env python3
"""Assemble the checked-in Halloween DM walkthrough from canonical campaign notes.

No external dependencies. Run from any working directory.
"""
import argparse
from pathlib import Path
import re
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
CAMPAIGN = ROOT / "campaigns" / "halloween-haunted-mansion"
TEMPLATE = ROOT / "tools" / "templates" / "halloween-dm-walkthrough.md"
OUTPUT = Path("DM Secrets/Halloween Campaign DM Walkthrough.md")

ENTRANCE = "00 — Main Entrance, invitation and reunion"
FINAL = "Final — The Fifth Toll and Umbraeth"
ENDING = "Campaign endings — read aloud and close"
HALL_CHECKPOINT = (
    "Select the entrance map, send the heroes here, verify the starting ledger and stage the NPCs. "
    "Use the campaign tracker for opening candy, vials, groups, milestones and reunion; keep trust and the hidden reward private."
)
ROOM_CHECKPOINT = (
    "After the expedition rolls, move the committed group to this map and build once. "
    "Use the room-specific checks, monster card and initiative for the actions below. "
    "Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall."
)
FINAL_CHECKPOINT = (
    "Return all resolved groups to the entrance. Confirm five distinct bottled types and the ritual decision. "
    "Use the tracker to prepare the Fifth Toll, select the five summoning types and verify Umbraeth's token, locked level, trust and the dawn tracker. "
    "Use the monster profile and [[Umbraeth Scaling]] and [[Umbraeth Essence Powers]] for the actual numbers and selected powers. "
    "Reveal him at the altar, stage the heroes, then start initiative. Do not double-advance the clock. Resolve any pending return before confirming victory."
)
ENDING_CHECKPOINT = (
    "Verify the ending condition in the tracker before confirming it. Read the matching ending below, reconcile the final ledger, "
    "save the game and record any unresolved balance observations. Never reset a completed night merely to show another ending."
)


def read(path):
    return path.read_text(encoding="utf-8")


def doors(campaign):
    rows = re.findall(r"^\|\s*(\d{1,2})\s*\|\s*\[\[([^\]|]+)\]\]\s*\|",
                      read(campaign / "Handouts/Monster-List.md"), re.M)
    if [int(n) for n, _ in rows] != list(range(1, 21)):
        raise ValueError("Expected exactly the ordered Devil's Die doors 1–20")
    names = [name.strip() for _, name in rows]
    for (n, _), name in zip(rows, names):
        if not name.startswith(f"{int(n):02d} ") or "/" in name or "\\" in name:
            raise ValueError(f"Invalid lair name for door {n}: {name}")
    return names


def note_body(source):
    """Remove note metadata and first title, then nest the existing headings one level."""
    body = re.sub(r"\A---\n[\s\S]*?\n---\n", "", source, count=1)
    body = re.sub(r"\A# .*\n", "", body, count=1).strip()
    return re.sub(r"^(#{2,5}) ", r"#\1 ", body, flags=re.M)


def chapter(campaign, relative, title, checkpoint, room=False):
    source = read(campaign / relative)
    name = Path(relative).stem
    body = note_body(source)
    if room:
        match = re.search(r'^image:\s*"\[\[([^\]]+)\]\]"', source, re.M)
        if not match:
            raise ValueError(f"No map image in {relative}")
        image = match.group(1)
        if "/" in image or "\\" in image or not (campaign / "Lairs/images" / image).is_file():
            raise ValueError(f"Missing or invalid room map: {image}")
        embed = f"![[{image}]]"
        if embed not in body:
            raise ValueError(f"Missing map embed in {relative}")
        body = body.replace(embed, f"![{name} map](../Lairs/images/{quote(image, safe='')})", 1)
    if not body:
        raise ValueError(f"Empty source: {relative}")
    return (
        f"## {title}\n\nCanonical source: [[{name}]].\n\n"
        f"**VTT checkpoint:** {checkpoint}\n\n{body}\n\n---\n\n"
    )


# Characters that end or split an Obsidian heading link or wiki link ([[#Heading|text]]).
LINK_BREAKERS = re.compile(r"[#|^\[\]:%\\]+")


def heading(title):
    """The chapter heading text, safe as both an Obsidian heading-link target and its display text."""
    text = " ".join(LINK_BREAKERS.sub(" ", title).split())
    if not text:
        raise ValueError(f"Chapter title has no linkable text: {title!r}")
    return text


def door_directory(headings):
    if len({h.casefold() for h in headings}) != len(headings):
        raise ValueError("Door directory headings must be unique")
    return "\n".join(f"- [[#{h}|{h}]]" for h in headings)


def build(campaign=CAMPAIGN, template=TEMPLATE):
    names = doors(campaign)
    entrance, finale, ending = heading(ENTRANCE), heading(FINAL), heading(ENDING)
    rooms = [heading(name) for name in names]
    directory = door_directory([entrance, *rooms, finale, ending])
    chapters = [chapter(campaign, "Lairs/00 Start.md", entrance, HALL_CHECKPOINT, room=True)]
    chapters.extend(chapter(campaign, f"Lairs/{name}.md", title, ROOM_CHECKPOINT, room=True)
                    for name, title in zip(names, rooms))
    chapters.append(chapter(campaign, "Villain/Umbraeth Final Encounter.md", finale, FINAL_CHECKPOINT))
    chapters.append(chapter(campaign, "Story & Rules/Narrative and Endings.md", ending, ENDING_CHECKPOINT))
    text = read(template)
    for marker, value in (("{{DOOR_DIRECTORY}}", directory), ("{{CHAPTERS}}", "".join(chapters))):
        if text.count(marker) != 1:
            raise ValueError(f"Expected one template marker: {marker}")
        text = text.replace(marker, value)
    return text


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--campaign", type=Path, default=CAMPAIGN)
    parser.add_argument("--template", type=Path, default=TEMPLATE)
    parser.add_argument("--check", action="store_true", help="Fail if the checked-in guide is stale")
    args = parser.parse_args()
    output = args.campaign / OUTPUT
    try:
        expected = build(args.campaign, args.template)
        if args.check:
            if not output.is_file() or read(output) != expected:
                parser.exit(1, "DM walkthrough is stale; run python tools/generate_dm_walkthrough.py and commit the result\n")
            print("DM walkthrough is current: 21 room chapters, finale and endings")
        else:
            output.parent.mkdir(parents=True, exist_ok=True)
            with output.open("w", encoding="utf-8", newline="\n") as handle:
                handle.write(expected)
            print(f"Wrote {output}")
    except (OSError, ValueError) as exc:
        parser.exit(1, f"DM walkthrough: {exc}\n")


if __name__ == "__main__":
    main()
