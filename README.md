# Freedoom in the browser

**Play: https://the-caffeinated-coder.github.io/freedoom-web/**

[Freedoom](https://freedoom.github.io/) Phase 1 and Phase 2 (0.13.0), on the Chocolate Doom engine compiled to WebAssembly. It runs on a desktop or a phone, saves in the browser, and loads nothing from other sites. No ads, no trackers, no accounts.

- **Phase 1:** four episodes of nine maps. **Phase 2:** 32 maps in one campaign.
- **Your own WAD:** load DOOM.WAD, DOOM2.WAD, TNT.WAD, PLUTONIA.WAD or the shareware DOOM1.WAD from the title screen. The browser reads it; nothing is uploaded.
- **Touch controls:** a stick under the left thumb, drag to turn on the right, FIRE, USE, WPN, MAP and MENU.
- **Small:** each game file is gzipped to about 10 MB and the engine to under 1 MB (590 KB). Both are kept in the browser's Cache Storage, so a second visit downloads almost nothing.
- **Music** comes from Chocolate Doom's emulated OPL (FM synth) chip, as on a 90s sound card.

## Layout

```
site/                 what GitHub Pages publishes
  index.html          the landing page (the game embedded, controls, credits)
  play.html, js/      the game page: title screen, loading, touch controls, saves
  engine/             the built engine: engine.js and engine.wasm.gz (GPL-2.0)
  wads/               Freedoom 0.13.0, gzipped, with its licence and credits (BSD 3-clause)
engine/               the engine's source: cloudflare/doom-wasm with our changes (CHANGES-freedoom-web.md)
tools/build.sh        builds engine/ into site/engine/
tools/seed-ports.sh   fetches the SDL2 ports emscripten 3.1.6 needs, from their git tags
tools/stamp.py        cache-busting versions in play.html and play.js
tools/page-shots.py   the landing page's screenshots; tools/make-og.py its link preview
tests/play.py         headless checks of the game page; tests/site.py of the landing page
```

## Building the engine

Ubuntu 24.04 (the same as the `build` workflow):

```bash
sudo apt-get install -y emscripten automake autoconf libtool
tools/build.sh
```

It writes `site/engine/engine.js` and `engine.wasm.gz` and stamps the new version into `site/js/play.js`. The `build` workflow runs the same script on every change to `engine/` or `tools/` and checks that the result matches what's committed.

The Freedoom files are the release zip's `freedoom1.wad` and `freedoom2.wad`, gzipped with `gzip -9 -n`. SHA-256 of the unpacked WADs:

```
7323bcc168c5a45ff10749b339960e98314740a734c30d4b9f3337001f9e703d  freedoom1.wad
a8772e088847032510d97ba2312406a6998f21cbab44d4ff10696faa9c0ecd4b  freedoom2.wad
```

## Testing

```bash
python3 tests/play.py out/    # both games load, menus, a new game, walking, saving, touch
python3 tests/site.py out/    # the landing page at 1366, 820 and 390 px
```

Both need Python Playwright and Chrome (`CHROME=/path`, default `/usr/bin/google-chrome`).

## Licences

- The engine, `engine/` and `site/engine/`: GNU GPL version 2 (`engine/COPYING.md`). Chocolate Doom by Simon Howard and contributors; the WebAssembly port by Cloudflare.
- Freedoom, `site/wads/`: BSD 3-clause (`site/wads/COPYING-freedoom.txt`), by the Freedoom contributors.
- The pages and tools: MIT (`LICENSE`), Charles Kase.
- Press Start 2P, `site/fonts/`: SIL Open Font License 1.1.

Not affiliated with or endorsed by id Software, ZeniMax Media or the Freedoom project. DOOM is a registered trademark of ZeniMax Media Inc.
