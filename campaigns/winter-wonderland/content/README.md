---
visibility: dm-only
---
# Winter Wonderland Room & Event Data

**DM reference · VTT integration pending**

Find the campaign notes that define what heroes see, what can happen in each location, and what to record before they leave. Use the linked notes to prepare and run the adventure manually.

| Start here | What it covers |
| --- | --- |
| [Locations](../Locations/00%20Winter%20Wonderland%20Locations.md) | The village, Sanctum, five districts, Crown of Eternal Frost, and finale |
| [Area Events](../Locations/Area%20Events%20Index.md) | The 128 authored events, their triggers, checks, outcomes, and whether they repeat |
| [Maps](../Maps/Map%20index.md) | Map artwork, battle-map plans, and setup status |
| [Library rolls](../Library/Library%20Discovery%20Roll.md) | The manuscript discovery roll and how to handle inaccessible books and duplicates |
| [Encounters](../Mechanics/Campaign%20Encounter%20and%20Advancement%20Budget.md) | Creature groups, scaling, and advancement |
| [Campaign progress](../Storyline/Campaign%20Chapters.md) | Required chapter steps, optional objectives, and milestones |

## At the table

Let the heroes choose where to go. Open the location and use its events when the party takes the relevant action or meets the stated conditions. For example, **The Silent Decorations** offers a check when the heroes investigate the fading enchantments. Record the result so a return visit reflects what they already learned.

## First data file

[Area event data](area-events.json) indexes 28 events across Winter Wonderland Village and the Archives of Eternal Winter. Each area points to its source note. The event entries include the original ID, title, event context, DM trigger, and authored read-aloud where available.

This is campaign data for the DM. The trigger and context describe when an event applies. The source note gives the full checks, timing, effects, and persistence rules. Show read-aloud to players only when the DM reveals the event. The VTT has yet to load this file.

## Planned VTT data

| Data | What it will describe |
| --- | --- |
| Room scenes and map setups | Player descriptions, DM notes, entrances, routes, doors, lights, and what each hero can see |
| Events and checks | Remaining areas, plus runtime controls for event availability, rolls, reveals, and outcomes |
| Encounters and roll tables | Creature profiles, placements, and the campaign's existing local dice procedures |
| Campaign progress | Resolved events, guardian outcomes, relic recovery, manuscript discoveries, and leystone restoration |

Use the existing event IDs in the data so a saved game can recognize completed events. Show room and event names at the table. The linked campaign notes define the rules.

[Campaign Home](../00%20Campaign%20Home.md) · [Development Tracker](../Planning/Development%20Tracker.md)
