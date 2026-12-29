# Campaign downloads

Each official campaign can be built as a ZIP of its own, for someone who has the application already or only wants the adventure. For now a maintainer builds them; none is published. [Release downloads](release-downloads.md) puts them together with the setup files. The monsters alone are [monster downloads](monster-downloads.md).

## Build them

From a checkout with nothing uncommitted:

```sh
node tools/distribution/build-packs.js --out <folder outside the repository>
node tools/distribution/build-packs.js --out <folder> --pack winter-wonderland     # only this one; repeat --pack for more
```

The official campaigns are the packs `docker-compose.yml` mounts under `/packs`. The output folder gets one `<id>.zip` for each, and `packs.json`.

- **A ZIP** holds one folder named by the campaign's id. In it is the campaign as the repository has it, a `campaign.json` when it has none (every feature on, and vision on at the start, which is how such a pack plays), and the licence notices in `licenses/`. `LICENSE` and `LICENSE-CONTENT` get a `.txt` ending there, because a campaign may not hold a file without one.
- **`packs.json`** names the commit, and for each campaign its id, title, ruleset, pack schema, file, download and unpacked size, number of files, SHA-256, fingerprint, licence notices and any file left out.

The same commit gives the same bytes on every computer and at any time. That was compared between Node 22 and 24 and in three time zones; another Node line may compress differently.

Before a ZIP is kept it is imported into a temporary library and unpacked into a temporary packs folder, and must be the same campaign both ways. Nothing is written when:

- the repository has a change that is not committed, or a campaign folder has a file git does not know (`--allow-changes` builds all the same and records it in `packs.json`);
- a file would be left out that is not in the accepted list ([distribution inventory](distribution-inventory.md));
- the output folder already holds a file of that name, or lies inside the repository.

## Use one

To run a server that offers only the campaigns you pick, without the source code, see [selected campaigns](selected-campaigns.md).

| To | Do this | What you get |
|---|---|---|
| Add it to a server's own campaigns | On the DM dashboard: **Create or import**, then **Import a campaign** | An editable copy in the data volume. A later download does not change it. |
| Offer it read only | Unpack it into the folder mounted as `/packs`, so that `/packs/<id>/00 Campaign Home.md` exists, and restart | A campaign beside the others. Replacing the folder changes new games only. |
| Read it | Unpack it anywhere | A folder of Markdown notes and pictures |

Use one way, not both: the two are listed as separate campaigns. A game already started keeps its own copy of the campaign ([DM dashboard](dm-dashboard.md)).
