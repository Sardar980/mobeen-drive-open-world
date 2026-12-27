import { BiomeId, MissionCategory, MissionDef, TimeOfDay, VehicleCategory, WeatherType } from '../types/game';
import { getZoneById } from './biomes';

interface MissionTemplate {
  title: string;
  category: MissionCategory;
  zoneId: BiomeId;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  routeStyle: 'loop' | 'sprint' | 'switchback' | 'runway' | 'oval' | 'coastal';
  scale: number;
  laps: number;
  aiCount: number;
  bossName?: string;
  timeLimitSec?: number;
  targetDriftScore?: number;
  targetSpeedKmh?: number;
  targetJumpMeters?: number;
  fragileCargo?: boolean;
  recommendedCategory?: VehicleCategory;
  desc: string;
}

function buildRoute(
  zoneId: BiomeId,
  style: MissionTemplate['routeStyle'],
  scale: number,
  seed: number
): { start: [number, number, number]; waypoints: Array<[number, number]> } {
  const z = getZoneById(zoneId);
  const [cx, cz] = z.center;
  const angOffset = ((seed * 37) % 360) * (Math.PI / 180);
  const waypoints: Array<[number, number]> = [];

  if (style === 'oval') {
    const rx = 245 * scale;
    const rz = 150 * scale;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      waypoints.push([Math.round(cx + Math.cos(a) * rx), Math.round(cz + Math.sin(a) * rz)]);
    }
  } else if (style === 'runway') {
    const startX = -460;
    const endX = 240;
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      waypoints.push([Math.round(startX + (endX - startX) * t), 1520 + (i % 2 === 0 ? 0 : 8 * (seed % 2 === 0 ? 1 : -1))]);
    }
  } else if (style === 'switchback') {
    const dirX = Math.cos(angOffset);
    const dirZ = Math.sin(angOffset);
    const perpX = -dirZ;
    const perpZ = dirX;
    for (let i = 0; i < 8; i++) {
      const forward = (i - 3.5) * 95 * scale;
      const sway = (i % 2 === 0 ? 1 : -1) * 75 * scale;
      waypoints.push([
        Math.round(Math.max(-1850, Math.min(1850, cx + dirX * forward + perpX * sway))),
        Math.round(Math.max(-1850, Math.min(1850, cz + dirZ * forward + perpZ * sway))),
      ]);
    }
  } else if (style === 'sprint' || style === 'coastal') {
    const steps = 7;
    const dirX = Math.cos(angOffset);
    const dirZ = Math.sin(angOffset);
    for (let i = 0; i < steps; i++) {
      const d = (i - 2) * 115 * scale;
      const curve = Math.sin(i * 0.9 + seed) * 65 * scale;
      waypoints.push([
        Math.round(Math.max(-1850, Math.min(1850, cx + dirX * d - dirZ * curve))),
        Math.round(Math.max(-1850, Math.min(1850, cz + dirZ * d + dirX * curve))),
      ]);
    }
  } else {
    // City / biome closed loop
    const pts = 8;
    for (let i = 0; i < pts; i++) {
      const a = angOffset + (i / pts) * Math.PI * 2;
      const r = (165 + ((i * 53 + seed * 19) % 85)) * scale;
      waypoints.push([
        Math.round(Math.max(-1850, Math.min(1850, cx + Math.cos(a) * r))),
        Math.round(Math.max(-1850, Math.min(1850, cz + Math.sin(a) * r))),
      ]);
    }
  }

  const p0 = waypoints[0];
  const p1 = waypoints[1] ?? [p0[0], p0[1] + 50];
  const heading = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
  return { start: [p0[0], p0[1], heading], waypoints };
}

const BIOME_ROTATION: BiomeId[] = [
  'modern_city',
  'downtown',
  'residential',
  'commercial',
  'coastal_road',
  'grand_highway',
  'mountain_pass',
  'snow_summit',
  'desert_highway',
  'pine_forest',
  'countryside',
  'village',
  'offroad_basin',
  'gp_circuit',
  'industrial_port',
  'airport_runway',
];

const WEATHER_ROTATION: WeatherType[] = ['clear', 'cloudy', 'rain', 'sunset' as never, 'fog', 'snow', 'dust', 'heavy_rain', 'storm'].filter(
  (w): w is WeatherType => w !== ('sunset' as never)
);
const TIME_ROTATION: TimeOfDay[] = ['day', 'sunset', 'night', 'sunrise'];

const RIVAL_BOSSES = [
  'Rival Boss: Tariq "Apex" Malik',
  'Rival Boss: Elena "Frostbite" Vance',
  'Rival Boss: Kenji "Sideways" Takahashi',
  'Rival Boss: Victor "V12" Moretti',
  'Rival Boss: Zara "Desert Storm" Al-Harbi',
  'Rival Boss: Marcus "Redline" Cole',
  'Rival Boss: Nadia "Midnight" Dar',
  'Rival Boss: Commander "Iron" Vance',
  'Rival Boss: Rico "Turbo" Delgado',
  'Rival Boss: Grand Champion Sardar X',
];

const CORE_HANDCRAFTED: MissionTemplate[] = [
  { title: 'Metropolis Ignition', category: 'Street Racing', zoneId: 'modern_city', weather: 'clear', timeOfDay: 'day', routeStyle: 'loop', scale: 1.0, laps: 2, aiCount: 5, recommendedCategory: 'Hatchback', desc: 'Your debut 2-lap street circuit through Mobeen Metropolis boulevards.' },
  { title: 'Skyline Midnight Sprint', category: 'Street Racing', zoneId: 'downtown', weather: 'rain', timeOfDay: 'night', routeStyle: 'sprint', scale: 1.1, laps: 1, aiCount: 6, recommendedCategory: 'Classic Sports', desc: 'Neon-lit rain sprint beneath Skyline Financial towers.' },
  { title: 'Azure Coast Time Attack', category: 'Time Trial', zoneId: 'coastal_road', weather: 'clear', timeOfDay: 'sunrise', routeStyle: 'coastal', scale: 1.15, laps: 1, aiCount: 0, timeLimitSec: 72, recommendedCategory: 'Modern Sports', desc: 'Beat the coastal sunrise clock along reflective ocean bridges.' },
  { title: 'Karakoram Hairpin Drift', category: 'Drift Challenge', zoneId: 'mountain_pass', weather: 'fog', timeOfDay: 'sunset', routeStyle: 'switchback', scale: 1.0, laps: 1, aiCount: 0, timeLimitSec: 85, targetDriftScore: 2200, recommendedCategory: 'Classic Sports', desc: 'Link continuous mountain switchback drifts above the clouds.' },
  { title: 'Stonehaven Fragile Express', category: 'Delivery', zoneId: 'village', weather: 'cloudy', timeOfDay: 'day', routeStyle: 'sprint', scale: 0.95, laps: 1, aiCount: 0, timeLimitSec: 95, fragileCargo: true, recommendedCategory: 'SUV', desc: 'Deliver medical supplies across Stonehaven cobble lanes without heavy collisions.' },
  { title: 'Horizon Runway Radar 260', category: 'Speed Trap', zoneId: 'airport_runway', weather: 'clear', timeOfDay: 'day', routeStyle: 'runway', scale: 1.0, laps: 1, aiCount: 0, timeLimitSec: 55, targetSpeedKmh: 220, recommendedCategory: 'Modern Sports', desc: 'Blast down the 1.2 km airfield tarmac and trigger the radar trap above 220 km/h.' },
  { title: 'Redrock Mud Expedition', category: 'Off-Road', zoneId: 'offroad_basin', weather: 'dust', timeOfDay: 'sunset', routeStyle: 'switchback', scale: 1.05, laps: 1, aiCount: 4, recommendedCategory: 'SUV', desc: 'Conquer steep Redrock gravel inclines against 4 off-road rivals.' },
  { title: 'Mobeen GP Qualifier', category: 'Circuit Racing', zoneId: 'gp_circuit', weather: 'clear', timeOfDay: 'day', routeStyle: 'oval', scale: 1.0, laps: 3, aiCount: 7, recommendedCategory: 'Modern Sports', desc: '3-lap FIA-style circuit showdown at Mobeen International Circuit.' },
  { title: 'Glacier Ridge Rally Stage', category: 'Rally', zoneId: 'snow_summit', weather: 'snow', timeOfDay: 'day', routeStyle: 'switchback', scale: 1.0, laps: 1, aiCount: 3, recommendedCategory: 'Rally', desc: 'High-altitude snow stage where AWD traction and early braking decide the podium.' },
  { title: 'Airfield Sky Ramp Stunt', category: 'Stunt Challenge', zoneId: 'airport_runway', weather: 'clear', timeOfDay: 'sunset', routeStyle: 'runway', scale: 1.0, laps: 1, aiCount: 0, timeLimitSec: 65, targetJumpMeters: 28, recommendedCategory: 'Muscle', desc: 'Launch cleanly off Horizon Airfield stunt ramps for a 28m+ jump.' },
  { title: 'Boss Duel: Apex of Metropolis', category: 'Boss Duel', zoneId: 'modern_city', weather: 'clear', timeOfDay: 'night', routeStyle: 'loop', scale: 1.05, laps: 2, aiCount: 1, bossName: RIVAL_BOSSES[0], recommendedCategory: 'Modern Sports', desc: '1v1 head-to-head street duel against Tariq "Apex" Malik under downtown floodlights.' },
  { title: 'Sirocco Highway Blitz', category: 'Checkpoint', zoneId: 'desert_highway', weather: 'dust', timeOfDay: 'day', routeStyle: 'sprint', scale: 1.2, laps: 1, aiCount: 0, timeLimitSec: 68, recommendedCategory: 'Supercar', desc: 'Thread desert checkpoints at 300+ km/h before the canyon sandstorm closes in.' },
];

const CATEGORY_CYCLE: MissionCategory[] = [
  'Street Racing',
  'Circuit Racing',
  'Mountain Racing',
  'Off-Road',
  'Rally',
  'Delivery',
  'Time Trial',
  'Speed Trap',
  'Drift Challenge',
  'Stunt Challenge',
  'Checkpoint',
  'Boss Duel',
];

const ADJECTIVES = [
  'Apex', 'Velocity', 'Thunder', 'Horizon', 'Obsidian', 'Crimson', 'Alpine', 'Solar', 'Phantom', 'Emerald',
  'Titanium', 'Monsoon', 'Midnight', 'Valkyrie', 'Granite', 'Nitro', 'Vortex', 'Zenith', 'Sirocco', 'Glacier',
];

const NOUNS: Record<MissionCategory, string[]> = {
  'Street Racing': ['Showdown', 'Cup', 'Rush', 'Takedown', 'Derby'],
  'Circuit Racing': ['Grand Prix', 'Endurance', 'Trophy', 'Masters', 'Championship'],
  'Mountain Racing': ['Climb', 'Touge', 'Descent', 'Switchback', 'Summit Run'],
  'Off-Road': ['Expedition', 'Crawl', 'Trailblazer', 'Canyon Run', 'Baja'],
  'Rally': ['Special Stage', 'Gravel Sprint', 'Tarmac Stage', 'Snow Stage', 'WRC Leg'],
  'Delivery': ['Courier', 'Express', 'Priority Freight', 'Convoy', 'Supply Run'],
  'Time Trial': ['Chrono', 'Hotlap', 'Apex Clock', 'Flash Run', 'Beat-The-Clock'],
  'Speed Trap': ['Radar Run', 'Top-End Test', 'Velocity Gate', 'Mach Trap', 'Overdrive'],
  'Drift Challenge': ['Sideways', 'Tandem', 'Smoke Session', 'Angle King', 'Slide Fest'],
  'Stunt Challenge': ['Airborne', 'Sky Launch', 'Leap', 'Ramp Rush', 'Flight Check'],
  'Checkpoint': ['Gauntlet', 'Blitz', 'Cross-Country', 'Waypoint Dash', 'Sector Sweep'],
  'Boss Duel': ['Duel', 'Showdown', 'Rivalry', 'Crown Match', 'Title Fight'],
};

function generateAll120Missions(): MissionDef[] {
  const list: MissionDef[] = [];

  for (let i = 0; i < 120; i++) {
    const tier = Math.min(6, Math.floor(i / 20) + 1);
    const unlockReq = i < 6 ? 0 : Math.max(0, Math.floor(i * 0.45));

    if (i < CORE_HANDCRAFTED.length) {
      const tpl = CORE_HANDCRAFTED[i];
      const { start, waypoints } = buildRoute(tpl.zoneId, tpl.routeStyle, tpl.scale, i + 1);
      list.push({
        id: `mission-${String(i + 1).padStart(3, '0')}`,
        index: i + 1,
        tier,
        title: tpl.title,
        description: tpl.desc,
        category: tpl.category,
        zoneId: tpl.zoneId,
        weather: tpl.weather,
        timeOfDay: tpl.timeOfDay,
        startPos: start,
        waypoints,
        laps: tpl.laps,
        aiCount: tpl.aiCount,
        aiDifficulty: 0.72 + tier * 0.06,
        bossName: tpl.bossName,
        timeLimitSec: tpl.timeLimitSec,
        targetDriftScore: tpl.targetDriftScore,
        targetSpeedKmh: tpl.targetSpeedKmh,
        targetJumpMeters: tpl.targetJumpMeters,
        fragileCargo: tpl.fragileCargo,
        recommendedCategory: tpl.recommendedCategory,
        rewardCoins: 1600 + tier * 1150 + i * 110,
        rewardXp: 220 + tier * 160 + i * 18,
        unlockRequirementCount: unlockReq,
      });
      continue;
    }

    const cat = CATEGORY_CYCLE[i % CATEGORY_CYCLE.length];
    let zoneId: BiomeId = BIOME_ROTATION[(i * 5 + tier) % BIOME_ROTATION.length];
    let routeStyle: MissionTemplate['routeStyle'] = 'loop';

    // Match biome authentically to mission category
    if (cat === 'Circuit Racing') {
      zoneId = i % 2 === 0 ? 'gp_circuit' : 'grand_highway';
      routeStyle = zoneId === 'gp_circuit' ? 'oval' : 'loop';
    } else if (cat === 'Mountain Racing') {
      zoneId = i % 2 === 0 ? 'mountain_pass' : 'snow_summit';
      routeStyle = 'switchback';
    } else if (cat === 'Off-Road') {
      zoneId = i % 3 === 0 ? 'offroad_basin' : i % 3 === 1 ? 'countryside' : 'desert_highway';
      routeStyle = 'switchback';
    } else if (cat === 'Rally') {
      zoneId = i % 3 === 0 ? 'pine_forest' : i % 3 === 1 ? 'snow_summit' : 'village';
      routeStyle = 'switchback';
    } else if (cat === 'Stunt Challenge' || cat === 'Speed Trap') {
      zoneId = i % 2 === 0 ? 'airport_runway' : 'grand_highway';
      routeStyle = zoneId === 'airport_runway' ? 'runway' : 'sprint';
    } else if (cat === 'Delivery') {
      zoneId = (['village', 'commercial', 'industrial_port', 'residential', 'coastal_road'] as BiomeId[])[i % 5];
      routeStyle = 'sprint';
    } else if (cat === 'Drift Challenge') {
      zoneId = (['industrial_port', 'mountain_pass', 'downtown', 'coastal_road'] as BiomeId[])[i % 4];
      routeStyle = 'switchback';
    }

    const weather: WeatherType =
      zoneId === 'snow_summit'
        ? 'snow'
        : zoneId === 'desert_highway' && i % 2 === 0
          ? 'dust'
          : WEATHER_ROTATION[(i * 3 + tier) % WEATHER_ROTATION.length];
    const timeOfDay = TIME_ROTATION[(i + tier) % TIME_ROTATION.length];
    const scale = 0.9 + ((i % 4) * 0.12);
    const { start, waypoints } = buildRoute(zoneId, routeStyle, scale, i + 7);
    const zone = getZoneById(zoneId);

    const adj = ADJECTIVES[(i * 3 + tier) % ADJECTIVES.length];
    const nounList = NOUNS[cat];
    const noun = nounList[Math.floor(i / CATEGORY_CYCLE.length) % nounList.length];
    const title = `${adj} ${zone.name.split(' ')[0]} ${noun}`;

    const isRace = cat === 'Street Racing' || cat === 'Circuit Racing' || cat === 'Mountain Racing' || cat === 'Off-Road' || cat === 'Rally';
    const isBoss = cat === 'Boss Duel';
    const laps = cat === 'Circuit Racing' ? Math.min(4, 2 + Math.floor(tier / 2)) : isRace && routeStyle === 'loop' ? 2 : 1;
    const aiCount = isBoss ? 1 : isRace ? Math.min(12, 3 + tier + (i % 4)) : 0;
    const bossName = isBoss ? RIVAL_BOSSES[Math.floor(i / CATEGORY_CYCLE.length) % RIVAL_BOSSES.length] : undefined;

    const timeLimitSec =
      cat === 'Time Trial'
        ? Math.max(48, 86 - tier * 5)
        : cat === 'Checkpoint'
          ? Math.max(52, 92 - tier * 4)
          : cat === 'Delivery'
            ? 105 - tier * 4
            : cat === 'Drift Challenge' || cat === 'Stunt Challenge' || cat === 'Speed Trap'
              ? 75
              : undefined;

    const targetDriftScore = cat === 'Drift Challenge' ? 1800 + tier * 1100 + (i % 5) * 350 : undefined;
    const targetSpeedKmh = cat === 'Speed Trap' ? 185 + tier * 32 + (i % 4) * 12 : undefined;
    const targetJumpMeters = cat === 'Stunt Challenge' ? 22 + tier * 7 + (i % 3) * 4 : undefined;
    const fragileCargo = cat === 'Delivery';

    const recommendedCategory: VehicleCategory =
      cat === 'Off-Road'
        ? 'Off-Road 4x4'
        : cat === 'Rally'
          ? 'Rally'
          : cat === 'Delivery'
            ? 'Pickup Truck'
            : tier >= 5
              ? 'Hypercar'
              : tier >= 4
                ? 'Supercar'
                : tier >= 3
                  ? 'Modern Sports'
                  : 'Classic Sports';

    const desc =
      cat === 'Boss Duel'
        ? `High-stakes 1v1 duel against ${bossName} in ${zone.name} (${weather.replace('_', ' ')}, ${timeOfDay}).`
        : cat === 'Drift Challenge'
          ? `Score ${targetDriftScore?.toLocaleString()} drift points through ${zone.name} before time expires.`
          : cat === 'Speed Trap'
            ? `Reach ${targetSpeedKmh} km/h through the radar zone in ${zone.name}.`
            : cat === 'Stunt Challenge'
              ? `Clear a ${targetJumpMeters}m+ aerial jump across ${zone.name} ramps.`
              : cat === 'Delivery'
                ? `Transport fragile cargo across ${zone.name} with >40% integrity before the timer runs out.`
                : `Compete in ${zone.name} under ${weather.replace('_', ' ')} skies (${timeOfDay}) across ${waypoints.length} checkpoints.`;

    list.push({
      id: `mission-${String(i + 1).padStart(3, '0')}`,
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
      laps,
      aiCount,
      aiDifficulty: Math.min(1.14, 0.70 + tier * 0.07 + (isBoss ? 0.06 : 0)),
      bossName,
      timeLimitSec,
      targetDriftScore,
      targetSpeedKmh,
      targetJumpMeters,
      fragileCargo,
      recommendedCategory,
      rewardCoins: 1800 + tier * 1650 + (isBoss ? 4500 : 0) + (i % 7) * 250,
      rewardXp: 250 + tier * 210 + (isBoss ? 650 : 0),
      unlockRequirementCount: unlockReq,
    });
  }

  return list;
}

export const MISSIONS: MissionDef[] = generateAll120Missions();

export function getMissionById(id: string): MissionDef | undefined {
  return MISSIONS.find((m) => m.id === id);
}
