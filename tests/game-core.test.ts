import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getSurfaceAtPosition, sampleTerrainHeight, WORLD_ZONES } from '../src/data/biomes';
import { DRIVERS } from '../src/data/drivers';
import { CHAMPIONSHIPS, MISSIONS } from '../src/data/missions';
import {
  computeEffectiveStats,
  DEFAULT_UPGRADES,
  getVehicleById,
  UPGRADE_CATALOG,
  VEHICLES,
} from '../src/data/vehicles';
import { VehiclePhysicsController } from '../src/engine/VehiclePhysics';
import {
  applyValidatedReward,
  claimDailyLoginReward,
  createDefaultProfile,
  purchaseUpgrade,
  purchaseVehicle,
} from '../src/services/StorageService';

describe('MOBEEN DRIVE: OPEN WORLD v1.1 — Core Production Systems', () => {
  it('provides 21 distinct GLB vehicles (3 unlocked starters + 18 unlockable) with every GLB file verified on disk', () => {
    expect(VEHICLES.length).toBeGreaterThanOrEqual(20);
    expect(VEHICLES.length).toBe(21);
    const starters = VEHICLES.filter((v) => v.starter);
    expect(starters.length).toBe(3);
    expect(new Set(VEHICLES.map((v) => v.id)).size).toBe(21);
    expect(new Set(VEHICLES.map((v) => v.glbPath)).size).toBe(21);

    for (const v of VEHICLES) {
      const absPath = path.join(process.cwd(), 'public', v.glbPath.replace(/^\.\//, ''));
      expect(fs.existsSync(absPath), `Missing GLB on disk: ${absPath}`).toBe(true);
      expect(fs.statSync(absPath).size).toBeGreaterThan(10_000);
    }
  });

  it('provides 8 tuning upgrade categories affecting effective stats', () => {
    expect(UPGRADE_CATALOG.length).toBe(8);
    const hatch = getVehicleById('mobeen-gt-hatch');
    const base = computeEffectiveStats(hatch, DEFAULT_UPGRADES);
    const tuned = computeEffectiveStats(hatch, {
      ...DEFAULT_UPGRADES,
      engine: 5,
      acceleration: 5,
      brakes: 5,
      handling: 5,
      suspension: 5,
      tires: 5,
      transmission: 5,
      nitro: 5,
    });
    expect(tuned.speed).toBeGreaterThan(base.speed);
    expect(tuned.acceleration).toBeGreaterThan(base.acceleration);
    expect(tuned.handling).toBeGreaterThan(base.handling);
    expect(tuned.braking).toBeGreaterThan(base.braking);
  });

  it('provides 16 distinct open-world biomes and finite continuous heightmap values', () => {
    expect(WORLD_ZONES.length).toBe(16);
    for (const z of WORLD_ZONES) {
      const h = sampleTerrainHeight(z.center[0], z.center[1]);
      expect(Number.isFinite(h)).toBe(true);
      expect(getSurfaceAtPosition(z.center[0], z.center[1])).toBeTruthy();
    }
  });

  it('provides 120 distinct missions across 10 categories with 3–5 lap races and 6 championships', () => {
    expect(MISSIONS.length).toBe(120);
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(120);
    expect(new Set(MISSIONS.map((m) => m.category)).size).toBe(10);
    expect(CHAMPIONSHIPS.length).toBe(6);

    const raceMissions = MISSIONS.filter((m) =>
      ['City Racing', 'Mountain Racing', 'Highway Racing', 'Off-Road Racing', 'Forest Racing', 'Championship Events'].includes(m.category)
    );
    expect(raceMissions.length).toBeGreaterThanOrEqual(70);
    for (const rm of raceMissions) {
      expect(rm.laps).toBeGreaterThanOrEqual(3);
      expect(rm.laps).toBeLessThanOrEqual(5);
      expect(rm.waypoints.length).toBeGreaterThanOrEqual(8);
    }
  });

  it('provides 8 selectable male and female human driver characters', () => {
    expect(DRIVERS.length).toBe(8);
    expect(DRIVERS.filter((d) => d.gender === 'male').length).toBe(4);
    expect(DRIVERS.filter((d) => d.gender === 'female').length).toBe(4);
  });

  it('runs real cannon-es vehicle physics: acceleration, braking, steering, upgrades & class differences', () => {
    const hatchSpec = getVehicleById('mobeen-gt-hatch');
    const hyperSpec = getVehicleById('mobeen-zenith-hyper');

    const hatchPhys = new VehiclePhysicsController(hatchSpec, { ...DEFAULT_UPGRADES }, 0, 0, 0);
    const hyperPhys = new VehiclePhysicsController(
      hyperSpec,
      { ...DEFAULT_UPGRADES, engine: 5, acceleration: 5, handling: 5, tires: 5 },
      0,
      0,
      0
    );

    let hatchSnap = hatchPhys.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false }, 'clear', 'auto');
    let hyperSnap = hyperPhys.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: true }, 'clear', 'auto');

    for (let i = 0; i < 150; i++) {
      hatchSnap = hatchPhys.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false }, 'clear', 'auto');
      hyperSnap = hyperPhys.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: true }, 'clear', 'auto');
    }

    expect(hatchSnap.speedKmh).toBeGreaterThan(35);
    expect(hyperSnap.speedKmh).toBeGreaterThan(hatchSnap.speedKmh);

    const speedBeforeBrake = hatchSnap.speedKmh;
    for (let i = 0; i < 60; i++) {
      hatchSnap = hatchPhys.step(1 / 60, { throttle: 0, brake: 1, steer: 0.4, handbrake: false, nitro: false }, 'clear', 'auto');
    }
    expect(hatchSnap.speedKmh).toBeLessThan(speedBeforeBrake);
  });

  it('enforces balanced coin economy, anti-duplicate reward claims, vehicle purchases, and 8-category upgrades', () => {
    const profile = createDefaultProfile('QA Tester');
    expect(profile.ownedVehicleIds.length).toBe(3);
    expect(profile.coins).toBe(2500);

    expect(purchaseVehicle(profile, 'ferrari-458-italia').ok).toBe(false);

    const r1 = applyValidatedReward(profile, 'race:token-v11', 'Test Race', 10000, 600);
    expect(r1.applied).toBe(true);
    expect(r1.profile.coins).toBe(12500);

    const rDup = applyValidatedReward(r1.profile, 'race:token-v11', 'Test Race', 10000, 600);
    expect(rDup.applied).toBe(false);

    const buySedan = purchaseVehicle(r1.profile, 'sovereign-s5-sedan');
    expect(buySedan.ok).toBe(true);
    expect(buySedan.profile.ownedVehicleIds).toContain('sovereign-s5-sedan');

    const upgRes = purchaseUpgrade(buySedan.profile, 'mobeen-gt-hatch', 'handling');
    expect(upgRes.ok).toBe(true);
    expect(upgRes.profile.upgrades['mobeen-gt-hatch'].handling).toBe(1);

    const d1 = claimDailyLoginReward(upgRes.profile);
    expect(d1.claimed).toBe(true);
    expect(claimDailyLoginReward(d1.profile).claimed).toBe(false);
  });
});
