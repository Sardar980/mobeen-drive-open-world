import { BiomeId, WorldZone } from '../types/game';

export const WORLD_HALF_SIZE = 2000; // 4000m x 4000m open world
export const CHUNK_SIZE = 250; // 16 x 16 chunks

export const WORLD_ZONES: WorldZone[] = [
  {
    id: 'modern_city',
    name: 'Mobeen Metropolis',
    subtitle: 'Modern City Core & Boulevards',
    center: [0, 0],
    radius: 520,
    surface: 'asphalt',
    defaultWeather: 'clear',
    color: '#38bdf8',
    hasGarage: true,
    spawnPoint: [0, 40, 0],
    elevationBase: 0,
  },
  {
    id: 'downtown',
    name: 'Skyline Financial District',
    subtitle: 'High-Rise Towers & Flyovers',
    center: [420, -240],
    radius: 380,
    surface: 'asphalt',
    defaultWeather: 'cloudy',
    color: '#6366f1',
    hasGarage: true,
    spawnPoint: [420, -180, Math.PI / 2],
    elevationBase: 0,
  },
  {
    id: 'residential',
    name: 'Palmview Suburbs',
    subtitle: 'Residential Avenues & Parks',
    center: [-460, -160],
    radius: 380,
    surface: 'asphalt',
    defaultWeather: 'clear',
    color: '#22c55e',
    hasGarage: false,
    spawnPoint: [-440, -140, 0],
    elevationBase: 0.4,
  },
  {
    id: 'commercial',
    name: 'Horizon Plaza District',
    subtitle: 'Commercial Strip & Neon Billboards',
    center: [120, 480],
    radius: 360,
    surface: 'asphalt',
    defaultWeather: 'clear',
    color: '#ec4899',
    hasGarage: true,
    spawnPoint: [120, 460, Math.PI],
    elevationBase: 0,
  },
  {
    id: 'mountain_pass',
    name: 'Karakoram Switchbacks',
    subtitle: 'Winding Alpine Mountain Roads',
    center: [-1250, -1100],
    radius: 620,
    surface: 'asphalt',
    defaultWeather: 'clear',
    color: '#64748b',
    hasGarage: true,
    spawnPoint: [-1078.5, -920, 2.27],
    elevationBase: 14,
  },
  {
    id: 'snow_summit',
    name: 'Glacier Peak Summit',
    subtitle: 'Snow-Covered High Altitude Ridge',
    center: [-1550, -1550],
    radius: 520,
    surface: 'snow',
    defaultWeather: 'snow',
    color: '#e2e8f0',
    hasGarage: false,
    spawnPoint: [-1420, -1420, Math.PI / 4],
    elevationBase: 26,
  },
  {
    id: 'desert_highway',
    name: 'Sirocco Desert Highway',
    subtitle: 'Endless Canyon Straightaways',
    center: [1320, -1280],
    radius: 640,
    surface: 'sand',
    defaultWeather: 'dust',
    color: '#f59e0b',
    hasGarage: true,
    spawnPoint: [1150, -1150, Math.PI / 2],
    elevationBase: 3.5,
  },
  {
    id: 'pine_forest',
    name: 'Emerald Pine Valley',
    subtitle: 'Dense Forest Roads & Timber Bridges',
    center: [-1180, 260],
    radius: 540,
    surface: 'asphalt',
    defaultWeather: 'rain',
    color: '#15803d',
    hasGarage: false,
    spawnPoint: [-1120, 220, 0],
    elevationBase: 5.5,
  },
  {
    id: 'countryside',
    name: 'Greenfield Meadows',
    subtitle: 'Rolling Hills, Farms & Stone Walls',
    center: [-680, 1080],
    radius: 560,
    surface: 'dirt',
    defaultWeather: 'clear',
    color: '#84cc16',
    hasGarage: false,
    spawnPoint: [-640, 1000, Math.PI / 3],
    elevationBase: 3.0,
  },
  {
    id: 'village',
    name: 'Old Stonehaven Village',
    subtitle: 'Pitched-Roof Cottages & Cobble Lanes',
    center: [-1220, 1180],
    radius: 440,
    surface: 'cobble',
    defaultWeather: 'cloudy',
    color: '#a16207',
    hasGarage: true,
    spawnPoint: [-1160, 1120, 0],
    elevationBase: 3.8,
  },
  {
    id: 'coastal_road',
    name: 'Azure Coast Boulevard',
    subtitle: 'Reflective Oceanfront & Suspension Bridges',
    center: [1340, 1180],
    radius: 620,
    surface: 'asphalt',
    defaultWeather: 'clear',
    color: '#06b6d4',
    hasGarage: true,
    spawnPoint: [1200, 1060, -Math.PI / 2],
    elevationBase: 0.6,
  },
  {
    id: 'grand_highway',
    name: 'Mobeen Express Ringway',
    subtitle: 'High-Speed 4-Lane Orbital Highway',
    center: [0, -920],
    radius: 460,
    surface: 'asphalt',
    defaultWeather: 'clear',
    color: '#0ea5e9',
    hasGarage: false,
    spawnPoint: [0, -900, Math.PI / 2],
    elevationBase: 0,
  },
  {
    id: 'offroad_basin',
    name: 'Redrock Rally Basin',
    subtitle: 'Mud, Boulders & Steep Off-Road Climbs',
    center: [1480, -260],
    radius: 520,
    surface: 'dirt',
    defaultWeather: 'dust',
    color: '#b45309',
    hasGarage: false,
    spawnPoint: [1360, -240, 0],
    elevationBase: 7.0,
  },
  {
    id: 'gp_circuit',
    name: 'Mobeen International Circuit',
    subtitle: 'FIA-Style Curbed Racing Circuit & Grandstands',
    center: [320, 1340],
    radius: 520,
    surface: 'asphalt',
    defaultWeather: 'clear',
    color: '#ef4444',
    hasGarage: true,
    spawnPoint: [320, 1120, Math.PI / 2],
    elevationBase: 0,
  },
  {
    id: 'industrial_port',
    name: 'Titan Container Docks',
    subtitle: 'Industrial Cranes, Warehouses & Drift Yards',
    center: [980, 420],
    radius: 440,
    surface: 'asphalt',
    defaultWeather: 'cloudy',
    color: '#475569',
    hasGarage: false,
    spawnPoint: [940, 400, 0],
    elevationBase: 0,
  },
  {
    id: 'airport_runway',
    name: 'Horizon Airfield & Stunt Strip',
    subtitle: '1.2 km Drag Runway, Radar Traps & Stunt Ramps',
    center: [-160, 1520],
    radius: 460,
    surface: 'asphalt',
    defaultWeather: 'clear',
    color: '#a855f7',
    hasGarage: true,
    spawnPoint: [-450, 1520, Math.PI / 2],
    elevationBase: 0,
  },
];

export function getZoneById(id: BiomeId): WorldZone {
  return WORLD_ZONES.find((z) => z.id === id) ?? WORLD_ZONES[0];
}

export function getZoneAtPosition(x: number, z: number): WorldZone {
  let nearest = WORLD_ZONES[0];
  let bestScore = Infinity;
  for (const zone of WORLD_ZONES) {
    const dx = x - zone.center[0];
    const dz = z - zone.center[1];
    const dist = Math.hypot(dx, dz) / zone.radius;
    if (dist < bestScore) {
      bestScore = dist;
      nearest = zone;
    }
  }
  return nearest;
}

/**
 * Winding alpine switchback centerline for the Karakoram Mountain Pass & Glacier Summit road.
 * Runs from z = -600 (foothills) up to z = -1760 (Glacier Summit) with authentic hairpins.
 */
export function getMountainSwitchbackX(z: number): number {
  return -1180 + Math.sin((z + 600) * 0.0115) * 165 + Math.cos((z + 600) * 0.0042) * 75;
}

/**
 * Deterministic road grid + express ringway + winding mountain switchback road mask.
 * Returns 0..1 where 1 lies on a paved asphalt road corridor so terrain blends cleanly onto roads.
 */
export function getRoadFactor(x: number, z: number): number {
  const ROAD_HALF = 9.5;
  const inCity = Math.abs(x) < 750 && Math.abs(z) < 750;
  let minDist = Infinity;

  // Major cross-map arterials at x/z = -1200, -600, 0, 600, 1200
  const majorCoords = [-1200, -600, 0, 600, 1200];
  for (const c of majorCoords) {
    minDist = Math.min(minDist, Math.abs(x - c), Math.abs(z - c));
  }

  // City blocks every 160m
  if (inCity) {
    const gx = Math.abs(((x + 80) % 160 + 160) % 160 - 80);
    const gz = Math.abs(((z + 80) % 160 + 160) % 160 - 80);
    minDist = Math.min(minDist, gx, gz);
  }

  // Winding Karakoram Switchback Mountain Pass highway (z from -1780 to -580)
  if (z <= -580 && z >= -1780 && x < -780 && x > -1650) {
    const swX = getMountainSwitchbackX(z);
    // Approximate perpendicular distance to sinusoidal curve
    const slope = Math.cos((z + 600) * 0.0115) * 165 * 0.0115 - Math.sin((z + 600) * 0.0042) * 75 * 0.0042;
    const perpDist = Math.abs(x - swX) / Math.hypot(1, slope);
    minDist = Math.min(minDist, perpDist);
  }

  // Orbital Grand Highway Ring at radius 920m
  const r = Math.hypot(x, z);
  minDist = Math.min(minDist, Math.abs(r - 920));

  // GP Circuit oval around (320, 1340)
  const cx = (x - 320) / 260;
  const cz = (z - 1340) / 160;
  const cr = Math.hypot(cx, cz);
  minDist = Math.min(minDist, Math.abs(cr - 1.0) * 180);

  // Airport runway strip at z = 1520, x in [-560, 260]
  if (x >= -580 && x <= 280) {
    minDist = Math.min(minDist, Math.abs(z - 1520) * 0.45);
  }

  if (minDist <= ROAD_HALF) return 1;
  if (minDist >= ROAD_HALF + 14) return 0;
  const t = 1 - (minDist - ROAD_HALF) / 14;
  return t * t * (3 - 2 * t);
}

/**
 * Continuous heightmap function shared between the visual displaced terrain mesh and physics ground height.
 * Features dramatic steep alpine peaks, cliffside mountain switchback climbs, rolling valleys, and coastal waters.
 */
export function sampleTerrainHeight(x: number, z: number): number {
  const road = getRoadFactor(x, z);

  // Coastal ocean / river channel on the southeast edge
  const coastalDist = x + z - 2450;
  if (coastalDist > 0) {
    const seaDepth = Math.min(8, coastalDist * 0.035);
    return -seaDepth * (1 - road * 0.95);
  }

  // River winding through countryside -> coastal
  const riverCenterZ = 820 + Math.sin(x * 0.0028) * 160;
  const riverDist = Math.abs(z - riverCenterZ);
  if (riverDist < 34 && x > -900 && x < 1650 && road < 0.7) {
    const t = 1 - riverDist / 34;
    return -3.2 * t * t;
  }

  // Dramatic Karakoram Mountain & Glacier Summit elevation in NW quadrant (x < -600, z < -520)
  const nwWeight = Math.max(0, Math.min(1, (-x - 580) / 520)) * Math.max(0, Math.min(1, (-z - 500) / 520));
  const climbProgress = Math.max(0, Math.min(1, (-z - 580) / 1150));
  const peakRidges =
    Math.abs(Math.sin(x * 0.0052 + 0.6) * Math.cos(z * 0.0048)) * 34 +
    Math.sin(x * 0.0115 + z * 0.0095) * 12 +
    Math.cos(x * 0.022 - z * 0.018) * 5.2;
  const mountainNoise = (climbProgress * 32 + peakRidges + 8) * nwWeight;

  // Off-road hills in East
  const eastWeight = Math.max(0, Math.min(1, (x - 1050) / 550)) * Math.max(0, Math.min(1, 1 - Math.abs(z + 250) / 650));
  const offroadHills = (Math.sin(x * 0.012) * Math.cos(z * 0.014) * 8.5 + 5.5) * eastWeight;

  // Rolling countryside hills in SW
  const swWeight = Math.max(0, Math.min(1, (-x - 500) / 600)) * Math.max(0, Math.min(1, (z - 650) / 600));
  const countryHills = (Math.sin(x * 0.007) * Math.sin(z * 0.008) * 5.5 + 3.0) * swWeight;

  // Desert mesas in NE
  const neWeight = Math.max(0, Math.min(1, (x - 850) / 650)) * Math.max(0, Math.min(1, (-z - 750) / 650));
  const desertDunes = (Math.sin(x * 0.008 + z * 0.005) * 6.5 + 3.5) * neWeight;

  const rawHeight = mountainNoise + offroadHills + countryHills + desertDunes;
  // Preserve genuine uphill/downhill mountain pass road climb up to 28m while carving smooth cliff shelves!
  const roadClimb = climbProgress * 26 * nwWeight + Math.min(rawHeight * 0.22, 6);
  return rawHeight * (1 - road) + roadClimb * road;
}

export function getSurfaceAtPosition(x: number, z: number): WorldZone['surface'] {
  if (getRoadFactor(x, z) > 0.65) return 'asphalt';
  const zone = getZoneAtPosition(x, z);
  return zone.surface;
}
