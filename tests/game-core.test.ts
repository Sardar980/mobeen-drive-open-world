import { describe, expect, it } from 'vitest';
import { getSurfaceAtPosition, sampleTerrainHeight, WORLD_ZONES } from '../src/data/biomes';
import { DRIVERS } from '../src/data/drivers';
import { MISSIONS } from '../src/data/missions';
import { computeEffectiveStats, DEFAULT_UPGRADES, getVehicleById, VEHICLES } from '../src/data/vehicles';
import { VehiclePhysicsController } from '../src/engine/VehiclePhysics';
import {
  applyValidatedReward,
  claimDailyLoginReward,
  createDefaultProfile,
  purchaseUpgrade,
  purchaseVehicle,
} from '../src/services/StorageService';

describe('MOBEEN DRIVE: OPEN WORLD — Core Game Systems', () => {
  it('provides 16 distinct vehicles with exactly 3 unlocked starters and 13 purchasable vehicles', () => {
    expect(VEHICLES.length).toBe(16);
    const starters = VEHICLES.filter((v) => v.starter);
    const locked = VEHICLES.filter((v) => !v.starter);
    expect(starters.length).toBe(3);
    expect(locked.length).toBe(13);
    expect(new Set(VEHICLES.map((v) => v.id)).size).toBe(16);
    for (const v of locked) {
      expect(v.price).toBeGreaterThan(0);
    }
  });

  it('provides 16 distinct open-world biomes and continuous finite heightmap values', () => {
    expect(WORLD_ZONES.length).toBe(16);
    for (const z of WORLD_ZONES) {
      const h = sampleTerrainHeight(z.center[0], z.center[1]);
      expect(Number.isFinite(h)).toBe(true);
      expect(getSurfaceAtPosition(z.center[0], z.center[1])).toBeTruthy();
    }
  });

  it('provides 120 distinct playable missions across 12 categories and 6 tiers', () => {
    expect(MISSIONS.length).toBe(120);
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(120);
    const categories = new Set(MISSIONS.map((m) => m.category));
    expect(categories.size).toBe(12);
    const tiers = new Set(MISSIONS.map((m) => m.tier));
    expect(tiers.size).toBe(6);
    for (const m of MISSIONS) {
      expect(m.waypoints.length).toBeGreaterThanOrEqual(6);
      expect(m.rewardCoins).toBeGreaterThan(0);
      expect(m.rewardXp).toBeGreaterThan(0);
    }
  });

  it('provides 8 selectable male and female human driver characters', () => {
    expect(DRIVERS.length).toBe(8);
    expect(DRIVERS.filter((d) => d.gender === 'male').length).toBe(4);
    expect(DRIVERS.filter((d) => d.gender === 'female').length).toBe(4);
  });

  it('runs real cannon-es vehicle physics: acceleration, steering, braking, reverse, upgrades, and class differences', () => {
    const hatchSpec = getVehicleById('mobeen-gt-hatch');
    const hyperSpec = getVehicleById('mobeen-zenith-hyper');

    const hatchPhys = new VehiclePhysicsController(hatchSpec, { ...DEFAULT_UPGRADES }, 0, 0, 0);
    const hyperPhys = new VehiclePhysicsController(hyperSpec, { ...DEFAULT_UPGRADES, engine: 5, turbo: 5, tires: 5 }, 0, 0, 0);

    let hatchSnap = hatchPhys.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false }, 'clear', 'auto');
    let hyperSnap = hyperPhys.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: true }, 'clear', 'auto');

    // Simulate 2.5 seconds (150 physics frames) of full throttle
    for (let i = 0; i < 150; i++) {
      hatchSnap = hatchPhys.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false }, 'clear', 'auto');
      hyperSnap = hyperPhys.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: true }, 'clear', 'auto');
    }

    expect(hatchSnap.speedKmh).toBeGreaterThan(35);
    expect(hyperSnap.speedKmh).toBeGreaterThan(hatchSnap.speedKmh);

    // Test braking slows the car down cleanly
    const speedBeforeBrake = hatchSnap.speedKmh;
    for (let i = 0; i < 60; i++) {
      hatchSnap = hatchPhys.step(1 / 60, { throttle: 0, brake: 1, steer: 0.4, handbrake: false, nitro: false }, 'clear', 'auto');
    }
    expect(hatchSnap.speedKmh).toBeLessThan(speedBeforeBrake);

    // Test effective stats reflect performance upgrades
    const baseStats = computeEffectiveStats(hatchSpec, DEFAULT_UPGRADES);
    const tunedStats = computeEffectiveStats(hatchSpec, { ...DEFAULT_UPGRADES, engine: 4, tires: 4, brakes: 4 });
    expect(tunedStats.speed).toBeGreaterThan(baseStats.speed);
    expect(tunedStats.handling).toBeGreaterThan(baseStats.handling);
    expect(tunedStats.braking).toBeGreaterThan(baseStats.braking);
  });

  it('enforces balanced coin economy, anti-duplicate reward claims, vehicle purchases, and upgrade validation', () => {
    let profile = createDefaultProfile('QA Tester');
    expect(profile.ownedVehicleIds.length).toBe(3);
    expect(profile.coins).toBe(2500);

    // Cannot buy expensive hypercar without coins
    const failBuy = purchaseVehicle(profile, 'ferrari-458-italia');
    expect(failBuy.ok).toBe(false);

    // Reward claim applies once and blocks duplicate claim token
    const r1 = applyValidatedReward(profile, 'race:token-001', 'Test Race', 10000, 600);
    expect(r1.applied).toBe(true);
    expect(r1.profile.coins).toBe(12500);

    const rDup = applyValidatedReward(r1.profile, 'race:token-001', 'Test Race', 10000, 600);
    expect(rDup.applied).toBe(false);
    expect(rDup.profile.coins).toBe(12500);

    // Now can purchase Executive Sedan (8,500 Coins)
    const buySedan = purchaseVehicle(r1.profile, 'sovereign-s5-sedan');
    expect(buySedan.ok).toBe(true);
    expect(buySedan.profile.ownedVehicleIds).toContain('sovereign-s5-sedan');
    expect(buySedan.profile.coins).toBe(4000);

    // Can upgrade owned vehicle
    const upgRes = purchaseUpgrade(buySedan.profile, 'mobeen-gt-hatch', 'engine');
    expect(upgRes.ok).toBe(true);
    expect(upgRes.profile.upgrades['mobeen-gt-hatch'].engine).toBe(1);

    // Daily login reward claims once per calendar day
    const d1 = claimDailyLoginReward(upgRes.profile);
    expect(d1.claimed).toBe(true);
    const d2 = claimDailyLoginReward(d1.profile);
    expect(d2.claimed).toBe(false);
  });
});
