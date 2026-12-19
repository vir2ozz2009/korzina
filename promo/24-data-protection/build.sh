#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p frames out assets
if [[ ! -e node_modules && -d ../../node_modules ]]; then ln -s ../../node_modules node_modules; fi
node capture.mjs
node review.cjs
python3 music.py
node render.cjs | ffmpeg -hide_banner -loglevel error -y -f image2pipe -framerate 30 -vcodec png -i pipe:0 \
 -i frames/track.wav -c:v libx264 -preset veryfast -crf 17 -pix_fmt yuv420p -c:a aac -b:a 160k -t 24.2 -movflags +faststart out/Korzina-24.mp4
node storyboard.cjs
