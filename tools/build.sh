#!/bin/bash
# Build the engine into site/engine/ with Ubuntu 24.04's emscripten (apt: emscripten 3.1.6~dfsg).
# The same script runs locally and in .github/workflows/build.yml.
#   sudo apt-get install -y emscripten automake autoconf libtool
#   tools/build.sh
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
# A fixed build path: SDL's sources embed their own paths, so the same path everywhere
# (here and in the build workflow) gives the same engine, byte for byte.
B=/tmp/freedoom-web-build; mkdir -p "$B"
# Debian freezes emscripten's cache; use our own so the SDL ports can be built.
export EM_CONFIG="$B/em-config"
sed -e 's/^FROZEN_CACHE = True.*/FROZEN_CACHE = False/' /usr/share/emscripten/.emscripten > "$EM_CONFIG"
printf "\nCACHE = '%s'\n" "$B/emcache" >> "$EM_CONFIG"
[ -d "$B/emcache/sysroot" ] || cp -r /usr/share/emscripten/cache "$B/emcache"
"$ROOT/tools/seed-ports.sh" "$B/emcache" 2>&1 | grep -v "detached\|^ \|^$\|switch\|Or undo\|Turn off\|Note:\|state without\|do so\|If you want\|changes and"
# Build from a copy so engine/ stays as committed.
rm -rf "$B/src"; cp -r "$ROOT/engine" "$B/src"
cd "$B/src"
autoreconf -fi >/dev/null 2>&1
ac_cv_exeext=".js" emconfigure ./configure --host=none-none-none >/dev/null
# Only the game and its libraries: the opl/ and textscreen/ examples are .html programs, and
# Ubuntu's emscripten 3.1.6 can't minify HTML (it passes htmlmin a list), so they'd fail.
J=-j"$(nproc)"
emmake make $J -C textscreen/fonts >/dev/null
emmake make $J -C textscreen libtextscreen.a >/dev/null
emmake make $J -C opl libopl.a >/dev/null
emmake make $J -C pcsound libpcsound.a >/dev/null
emmake make $J -C src/doom >/dev/null
emmake make $J -C src EXEEXT=.js websockets-doom.js >/dev/null
mkdir -p "$ROOT/site/engine"
cp src/websockets-doom.js "$ROOT/site/engine/engine.js"
gzip -9 -n -c src/websockets-doom.wasm > "$ROOT/site/engine/engine.wasm.gz"
python3 "$ROOT/tools/stamp.py" "$ROOT/site" "$B/src/src/websockets-doom.wasm"
ls -la "$ROOT/site/engine"
