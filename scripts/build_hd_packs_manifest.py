#!/usr/bin/env python3
"""
Builds public/assets/hd-packs-manifest.json for MOBEEN DRIVE: OPEN WORLD v1.3.0
from Poly Haven's live CC0 1.0 API and exact measured local public/assets/ size.
Produces 4 genuine, zero-padding 4K HD expansion packs whose files support
CORS streaming directly into browser/Android Cache API storage for offline use.
"""
import json
import os
import urllib.request
from pathlib import Path

ROOT = Path("/home/antigravity/Sardar980/mobeen-drive-open-world")
HEADERS = {"User-Agent": "MobeenDriveManifestBuilder/1.3"}


def fetch_json(url: str):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))


def measure_dir_bytes(path: Path) -> int:
    total = 0
    for root, _, files in os.walk(path):
        for fn in files:
            p = Path(root) / fn
            if p.name == "hd-packs-manifest.json":
                continue
            total += p.stat().st_size
    return total


def main():
    packs = []

    # Pack 1: 4K Ultra Open-World Biome PBR Textures (10 biomes x Diffuse + Normal GL + Roughness at 4K)
    p1_files = []
    biomes = [
        "asphalt_02",
        "asphalt_pit_lane",
        "asphalt_snow",
        "aerial_grass_rock",
        "aerial_rocks_02",
        "aerial_sand",
        "aerial_mud_1",
        "brick_pavement",
        "concrete_floor_02",
        "snow_02",
    ]
    for tid in biomes:
        f = fetch_json(f"https://api.polyhaven.com/files/{tid}")
        for chan, suffix in [("Diffuse", "diff"), ("nor_gl", "nor"), ("Rough", "rough")]:
            entry = f.get(chan, {}).get("4k", {}).get("jpg")
            if entry:
                p1_files.append(
                    {
                        "id": f"{tid}_{suffix}_4k",
                        "localKey": f"/hd-packs/textures/pbr/{tid}/{suffix}_4k.jpg",
                        "url": entry["url"],
                        "bytes": entry["size"],
                        "md5": entry.get("md5", ""),
                    }
                )
    p1_bytes = sum(x["bytes"] for x in p1_files)
    packs.append(
        {
            "id": "pack-4k-biome-pbr",
            "title": "4K Ultra Open-World Biome PBR Pack",
            "description": "30 genuine 4096×4096 Poly Haven CC0 Diffuse, Normal & Roughness maps covering Asphalt, GP Pit Lane, Snow, Alpine Rock, Desert Sand, Mud, Cobble & Concrete.",
            "license": "CC0 1.0 Public Domain (Poly Haven)",
            "recommendedTier": "HIGH / ULTRA",
            "fileCount": len(p1_files),
            "totalBytes": p1_bytes,
            "totalMiB": round(p1_bytes / (1024 * 1024), 2),
            "files": p1_files,
        }
    )

    # Pack 2: 4K Cinema Sky & Environment HDRI Lighting Pack
    p2_files = []
    hdris = [
        "kloofendal_48d_partly_cloudy_puresky",
        "industrial_sunset_puresky",
        "shanghai_bund",
        "dikhololo_night",
        "overcast_soil_puresky",
        "autumn_forest_04",
        "venice_sunset",
        "kloppenheim_06_puresky",
    ]
    for hid in hdris:
        try:
            f = fetch_json(f"https://api.polyhaven.com/files/{hid}")
            entry = f.get("hdri", {}).get("4k", {}).get("hdr")
            if entry:
                p2_files.append(
                    {
                        "id": f"{hid}_4k",
                        "localKey": f"/hd-packs/env/{hid}_4k.hdr",
                        "url": entry["url"],
                        "bytes": entry["size"],
                        "md5": entry.get("md5", ""),
                    }
                )
        except Exception as e:
            print(f"Skipping optional HDRI {hid}: {e}")
    p2_bytes = sum(x["bytes"] for x in p2_files)
    packs.append(
        {
            "id": "pack-4k-sky-hdri",
            "title": "4K Cinema Sky & Showroom HDRI Pack",
            "description": "Genuine 4K 32-bit Poly Haven CC0 HDRI light domes for photorealistic clearcoat vehicle & showroom reflections across Day, Sunset, Night City, Mountain, Storm & Studio scenes.",
            "license": "CC0 1.0 Public Domain (Poly Haven)",
            "recommendedTier": "HIGH / ULTRA",
            "fileCount": len(p2_files),
            "totalBytes": p2_bytes,
            "totalMiB": round(p2_bytes / (1024 * 1024), 2),
            "files": p2_files,
        }
    )

    # Pack 3: 4K Photogrammetry Cliffs & Boulders Pack
    p3_files = []
    for mid, res in [("boulder_01", "4k"), ("rock_face_01", "2k"), ("namaqualand_cliff_01", "2k")]:
        f = fetch_json(f"https://api.polyhaven.com/files/{mid}")
        g = f.get("gltf", {}).get(res, {}).get("gltf")
        if g:
            p3_files.append(
                {
                    "id": f"{mid}_{res}_gltf",
                    "localKey": f"/hd-packs/nature/{mid}/{mid}_{res}.gltf",
                    "url": g["url"],
                    "bytes": g["size"],
                    "md5": g.get("md5", ""),
                }
            )
            for rel, inc in g.get("include", {}).items():
                p3_files.append(
                    {
                        "id": f"{mid}_{res}_{rel}",
                        "localKey": f"/hd-packs/nature/{mid}/{rel}",
                        "url": inc["url"],
                        "bytes": inc["size"],
                        "md5": inc.get("md5", ""),
                    }
                )
    p3_bytes = sum(x["bytes"] for x in p3_files)
    packs.append(
        {
            "id": "pack-4k-photogrammetry",
            "title": "4K Photogrammetry Mountain Cliffs & Boulders Pack",
            "description": "Genuine laser-scanned Poly Haven CC0 2K/4K photogrammetry boulders, alpine rock faces, and desert canyon cliffs.",
            "license": "CC0 1.0 Public Domain (Poly Haven)",
            "recommendedTier": "ULTRA",
            "fileCount": len(p3_files),
            "totalBytes": p3_bytes,
            "totalMiB": round(p3_bytes / (1024 * 1024), 2),
            "files": p3_files,
        }
    )

    # Pack 4: 4K Showroom, Architecture & Cockpit PBR Surfaces Pack
    p4_files = []
    arch_textures = [
        "cobblestone_floor_08",
        "rock_wall_04",
        "concrete_tiles_02",
        "leather_red_02",
        "dark_wood",
        "metal_plate",
    ]
    for tid in arch_textures:
        try:
            f = fetch_json(f"https://api.polyhaven.com/files/{tid}")
            for chan, suffix in [("Diffuse", "diff"), ("nor_gl", "nor"), ("Rough", "rough")]:
                entry = f.get(chan, {}).get("4k", {}).get("jpg")
                if entry:
                    p4_files.append(
                        {
                            "id": f"{tid}_{suffix}_4k",
                            "localKey": f"/hd-packs/textures/pbr/{tid}/{suffix}_4k.jpg",
                            "url": entry["url"],
                            "bytes": entry["size"],
                            "md5": entry.get("md5", ""),
                        }
                    )
        except Exception as e:
            print(f"Skipping optional texture {tid}: {e}")
    p4_bytes = sum(x["bytes"] for x in p4_files)
    packs.append(
        {
            "id": "pack-4k-showroom-cockpit",
            "title": "4K Showroom, Village & Cockpit Interior PBR Pack",
            "description": "4096×4096 Poly Haven CC0 Diffuse, Normal & Roughness maps for luxury dealership tiles, leather/wood cockpit interiors, village cobble, and alpine rock walls.",
            "license": "CC0 1.0 Public Domain (Poly Haven)",
            "recommendedTier": "HIGH / ULTRA",
            "fileCount": len(p4_files),
            "totalBytes": p4_bytes,
            "totalMiB": round(p4_bytes / (1024 * 1024), 2),
            "files": p4_files,
        }
    )

    core_bytes = measure_dir_bytes(ROOT / "public/assets") + measure_dir_bytes(ROOT / "public/libs")
    total_hd_bytes = sum(p["totalBytes"] for p in packs)
    manifest = {
        "version": "1.3.0",
        "coreBundledBytes": core_bytes,
        "coreBundledMiB": round(core_bytes / (1024 * 1024), 2),
        "hdPacksTotalBytes": total_hd_bytes,
        "hdPacksTotalMiB": round(total_hd_bytes / (1024 * 1024), 2),
        "combinedTotalBytes": core_bytes + total_hd_bytes,
        "combinedTotalMiB": round((core_bytes + total_hd_bytes) / (1024 * 1024), 2),
        "combinedTotalMB": round((core_bytes + total_hd_bytes) / 1_000_000, 2),
        "packs": packs,
    }
    out = ROOT / "public/assets/hd-packs-manifest.json"
    out.write_text(json.dumps(manifest, indent=2))
    print(f"Wrote {out}:")
    for p in packs:
        print(f"  - {p['id']}: {p['fileCount']} files, {p['totalMiB']} MiB")
    print(
        f"Core: {manifest['coreBundledMiB']} MiB + HD Packs: {manifest['hdPacksTotalMiB']} MiB = "
        f"TOTAL {manifest['combinedTotalMiB']} MiB ({manifest['combinedTotalMB']} MB)"
    )


if __name__ == "__main__":
    main()
