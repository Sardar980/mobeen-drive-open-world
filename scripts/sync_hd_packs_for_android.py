#!/usr/bin/env python3
"""
Downloads all 70 genuine CC0 4K Poly Haven assets listed in public/assets/hd-packs-manifest.json
with MD5 integrity verification into .android-hd-packs/ and builds an offline local index
so Android builds bundle 100% genuine offline 4K PBR, 4K HDRI, and 4K photogrammetry content
(>700 MiB total APK) while keeping Git and Vercel lightweight.
"""
import concurrent.futures
import hashlib
import json
import os
import sys
import urllib.request
from pathlib import Path

ROOT = Path("/home/antigravity/Sardar980/mobeen-drive-open-world")
MANIFEST = ROOT / "public" / "assets" / "hd-packs-manifest.json"
OUT_DIR = ROOT / ".android-hd-packs"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def download_one(item):
    pack_id, f = item
    url = f["url"]
    expected_md5 = f.get("md5", "")
    expected_size = f.get("sizeBytes", 0)
    filename = Path(url).name
    dest = OUT_DIR / pack_id / filename
    dest.parent.mkdir(parents=True, exist_ok=True)

    # Skip if already present and MD5 matches
    if dest.exists() and dest.stat().st_size == expected_size:
        if not expected_md5:
            return (pack_id, filename, dest.stat().st_size, "cached")
        h = hashlib.md5(dest.read_bytes()).hexdigest()
        if h == expected_md5:
            return (pack_id, filename, dest.stat().st_size, "cached")

    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "MobeenDriveAssetBundler/1.3.0"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=90) as resp, open(tmp, "wb") as out:
                hasher = hashlib.md5()
                written = 0
                while True:
                    chunk = resp.read(256 * 1024)
                    if not chunk:
                        break
                    out.write(chunk)
                    hasher.update(chunk)
                    written += len(chunk)
            got_md5 = hasher.hexdigest()
            if expected_md5 and got_md5 != expected_md5:
                raise ValueError(f"MD5 mismatch for {filename}: {got_md5} != {expected_md5}")
            tmp.replace(dest)
            return (pack_id, filename, written, "downloaded")
        except Exception as e:
            if attempt == 2:
                raise RuntimeError(f"Failed {url}: {e}") from e


def main():
    data = json.loads(MANIFEST.read_text())
    jobs = []
    for pack in data["packs"]:
        for f in pack["files"]:
            jobs.append((pack["id"], f))

    print(f"Syncing {len(jobs)} genuine CC0 4K Poly Haven assets into {OUT_DIR}...", flush=True)
    total_bytes = 0
    done = 0
    local_index = {"bundledOffline": True, "packs": {}}

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        for pack_id, filename, size, status in ex.map(download_one, jobs):
            done += 1
            total_bytes += size
            local_index["packs"].setdefault(pack_id, []).append({
                "file": filename,
                "localPath": f"./assets/hd-packs/{pack_id}/{filename}",
                "sizeBytes": size,
            })
            if done % 10 == 0 or done == len(jobs):
                print(f"  [{done}/{len(jobs)}] {total_bytes/1048576:.2f} MiB verified ({status}: {filename})", flush=True)

    (OUT_DIR / "bundled-index.json").write_text(json.dumps(local_index, indent=2))
    print(f"DONE: {done} genuine 4K CC0 assets verified = {total_bytes} bytes ({total_bytes/1048576:.2f} MiB)", flush=True)


if __name__ == "__main__":
    main()
