#!/usr/bin/env bash
# Optional. Build a fresh set of input screens without touching any captured takes.
set -euo pipefail
cd "$(dirname "$0")"
revision=ec654a425ee659d01bfd7bcde787d8f102e1a85f
repo="${KORZINA:-../..}"
git -C "$repo" cat-file -e "$revision^{commit}"
for dep in node_modules ../../node_modules; do
  if [[ -d "$dep" ]]; then modules="$(cd "$dep" && pwd -P)"; break; fi
done
: "${modules:?Install project dependencies first}"
mkdir -p frames
root="$(mktemp -d "$PWD/frames/capture.XXXXXXXX")"
ln -s "$modules" "$root/node_modules"
cp pack.cjs input/granola.jpg "$root"
mkdir -p "$root/assets"
cp assets/logo.png "$root/assets"
for d in buyer seller cart home; do
  mkdir -p "$root/$d"
  cp "capture/$d/"* "$root/$d/"
  cp input/demo.css "$root/$d"
  if [[ "$d" = buyer ]]; then cp input/*.webp "$root/$d"; fi
  if [[ "$d" = home ]]; then cp input/granola.webp input/milk.webp input/home-* "$root/$d/"; fi
  while IFS= read -r file; do
    mkdir -p "$root/$d/$(dirname "$file")"
    git -C "$repo" show "$revision:$file" > "$root/$d/$file"
  done < "capture/$d/sources.txt"
  (cd "$root/$d" && node capture.cjs)
done
(cd "$root" && node pack.cjs)
printf 'Новые снимки в %s/assets\n' "$root"
