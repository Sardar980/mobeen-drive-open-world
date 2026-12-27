import {
  BiomeId,
  ChampionshipDef,
  MissionCategory,
  MissionDef,
  TimeOfDay,
  VehicleCategory,
  WeatherType,
} from '../types/game';
import { getZoneById } from './biomes';

export const CHAMPIONSHIPS: ChampionshipDef[] = [
  {
    id: 'champ-metropolis',
    title: 'Metropolis Street Cup',
    subtitle: '3-Event Urban & Highway Championship (3–4 Laps each)',
    tier: 1,
    missionIds: ['mission-001', 'mission-008', 'mission-018'],
    bonusCoins: 15000,
    bonusXp: 1500,
  },
  {
    id: 'champ-karakoram',
    title: 'Karakoram Alpine Trophy',
    subtitle: '3-Event Mountain, Forest & Snow Rally Championship',
    tier: 2,
    missionIds: ['mission-002', 'mission-005', 'mission-028'],
    bonusCoins: 24000,
    bonusXp: 2400,
  },
  {
    id: 'champ-sirocco',
    title: 'Sirocco Endurance Tour',
    subtitle: '3-Event Desert Highway & Off-Road Championship',
    tier: 3,
    missionIds: ['mission-003', 'mission-004', 'mission-038'],
    bonusCoins: 36000,
    bonusXp: 3500,
  },
  {
    id: 'champ-coastal-gp',
    title: 'Azure Coast Grand Prix',
    subtitle: '3-Event Coastal & GP Circuit 4–5 Lap Championship',
    tier: 4,
    missionIds: ['mission-048', 'mission-058', 'mission-068'],
    bonusCoins: 55000,
    bonusXp: 5200,
  },
  {
    id: 'champ-supercar',
    title: 'Mobeen Supercar World Series',
    subtitle: '3-Event 5-Lap Pro Supercar Championship',
    tier: 5,
    missionIds: ['mission-078', 'mission-088', 'mission-098'],
    bonusCoins: 85000,
    bonusXp: 7500,
  },
  {
    id: 'champ-hyper-legends',
    title: 'Sardar Hypercar Legends Championship',
    subtitle: 'Ultimate 3-Event 5-Lap Hypercar Finale',
    tier: 6,
    missionIds: ['mission-108', 'mission-114', 'mission-120'],
    bonusCoins: 140000,
    bonusXp: 12000,
  },
];

function buildSubstantialRoute(
  zoneId: BiomeId,
  style: 'grand_circuit' | 'mountain_loop' | 'highway_ring' | 'offroad_loop' | 'runway_loop',
  scale: number,
  seed: number
): { start: [number, number, number]; waypoints: Array<[number, number]> } {
  const z = getZoneById(zoneId);
  const [cx, cz] = z.center;
  const angOffset = ((seed * 41) % 360) * (Math.PI / 180);
  const waypoints: Array<[number, number]> = [];

  if (style === 'highway_ring') {
    const pts = 12;
    const rad = 760 * Math.min(1.15, scale);
    for (let i = 0; i < pts; i++) {
      const a = angOffset + (i / pts) * Math.PI * 2;
      waypoints.push([Math.round(Math.cos(a) * rad), Math.round(Math.sin(a) * rad)]);
    }
  } else if (style === 'runway_loop') {
    const pts: Array<[number, number]> = [
      [-480, 1520],
      [-180, 1520],
      [180, 1520],
      [340, 1380],
      [220, 1220],
      [-120, 1260],
      [-420, 1360],
      [-540, 1460],
    ];
    for (const [x, y] of pts) waypoints.push([x, y]);
  } else if (style === 'mountain_loop' || style === 'offroad_loop') {
    const pts = 10;
    for (let i = 0; i < pts; i++) {
      const a = angOffset + (i / pts) * Math.PI * 2;
      const r = (240 + Math.sin(i * 2.1 + seed) * 75) * scale;
      waypoints.push([
        Math.round(Math.max(-1840, Math.min(1840, cx + Math.cos(a) * r))),
        Math.round(Math.max(-1840, Math.min(1840, cz + Math.sin(a) * r))),
      ]);
    }
  } else {
    // Grand technical circuit (10 wide checkpoints per lap)
    const pts = 10;
    for (let i = 0; i < pts; i++) {
      const a = angOffset + (i / pts) * Math.PI * 2;
      const rx = (280 + ((i * 37 + seed * 19) % 90)) * scale;
      const rz = (220 + ((i * 53 + seed * 23) % 85)) * scale;
      waypoints.push([
        Math.round(Math.max(-1840, Math.min(1840, cx + Math.cos(a) * rx))),
        Math.round(Math.max(-1840, Math.min(1840, cz + Math.sin(a) * rz))),
      ]);
    }
  }

  const p0 = waypoints[0];
  const p1 = waypoints[1] ?? [p0[0], p0[1] + 50];
  const heading = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
  return { start: [p0[0], p0[1], heading], waypoints };
}

const CATEGORY_CYCLE: MissionCategory[] = [
  'City Racing',
  'Mountain Racing',
  'Highway Racing',
  'Off-Road Racing',
  'Forest Racing',
  'Drift Challenges',
  'Time Trials',
  'Championship Events',
  'Multiplayer Events',
  'Special Challenges',
];

const BIOMES_FOR_CATEGORY: Record<MissionCategory, BiomeId[]> = {
  'City Racing': ['modern_city', 'downtown', 'commercial', 'residential'],
  'Mountain Racing': ['mountain_pass', 'snow_summit'],
  'Highway Racing': ['grand_highway', 'desert_highway', 'coastal_road'],
  'Off-Road Racing': ['offroad_basin', 'countryside', 'village'],
  'Forest Racing': ['pine_forest', 'countryside', 'mountain_pass'],
  'Drift Challenges': ['industrial_port', 'mountain_pass', 'downtown', 'coastal_road'],
  'Time Trials': ['gp_circuit', 'coastal_road', 'airport_runway', 'grand_highway'],
  'Championship Events': ['gp_circuit', 'modern_city', 'mountain_pass', 'coastal_road', 'desert_highway'],
  'Multiplayer Events': ['gp_circuit', 'modern_city', 'coastal_road', 'grand_highway', 'mountain_pass'],
  'Special Challenges': ['airport_runway', 'village', 'industrial_port', 'snow_summit'],
};

const WEATHERS: WeatherType[] = ['clear', 'cloudy', 'rain', 'fog', 'sunset' as never, 'snow', 'dust', 'heavy_rain', 'storm'].filter(
  (w): w is WeatherType => w !== ('sunset' as never)
);
const TIMES: TimeOfDay[] = ['day', 'sunset', 'night', 'sunrise'];

const RIVAL_BOSSES = [
  'Rival Boss: Tariq "Apex" Malik',
  'Rival Boss: Elena "Frostbite" Vance',
  'Rival Boss: Kenji "Sideways" Takahashi',
  'Rival Boss: Victor "V12" Moretti',
  'Rival Boss: Zara "Desert Storm" Al-Harbi',
  'Rival Boss: Grand Champion Sardar X',
];

const ADJECTIVES = [
  'Metropolis', 'Karakoram', 'Apex', 'Velocity', 'Midnight', 'Sirocco', 'Emerald', 'Glacier',
  'Titanium', 'Horizon', 'Obsidian', 'Monsoon', 'Valkyrie', 'Crimson', 'Granite', 'Zenith',
];

const NOUNS: Record<MissionCategory, string[]> = {
  'City Racing': ['Grand Circuit', 'Boulevard Cup', 'Skyline Rush', 'Downtown GP'],
  'Mountain Racing': ['Switchback Cup', 'Summit Climb', 'Alpine Touge', 'Ridge Enduro'],
  'Highway Racing': ['Express Ringway', 'Canyon Blitz', 'Coastal Sprint', 'Overdrive Cup'],
  'Off-Road Racing': ['Redrock Baja', 'Canyon Trail', 'Village Rally', 'Mud Expedition'],
  'Forest Racing': ['Pine Valley Stage', 'Timber Circuit', 'Rainforest Sprint', 'Canopy Cup'],
  'Drift Challenges': ['Tandem Drift', 'Hairpin Slide', 'Smoke Masters', 'Angle King'],
  'Time Trials': ['Hotlap Chrono', 'Apex Attack', 'Sector Blitz', 'Clock Breaker'],
  'Championship Events': ['Championship Heat', 'Title Round', 'Series Finale', 'Crown GP'],
  'Multiplayer Events': ['Online Qualifier', 'Friends Cup', 'Global Grid', 'Squad Showdown'],
  'Special Challenges': ['Boss Duel', 'Fragile Express', 'Radar Trap', 'Sky Ramp Stunt'],
};

function generateAll120Missions(): MissionDef[] {
  const list: MissionDef[] = [];
  const champLookup = new Map<string, string>();
  for (const c of CHAMPIONSHIPS) {
    for (const mid of c.missionIds) champLookup.set(mid, c.id);
  }

  for (let i = 0; i < 120; i++) {
    const id = `mission-${String(i + 1).padStart(3, '0')}`;
    const tier = Math.min(6, Math.floor(i / 20) + 1);
    // Strict sequential career progression: ONLY Mission 1 is initially unlocked; Mission N unlocks Mission N+1
    const unlockReq = i;

    const cat = CATEGORY_CYCLE[i % CATEGORY_CYCLE.length];
    const zonePool = BIOMES_FOR_CATEGORY[cat];
    const zoneId = zonePool[Math.floor(i / CATEGORY_CYCLE.length) % zonePool.length];
    const zone = getZoneById(zoneId);

    const style =
      zoneId === 'grand_highway'
        ? 'highway_ring'
        : zoneId === 'airport_runway'
          ? 'runway_loop'
          : cat === 'Mountain Racing' || cat === 'Forest Racing'
            ? 'mountain_loop'
            : cat === 'Off-Road Racing'
              ? 'offroad_loop'
              : 'grand_circuit';

    const scale = 0.95 + ((i % 4) * 0.10);
    const { start, waypoints } = buildSubstantialRoute(zoneId, style, scale, i + 11);

    const weather: WeatherType =
      zoneId === 'snow_summit'
        ? 'snow'
        : zoneId === 'desert_highway' && i % 2 === 0
          ? 'dust'
          : WEATHERS[(i * 3 + tier) % WEATHERS.length];
    const timeOfDay = TIMES[(i + tier) % TIMES.length];

    // Substantial 3–5 lap races for all race/championship events!
    const isMultiLapRace =
      cat === 'City Racing' ||
      cat === 'Mountain Racing' ||
      cat === 'Highway Racing' ||
      cat === 'Off-Road Racing' ||
      cat === 'Forest Racing' ||
      cat === 'Championship Events' ||
      cat === 'Multiplayer Events';

    const laps = isMultiLapRace
      ? tier >= 5 || cat === 'Championship Events'
        ? 5
        : tier >= 3
          ? 4
          : 3
      : cat === 'Time Trials'
        ? 3
        : 2;

    const specialSub = i % 4; // 0: Boss Duel, 1: Fragile Delivery, 2: Speed Trap, 3: Stunt Jump
    const isBoss = cat === 'Special Challenges' && specialSub === 0;
    const isDelivery = cat === 'Special Challenges' && specialSub === 1;
    const isSpeedTrap = cat === 'Special Challenges' && specialSub === 2;
    const isStunt = cat === 'Special Challenges' && specialSub === 3;

    const aiCount = isBoss
      ? 1
      : isMultiLapRace
        ? Math.min(12, 4 + tier + (i % 3))
        : 0;

    const bossName = isBoss ? RIVAL_BOSSES[Math.floor(i / 20) % RIVAL_BOSSES.length] : undefined;
    const timeLimitSec =
      cat === 'Time Trials'
        ? Math.max(120, 210 - tier * 10)
        : cat === 'Drift Challenges'
          ? 120
          : isDelivery || isSpeedTrap || isStunt
            ? 110
            : undefined;

    const targetDriftScore = cat === 'Drift Challenges' ? 2400 + tier * 1200 : undefined;
    const targetSpeedKmh = isSpeedTrap ? 195 + tier * 32 : undefined;
    const targetJumpMeters = isStunt ? 24 + tier * 6 : undefined;
    const fragileCargo = isDelivery;

    const adj = ADJECTIVES[(i * 5 + tier) % ADJECTIVES.length];
    const nounArr = NOUNS[cat];
    const noun = nounArr[Math.floor(i / CATEGORY_CYCLE.length) % nounArr.length];
    const title = `${adj} ${zone.name.split(' ')[0]} ${noun} (${laps}L)`;

    const recommendedCategory: VehicleCategory =
      cat === 'Off-Road Racing'
        ? 'Off-Road 4x4'
        : cat === 'Mountain Racing' || cat === 'Forest Racing'
          ? 'SUV'
          : isDelivery
            ? 'Utility'
            : tier >= 6
              ? 'Hypercar'
              : tier >= 5
                ? 'Supercar'
                : tier >= 3
                  ? 'Modern Sports'
                  : 'Hatchback';

    const desc = isBoss
      ? `3-lap high-stakes 1v1 showdown against ${bossName} across ${zone.name}.`
      : cat === 'Drift Challenges'
        ? `Score ${targetDriftScore?.toLocaleString()} drift points across ${zone.name} (${weather.replace('_', ' ')}).`
        : isSpeedTrap
          ? `Hit ${targetSpeedKmh} km/h through the speed radar circuit in ${zone.name}.`
          : isDelivery
            ? `Deliver fragile priority cargo across ${zone.name} with ≥40% integrity.`
            : `${laps}-lap race across ${zone.name} (${waypoints.length} checkpoints/lap, ${aiCount} AI rivals, ${weather.replace('_', ' ')} / ${timeOfDay}).`;

    list.push({
      id,
      index: i + 1,
      tier,
      title,
      description: desc,
      category: cat,
      zoneId,
      weather,
      timeOfDay,
      startPos: start,
      waypoints,
      laps: isBoss ? 3 : laps,
      aiCount,
      aiDifficulty: Math.min(1.15, 0.72 + tier * 0.07 + (isBoss ? 0.06 : 0)),
      bossName,
      championshipId: champLookup.get(id),
      timeLimitSec,
      targetDriftScore,
      targetSpeedKmh,
      targetJumpMeters,
      fragileCargo,
      recommendedCategory,
      rewardCoins: 2200 + tier * 1850 + laps * 450 + (isBoss ? 5000 : 0),
      rewardXp: 300 + tier * 240 + laps * 60 + (isBoss ? 700 : 0),
      unlockRequirementCount: unlockReq,
    });
  }

  return list;
}

export const MISSIONS: MissionDef[] = generateAll120Missions();

export function getMissionById(id: string): MissionDef | undefined {
  return MISSIONS.find((m) => m.id === id);
}
