#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p frames out
for root in .. ../.. ../../..; do
  if [[ ! -e node_modules && -d "$root/node_modules" ]]; then
    ln -s "$root/node_modules" node_modules
    break
  fi
done
python3 - <<'PY'
from hashlib import sha256
from pathlib import Path
for line in Path("assets.sha256").read_text().splitlines():
    checksum, file = line.split("  ")
    if not Path(file).is_file() or sha256(Path(file).read_bytes()).hexdigest() != checksum:
        raise SystemExit("Нужен файл " + file + " из Korzina-21B-v7-Source.zip")
PY
node review.cjs
python3 music.py
node render.cjs | python3 movie.py | ffmpeg -loglevel warning -y -f rawvideo -pixel_format rgb24 \
  -video_size 1080x1920 -framerate 30 -i pipe:0 -i frames/track.wav \
  -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 160k -t 53.6 -movflags +faststart out/Korzina-21B-v7.mp4
ffmpeg -loglevel error -i out/Korzina-21B-v7.mp4 -vf "$(python3 grid.py --filter)" -fps_mode passthrough -pix_fmt rgb24 -f rawvideo - | python3 grid.py
python3 - <<'PY'
import json, subprocess
from PIL import Image

film = "out/Korzina-21B-v7.mp4"
probe = subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", film])
streams = {s["codec_type"]: s for s in json.loads(probe)["streams"]}
video, audio = streams["video"], streams["audio"]
assert (video["width"], video["height"], int(video["nb_frames"])) == (1080, 1920, 1608)
assert video["codec_name"] == "h264" and video["avg_frame_rate"] == "30/1"
assert audio["codec_name"] == "aac" and audio["channels"] == 2 and int(audio["sample_rate"]) == 48000
assert all(abs(float(stream["duration"]) - 53.6) < 1 / 30 for stream in (audio, video))
with Image.open("out/Korzina-21B-v7-Storyboard.png") as image:
    image.verify()
print(f"OK · {film} · 1608 frames · 53.6 s")
PY
