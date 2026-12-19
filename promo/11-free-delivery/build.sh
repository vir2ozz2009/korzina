#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p frames out
node review.cjs
python3 music.py
node render.cjs | ffmpeg -nostdin -loglevel error -y -f rawvideo -pix_fmt rgb24 -s 1080x1920 -r 30 -i pipe:0 \
  -i frames/track.wav -vcodec libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 160k -t 24 -movflags +faststart out/Korzina-11-v2.mp4
ffmpeg -nostdin -loglevel error -y -i out/Korzina-11-v2.mp4 -vf "$(node storyboard.cjs --filter)" -fps_mode passthrough frames/s%02d.png
node storyboard.cjs
