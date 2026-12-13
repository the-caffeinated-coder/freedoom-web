# Changes in this copy

This is [cloudflare/doom-wasm](https://github.com/cloudflare/doom-wasm) at `65e0d3a` (2024-09-19), a WebAssembly port of [Chocolate Doom](https://github.com/chocolate-doom/chocolate-doom), changed for freedoom-web on 2026-12-12 by The Caffeinated Coder. It stays under the GNU GPL version 2 (`COPYING.md`). Each change is marked `freedoom-web` in the source.

- **`configure.ac`**, the Emscripten flags:
  - no source maps, debug info (`-g0`), `SAFE_HEAP` or `STACK_OVERFLOW_CHECK` (debugging aids that slow the game down or bloat it)
  - memory starts at 96 MB and may grow
  - SDL_mixer without Ogg Vorbis (`SDL2_MIXER_FORMATS=[]`); the music is the OPL synth
  - `INVOKE_RUN=0`, `FS` exported, and `-lidbfs.js` for saved games in IndexedDB
- **`src/i_main.c`**: `web_main()`, an exported way in for the page. Ubuntu's emscripten 3.1.6 comes with clang 15, which renames `main(argc, argv)`, so the build had no `main` export for `callMain`.
- **`src/doom/d_main.c`**: `web_key()`, `web_turn()`, `web_state()` and `web_savecfg()`, for the page's touch controls and for saving settings when the tab is hidden.
- **`opl/opl.c`**: `OPL_Delay()` yields to the browser (`emscripten_sleep`) instead of waiting on a condition variable. With one thread, the OPL timer only runs inside the audio callback, so the old wait never ended. It gives up after half a second, so a game whose audio is blocked still starts, silently.
- **`src/doom/m_menu.c`** (2026-12-12, later): saving into an empty slot fills in the map's name (`E1M3`, `MAP07`), as Chocolate Doom already did for a joypad, so a touch screen with no keyboard can save with OK. A keyboard can backspace over it and type its own.
- **Removed:** `.github/` (upstream's own CI settings, which do nothing in a subfolder).

Build it with `tools/build.sh` at the top of the repo.
