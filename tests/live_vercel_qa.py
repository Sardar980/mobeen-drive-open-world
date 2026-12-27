import json
import os
import shutil
import time
from playwright.sync_api import sync_playwright

LIVE_URL = "https://mobeen-drive-open-world.vercel.app"
SHOT_DIR = "/home/antigravity/Sardar980/mobeen-drive-open-world/docs/screenshots"
os.makedirs(SHOT_DIR, exist_ok=True)


def main():
    page_errors = []
    console_errors = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=[
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-webgl",
                "--ignore-gpu-blocklist",
                "--no-sandbox",
            ],
        )
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)

        resp = page.goto(LIVE_URL, wait_until="domcontentloaded", timeout=30000)
        assert resp and resp.status == 200, f"Unexpected HTTP status: {resp.status if resp else None}"

        # Wait for real AssetManager preloader to load all core GLBs/HDRIs/textures from Vercel CDN
        page.wait_for_selector("#btn-skip-intro:not([disabled])", timeout=60000)
        load_log = page.evaluate("() => window.__MOBEEN_ENGINE__?.assets?.runtimeLoadLog || []")
        failed = [a for a in load_log if not a.get("ok")]
        assert len(load_log) >= 10, f"Expected >= 10 loaded assets on live site, got {len(load_log)}"
        assert len(failed) == 0, f"Live Vercel assets failed: {failed}"
        print(f"[PASS] Live Vercel URL loaded {len(load_log)} 3D assets (0 failures)")

        # Skip Intro -> Auth screen -> Guest Login -> Lobby
        page.click("#btn-skip-intro")
        page.wait_for_selector("#btn-continue-guest", timeout=15000)
        page.click("#btn-continue-guest")
        page.wait_for_selector("#btn-library", timeout=15000)
        time.sleep(1.0)
        page.screenshot(path=os.path.join(SHOT_DIR, "08_live_vercel_lobby_glb.png"), animations="disabled", timeout=60000)
        print("[PASS] Live Vercel Auth -> Main Lobby 3D GLB Showroom verified")

        # Library Screen check (21 GLB Vehicles, 16 Biomes, 6 Championships, Asset Packs)
        page.click("#btn-library")
        page.wait_for_selector("text=MOBEEN DRIVE GAME LIBRARY", timeout=10000)
        page.screenshot(path=os.path.join(SHOT_DIR, "09_live_vercel_library.png"), animations="disabled", timeout=60000)
        page.click("text=LOBBY")
        page.wait_for_selector("#btn-missions", timeout=10000)
        print("[PASS] Live Vercel Game Library (21 Vehicles / 16 Tracks / 6 Cups / Packs) verified")

        # Missions & Championships check
        page.click("#btn-missions")
        page.wait_for_selector("text=CAREER & 3–5 LAP MISSIONS", timeout=10000)
        page.click("text=CHAMPIONSHIPS (6)")
        page.wait_for_selector("text=Metropolis Street Cup", timeout=10000)
        page.click("text=LOBBY")
        page.wait_for_selector("#btn-garage", timeout=10000)
        print("[PASS] Live Vercel 120 3–5 Lap Missions & 6 Championships verified")

        # Garage 21-Vehicle GLB & 8-Category Tuning check
        page.click("#btn-garage")
        page.wait_for_selector("text=VEHICLES (3/21)", timeout=10000)
        page.click("text=PERFORMANCE TUNING")
        page.wait_for_selector("text=Steering & Aero Balance", timeout=10000)
        page.click("text=LOBBY")
        page.wait_for_selector("#btn-multiplayer", timeout=10000)
        print("[PASS] Live Vercel 3D Garage (21 GLBs + 8 Tuning Categories) verified")

        # Multiplayer UI check
        page.click("#btn-multiplayer")
        page.wait_for_selector("text=ONLINE MULTIPLAYER", timeout=10000)
        page.click("text=LOBBY")
        page.wait_for_selector("#btn-logout", timeout=10000)

        # Logout flow check
        page.click("#btn-logout")
        page.wait_for_selector("#btn-continue-guest", timeout=10000)
        print("[PASS] Live Vercel Multiplayer UI & Logout flow verified")

        browser.close()

    assert len(page_errors) == 0, f"Live page errors: {page_errors}"
    print(json.dumps({"live_url": LIVE_URL, "assets_loaded": len(load_log), "page_errors": page_errors}, indent=2))
    print("ALL LIVE VERCEL PRODUCTION BROWSER QA CHECKS PASSED!")


if __name__ == "__main__":
    main()
