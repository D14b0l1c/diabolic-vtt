# Character Builder as one file

The [Character Builder](character-builder.md) page as a single HTML file, about 1.3 MB (0.4 MB compressed). It needs no server, no Docker and no internet: open it in a browser, make a hero, and choose **Save as file**. In a game, **Load a saved hero**, then **Bring in a hero file or sheet PDF**, takes that file.

Heroes are kept in the browser that opened the file, apart from those of a server's own page. Some browsers keep them for that file in that folder only, and some phones do not open an HTML file with its scripts, so save each hero as a file.

## Making the file

```
node tools/distribution/build-character-file.js dist
```

It writes `diabolic-vtt-character-builder-<version>.html` and prints its size and SHA-256. The same source always gives the same bytes.

The tool puts the page's own style and scripts, the rules engine as the server sends it, and the free rules lists into the page. A new script in `characters.html` comes along by itself; anything else the page starts to load makes the tool stop. The file carries a content security policy that lets it fetch nothing, and the MIT license and the SRD 5.1 credit are inside.

## Checked

2026-12-28, Chromium, opened from the disk at desktop and phone size: a level 5 wizard with a picture was made, saved as a file, deleted, brought back and opened again; a character sheet PDF came in; nothing was requested from a network. The file was accepted by a server, and had the same hero in it as one made on the server's own page. Not checked: Firefox, Safari, and real phones.

Test: `node --test app/tests/character-builder-file.test.js`.
