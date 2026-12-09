#!/usr/bin/env python3
"""Restore the saved private exports locally; never writes to Cloudflare or live Shop."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3
from zipfile import ZipFile

SHOP = "korzina-demo-lavka"
ZIP_SHA = "e73a7f47cbaa6334d2384f9739636dda687d49330aad58146c1024d6fe0c3eed"
REPO = Path(__file__).resolve().parents[2]


def require(ok, message):
    if not ok:
        raise ValueError(message)


def integrity(db):
    require(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)], "SQLite integrity failed")
    require(not db.execute("PRAGMA foreign_key_check").fetchall(), "Foreign keys failed")


def run(source, destination):
    source = source.resolve()
    destination = destination.resolve()
    require(not source.is_relative_to(REPO) and not destination.is_relative_to(REPO), "Keep backups outside Git")
    require(not destination.exists() and not destination.is_relative_to(source), "Use a new isolated destination")
    raw = (source / "shop.zip").read_bytes()
    require(hashlib.sha256(raw).hexdigest() == ZIP_SHA, "Saved Shop ZIP SHA-256 mismatch")
    registry = json.loads((source / "platform.json").read_text())
    require(registry["shop"] == SHOP and len(registry["rows"]["shops"]) == 1, "Wrong registry target")
    destination.mkdir(mode=0o700, parents=True)
    with ZipFile(source / "shop.zip") as archive:
        require(archive.testzip() is None, "ZIP CRC failed")
        require(set(archive.namelist()) == {"main.sqlite", "main.sqlite-wal"}, "Unexpected/incomplete SQLite ZIP")
        for name in archive.namelist():
            (destination / name).write_bytes(archive.read(name))
    with sqlite3.connect(destination / "main.sqlite") as original, sqlite3.connect(destination / "restored.sqlite") as restored:
        original.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        integrity(original)
        require(original.execute("SELECT value FROM settings WHERE key='shop_id'").fetchone() == (SHOP,), "Wrong Shop database")
        original.backup(restored)
        integrity(restored)
        tables = [r[0] for r in original.execute("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB '_cf_*'")]
        for table in tables:
            quoted = '"' + table.replace('"', '""') + '"'
            require(sorted(original.execute("SELECT * FROM " + quoted).fetchall(), key=repr) == sorted(restored.execute("SELECT * FROM " + quoted).fetchall(), key=repr), "Restored table mismatch")
    with sqlite3.connect(destination / "registry.sqlite") as db:
        for migration in sorted((REPO / "server/platform/migrations").glob("*.sql")):
            db.executescript(migration.read_text())
        db.execute("PRAGMA foreign_keys=OFF")
        for table, rows in registry["rows"].items():
            require(table in {"shops", "domains", "memberships", "feature_overrides", "shop_bots", "staff_bot_chats", "staff_role_notifications", "platform_order_events", "accounts"}, "Unexpected registry table")
            quote = lambda name: '"' + name.replace('"', '""') + '"'
            for row in rows:
                columns = list(row)
                db.execute("INSERT INTO " + quote(table) + "(" + ",".join(map(quote, columns)) + ") VALUES(" + ",".join("?" for _ in columns) + ")", [row[c] for c in columns])
        db.commit()
        integrity(db)
        require(db.execute("SELECT id,slug FROM shops").fetchall() == [(SHOP, "lavka")], "Wrong restored registry")
    count, size = 0, 0
    for bucket in ["korzina-demo-media", "korzina-demo-media-public"]:
        manifest = json.loads((source / f"{bucket}.json").read_text())
        require(manifest["bucket"] == bucket, "Wrong media bucket")
        for record in manifest["objects"]:
            key = record["key"]
            require(key.startswith(SHOP + "/") and ".." not in Path(key).parts, "Wrong media scope")
            path = source / bucket / key
            data = path.read_bytes()
            require(len(data) == record["size"] and hashlib.md5(data).hexdigest() == record["etag"], "Saved media checksum mismatch")
            dest = destination / "media" / bucket / key
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, dest)
            require(dest.read_bytes() == data, "Restored media mismatch")
            count += 1
            size += len(data)
        (destination / f"{bucket}.json").write_text(json.dumps(manifest))
    require(count == 27, "Expected 27 saved media objects")
    result = {"shop": SHOP, "shopZipSha256": ZIP_SHA, "sqliteTables": len(tables), "registryTables": len(registry["rows"]), "registryRows": sum(map(len, registry["rows"].values())), "mediaObjects": count, "mediaBytes": size, "result": "PASS local export round trip", "nativeRecovery": "NOT VERIFIED: no admin session; no RestoreShop/RESTORE_* writes"}
    (destination / "proof.json").write_text(json.dumps(result, indent=2))
    print(json.dumps(result))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    run(args.source, args.destination)
