#!/usr/bin/env python3
"""Check every private DEMO-PRESENTATION archive and optionally assemble it."""

import argparse
import csv
import hashlib
import io
import json
import re
import stat
import struct
import sys
from pathlib import Path, PurePosixPath
from zipfile import BadZipFile, ZipFile

COMMON = {"manifest.json", "products.csv", "DEMO-PRESENTATION.md", "README.md", "PARTS.json"}
GALLERIES = {"pear", "salmon", "coffee", "honey"}


def require(condition, why):
    if not condition:
        raise ValueError(why)


def safe_member(entry):
    path = PurePosixPath(entry.filename)
    return (
        not path.is_absolute()
        and ".." not in path.parts
        and "\\" not in entry.filename
        and path.as_posix() == entry.filename
        and not stat.S_ISLNK(entry.external_attr >> 16)
        and 0 < entry.file_size <= 10 * 1024 * 1024
    )


def part(path, sums_name):
    with ZipFile(path) as archive:
        files = {}
        for entry in archive.infolist():
            if entry.is_dir():
                continue
            require(safe_member(entry), f"Invalid ZIP member: {entry.filename}")
            require(entry.filename not in files, f"Duplicate ZIP member: {entry.filename}")
            files[entry.filename] = archive.read(entry)  # checks ZIP CRC
    sums = files.pop(sums_name, None)
    require(sums is not None, f"Missing {sums_name}")
    hashes = {}
    for line in sums.decode("utf-8-sig").splitlines():
        match = re.fullmatch(r"([a-fA-F0-9]{64}) [ *](.+)", line)
        require(match is not None, f"Malformed checksum in {sums_name}")
        value, name = match.groups()
        require(name in files and name not in hashes, f"Unexpected checksum target: {name}")
        require(hashlib.sha256(files[name]).hexdigest() == value.lower(), f"SHA-256 mismatch: {name}")
        hashes[name] = value.lower()
    require(hashes.keys() == files.keys(), f"Checksum list does not cover {path.name}")
    return files, hashes, sums


def verify(paths):
    require(len(paths) == 4 and len({path.name for path in paths}) == 4, "Expected four distinct parts")
    merged, hashes, part_assets, sum_files = {}, {}, {}, {}
    for i, path in enumerate(sorted(paths, key=lambda file: file.name), 1):
        require(path.name == f"korzina-demo-assets-part-{i:02d}-of-04.zip", f"Unexpected part name: {path.name}")
        sums_name = f"SHA256SUMS-part-{i:02d}.txt"
        files, part_hashes, sums = part(path, sums_name)
        sum_files[sums_name] = sums
        actual = set(files) - COMMON
        require(COMMON <= files.keys(), f"Missing shared documents in {path.name}")
        require(all(re.fullmatch(r"assets/(products|categories|collections|covers)/[a-z0-9-]+\.png", n) for n in actual),
                f"Unexpected asset path in {path.name}")
        part_assets[path.name] = actual
        for name, data in files.items():
            if name in merged:
                require(name in COMMON and merged[name] == data, f"Duplicate or inconsistent member: {name}")
            merged[name] = data
            hashes[name] = part_hashes[name]

    manifest = json.loads(merged["manifest.json"])
    parts = json.loads(merged["PARTS.json"])
    require(manifest["target"] == {"origin": "https://demo.korzina.app", "shop": "lavka"}, "Wrong demo target")
    require(manifest["delivery"]["parts"] == parts["archives"], "Manifest/PARTS distribution mismatch")
    assets = set(merged) - COMMON
    require(len(assets) == manifest["image_count"] == parts["total_images"] == 47, "Expected 47 distinct PNGs")
    require(len({hashes[n] for n in assets}) == 47, "Duplicate PNG bytes")
    require({record["archive"] for record in parts["archives"]} == part_assets.keys(), "Invalid part inventory")
    for record in parts["archives"]:
        images = set(record["images"])
        require(images == part_assets.get(record["archive"]) and len(images) == record["image_count"],
                f"PARTS inventory mismatch: {record['archive']}")
    require(len(manifest["assets"]) == 47 and {a["path"] for a in manifest["assets"]} == assets,
            "Manifest asset inventory mismatch")
    for asset in manifest["assets"]:
        name = asset["path"]
        data = merged[name]
        header = b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR"
        require(data.startswith(header), f"Invalid PNG header: {name}")
        w, h = struct.unpack_from(">II", data, 16)
        require((w, h, len(data), hashes[name]) == (asset["width"], asset["height"], asset["bytes"], asset["sha256"]),
                f"Manifest metadata mismatch: {name}")

    rows = list(csv.DictReader(io.StringIO(merged["products.csv"].decode("utf-8-sig"))))
    index = {row["product_id"]: row for row in rows}
    require(len(rows) == len(index) == len(manifest["products"]) == 26, "Expected 26 distinct products")
    gallery_ids, product_photos = set(), []
    for product in manifest["products"]:
        row = index.pop(product["id"])
        photos = [row["photo_1"]] + ([row["photo_2"]] if row["photo_2"] else [])
        require((row["title"], row["category"], photos) == (product["title"], product["category"], product["photos"]),
                f"Product CSV mismatch: {product['id']}")
        if len(photos) == 2:
            gallery_ids.add(product["id"])
        product_photos.extend(photos)
    require(not index and gallery_ids == GALLERIES, "Product or gallery IDs mismatch")
    require(len(product_photos) == 30 and set(product_photos) == {a for a in assets if a.startswith("assets/products/")},
            "Product photo coverage mismatch")
    merged.update(sum_files)
    merged["SHA256SUMS.txt"] = "".join(f"{value}  {name}\n" for name, value in sorted(hashes.items())).encode()
    return merged


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", nargs=4, type=Path)
    parser.add_argument("--output", type=Path, help="Create a new private directory with verified files")
    args = parser.parse_args()
    verified = verify(args.archives)
    if args.output:
        args.output.mkdir(mode=0o700, parents=True, exist_ok=False)
        for name, data in verified.items():
            dest = args.output / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
    print("Verified: 4 parts, 47 unique PNGs, 26 products, 4 ordered galleries")


if __name__ == "__main__":
    try:
        main()
    except (BadZipFile, ValueError, OSError, KeyError, RuntimeError, struct.error) as error:
        sys.exit(str(error))
