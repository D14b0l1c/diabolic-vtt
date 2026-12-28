Put the campaigns you want to offer in this folder, each in a folder of its own:

  packs/winter-wonderland/00 Campaign Home.md
  packs/winter-wonderland/campaign.json
  ...

The installer beside this folder does it for you: sh dvtt help, or dvtt.ps1 on Windows.
By hand: unpack a campaign ZIP here and it is already right: the ZIP holds that one folder.
Then run:  docker compose restart

With no campaign here the tabletop starts all the same. You can import or make one on the DM dashboard.
To stop offering a campaign, move its folder out of here and restart. Games already started keep their own copy.
Do not delete this folder: the tabletop does not start without it.
