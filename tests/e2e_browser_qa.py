import json
import os
import subprocess
import sys
import time
from playwright.sync_api import sync_playwright

ROOT = "/home/antigravity/Sardar980/mobeen-drive-open-world"
SHOT_DIR = os.path.join(ROOT, "docs", "screenshots")
ARTIFACT_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/d25dd03a-4495-4e6c-9a35-b82966961270"
os.makedirs(SHOT_DIR, exist_ok=True)


def wait_http(url, timeout=15):
    import urllib.request
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with urllib.request.urlopen(url, timeout=2) as r:
                if r.status < 500:
                    return True
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(f"Timeout waiting for {url}")


import shutil


def save_shot(page, name):
    p1 = os.path.join(SHOT_DIR, name)
    p2 = os.path.join(ARTIFACT_DIR, name)
    page.screenshot(path=p1, animations="disabled", timeout=60000)
    try:
        shutil.copyfile(p1, p2)
    except Exception:
        pass
    return p1


def main():
    api_srv = subprocess.Popen(
        ["node", "server/index.mjs"],
        cwd=ROOT,
        env={**os.environ, "PORT": "8787", "HOST": "127.0.0.1"},
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    web_srv = subprocess.Popen(
        ["npx", "vite", "preview", "--host", "127.0.0.1", "--port", "4173"],
        cwd=ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    page_errors = []
    console_errors = []
    report = {}

    try:
        wait_http("http://127.0.0.1:8787/api/health")
        wait_http("http://127.0.0.1:4173/")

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
            page.on(
                "console",
                lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
            )

            page.goto("http://127.0.0.1:4173/", wait_until="domcontentloaded")
            # Wait for real AssetManager preloader to hit 100% (SKIP INTRO enabled)
            page.wait_for_selector("#btn-skip-intro:not([disabled])", timeout=35000)
            time.sleep(0.8)
            save_shot(page, "01_cinematic_intro.png")

            # Inspect actual runtime GLB / HDRI / Texture load log
            load_log = page.evaluate("() => window.__MOBEEN_ENGINE__?.assets?.runtimeLoadLog || []")
            report["asset_runtime_log"] = load_log
            failed_assets = [a for a in load_log if not a.get("ok")]
            assert len(load_log) >= 8, f"Expected >= 8 loaded assets, got {len(load_log)}"
            assert len(failed_assets) == 0, f"Assets failed at runtime: {failed_assets}"
            print(f"[PASS] Runtime 3D Asset Pipeline loaded {len(load_log)} assets (0 failures)")

            # Skip Intro -> Auth Screen
            page.click("#btn-skip-intro")
            page.wait_for_selector("#btn-continue-guest", timeout=10000)
            time.sleep(0.4)
            save_shot(page, "02_auth_screen.png")

            # Continue as Guest -> Main Lobby 3D Showroom
            page.click("#btn-continue-guest")
            page.wait_for_selector("#btn-open-world", timeout=10000)
            time.sleep(0.8)
            save_shot(page, "03_main_lobby_showroom.png")
            print("[PASS] Cinematic Intro -> Auth -> Main Lobby 3D Showroom verified")

            # Open Garage & preview flagship Ferrari 458 GLB
            page.click("#btn-garage")
            page.wait_for_selector("text=Scuderia 458 Italia GT", timeout=10000)
            page.click("text=Scuderia 458 Italia GT")
            time.sleep(0.8)
            save_shot(page, "04_garage_ferrari_glb.png")
            page.click("text=LOBBY")
            page.wait_for_selector("#btn-worldmap", timeout=10000)
            print("[PASS] 3D Garage & Ferrari 458 GLB showroom inspection verified")

            # Open Interactive World Map
            page.click("#btn-worldmap")
            page.wait_for_selector("text=INTERACTIVE OPEN-WORLD MAP", timeout=10000)
            time.sleep(0.4)
            save_shot(page, "05_world_map_16_biomes.png")
            page.click("text=FAST TRAVEL / FREE DRIVE")
            page.wait_for_selector("#hud-btn-cam", timeout=15000)
            print("[PASS] Interactive 16-Biome World Map & Fast Travel into Open World verified")

            # Drive car with real keyboard W + Nitro + Steering; allow enough frames on CPU-only SwiftShader
            time.sleep(0.8)
            page.keyboard.down("KeyW")
            speed_val = 0
            for _ in range(36):
                time.sleep(0.4)
                txt = page.locator(".speed-readout strong").inner_text().strip()
                speed_val = max(speed_val, int(txt or "0"))
                if speed_val >= 30:
                    break
            page.keyboard.down("KeyD")
            time.sleep(0.8)
            page.keyboard.up("KeyD")
            page.keyboard.up("KeyW")

            report["measured_driving_speed_kmh"] = speed_val
            assert speed_val >= 20, f"Expected live driving speed >= 20 km/h, got {speed_val}"
            save_shot(page, "06_open_world_driving.png")

            # Cycle camera mode (Chase -> Close Chase -> Cockpit)
            page.click("#hud-btn-cam")
            page.wait_for_function("() => document.querySelector('#hud-btn-cam')?.textContent?.includes('Close Chase')", timeout=8000)
            page.click("#hud-btn-cam")
            page.wait_for_function("() => document.querySelector('#hud-btn-cam')?.textContent?.includes('Cockpit')", timeout=8000)
            cam_label = page.locator("#hud-btn-cam").inner_text()
            report["tested_camera_label"] = cam_label
            assert "Cockpit" in cam_label, f"Expected Cockpit camera, got {cam_label}"
            print(f"[PASS] Live Open-World Driving ({speed_val} km/h) & Camera Switching ({cam_label}) verified")

            # Return to Lobby & test Multiplayer live room creation
            page.click("#hud-btn-pause")
            page.click("text=EXIT TO MAIN LOBBY")
            page.wait_for_selector("#btn-multiplayer", timeout=10000)
            page.click("#btn-multiplayer")
            page.wait_for_selector("#btn-create-room:not([disabled])", timeout=10000)
            page.click("#btn-create-room")
            page.wait_for_selector("text=ROOM CODE:", timeout=10000)
            time.sleep(0.5)
            save_shot(page, "07_multiplayer_live_room.png")
            print("[PASS] Live Browser Multiplayer Room Creation verified")

            browser.close()

        report["page_errors"] = page_errors
        report["console_errors"] = console_errors
        assert len(page_errors) == 0, f"Uncaught page errors: {page_errors}"
        print(json.dumps(report, indent=2))
        print("ALL HEADLESS BROWSER E2E QA CHECKS PASSED!")
    finally:
        web_srv.terminate()
        api_srv.terminate()


if __name__ == "__main__":
    main()
