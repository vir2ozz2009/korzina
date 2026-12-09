#!/usr/bin/env python3
"""Verify the private DEMO-PRESENTATION bundle without extracting or publishing it."""

import argparse
import hashlib
import re
import stat
import struct
import sys
from contextlib import ExitStack
from pathlib import PurePosixPath
from zipfile import ZipFile

PNG = b"\x89PNG\r\n\x1a\n"
MAX_PNG = 10 * 1024 * 1024


def require(condition, why):
    if not condition:
        raise ValueError(why)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", nargs="+", help="One ZIP, or independent ZIPs preserving original relative paths")
    args = parser.parse_args()
    with ExitStack() as stack:
        entries = {}
        for path in args.archives:
            archive = stack.enter_context(ZipFile(path))
            for info in archive.infolist():
                name = info.filename
                normal = PurePosixPath(name)
                require(
                    not normal.is_absolute()
                    and ".." not in normal.parts
                    and "\\" not in name
                    and normal.as_posix() == name.rstrip("/")
                    and not stat.S_ISLNK(info.external_attr >> 16),
                    f"Unsupported archive path: {name}",
                )
                if info.is_dir():
                    continue
                require(name not in entries, f"Duplicate archive entry: {name}")
                entries[name] = (archive, info)

        for name in ("SHA256SUMS.txt", "manifest.json", "products.csv", "DEMO-PRESENTATION.md"):
            require(name in entries, f"Missing {name}")

        def read(name, limit):
            archive, info = entries[name]
            require(0 < info.file_size <= limit, f"Unexpected byte size: {name}")
            return archive.read(info)  # zipfile checks CRC on complete reads

        hashes = {}
        for line in read("SHA256SUMS.txt", 1024 * 1024).decode("utf-8-sig").splitlines():
            if not line.strip():
                continue
            match = re.fullmatch(r"([a-fA-F0-9]{64}) [ *](.+)", line)
            require(match is not None, "Malformed SHA256SUMS.txt entry")
            value, name = match.groups()
            name = name.removeprefix("./")
            require(name in entries and name not in hashes, f"Missing or repeated checksum target: {name}")
            hashes[name] = value.lower()

        assets = {name for name in entries if name.startswith("assets/") and name.lower().endswith(".png")}
        require(len(assets) == 47, f"Expected 47 asset PNGs, found {len(assets)}")
        require(assets <= hashes.keys(), "At least one PNG has no checksum")
        for name, expected in hashes.items():
            blob = read(name, MAX_PNG)
            require(hashlib.sha256(blob).hexdigest() == expected, f"SHA-256 mismatch: {name}")
            if name in assets:
                require(blob[:16] == PNG + b"\x00\x00\x00\x0dIHDR", f"Invalid PNG header: {name}")
                w, h = struct.unpack_from(">II", blob, 16)
                require(0 < w <= 65536 and 0 < h <= 65536, f"Invalid dimensions: {name}")
        print(f"Verified {len(assets)} asset PNGs and {len(hashes)} SHA-256 entries")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, RuntimeError, struct.error) as error:
        sys.exit(str(error))
