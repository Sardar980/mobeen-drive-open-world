import { DEFAULT_UPGRADES, getDefaultCustomization, getUpgradeCost, getVehicleById, VEHICLES } from '../data/vehicles';
import { detectHardwareCapabilities } from '../engine/GraphicsProfile';
import {
  GameSettings,
  PlayerProfile,
  RaceHistoryEntry,
  UpgradeKey,
  VehicleCustomization,
} from '../types/game';

const PROFILE_KEY = 'mobeen_drive_profile_v1';
const SETTINGS_KEY = 'mobeen_drive_settings_v1';

export function createDefaultSettings(): GameSettings {
  const hw = detectHardwareCapabilities();
  return {
    graphics: hw.recommendedTier,
    resolutionScale: hw.isMobile ? 0.85 : 1.0,
    targetFps: hw.recommendedTier === 'LOW' ? 30 : 60,
    musicVolume: 0.42,
    engineVolume: 0.80,
    sfxVolume: 0.80,
    environmentVolume: 0.55,
    controlScheme: 'buttons',
    controlLayout: hw.isMobile ? 'compact' : 'standard',
    transmission: 'auto',
    cameraMode: 'chase',
    unit: 'KMH',
    showMinimap: true,
    steeringSensitivity: 1.0,
    tiltSensitivity: 1.0,
    tiltCalibrationOffset: 0,
    cameraSensitivity: 1.0,
    aiDifficultyMultiplier: 1.0,
    language: 'en',
    introSeen: false,
  };
}

export function createDefaultProfile(username = 'Guest Driver'): PlayerProfile {
  const starterIds = VEHICLES.filter((v) => v.starter).map((v) => v.id);
  const customizations: Record<string, VehicleCustomization> = {};
  const upgrades: Record<string, typeof DEFAULT_UPGRADES> = {};
  for (const v of VEHICLES) {
    customizations[v.id] = getDefaultCustomization(v);
    upgrades[v.id] = { ...DEFAULT_UPGRADES };
  }

  return {
    id: `guest-${Math.random().toString(36).slice(2, 10)}`,
    username,
    isGuest: true,
    authProvider: 'guest',
    level: 1,
    xp: 0,
    coins: 2500,
    selectedVehicleId: starterIds[0],
    selectedDriverId: 'sardar-mobeen',
    driverOutfit: 'pro_racing',
    driverHelmet: 'full_carbon',
    ownedVehicleIds: starterIds,
    ownedStoreItems: [],
    customizations,
    upgrades,
    completedMissions: {},
    championshipPoints: {},
    claimedRewardTokens: [],
    rewardHistory: [],
    purchaseHistory: [],
    raceHistory: [],
    bestLaps: {},
    stats: {
      racesCompleted: 0,
      racesWon: 0,
      totalDistanceKm: 0,
      topSpeedKmh: 0,
      totalDriftScore: 0,
      multiplayerRaces: 0,
    },
    lastDailyRewardDate: '',
    dailyStreak: 0,
  };
}

export function loadSettings(): GameSettings {
  const def = createDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return def;
    return { ...def, ...JSON.parse(raw) };
  } catch {
    return def;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage quota fallback
  }
}

export function loadProfile(): PlayerProfile {
  const def = createDefaultProfile();
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    // Merge upgrades carefully so legacy v1.0 saves receive new 8-category upgrade keys seamlessly
    const mergedUpgrades: Record<string, typeof DEFAULT_UPGRADES> = { ...def.upgrades };
    if (parsed.upgrades) {
      for (const [vid, upg] of Object.entries(parsed.upgrades)) {
        mergedUpgrades[vid] = { ...DEFAULT_UPGRADES, ...upg };
      }
    }
    return {
      ...def,
      ...parsed,
      customizations: { ...def.customizations, ...(parsed.customizations ?? {}) },
      upgrades: mergedUpgrades,
      championshipPoints: { ...(parsed.championshipPoints ?? {}) },
      stats: { ...def.stats, ...(parsed.stats ?? {}) },
    };
  } catch {
    return def;
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Storage quota fallback
  }
}

export function clearLocalAuthSession(): void {
  try {
    localStorage.removeItem('mobeen_auth_token');
  } catch {
    // ignore
  }
}

export function xpForLevel(level: number): number {
  return Math.round(500 * Math.pow(level, 1.35));
}

export function applyValidatedReward(
  profile: PlayerProfile,
  claimToken: string,
  source: string,
  coins: number,
  xp: number
): { profile: PlayerProfile; applied: boolean; reason?: string } {
  if (!claimToken || profile.claimedRewardTokens.includes(claimToken)) {
    return { profile, applied: false, reason: 'Duplicate reward claim blocked.' };
  }
  const safeCoins = Math.max(0, Math.min(200000, Math.round(coins)));
  const safeXp = Math.max(0, Math.min(25000, Math.round(xp)));

  let newXp = profile.xp + safeXp;
  let newLevel = profile.level;
  while (newXp >= xpForLevel(newLevel)) {
    newXp -= xpForLevel(newLevel);
    newLevel++;
  }

  const next: PlayerProfile = {
    ...profile,
    coins: profile.coins + safeCoins,
    xp: newXp,
    level: newLevel,
    claimedRewardTokens: [...profile.claimedRewardTokens.slice(-300), claimToken],
    rewardHistory: [
      { id: `rw-${Date.now()}`, claimToken, timestamp: Date.now(), source, coins: safeCoins, xp: safeXp },
      ...profile.rewardHistory.slice(0, 79),
    ],
  };
  saveProfile(next);
  return { profile: next, applied: true };
}

export function purchaseVehicle(
  profile: PlayerProfile,
  vehicleId: string
): { profile: PlayerProfile; ok: boolean; error?: string } {
  const spec = getVehicleById(vehicleId);
  if (profile.ownedVehicleIds.includes(spec.id)) {
    return { profile, ok: false, error: 'Vehicle already owned.' };
  }
  if (profile.coins < spec.price) {
    return { profile, ok: false, error: `Insufficient coins. Need ${spec.price.toLocaleString()} coins.` };
  }
  const next: PlayerProfile = {
    ...profile,
    coins: profile.coins - spec.price,
    ownedVehicleIds: [...profile.ownedVehicleIds, spec.id],
    selectedVehicleId: spec.id,
    purchaseHistory: [
      { id: `buy-${Date.now()}`, timestamp: Date.now(), itemName: spec.name, price: spec.price, kind: 'vehicle' },
      ...(profile.purchaseHistory ?? []).slice(0, 59),
    ],
  };
  saveProfile(next);
  return { profile: next, ok: true };
}

export function purchaseUpgrade(
  profile: PlayerProfile,
  vehicleId: string,
  key: UpgradeKey
): { profile: PlayerProfile; ok: boolean; error?: string } {
  if (!profile.ownedVehicleIds.includes(vehicleId)) {
    return { profile, ok: false, error: 'Purchase vehicle before upgrading.' };
  }
  const spec = getVehicleById(vehicleId);
  const curUpgrades = { ...DEFAULT_UPGRADES, ...(profile.upgrades[vehicleId] ?? {}) };
  const curLevel = curUpgrades[key] ?? 0;
  if (curLevel >= 5) {
    return { profile, ok: false, error: 'Upgrade already at maximum level (5/5).' };
  }
  const cost = getUpgradeCost(key, curLevel + 1, spec.price);
  if (profile.coins < cost) {
    return { profile, ok: false, error: `Need ${cost.toLocaleString()} coins.` };
  }

  const next: PlayerProfile = {
    ...profile,
    coins: profile.coins - cost,
    upgrades: {
      ...profile.upgrades,
      [vehicleId]: { ...curUpgrades, [key]: curLevel + 1 },
    },
    purchaseHistory: [
      { id: `upg-${Date.now()}`, timestamp: Date.now(), itemName: `${spec.name} • ${key.toUpperCase()} Lv.${curLevel + 1}`, price: cost, kind: 'upgrade' },
      ...(profile.purchaseHistory ?? []).slice(0, 59),
    ],
  };
  saveProfile(next);
  return { profile: next, ok: true };
}

export function claimDailyLoginReward(profile: PlayerProfile): {
  profile: PlayerProfile;
  claimed: boolean;
  coins: number;
  streak: number;
} {
  const today = new Date().toISOString().slice(0, 10);
  if (profile.lastDailyRewardDate === today) {
    return { profile, claimed: false, coins: 0, streak: profile.dailyStreak };
  }
  const streak = Math.min(7, profile.dailyStreak + 1);
  const coins = 800 + streak * 350;
  const res = applyValidatedReward(profile, `daily:${today}`, `Daily Login Streak (Day ${streak})`, coins, 120);
  const next: PlayerProfile = {
    ...res.profile,
    lastDailyRewardDate: today,
    dailyStreak: streak,
  };
  saveProfile(next);
  return { profile: next, claimed: true, coins, streak };
}

export function recordRaceHistory(
  profile: PlayerProfile,
  entry: RaceHistoryEntry,
  missionId?: string,
  driftScore = 0,
  topSpeedKmh = 0,
  isMultiplayer = false
): PlayerProfile {
  const completedMissions = { ...profile.completedMissions };
  if (missionId) {
    const prev = completedMissions[missionId];
    completedMissions[missionId] = {
      stars: Math.max(prev?.stars ?? 0, entry.stars),
      bestTimeSec: prev ? Math.min(prev.bestTimeSec, entry.timeSec) : entry.timeSec,
      bestScore: Math.max(prev?.bestScore ?? 0, driftScore),
    };
  }
  const bestLaps = { ...profile.bestLaps };
  if (entry.bestLapSec && entry.bestLapSec > 0) {
    const prevLap = bestLaps[entry.title];
    if (!prevLap || entry.bestLapSec < prevLap) bestLaps[entry.title] = entry.bestLapSec;
  }

  const next: PlayerProfile = {
    ...profile,
    completedMissions,
    bestLaps,
    raceHistory: [entry, ...profile.raceHistory.slice(0, 49)],
    stats: {
      ...profile.stats,
      racesCompleted: profile.stats.racesCompleted + 1,
      racesWon: profile.stats.racesWon + (entry.position === 1 ? 1 : 0),
      topSpeedKmh: Math.max(profile.stats.topSpeedKmh, Math.round(topSpeedKmh)),
      totalDriftScore: profile.stats.totalDriftScore + driftScore,
      multiplayerRaces: profile.stats.multiplayerRaces + (isMultiplayer ? 1 : 0),
    },
  };
  saveProfile(next);
  return next;
}
