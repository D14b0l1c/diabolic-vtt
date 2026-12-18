"""Synthetic private vaults for the exporter and validator tests. Every name and word in them is made up."""
import json, os

TOOLS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAMPAIGN = "Halloween Haunted Mansion"
SECRET = "Zorblatt"  # the made-up forbidden word of the scrub file
HEROES = ["Hero Alpha", "Hero Beta"]

PLANNING_KEEP = ["Storyline.md", "Campaign Rules.md", "Lair Scaling.md", "Dynamic Monster Profiles.md", "Essence Collection and Corruption.md", "Candy Adjudication.md",
                 "NPC Assistance and Trust.md", "Campaign Clock and Progression.md", "Narrative and Endings.md", "Gameplay Balance Review.md", "DM Dice and Checks.md"]

HOME = """# Halloween Haunted Mansion

![Cover](Handouts/Mansion%20Cover.webp)

## Players
- Player One plays [[Hero Alpha]]
- Player Two plays [[Hero Beta]]

## Heroes
- [[Hero Alpha]]
- [[Hero Beta]]

## NPCs
- [[Alistair Drevan]]

## Planning & sessions
- [[Campaign Status]]
- Game room: https://app.roll20.net/join/000000

## Folders
| Folder | What |
|---|---|
| Characters | the party |
| Sessions | session logs |
| _raw | exports |
| Planning | Storyline, Campaign Rules, Lair Scaling, Campaign Status |
| Lairs | the rooms |
| Views | the tables on this page |

See [[Rulebooks]] for the books.
Start with the [[Player's Guide]] and [[Lair Scaling]].
"""

BANSHEE = """---
type: "monster"
---
# Banshee

## Traits
- **Detect Life** – Book text that must not be published.
- **Incorporeal Movement** – Book text that must not be published.
- **Horrifying Visage** — Book text that must not be published.
- **Wail (1/day)** - Book text that must not be published.
"""

SCARECROW = """# Scarecrow
- **False Appearance** – Book text.
- **Terrifying Glare** – Book text.
"""

NPC = "# Alistair Drevan\n\n- **Eldritch Invocation: Gift of the Ever-Living Ones** – Book text.\n- **Familiar** – An owl.\n"


def write(path, text, newline="\n"):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline=newline) as f:
        f.write(text)


def write_bytes(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)


def halloween_vault(vault, readme=False):
    """A vault laid out like the Halloween campaign's private vault: guides in Player Guide and DM Secrets, heroes in
    Characters/Heroes, sessions, views and housekeeping notes in Planning. Returns the campaign folder."""
    c = os.path.join(vault, CAMPAIGN)
    write(os.path.join(vault, ".obsidian", "app.json"), json.dumps({"userIgnoreFilters": ["Other/"], "showLineNumber": True, "attachmentFolderPath": "./"}))
    write(os.path.join(vault, ".obsidian", "core-plugins.json"), json.dumps(["file-explorer", "templates"]))
    write(os.path.join(vault, ".obsidian", "appearance.json"), "{}")
    write(os.path.join(vault, ".obsidian", "workspace.json"), json.dumps({"lastOpenFiles": ["Characters/Heroes/Hero Alpha.md"]}))
    write(os.path.join(vault, "Templates", "Vault Template.md"), "# A template of the whole vault, not of the campaign\n")
    write(os.path.join(vault, "Rulebooks.md"), "# Rulebooks\n")
    write(os.path.join(vault, "Other Campaign", "Notes.md"), "# Another campaign\n")
    write(os.path.join(c, "00 Campaign Home.md"), HOME)
    write(os.path.join(c, "Templates", "Lair Run.md"), "# Lair Run\n\n- Lair: [[ ]]\n- \nSource:\n")
    # master-vault sections: location hubs and the index notes of the campaign layout standard
    write(os.path.join(c, "Locations", "00 Test Locations.md"), "# Locations\n\n- [[Locations/01 Test Lair/00 Main|01 Test Lair]]\n")
    write(os.path.join(c, "Locations", "01 Test Lair", "00 Main.md"), "# 01 Test Lair hub\n\n![[01 Test Lair]]\n\n![[Locations/01 Test Lair/Banshee - Creature]]\n")
    write(os.path.join(c, "Locations", "01 Test Lair", "Banshee - Creature.md"), "# Banshee\n\n![[Banshee]]\n")
    write(os.path.join(c, "Storyline", "00 Test Storyline.md"), "# Storyline\n\n- [[Story & Rules/Storyline|Storyline]]\n")
    write(os.path.join(c, "Maps", "00 Test Maps.md"), "# Maps\n\n![[01 Test Lair map.webp]]\n")
    write(os.path.join(c, "Maps", "Map Breakdowns", "01 Test Lair - map breakdown.md"), "# private map-making notes\n")
    write(os.path.join(c, "Mechanics", "00 Test Mechanics.md"), "# Mechanics\n\n- [[Lair Scaling]]\n")
    write(os.path.join(c, "Artwork", "00 Test Artwork.md"), "# Artwork\n\n![Cover](../Handouts/Mansion%20Cover.webp)\n")
    write(os.path.join(c, "Characters", "00 Haunted Mansion Characters.md"), "# Characters\n\n- [[Alistair Drevan]]\n")
    write(os.path.join(c, "Characters", "Party Notes.md"), "# Party notes the profile does not name\n")
    if readme:
        write(os.path.join(c, "README.md"), "# Own readme\n")
    for h in HEROES:
        write(os.path.join(c, "Characters", "Heroes", h + ".md"), f"# {h}\n\nPlayed by a player.\n")
    write(os.path.join(c, "Lairs", "01 Test Lair.md"), "# 01 Test Lair\n\n**Monster:** [[Banshee]]\n\n![[01 Test Lair map.webp]]\n\nThe heroes ([[Hero Alpha]]) enter.\n")
    write(os.path.join(c, "Lairs", "02 Windows Lair.md"), "# 02 Windows Lair\r\n\r\nA note saved with Windows line endings.\r\n", newline="")
    write(os.path.join(c, "Lairs", "03 Windows Hero Lair.md"), "# 03\r\n\r\n[[Hero Beta]] was here.\r\n", newline="")
    write_bytes(os.path.join(c, "Lairs", "images", "01 Test Lair map.webp"), b"RIFF\x00\x00\x00\x00WEBPVP8 fake")
    write(os.path.join(c, "Monsters", "Banshee.md"), BANSHEE)
    write(os.path.join(c, "Monsters", "Scarecrow.md"), SCARECROW)
    write(os.path.join(c, "Monsters", "Skeleton.md"), "# Skeleton\n\nSee [[Halloween Haunted Mansion/Lairs/01 Test Lair]].\n")
    write_bytes(os.path.join(c, "Monsters", "images", "Skeleton token.png"), b"\x89PNG\r\n\x1a\nfake")
    write(os.path.join(c, "NPCs", "Alistair Drevan.md"), NPC)
    write(os.path.join(c, "Villain", "Big Bad.md"), "# Big Bad\n\nLives in [[01 Test Lair]].\n")
    write(os.path.join(c, "Handouts", "Monster-List.md"), "| Door | Lair |\n|---|---|\n| 1 | [[01 Test Lair]] |\n")
    write_bytes(os.path.join(c, "Handouts", "Mansion Cover.webp"), b"RIFF\x00\x00\x00\x00WEBPVP8 cover")
    write(os.path.join(c, "Planning", "Views", "Heroes.base"), "filters: Halloween Haunted Mansion/Characters/Heroes\n")
    write(os.path.join(c, "Planning", "Views", "Lairs.base"), "filters: Halloween Haunted Mansion/Lairs\n")
    write(os.path.join(c, "Planning", "Views", "Monsters.base"), "filters: Halloween Haunted Mansion/Monsters\n")
    for f in PLANNING_KEEP:
        write(os.path.join(c, "Planning", f), f"# {f[:-3]}\n\nSee [[Banshee]] and [[Lair Scaling]].\n")
    write(os.path.join(c, "Planning", "Campaign Status.md"), f"# Status\n\nThe {SECRET} plan.\n")
    write(os.path.join(c, "Planning", "Sessions", "Session 01.md"), "# Session 01\n\n[[Hero Alpha]] did things.\n")
    write(os.path.join(c, "_raw", "export.md"), f"# Raw\n\n{SECRET}\n")
    write(os.path.join(c, "content", "room-scenes.json"), json.dumps({"rooms": {"01 Test Lair": {"player": "Dark."}}}))
    write(os.path.join(c, "Player Guide", "Player's Guide.md"), "# Player's Guide\n\nRead the [cover](../Handouts/Mansion%20Cover.webp). Heroes: [[Hero Alpha]].\n")
    write(os.path.join(c, "DM Secrets", "Dungeon Master's Guide.md"), "# Dungeon Master's Guide\n\n1. Declare all groups\n2. Roll\n"
          "See the [[DM Secrets/First-Time Dungeon Master Guide|first-time guide]] and [[Vault Validation]].\n")
    write(os.path.join(c, "DM Secrets", "First-Time Dungeon Master Guide.md"), "# First-Time Dungeon Master Guide\n\nBack to the [[Player's Guide]].\n")
    write(os.path.join(c, "Planning", "Vault Validation.md"), "# Vault Validation\n\n- [x] Links checked\n")
    write(os.path.join(c, "Planning", "Campaign Search Index.md"), "# Campaign Search Index\n\n- [Player's Guide](../Player%20Guide/Player's%20Guide.md)\n")
    return c


def guide_folders_vault(vault):
    """A vault in the newer layout: guides in Player Guide and DM Secrets, heroes under Characters/Heroes."""
    c = os.path.join(vault, "Winter Test")
    write(os.path.join(vault, ".obsidian", "app.json"), json.dumps({"userIgnoreFilters": ["x"]}))
    write(os.path.join(c, "00 Campaign Home.md"), "# Winter Test\n\nStart with the [Player Guide](Player%20Guide/Player%20Guide.md) and [[DM Secrets/DM Guide]].\n")
    write(os.path.join(c, "Player Guide", "Player Guide.md"), "# Player Guide\n\nWelcome.\n<!-- private:start -->\nThe twist is the mayor.\n<!-- private:end -->\nHave fun.\n")
    write(os.path.join(c, "DM Secrets", "DM Guide.md"), "# DM Guide\n\nBack to the [[Player Guide/Player Guide|player guide]]. See [[Vault Validation]].\n")
    write(os.path.join(c, "DM Secrets", "Drafts", "Draft.md"), "# Draft\n")
    write(os.path.join(c, "DM Secrets", "Rulebook.pdf"), "%PDF fake")
    write(os.path.join(c, "Lairs", "01 Bell Hall.md"), "# Bell Hall\n")
    write(os.path.join(c, "Monsters", "Frost Imp.md"), "# Frost Imp\n")
    write(os.path.join(c, "NPCs", "Baker.md"), "# Baker\n")
    write(os.path.join(c, "Villain", "Ice Witch.md"), "# Ice Witch\n")
    write(os.path.join(c, "Handouts", "Map.md"), "# Map\n")
    write(os.path.join(c, "Planning", "Vault Validation.md"), "# Vault Validation\n")
    write(os.path.join(c, "Planning", "Private Plans.md"), f"# Plans\n{SECRET}\n")
    write(os.path.join(c, "Planning", "Sessions", "Session 01.md"), "# Session\n")
    write(os.path.join(c, "Characters", "Heroes", "Hero Gamma.md"), "# Hero Gamma\n")
    write(os.path.join(c, "Characters", "Baker Apprentice.md"), "# Apprentice\n")
    return c


WINTER = "Winter Wonderland"
WINTER_PLANNING = ["Development Tracker.md", "First Session Acceptance.md", "Map Audit.md", "Monster Validation.md", "Runtime Events Accounting.md"]


def winter_vault(vault):
    """A vault laid out like the Winter Wonderland campaign's private vault: the pack's own folders as the repository holds
    them, with what stays private beside them (heroes, sessions, raw sources, rulebook PDFs, planning notes the profile does
    not name, a note marked private). Returns the campaign folder."""
    c = os.path.join(vault, WINTER)
    write(os.path.join(vault, ".obsidian", "app.json"), json.dumps({"userIgnoreFilters": ["Other/"]}))
    write(os.path.join(vault, "Rulebooks.md"), "# Rulebooks\n")
    write(os.path.join(c, "00 Campaign Home.md"), "# Winter Test Home\n\nStart with the [[Player Guide]] and the [[DM Guide]]. Maps: [[Map index]].\n")
    write(os.path.join(c, "README.md"), "# Winter Test\n\n![Village](Artwork/Village.png)\n\n[Player Guide](Player%20Guide/Player%20Guide.md)\n")
    write(os.path.join(c, "campaign.json"), json.dumps({"version": 1, "id": "winter-test", "title": "Winter Test", "visionAtStart": True}) + "\n")
    write_bytes(os.path.join(c, "Artwork", "Village.png"), b"\x89PNG\r\n\x1a\nvillage")
    write_bytes(os.path.join(c, "Artwork", "Tokens", "Frost", "Frost Imp - Token - 512.webp"), b"RIFF\x00\x00\x00\x00WEBPVP8 token")
    write(os.path.join(c, "Characters", "00 Winter Test Characters.md"), "# Characters\n\n- [[Old Elf]]\n")
    write(os.path.join(c, "Characters", "Old Elf.md"), "# Old Elf\n\nHe called the heroes: [[Hero Alpha]].\n")
    for h in HEROES:
        write(os.path.join(c, "Characters", "Heroes", h + ".md"), f"# {h}\n\nPlayed by a player.\n")
    write(os.path.join(c, "DM Secrets", "DM Guide.md"), "# DM Guide\n\nRun [[00 Frost Hall]] first.\n<!-- private:start -->\nThe table's own house rule.\n<!-- private:end -->\nThen the [[Frost Imp]].\n")
    write(os.path.join(c, "DM Secrets", "Table Notes.md"), "---\nprivate: true\n---\n# Table notes\n")
    write(os.path.join(c, "Feats", "Winter Feat.md"), "# Winter Feat\n")
    write(os.path.join(c, "Lairs", "00 Frost Hall.md"), "# 00 Frost Hall\n\n![[00 Frost Hall map.webp]]\n\n**Monster:** [[Frost Imp]]\n")
    write_bytes(os.path.join(c, "Lairs", "images", "00 Frost Hall map.webp"), b"RIFF\x00\x00\x00\x00WEBPVP8 hall")
    write(os.path.join(c, "Library", "Book of Snow.md"), "# Book of Snow\n\n![[Book of Snow cover.png]]\n")
    write_bytes(os.path.join(c, "Library", "images", "Book of Snow cover.png"), b"\x89PNG\r\n\x1a\ncover")
    write(os.path.join(c, "Library", "Scanned Book.pdf"), "%PDF fake")
    write(os.path.join(c, "Library", "Rulebooks", "Core.pdf"), "%PDF fake")
    write(os.path.join(c, "Locations", "Frost Hall", "Frost Hall - Area Events.md"), "# Frost Hall: area events\n\n- [[00 Frost Hall]]\n")
    write(os.path.join(c, "Magic", "Snow Magic.md"), "# Snow Magic\n")
    write(os.path.join(c, "Maps", "Map index.md"), "# Map index\n\n- [[00 Frost Hall]]\n")
    write(os.path.join(c, "Mechanics", "Travel.md"), "# Travel\n")
    write(os.path.join(c, "Monsters", "Frost Imp.md"), "# Frost Imp\n\n![[Frost Imp token.webp]]\n")
    write_bytes(os.path.join(c, "Monsters", "images", "Frost Imp token.webp"), b"RIFF\x00\x00\x00\x00WEBPVP8 imp")
    write(os.path.join(c, "NPCs", "Baker.md"), "# Baker\n")
    write(os.path.join(c, "Player Guide", "Player Guide.md"), "---\naudience: player\n---\n# Player Guide\n\nBring dice.\n")
    write(os.path.join(c, "Relics", "Snow Globe.md"), "# Snow Globe\n")
    write(os.path.join(c, "Storyline", "Opening scene.md"), "# Opening scene\n")
    write(os.path.join(c, "Templates", "00 Winter Template Index.md"), "# Templates\n\n- Session: [[ ]]\n")
    write(os.path.join(c, "content", "area-events.json"), json.dumps({"version": 1, "areas": []}) + "\n")
    write(os.path.join(c, "content", "monster-profiles", "Frost Imp.json"), json.dumps({"version": 1, "name": "Frost Imp"}) + "\n")
    write(os.path.join(c, "content", "map-configs", "00-frost-hall.json"), json.dumps({"version": 1}) + "\n")
    for f in WINTER_PLANNING:
        write(os.path.join(c, "Planning", f), f"# {f[:-3]}\n")
    write(os.path.join(c, "Planning", "Private Plans.md"), f"# Plans\n\nThe {SECRET} plan.\n")
    write(os.path.join(c, "Planning", "Sessions", "Session 01.md"), "# Session 01\n\n[[Hero Alpha]] did things.\n")
    write(os.path.join(c, "_raw", "export.md"), f"# Raw\n\n{SECRET}\n")
    return c


def scrub_file(folder, words=(SECRET,)):
    p = os.path.join(folder, "scrub.txt")
    write(p, "# forbidden words, one per line\n" + "".join(w + "\n" for w in words))
    return p


def tree(root):
    """{relative path: bytes} for every file, plus every folder as 'path/': None, to compare two exports exactly."""
    out = {}
    for d, dirs, files in os.walk(root):
        rel = os.path.relpath(d, root).replace(os.sep, "/")
        if rel != ".":
            out[rel + "/"] = None
        for f in files:
            with open(os.path.join(d, f), "rb") as fh:
                out[(f if rel == "." else rel + "/" + f)] = fh.read()
    return out
