#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p frames out assets
if [[ ! -e node_modules && -d ../../node_modules ]]; then ln -s ../../node_modules node_modules; fi
if [[ ! -s assets/orders0.webp || ! -s assets/orders1.webp || ! -s assets/orders2.webp ]]; then
  node capture.mjs
  for i in 0 1 2; do
    ffmpeg -hide_banner -loglevel error -y -i "assets/orders$i.png" -c:v libwebp -lossless 1 "assets/orders$i.webp"
  done
fi
if [[ -f assets.sha256 ]]; then shasum -a 256 -c assets.sha256; fi
node review.cjs
python3 music.py
node render.cjs | ffmpeg -hide_banner -loglevel error -y -f image2pipe -framerate 30 -vcodec png -i pipe:0 \
 -i frames/track.wav -c:v libx264 -preset veryfast -crf 17 -pix_fmt yuv420p -c:a aac -b:a 160k -t 33 -movflags +faststart out/Korzina-24-v2-FullHD.mp4
ffmpeg -hide_banner -loglevel error -y -i out/Korzina-24-v2-FullHD.mp4 -vf scale=720:1280:flags=lanczos -c:v libx264 -pix_fmt yuv420p -crf 21 -c:a copy -movflags +faststart out/Korzina-24-v2-Mobile.mp4
(cd out && zip -q -j Korzina-24-v2-FullHD.zip Korzina-24-v2-FullHD.mp4)
node storyboard.cjs
