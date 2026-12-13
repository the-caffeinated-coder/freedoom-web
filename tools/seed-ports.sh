#!/bin/bash
# Seed Emscripten 3.1.6's ports cache from the exact git tags it pins.
# Why: GitHub regenerated its archive zips, so the sha512 hashes baked into
# Debian/Ubuntu's emscripten 3.1.6 no longer match and the port fetch fails.
# Cloning the same tag gives the same source tree. Usage: seed-ports.sh <EM_CACHE>
set -euo pipefail
C="${1:?EM_CACHE dir}"; P="$C/ports"; mkdir -p "$P"
seed() { # name repo tag subdir
  local name=$1 repo=$2 tag=$3 sub=$4 url="https://github.com/$2/archive/$3.zip"
  if [ -f "$P/$name/.emscripten_url" ] && [ "$(cat "$P/$name/.emscripten_url")" = "$url" ]; then echo "ok $name"; return; fi
  rm -rf "$P/$name"; mkdir -p "$P/$name"
  git clone -q --depth 1 --branch "$tag" "https://github.com/$repo" "$P/$name/$sub"
  rm -rf "$P/$name/$sub/.git"; echo "$url" > "$P/$name/.emscripten_url"; echo "seeded $name @ $tag"
}
seed sdl2       libsdl-org/SDL               release-2.0.20 SDL-release-2.0.20
seed sdl2_mixer emscripten-ports/SDL2_mixer  release-2.0.2  SDL2_mixer-release-2.0.2
seed sdl2_net   emscripten-ports/SDL2_net    version_2      SDL2_net-version_2
