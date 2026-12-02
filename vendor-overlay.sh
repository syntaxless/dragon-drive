#!/bin/sh
# Refreshes vendor/video-overlay/ from Video Overlay's widget module (syntaxless/video-overlay, src/lib.ts).
# Pass the path of a video-overlay checkout (default ../video-overlay); it is built there and the file copied here.
# Then run sh build.sh and commit. Never edit vendor/video-overlay/video-overlay.js by hand.
set -e
cd "$(dirname "$0")"
src="${1:-../video-overlay}"
(cd "$src" && npm ci --silent && npm run build:lib --silent)
mkdir -p vendor/video-overlay
cp "$src/dist/lib/video-overlay.js" "$src/LICENSE" vendor/video-overlay/
head -1 vendor/video-overlay/video-overlay.js
