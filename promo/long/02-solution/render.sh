#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p frames audio out
node music.cjs audio/music.wav
node effects.cjs
node check.cjs
node render.cjs | ffmpeg -loglevel error -y -f rawvideo -pixel_format rgb24 -video_size 1080x1920 -framerate 30 -i pipe:0 -i frames/mix.wav -c:v libx264 -preset fast -crf 17 -pix_fmt yuv420p -c:a aac -b:a 160k -t 102 -movflags +faststart out/Korzina-Long-02-v5.mp4
ffmpeg -loglevel error -i out/Korzina-Long-02-v5.mp4 -vf "$(node board.cjs --filter)" -fps_mode passthrough -pix_fmt rgb24 -f rawvideo - | node board.cjs
ffmpeg -loglevel error -y -i out/Korzina-Long-02-v5.mp4 -vf scale=720:1280:flags=lanczos -c:v libx264 -crf 21 -preset fast -force_key_frames 64 -c:a copy -movflags +faststart out/Korzina-Long-02-v5-Mobile.mp4
ffmpeg -loglevel error -y -ss 64 -i out/Korzina-Long-02-v5-Mobile.mp4 -c copy -movflags +faststart out/Korzina-Long-02-v5-Ending.mp4
