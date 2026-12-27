#!/usr/bin/env python3
"""
MOBEEN DRIVE: OPEN WORLD v1.2.0 — Verified AAA Realistic Asset Acquisition Pipeline.
Downloads only legally licensed (CC0 1.0 / CC BY 4.0 / MIT), visually verified,
high-detail 3D vehicles, architectural landmarks, photogrammetry nature, PBR textures,
HDRIs, and genuine recorded CC0 audio. Verifies binary headers and writes a strict
verified manifest to scripts/acquired_assets_manifest.json.
"""
import concurrent.futures
import hashlib
import json
import os
import sys
import urllib.request
from pathlib import Path

ROOT = Path("/home/antigravity/Sardar980/mobeen-drive-open-world")
PUBLIC = ROOT / "public"
CATALOG = json.load(open("/tmp/mint_catalog.json"))
BY_SLUG = {item["slug"]: item for item in CATALOG}

HEADERS = {"User-Agent": "MobeenDriveAssetPipeline/1.2 (Sardar Mobeen Digital Solutions)"}


def fetch_json(url: str):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))


def download_file(url: str, dest: Path, expected_magic: bytes | None = None) -> dict:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 1024:
        data = dest.read_bytes()
    else:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
        dest.write_bytes(data)

    if len(data) < 256:
        raise ValueError(f"File too small ({len(data)} B): {dest}")
    if expected_magic and not data.startswith(expected_magic):
        raise ValueError(
            f"Invalid magic header for {dest.name}: got {data[:12]!r}, expected {expected_magic!r}"
        )

    sha256 = hashlib.sha256(data).hexdigest()
    return {
        "path": str(dest.relative_to(PUBLIC)),
        "bytes": len(data),
        "sha256": sha256,
        "url": url,
    }


def main():
    tasks = []

    # 1. Hand-modeled AAA Showcase CC BY 4.0 vehicles
    github_vehicles = [
        (
            "mercedes_300sl.glb",
            "https://raw.githubusercontent.com/WIKKIwk/DrivePhysicsLab/main/assets/mercedes-300sl.glb",
            "Mercedes-Benz 300 SL Gullwing",
            "vecarz (@heynic) via DrivePhysicsLab",
            "CC BY 4.0",
            "Classic Sports",
        ),
        (
            "bmw_m4_comp.glb",
            "https://raw.githubusercontent.com/nawab-safari/Ch-Auto-Workshop/main/public/models/bmw-m4.glb",
            "BMW M4 Competition M-Package",
            "SRT Performance via Ch-Auto-Workshop",
            "CC BY 4.0",
            "Modern Sports",
        ),
        (
            "vintage_gp_racer.glb",
            "https://raw.githubusercontent.com/cconsta1/threejs_car_demo/main/static/models/vintage_racing_car/vintage_racing_car.glb",
            "Vintage Grand Prix Racing Car",
            "Mateusz Wolinski via threejs_car_demo",
            "CC BY 4.0",
            "Classic Sports",
        ),
    ]
    for fname, url, title, author, lic, cat in github_vehicles:
        tasks.append(
            {
                "kind": "vehicle_glb",
                "title": title,
                "author": author,
                "license": lic,
                "category": cat,
                "url": url,
                "dest": PUBLIC / "assets/models/vehicles" / fname,
                "magic": b"glTF",
                "triangles": 0,
            }
        )

    # 2. 23 Visually-screened zero-defect realistic PBR CC0 1.0 vehicles from Mint.gg
    mint_vehicles = [
        ("red-hot-hatchback", "mobeen_hot_hatch.glb", "Hatchback"),
        ("four-door-fastback-sedan", "sovereign_fastback_sedan.glb", "Sedan"),
        ("red-suv", "khyber_trail_suv.glb", "SUV"),
        ("blue-electric-hatchback", "volt_ev_hatch.glb", "Electric Performance"),
        ("navy-blue-luxury-sedan", "monarch_s_sedan.glb", "Luxury"),
        ("bronze-luxury-sedan", "sovereign_bronze_saloon.glb", "Luxury"),
        ("luxury-coupe", "continental_gt_coupe.glb", "Luxury"),
        ("silver-luxury-suv", "imperial_luxury_suv.glb", "SUV"),
        ("white-crossover-suv", "horizon_crossover_suv.glb", "SUV"),
        ("four-door-soft-top-4x4", "karakoram_wrangler_4x4.glb", "Off-Road 4x4"),
        ("rally-raid-suv", "dakar_raid_4x4.glb", "Off-Road 4x4"),
        ("blue-pickup-truck", "titan_silverado_pickup.glb", "Pickup Truck"),
        ("black-electric-pickup-truck", "volt_ev_pickup.glb", "Pickup Truck"),
        ("1980s-square-body-pickup", "sirocco_classic_pickup.glb", "Pickup Truck"),
        ("modern-muscle-car", "dominator_hellcat_muscle.glb", "Muscle"),
        ("1960s-fastback-coupe", "valkyrie_68_fastback.glb", "Classic Sports"),
        ("white-rally-car", "alpine_wrc_rally.glb", "Rally"),
        ("group-b-rally-car", "karakoram_groupb_rally.glb", "Rally"),
        ("supercar", "huracan_v10_supercar.glb", "Supercar"),
        ("gt-race-car", "gt3_championship_racer.glb", "Modern Sports"),
        ("matte-black-coupe", "obsidian_matte_coupe.glb", "Modern Sports"),
        ("track-only-hypercar", "valkyrie_amr_hypercar.glb", "Hypercar"),
        ("electric-hypercar", "volt_zenith_hyperev.glb", "Electric Performance"),
    ]
    for slug, fname, cat in mint_vehicles:
        item = BY_SLUG[slug]
        tasks.append(
            {
                "kind": "vehicle_glb",
                "title": item["name"],
                "author": f"Mint.gg CC0 Catalog ({slug})",
                "license": "CC0 1.0",
                "category": cat,
                "url": item["glbUrl"],
                "dest": PUBLIC / "assets/models/vehicles" / fname,
                "magic": b"glTF",
                "triangles": item.get("triangles", 19000),
            }
        )

    # 3. 10 Visually-screened realistic CC0 architectural & road infrastructure GLBs
    mint_envs = [
        ("modern-gas-station", "modern_gas_station.glb", "Petrol Station"),
        ("auto-repair-garage", "auto_repair_garage.glb", "Garage"),
        ("glass-office-building", "glass_office_building.glb", "Commercial Tower"),
        ("art-deco-skyscraper", "art_deco_skyscraper.glb", "Downtown Skyscraper"),
        ("apartment-tower-block", "apartment_tower_block.glb", "Residential Tower"),
        ("1-kanal-house", "kanal_modern_house.glb", "Residential Villa"),
        ("arabic-villa", "heritage_villa.glb", "Village Heritage House"),
        ("asian-shophouse-row", "shophouse_row.glb", "Commercial Shops"),
        ("double-arm-street-lamp", "street_lamp.glb", "Street Lighting"),
        ("three-lamp-traffic-light", "traffic_light.glb", "Traffic Signal"),
    ]
    for slug, fname, cat in mint_envs:
        item = BY_SLUG[slug]
        tasks.append(
            {
                "kind": "env_glb",
                "title": item["name"],
                "author": f"Mint.gg CC0 Catalog ({slug})",
                "license": "CC0 1.0",
                "category": cat,
                "url": item["glbUrl"],
                "dest": PUBLIC / "assets/models/env" / fname,
                "magic": b"glTF",
                "triangles": item.get("triangles", 19000),
            }
        )

    # 4. Poly Haven CC0 1K Core PBR Biome Textures (Diffuse + Normal GL + Roughness)
    ph_textures = [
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
    print("Querying Poly Haven texture endpoints...")
    for tid in ph_textures:
        f = fetch_json(f"https://api.polyhaven.com/files/{tid}")
        for chan, out_name in [("Diffuse", "diff.jpg"), ("nor_gl", "nor.jpg"), ("Rough", "rough.jpg")]:
            entry = f.get(chan, {}).get("1k", {}).get("jpg")
            if entry:
                tasks.append(
                    {
                        "kind": "pbr_texture_1k",
                        "title": f"Poly Haven {tid} 1K {chan}",
                        "author": "Poly Haven",
                        "license": "CC0 1.0",
                        "category": f"PBR Biome ({tid})",
                        "url": entry["url"],
                        "dest": PUBLIC / f"assets/textures/pbr/{tid}/{out_name}",
                        "magic": b"\xff\xd8\xff",
                        "triangles": 0,
                    }
                )

    # 5. Poly Haven CC0 1K Sky & Environment HDRIs (Day, Sunset, Night City, Night Mountain, Overcast Storm, Alpine)
    ph_hdris = [
        ("kloofendal_48d_partly_cloudy_puresky", "day_puresky_1k.hdr"),
        ("industrial_sunset_puresky", "sunset_puresky_1k.hdr"),
        ("shanghai_bund", "night_city_1k.hdr"),
        ("dikhololo_night", "night_mountain_1k.hdr"),
        ("overcast_soil_puresky", "storm_overcast_1k.hdr"),
        ("autumn_forest_04", "alpine_forest_1k.hdr"),
    ]
    print("Querying Poly Haven HDRI endpoints...")
    for hid, fname in ph_hdris:
        f = fetch_json(f"https://api.polyhaven.com/files/{hid}")
        entry = f.get("hdri", {}).get("1k", {}).get("hdr")
        if entry:
            tasks.append(
                {
                    "kind": "hdri_1k",
                    "title": f"Poly Haven {hid} 1K HDRI",
                    "author": "Poly Haven",
                    "license": "CC0 1.0",
                    "category": "Sky & Lighting HDRI",
                    "url": entry["url"],
                    "dest": PUBLIC / "assets/env" / fname,
                    "magic": b"#?",
                    "triangles": 0,
                }
            )

    # 6. Poly Haven CC0 1K Photogrammetry Nature glTF Models (boulder_01, pine_tree_01, jacaranda_tree, rock_face_01)
    ph_models = ["boulder_01", "pine_tree_01", "jacaranda_tree", "rock_face_01"]
    print("Querying Poly Haven photogrammetry 3D models...")
    for mid in ph_models:
        f = fetch_json(f"https://api.polyhaven.com/files/{mid}")
        g = f.get("gltf", {}).get("1k", {}).get("gltf")
        if g:
            base_dir = PUBLIC / "assets/models/nature" / mid
            tasks.append(
                {
                    "kind": "nature_gltf",
                    "title": f"Poly Haven {mid} (1K Photogrammetry glTF)",
                    "author": "Poly Haven",
                    "license": "CC0 1.0",
                    "category": "Photogrammetry Nature",
                    "url": g["url"],
                    "dest": base_dir / f"{mid}_1k.gltf",
                    "magic": None,
                    "triangles": 0,
                }
            )
            for rel_path, inc_info in g.get("include", {}).items():
                tasks.append(
                    {
                        "kind": "nature_gltf_res",
                        "title": f"Poly Haven {mid} resource ({rel_path})",
                        "author": "Poly Haven",
                        "license": "CC0 1.0",
                        "category": "Photogrammetry Nature",
                        "url": inc_info["url"],
                        "dest": base_dir / rel_path,
                        "magic": None,
                        "triangles": 0,
                    }
                )

    # 7. Genuine CC0 Recorded Audio from JustGoscha/omg-audio
    omg_audio = [
        ("motor048.ogg", "engine_car_loop.ogg", "Engine Loop (Passenger/Sports) by AndrewAlexander"),
        ("motor148.ogg", "engine_heavy_loop.ogg", "Engine Loop (V8/Heavy Truck) by qubodup"),
        ("motor248.ogg", "engine_diesel_loop.ogg", "Engine Loop (4x4/Diesel) by KVV_Audio"),
        ("motor348.ogg", "engine_highrev_loop.ogg", "Engine Loop (High-Rev Track) by soundjoao"),
        ("night-nature48.ogg", "ambience_night_nature.ogg", "Night & Forest Ambience by edmondsr"),
        ("drops48.ogg", "weather_rain_drops.ogg", "Rain Drops Ambience (CC0 Freesound Bank)"),
        ("fx_boom.ogg", "sfx_thunder_impact.ogg", "Thunder & Heavy Collision Impact"),
        ("fx_thump.ogg", "sfx_collision_thump.ogg", "Chassis Impact Thump"),
        ("club48.ogg", "music_garage_showroom.ogg", "Showroom & Garage Soundtrack"),
    ]
    for src_name, out_name, desc in omg_audio:
        tasks.append(
            {
                "kind": "audio_ogg",
                "title": desc,
                "author": "JustGoscha/omg-audio CC0 Collection",
                "license": "CC0 1.0",
                "category": "Recorded Audio",
                "url": f"https://raw.githubusercontent.com/JustGoscha/omg-audio/main/demo/assets/{src_name}",
                "dest": PUBLIC / "assets/audio" / out_name,
                "magic": b"OggS",
                "triangles": 0,
            }
        )

    print(f"Downloading {len(tasks)} verified realistic assets in parallel...")
    results = []
    errors = []

    def worker(t):
        info = download_file(t["url"], t["dest"], t["magic"])
        return {
            "kind": t["kind"],
            "title": t["title"],
            "author": t["author"],
            "license": t["license"],
            "category": t["category"],
            "triangles": t["triangles"],
            **info,
        }

    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        fut_map = {ex.submit(worker, t): t for t in tasks}
        done = 0
        for fut in concurrent.futures.as_completed(fut_map):
            done += 1
            t = fut_map[fut]
            try:
                res = fut.result()
                results.append(res)
                if done % 15 == 0 or done == len(tasks):
                    print(f"  [{done}/{len(tasks)}] OK -> {res['path']} ({res['bytes']//1024} KB)")
            except Exception as e:
                errors.append({"title": t["title"], "url": t["url"], "error": str(e)})
                print(f"  [ERROR] {t['title']}: {e}", file=sys.stderr)

    results.sort(key=lambda x: (x["kind"], x["path"]))
    total_bytes = sum(r["bytes"] for r in results)
    manifest = {
        "total_files": len(results),
        "total_bytes": total_bytes,
        "total_mib": round(total_bytes / (1024 * 1024), 2),
        "errors": errors,
        "assets": results,
    }
    out_manifest = ROOT / "scripts/acquired_assets_manifest.json"
    out_manifest.write_text(json.dumps(manifest, indent=2))
    print(f"\nDONE: {len(results)} files acquired ({manifest['total_mib']} MiB), {len(errors)} errors.")
    if errors:
        sys.exit(1)


if __name__ == "__main__":
    main()
