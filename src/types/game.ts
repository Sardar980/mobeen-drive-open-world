export type GraphicsTier = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';

export type VehicleCategory =
  | 'Hatchback'
  | 'Sedan'
  | 'Classic Sports'
  | 'Modern Sports'
  | 'Supercar'
  | 'Hypercar'
  | 'Luxury'
  | 'SUV'
  | 'Off-Road 4x4'
  | 'Pickup Truck'
  | 'Rally'
  | 'Muscle'
  | 'Racing Car'
  | 'Electric Performance'
  | 'Utility';

export type ShowroomCameraPreset = 'orbit' | 'front' | 'rear' | 'side' | 'interior';

export type EngineSoundType = 'I4_TURBO' | 'V6_TT' | 'V8_MUSCLE' | 'V10_EXOTIC' | 'V12_HYPER' | 'ELECTRIC' | 'DIESEL_V8';

export type PaintFinish = 'metallic' | 'matte' | 'chrome' | 'carbon';
export type LiveryId = 'none' | 'racing_stripes' | 'rally_pro' | 'cyber_carbon' | 'mobeen_edition';
export type RimStyle = 'stock_5spoke' | 'mesh_gt' | 'deep_dish' | 'carbon_aero' | 'beadlock_offroad';
export type SpoilerStyle = 'none' | 'lip' | 'gt_wing' | 'carbon_aero';
export type BodyKitStyle = 'stock' | 'street_aero' | 'widebody';
export type HeadlightTint = 'halogen' | 'xenon' | 'ice_blue' | 'rally_yellow';
export type NeonColor = 'none' | '#00e5ff' | '#ff2a55' | '#ffb800' | '#00ff88' | '#a855f7';

export type UpgradeKey =
  | 'engine'
  | 'acceleration'
  | 'brakes'
  | 'handling'
  | 'suspension'
  | 'tires'
  | 'transmission'
  | 'nitro';

export interface VehicleUpgrades {
  engine: number;       // 0..5
  acceleration: number; // 0..5 (turbo / launch torque)
  brakes: number;       // 0..5
  handling: number;     // 0..5 (steering rack & aero balance)
  suspension: number;   // 0..5
  tires: number;        // 0..5
  transmission: number; // 0..5
  nitro: number;        // 0..5
}

export interface VehicleCustomization {
  color: string;
  finish: PaintFinish;
  livery: LiveryId;
  rimStyle: RimStyle;
  rimColor: string;
  spoiler: SpoilerStyle;
  bodyKit: BodyKitStyle;
  windowTint: number; // 0.1 .. 0.88
  headlightTint: HeadlightTint;
  neon: NeonColor;
}

export interface VehicleSpec {
  id: string;
  name: string;
  brand: string;
  category: VehicleCategory;
  starter: boolean;
  price: number;
  description: string;
  modelType: 'glb_ferrari' | 'glb_khronos' | 'glb_showcase' | 'glb_pbr_cc0';
  glbPath: string;
  glbLicense: string;
  glbSource: string;
  glbRotationY?: number;
  triangles?: number;
  hasNativeInterior?: boolean;
  bodyArchetype?:
    | 'hatchback'
    | 'sedan'
    | 'classic_sports'
    | 'sports_coupe'
    | 'supercar'
    | 'hypercar'
    | 'luxury_gt'
    | 'suv'
    | 'offroad_4x4'
    | 'pickup'
    | 'rally'
    | 'muscle'
    | 'ev_hyper'
    | 'truck';
  dimensions: {
    length: number;
    width: number;
    height: number;
    wheelbase: number;
    trackWidth: number;
    wheelRadius: number;
    wheelWidth: number;
    groundClearance: number;
  };
  physics: {
    mass: number;
    maxEngineForce: number;
    maxBrakeForce: number;
    maxSpeedKmh: number;
    drivetrain: 'FWD' | 'RWD' | 'AWD';
    suspensionStiffness: number;
    suspensionRestLength: number;
    dampingRelaxation: number;
    dampingCompression: number;
    frictionSlip: number;
    rollInfluence: number;
    offroadCapability: number;
    maxSteerRad: number;
    nitroForce: number;
  };
  supports: {
    spoiler: boolean;
    bodyKit: boolean;
    neon: boolean;
    turbo: boolean;
    livery: boolean;
  };
  engineSound: EngineSoundType;
  defaultColor: string;
  defaultFinish: PaintFinish;
  stats: {
    speed: number;
    acceleration: number;
    handling: number;
    braking: number;
    offroad: number;
  };
}

export type WeatherType =
  | 'clear'
  | 'cloudy'
  | 'rain'
  | 'heavy_rain'
  | 'fog'
  | 'snow'
  | 'dust'
  | 'storm';

export type TimeOfDay = 'sunrise' | 'day' | 'sunset' | 'night';

export type CameraMode = 'chase' | 'close_chase' | 'cockpit' | 'hood' | 'cinematic' | 'free';

export type ControlScheme = 'buttons' | 'wheel' | 'tilt';
export type ControlLayout = 'standard' | 'compact' | 'left_handed';
export type TransmissionMode = 'auto' | 'manual';
export type AppLanguage = 'en' | 'ur' | 'es' | 'ar' | 'fr';

export type BiomeId =
  | 'modern_city'
  | 'downtown'
  | 'residential'
  | 'commercial'
  | 'mountain_pass'
  | 'snow_summit'
  | 'desert_highway'
  | 'pine_forest'
  | 'countryside'
  | 'village'
  | 'coastal_road'
  | 'grand_highway'
  | 'offroad_basin'
  | 'gp_circuit'
  | 'industrial_port'
  | 'airport_runway';

export interface WorldZone {
  id: BiomeId;
  name: string;
  subtitle: string;
  center: [number, number];
  radius: number;
  surface: 'asphalt' | 'dirt' | 'snow' | 'sand' | 'cobble';
  defaultWeather: WeatherType;
  color: string;
  hasGarage: boolean;
  spawnPoint: [number, number, number];
  elevationBase: number;
}

export type MissionCategory =
  | 'City Racing'
  | 'Mountain Racing'
  | 'Highway Racing'
  | 'Off-Road Racing'
  | 'Forest Racing'
  | 'Drift Challenges'
  | 'Time Trials'
  | 'Championship Events'
  | 'Multiplayer Events'
  | 'Special Challenges';

export interface MissionDef {
  id: string;
  index: number;
  tier: number; // 1..6
  title: string;
  description: string;
  category: MissionCategory;
  zoneId: BiomeId;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  startPos: [number, number, number];
  waypoints: Array<[number, number]>;
  laps: number; // 3..5 laps for circuit & race missions
  aiCount: number;
  aiDifficulty: number;
  bossName?: string;
  championshipId?: string;
  timeLimitSec?: number;
  targetDriftScore?: number;
  targetSpeedKmh?: number;
  targetJumpMeters?: number;
  fragileCargo?: boolean;
  recommendedCategory?: VehicleCategory;
  rewardCoins: number;
  rewardXp: number;
  unlockRequirementCount: number;
}

export interface ChampionshipDef {
  id: string;
  title: string;
  subtitle: string;
  tier: number;
  missionIds: string[];
  bonusCoins: number;
  bonusXp: number;
  unlockVehicleId?: string;
}

export interface DriverCharacter {
  id: string;
  name: string;
  gender: 'male' | 'female';
  nationality: string;
  specialty: string;
  glbPath: string;
  suitColor: string;
  accentColor: string;
  helmetStyle: 'full_carbon' | 'open_classic' | 'neon_visor' | 'none';
  outfitStyle: 'pro_racing' | 'street_casual' | 'rally_gear' | 'carbon_track';
}

export interface GameSettings {
  graphics: GraphicsTier;
  resolutionScale: number; // 0.6 .. 1.5
  targetFps: 30 | 45 | 60;
  musicVolume: number;
  engineVolume: number;
  sfxVolume: number;
  environmentVolume: number;
  controlScheme: ControlScheme;
  controlLayout: ControlLayout;
  transmission: TransmissionMode;
  cameraMode: CameraMode;
  unit: 'KMH' | 'MPH';
  showMinimap: boolean;
  steeringSensitivity: number;
  tiltSensitivity: number;
  tiltCalibrationOffset: number;
  cameraSensitivity: number;
  aiDifficultyMultiplier: number; // 0.75 (Easy), 1.0 (Normal), 1.2 (Pro)
  language: AppLanguage;
  introSeen: boolean;
}

export interface PurchaseHistoryEntry {
  id: string;
  timestamp: number;
  itemName: string;
  price: number;
  kind: 'vehicle' | 'upgrade' | 'cosmetic';
}

export interface RaceHistoryEntry {
  id: string;
  timestamp: number;
  mode: string;
  title: string;
  vehicleId: string;
  position: number;
  totalRacers: number;
  timeSec: number;
  bestLapSec?: number;
  stars: number;
  coinsEarned: number;
  xpEarned: number;
}

export interface RewardHistoryEntry {
  id: string;
  claimToken: string;
  timestamp: number;
  source: string;
  coins: number;
  xp: number;
}

export interface PlayerProfile {
  id: string;
  username: string;
  email?: string;
  emailVerified?: boolean;
  isGuest: boolean;
  authProvider: 'guest' | 'email' | 'google';
  level: number;
  xp: number;
  coins: number;
  selectedVehicleId: string;
  selectedDriverId: string;
  driverOutfit: DriverCharacter['outfitStyle'];
  driverHelmet: DriverCharacter['helmetStyle'];
  ownedVehicleIds: string[];
  ownedStoreItems: string[];
  customizations: Record<string, VehicleCustomization>;
  upgrades: Record<string, VehicleUpgrades>;
  completedMissions: Record<string, { stars: number; bestTimeSec: number; bestScore: number }>;
  championshipPoints: Record<string, number>;
  claimedRewardTokens: string[];
  rewardHistory: RewardHistoryEntry[];
  purchaseHistory: PurchaseHistoryEntry[];
  raceHistory: RaceHistoryEntry[];
  bestLaps: Record<string, number>;
  stats: {
    racesCompleted: number;
    racesWon: number;
    totalDistanceKm: number;
    topSpeedKmh: number;
    totalDriftScore: number;
    multiplayerRaces: number;
  };
  lastDailyRewardDate: string;
  dailyStreak: number;
}

export interface TelemetryData {
  speedKmh: number;
  rpm: number;
  maxRpm: number;
  gear: number;
  nitro: number;
  isDrifting: boolean;
  driftScoreCurrent: number;
  driftScoreTotal: number;
  damagePercent: number;
  surface: string;
  zoneName: string;
  position: [number, number, number];
  headingRad: number;
  fps: number;
  cameraMode: CameraMode;
  activeChunks: number;
  drawCalls: number;
  wrongWay: boolean;
}

export interface ActiveRaceState {
  active: boolean;
  mode: 'free_drive' | 'mission' | 'quick_race' | 'multiplayer';
  mission?: MissionDef;
  title: string;
  phase: 'countdown' | 'racing' | 'finished' | 'failed';
  countdownValue: number;
  elapsedSec: number;
  timeRemainingSec?: number;
  lap: number;
  totalLaps: number;
  checkpointIndex: number;
  totalCheckpoints: number;
  position: number;
  totalRacers: number;
  bestLapSec: number;
  currentLapStartSec: number;
  cargoIntegrity: number;
  maxJumpMeters: number;
  maxSpeedHitKmh: number;
  driftScoreTotal: number;
  wrongWay: boolean;
  failReason?: string;
  claimToken: string;
  results?: RaceResultSummary;
}

export interface RaceResultSummary {
  won: boolean;
  position: number;
  totalRacers: number;
  elapsedSec: number;
  bestLapSec: number;
  stars: number;
  coinsEarned: number;
  xpEarned: number;
  championshipPointsEarned?: number;
  standings: Array<{
    id: string;
    name: string;
    isAI: boolean;
    isLocal: boolean;
    vehicleName: string;
    position: number;
    finishTimeSec?: number;
    finished: boolean;
  }>;
}

export type MultiplayerMatchMode = 'ffa' | 'team_battle';
export type MultiplayerTeamFormat = '2v2' | '3v3' | '4v4';
export type MultiplayerTeam = 'A' | 'B';

export interface MultiplayerPlayerInfo {
  id: string;
  username: string;
  vehicleId: string;
  vehicleColor: string;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  team?: MultiplayerTeam;
}

export interface MultiplayerRoomState {
  code: string;
  isPrivate: boolean;
  hostId: string;
  zoneId: BiomeId;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  laps: number;
  aiCount: number;
  matchMode?: MultiplayerMatchMode;
  teamFormat?: MultiplayerTeamFormat;
  maxHumans?: number;
  status: 'lobby' | 'countdown' | 'racing' | 'finished';
  players: MultiplayerPlayerInfo[];
}

export interface RemoteVehiclePacket {
  playerId: string;
  username: string;
  vehicleId: string;
  color: string;
  pos: [number, number, number];
  quat: [number, number, number, number];
  vel: [number, number, number];
  speedKmh: number;
  steer: number;
  gear: number;
  nitroActive: boolean;
  braking: boolean;
  reversing?: boolean;
  checkpoint: number;
  lap: number;
  finished: boolean;
  finishTimeSec?: number;
  ts: number;
}

export type AppScreen =
  | 'intro'
  | 'auth'
  | 'lobby'
  | 'garage'
  | 'library'
  | 'missions'
  | 'multiplayer'
  | 'store'
  | 'profile'
  | 'driving';
