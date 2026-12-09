#!/usr/bin/env bash
set -euo pipefail
umask 077
root="$(git rev-parse --show-toplevel)"
cd "$root"
asset_dir="${1:?Укажите приватный каталог проверенного комплекта}"
(cd "$asset_dir" && sha256sum --quiet -c SHA256SUMS.txt)
node --input-type=module - "$asset_dir" <<'JS'
import { readFile } from 'node:fs/promises';
import { verifyBundle } from './scripts/demo-presentation/import.mjs';
const content = JSON.parse(await readFile('docs/tasks/DEMO-PRESENTATION-content.json', 'utf8'));
const bundle = await verifyBundle(process.argv[2], content);
console.log(`Verified ${bundle.assets.length} original PNGs; data candidate ${bundle.version}`);
JS
base=server/modules/seller-catalog/demo-presentation
spec="$base.local.test.ts"
media="$base.local-media.json"
if [[ -e "$spec" || -e "$media" ]]; then
  echo "Временные пути уже заняты" >&2
  exit 1
fi
trap 'rm -f -- "$spec" "$media"' EXIT
cp docs/tasks/demo-presentation/batch-rehearsal.test.ts.txt "$spec"
python3 - "$asset_dir" "$media" <<'PY'
import base64
import io
import json
import sys
from pathlib import Path

from PIL import Image

root, dest = map(Path, sys.argv[1:])
files = json.loads((root / 'manifest.json').read_text())['assets']
result = {}
for asset in files:
    path = asset['path']
    with Image.open(root / path) as image:
        image.thumbnail((120, 120))
        output = io.BytesIO()
        image.save(output, 'PNG', optimize=True)
        result[path] = base64.b64encode(output.getvalue()).decode()
dest.write_text(json.dumps(result))
PY
node node_modules/vitest/vitest.mjs run --project api "$spec"
