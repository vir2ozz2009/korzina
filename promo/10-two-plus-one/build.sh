#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p frames out
if [[ ! -e node_modules && -d ../../node_modules ]]; then
  ln -s ../../node_modules node_modules
fi
python3 - <<'PY'
from hashlib import sha256
from pathlib import Path
for name in ("buy", "gift", "review"):
    path = Path("assets") / (name + ".webp")
    if not path.is_file():
        raise SystemExit("Нужен снимок продавца " + str(path))
for line in Path("assets.sha256").read_text().splitlines():
    checksum, file = line.split("  ")
    if not Path(file).is_file() or sha256(Path(file).read_bytes()).hexdigest() != checksum:
        raise SystemExit("Нужен файл " + file + " из папки assets")
PY
node review.cjs
python3 music.py
node render.cjs | python3 movie.py | ffmpeg -loglevel warning -y -f rawvideo -pixel_format rgb24 \
  -video_size 1080x1920 -framerate 30 -i pipe:0 -i frames/track.wav \
  -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 160k -t 33 -movflags +faststart out/Korzina-10-v3.mp4
ffmpeg -loglevel error -i out/Korzina-10-v3.mp4 -vf "$(python3 grid.py --filter)" -fps_mode passthrough -pix_fmt rgb24 -f rawvideo - | python3 grid.py
