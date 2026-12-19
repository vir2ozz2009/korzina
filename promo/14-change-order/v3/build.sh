#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p frames out
if [[ ! -e node_modules && -d ../../../node_modules ]]; then
  ln -s ../../../node_modules node_modules
fi
(cd .. && python3 - <<'PY'
from hashlib import sha256
from pathlib import Path
for line in Path("assets.sha256").read_text().splitlines():
    checksum, file = line.split("  ")
    if not Path(file).is_file() or sha256(Path(file).read_bytes()).hexdigest() != checksum:
        raise SystemExit("Нужен файл " + file + " из папки assets в Korzina-14-v3-Source.zip")
PY
)
node review.cjs
python3 music.py
node render.cjs | python3 ../movie.py 1200 | ffmpeg -loglevel warning -y -f rawvideo -pixel_format rgb24 \
  -video_size 1080x1920 -framerate 30 -i pipe:0 -i frames/track.wav \
  -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 160k -t 40 -movflags +faststart out/Korzina-14-v3.mp4
ffmpeg -loglevel error -i out/Korzina-14-v3.mp4 -vf "$(python3 grid.py --filter)" -fps_mode passthrough -pix_fmt rgb24 -f rawvideo - | python3 grid.py
ffmpeg -loglevel error -y -i out/Korzina-14-v3.mp4 -vf scale=540:960:flags=lanczos \
  -c:v libx264 -crf 20 -pix_fmt yuv420p -c:a copy -movflags +faststart out/Korzina-14-v3-Mobile.mp4
