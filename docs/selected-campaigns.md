# Run a server with only the campaigns you pick

The [getting started guide](getting-started.md) downloads the source with every campaign and builds the application from it. This page is the other way: a ready-made application image and only the campaign ZIPs you choose. It needs Docker, and no source code.

**No image and no campaign ZIP is published yet.** Until one is, a maintainer makes both from a checkout ([below](#make-the-files)). For everybody else, the getting started guide is the way to install.

Someone who only wants to play in a friend's game installs nothing: they open the host's address.

## Set it up

By hand, as here, or with the [installer](installer.md).

1. Put the `distribution` folder where you want to keep it. Commands below run inside it.
2. Copy `.env.example` to `.env` and set `DVTT_IMAGE` to the image you were given. Set `DVTT_PASSPHRASE` too if you want the DM dashboard to ask for one.
3. Unpack the campaign ZIPs you want into `packs/`. Each makes one folder, for example `packs/winter-wonderland/`. None at all is fine: import or make a campaign on the dashboard later.
4. Start it, then open [http://localhost:30000](http://localhost:30000):

   ```
   docker compose up -d
   ```

`docker compose down` stops it. Your games stay in the Docker volume `diabolic-vtt-data`. Never use `docker compose down -v`: it deletes them. To keep them safe, and before every update: [Back up, update and go back](ready-made-backup.md).

## Change the campaigns

The [installer](installer.md) does this with one command: it checks the files, shows a plan first and can go back. By hand:

| To | Do this, then `docker compose restart` |
|---|---|
| Add one | Unpack its ZIP into `packs/` |
| Stop offering one | Move its folder out of `packs/` |
| Update one | Move the old folder out, then unpack the new ZIP. Do not unpack over the old folder: files the new version dropped would stay |

A game already started is not changed by any of this: it has its own copy of its campaign. Keep old folders outside `packs/`, because every folder in it is offered as a campaign.

## Move from the source version

Both use the same data volume, so your games, heroes and own campaigns are there afterwards. Back up first ([upgrade guide](upgrade-guide.md)).

1. In the old project folder run `docker compose down` (without `-v`).
2. Set up the new folder as above, with the campaigns you had, and start it. Use an image that is not older than the version you ran.

Docker may say that the volume was created by another project; that is expected. Local AI models are not carried over and are downloaded again.

To go back, run `docker compose down` in the new folder and `docker compose up -d --build` in the old one. The two never run at once: they have the same container name, so that two servers do not write to one volume. For a second, separate server, give it its own `DVTT_PORT`, `DVTT_NAME` and `DVTT_DATA_VOLUME` in `.env`.

## Make the files

From a clean checkout:

```sh
docker build --build-arg GIT_COMMIT=$(git rev-parse --short=12 HEAD) --build-context licenses=. -t diabolic-vtt:local app
docker save -o <folder>/diabolic-vtt-image.tar diabolic-vtt:local     # only to carry it to another computer: docker load -i there
node tools/distribution/build-packs.js --out <folder>
```

Then set `DVTT_IMAGE=diabolic-vtt:local`. A saved image runs on computers with the same kind of processor as the one it was built on.
