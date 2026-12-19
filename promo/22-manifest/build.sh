#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p frames out check
if [[ ! -e node_modules && -d ../../node_modules ]]; then ln -s ../../node_modules node_modules; fi
node review.cjs
python3 music.py
node render.cjs | ffmpeg -v warning -y -f rawvideo -pixel_format rgb24 -video_size 1080x1920 -framerate 30 -i pipe:0 \
  -i frames/track.wav -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 160k -t 40 -movflags +faststart out/Korzina-22-v2-FullHD.mp4
ffmpeg -y -v error -i out/Korzina-22-v2-FullHD.mp4 -vf "$(node board.cjs --filter)" -fps_mode passthrough -start_number 0 frames/still%d.png
node board.cjs --names
node board.cjs
ffmpeg -y -v error -i out/Korzina-22-v2-FullHD.mp4 -vf scale=720:1280:flags=lanczos -c:v libx264 -crf 21 -pix_fmt yuv420p -c:a copy -movflags +faststart out/Korzina-22-v2-Mobile.mp4
(cd out && zip -X -q Korzina-22-v2-FullHD.zip Korzina-22-v2-FullHD.mp4)
