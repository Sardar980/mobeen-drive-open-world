import { EngineSoundType, PaintFinish, VehicleCategory, VehicleCustomization, VehicleSpec, VehicleUpgrades } from '../types/game';

const MINT_CC0_BASE = 'https://mint.gg/free-3d-models/';

interface CompactCC0Car {
  id: string;
  name: string;
  brand: string;
  category: VehicleCategory;
  starter?: boolean;
  price: number;
  description: string;
  glbFile: string;
  slug: string;
  triangles: number;
  len: number;
  wid: number;
  hei: number;
  clear: number;
  wheelR: number;
  mass: number;
  force: number;
  brake: number;
  topKmh: number;
  drive: 'FWD' | 'RWD' | 'AWD';
  grip: number;
  offroad: number;
  sound: EngineSoundType;
  color: string;
  finish?: PaintFinish;
  spoiler?: boolean;
  bodyKit?: boolean;
  turbo?: boolean;
  stats: [number, number, number, number, number];
}

function makeCC0Vehicle(c: CompactCC0Car): VehicleSpec {
  const isTruck = c.category === 'SUV' || c.category === 'Off-Road 4x4' || c.category === 'Pickup Truck';
  const isRace = c.category === 'Hypercar' || c.category === 'Supercar' || c.category === 'Racing Car';
  return {
    id: c.id,
    name: c.name,
    brand: c.brand,
    category: c.category,
    starter: Boolean(c.starter),
    price: c.price,
    description: c.description,
    modelType: 'glb_pbr_cc0',
    glbPath: `./assets/models/vehicles/${c.glbFile}`,
    glbLicense: 'CC0 1.0 Public Domain',
    glbSource: `${MINT_CC0_BASE}${c.slug}`,
    triangles: c.triangles,
    dimensions: {
      length: c.len,
      width: c.wid,
      height: c.hei,
      wheelbase: Number((c.len * 0.60).toFixed(2)),
      trackWidth: Number((c.wid * 0.87).toFixed(2)),
      wheelRadius: c.wheelR,
      wheelWidth: isRace ? 0.31 : isTruck ? 0.30 : 0.25,
      groundClearance: c.clear,
    },
    physics: {
      mass: c.mass,
      maxEngineForce: c.force,
      maxBrakeForce: c.brake,
      maxSpeedKmh: c.topKmh,
      drivetrain: c.drive,
      suspensionStiffness: isRace ? 50 : isTruck ? 27 : 38,
      suspensionRestLength: isRace ? 0.26 : isTruck ? 0.45 : 0.32,
      dampingRelaxation: isRace ? 4.1 : isTruck ? 2.8 : 3.3,
      dampingCompression: isRace ? 5.3 : isTruck ? 3.8 : 4.5,
      frictionSlip: c.grip,
      rollInfluence: isRace ? 0.06 : isTruck ? 0.20 : 0.11,
      offroadCapability: c.offroad,
      maxSteerRad: isTruck ? 0.49 : 0.53,
      nitroForce: Math.round(c.force * 0.68),
    },
    supports: {
      spoiler: c.spoiler ?? !isTruck,
      bodyKit: c.bodyKit ?? true,
      neon: true,
      turbo: c.turbo ?? c.sound !== 'ELECTRIC',
      livery: true,
    },
    engineSound: c.sound,
    defaultColor: c.color,
    defaultFinish: c.finish ?? 'metallic',
    stats: {
      speed: c.stats[0],
      acceleration: c.stats[1],
      handling: c.stats[2],
      braking: c.stats[3],
      offroad: c.stats[4],
    },
  };
}

const CC0_FLEET: VehicleSpec[] = [
  // === 3 UNLOCKED STARTER VEHICLES ===
  makeCC0Vehicle({
    id: 'mobeen-gt-hatch', name: 'Mobeen Apex RS Hatchback', brand: 'Mobeen Motors', category: 'Hatchback', starter: true, price: 0,
    description: 'Agile turbocharged European performance hot hatch with crisp city turn-in and responsive braking.',
    glbFile: 'mobeen_hot_hatch.glb', slug: 'red-hot-hatchback', triangles: 18816,
    len: 4.28, wid: 1.86, hei: 1.44, clear: 0.22, wheelR: 0.34, mass: 1310, force: 5400, brake: 78, topKmh: 228, drive: 'FWD', grip: 3.1, offroad: 0.56,
    sound: 'I4_TURBO', color: '#dc2626', stats: [60, 65, 76, 72, 46],
  }),
  makeCC0Vehicle({
    id: 'valkyrie-78-classic', name: 'Sovereign GT4 Fastback', brand: 'Sovereign Auto', category: 'Sedan', starter: true, price: 0,
    description: 'Four-door twin-turbo sports fastback with balanced RWD handling and high-speed highway composure.',
    glbFile: 'sovereign_fastback_sedan.glb', slug: 'four-door-fastback-sedan', triangles: 19250,
    len: 4.72, wid: 1.90, hei: 1.40, clear: 0.21, wheelR: 0.36, mass: 1560, force: 6400, brake: 84, topKmh: 256, drive: 'RWD', grip: 3.0, offroad: 0.45,
    sound: 'V6_TT', color: '#64748b', stats: [70, 69, 74, 73, 40],
  }),
  makeCC0Vehicle({
    id: 'khyber-trail-suv', name: 'Khyber Trail 4x4 SUV', brand: 'Karakoram Off-Road', category: 'SUV', starter: true, price: 0,
    description: 'Trail-rated all-wheel-drive 4x4 SUV built for steep mountain switchbacks, snow ridges, and river crossings.',
    glbFile: 'khyber_trail_suv.glb', slug: 'red-suv', triangles: 18752,
    len: 4.78, wid: 2.02, hei: 1.84, clear: 0.36, wheelR: 0.43, mass: 2140, force: 7900, brake: 88, topKmh: 206, drive: 'AWD', grip: 3.05, offroad: 0.94,
    sound: 'DIESEL_V8', color: '#b91c1c', stats: [55, 59, 63, 67, 94],
  }),

  // === TIER 1: AFFORDABLE STREET, ELECTRIC & PICKUP CLASS (8,500 – 29,000 COINS) ===
  makeCC0Vehicle({
    id: 'volt-ev-hatch', name: 'Volt Compact EV-RS', brand: 'Volt Motorsport', category: 'Electric Performance', price: 8500,
    description: 'Instant-torque dual-motor electric hot hatch delivering silent launch punch and sharp city cornering.',
    glbFile: 'volt_ev_hatch.glb', slug: 'blue-electric-hatchback', triangles: 19214,
    len: 4.32, wid: 1.86, hei: 1.50, clear: 0.22, wheelR: 0.35, mass: 1540, force: 7600, brake: 88, topKmh: 242, drive: 'AWD', grip: 3.25, offroad: 0.50,
    sound: 'ELECTRIC', color: '#2563eb', stats: [66, 79, 78, 78, 44],
  }),
  makeCC0Vehicle({
    id: 'horizon-crossover-suv', name: 'Horizon Urban Crossover AWD', brand: 'Horizon Motors', category: 'SUV', price: 11500,
    description: 'Refined all-weather touring crossover balancing tarmac stability with rain and gravel poise.',
    glbFile: 'horizon_crossover_suv.glb', slug: 'white-crossover-suv', triangles: 18912,
    len: 4.62, wid: 1.94, hei: 1.66, clear: 0.29, wheelR: 0.39, mass: 1860, force: 7300, brake: 88, topKmh: 224, drive: 'AWD', grip: 3.15, offroad: 0.80,
    sound: 'I4_TURBO', color: '#f8fafc', stats: [61, 66, 70, 72, 78],
  }),
  makeCC0Vehicle({
    id: 'sirocco-classic-pickup', name: 'Sirocco 1984 Square-Body Pickup', brand: 'Sirocco Classic', category: 'Pickup Truck', price: 14500,
    description: 'Classic 1980s two-tone V8 pickup built for desert highways, ranch trails, and steep mountain haulage.',
    glbFile: 'sirocco_classic_pickup.glb', slug: '1980s-square-body-pickup', triangles: 19762,
    len: 5.18, wid: 2.04, hei: 1.82, clear: 0.35, wheelR: 0.42, mass: 2260, force: 8400, brake: 88, topKmh: 205, drive: 'AWD', grip: 3.0, offroad: 0.90,
    sound: 'V8_MUSCLE', color: '#eab308', stats: [55, 61, 58, 65, 90],
  }),
  makeCC0Vehicle({
    id: 'street-sport-pickup', name: 'Vortex Street Sport Truck', brand: 'Dominator Performance', category: 'Pickup Truck', price: 16800,
    description: 'Lowered sport-tuned V8 street truck with wide performance tires and responsive boulevard handling.',
    glbFile: 'street_sport_pickup.glb', slug: 'lowered-street-pickup-truck', triangles: 19176,
    len: 5.10, wid: 2.02, hei: 1.66, clear: 0.24, wheelR: 0.39, mass: 2020, force: 8900, brake: 92, topKmh: 238, drive: 'RWD', grip: 3.25, offroad: 0.62,
    sound: 'V8_MUSCLE', color: '#dc2626', stats: [66, 72, 68, 72, 62],
  }),
  makeCC0Vehicle({
    id: 'titan-raptor-pickup', name: 'Titan V8 4x4 Crew Pickup', brand: 'Karakoram Off-Road', category: 'Pickup Truck', price: 19500,
    description: 'Lifted heavy-duty 4x4 crew-cab pickup engineered for rocky basins and high-speed desert runs.',
    glbFile: 'titan_silverado_pickup.glb', slug: 'blue-pickup-truck', triangles: 18960,
    len: 5.36, wid: 2.12, hei: 1.94, clear: 0.41, wheelR: 0.46, mass: 2450, force: 9400, brake: 92, topKmh: 218, drive: 'AWD', grip: 3.15, offroad: 0.96,
    sound: 'V8_MUSCLE', color: '#2563eb', stats: [59, 67, 58, 67, 96],
  }),
  makeCC0Vehicle({
    id: 'volt-ev-pickup', name: 'Volt Ridge Quad-Motor EV Truck', brand: 'Volt Motorsport', category: 'Pickup Truck', price: 23500,
    description: 'Stealth matte-black electric pickup with torque-vectoring AWD and brutal instant launch thrust.',
    glbFile: 'volt_ev_pickup.glb', slug: 'black-electric-pickup-truck', triangles: 19788,
    len: 5.28, wid: 2.10, hei: 1.84, clear: 0.37, wheelR: 0.44, mass: 2580, force: 10900, brake: 96, topKmh: 236, drive: 'AWD', grip: 3.3, offroad: 0.92,
    sound: 'ELECTRIC', color: '#1e293b', finish: 'matte', stats: [65, 82, 64, 74, 92],
  }),
  makeCC0Vehicle({
    id: 'cyber-ev-pickup', name: 'Cyber-Haul Tri-Motor EV', brand: 'Volt Motorsport', category: 'Pickup Truck', price: 28000,
    description: 'Angular stainless-steel electric utility truck with adaptive air suspension and relentless AWD torque.',
    glbFile: 'cyber_ev_pickup.glb', slug: 'futuristic-electric-pickup', triangles: 19618,
    len: 5.42, wid: 2.14, hei: 1.80, clear: 0.40, wheelR: 0.45, mass: 2640, force: 11800, brake: 98, topKmh: 248, drive: 'AWD', grip: 3.35, offroad: 0.94,
    sound: 'ELECTRIC', color: '#94a3b8', finish: 'chrome', stats: [69, 86, 66, 76, 94],
  }),

  // === TIER 2: OFF-ROAD 4x4, SUVS & CLASSIC HERITAGE (25,000 – 48,000 COINS) ===
  makeCC0Vehicle({
    id: 'karakoram-wrangler-4x4', name: 'Karakoram Rubicon Tactical 4x4', brand: 'Karakoram Off-Road', category: 'Off-Road 4x4', price: 25500,
    description: 'Tactical 4-door off-road 4x4 with locking differentials, front winch bumper, and deep trail tires.',
    glbFile: 'karakoram_wrangler_4x4.glb', slug: 'four-door-soft-top-4x4', triangles: 19154,
    len: 4.76, wid: 2.04, hei: 1.92, clear: 0.43, wheelR: 0.46, mass: 2220, force: 9200, brake: 90, topKmh: 208, drive: 'AWD', grip: 3.35, offroad: 0.99,
    sound: 'DIESEL_V8', color: '#1f2937', finish: 'matte', stats: [56, 66, 64, 69, 99],
  }),
  makeCC0Vehicle({
    id: 'karakoram-overland-4x4', name: 'Karakoram Overland Expedition', brand: 'Karakoram Off-Road', category: 'SUV', price: 29500,
    description: 'Fully outfitted mountain expedition 4x4 with rooftop camp rack, snorkel intake, and alpine suspension.',
    glbFile: 'karakoram_overland_4x4.glb', slug: 'overland-4x4-with-rooftop-tent', triangles: 19584,
    len: 4.92, wid: 2.04, hei: 2.10, clear: 0.42, wheelR: 0.45, mass: 2380, force: 9400, brake: 92, topKmh: 204, drive: 'AWD', grip: 3.3, offroad: 0.98,
    sound: 'DIESEL_V8', color: '#3f6212', stats: [55, 64, 62, 69, 98],
  }),
  makeCC0Vehicle({
    id: 'himalaya-rock-crawler', name: 'Himalaya Rock Crawler 4x4', brand: 'Karakoram Off-Road', category: 'Off-Road 4x4', price: 33500,
    description: 'High-clearance tube-armored rock crawler built to conquer vertical granite cliffs and glacier tracks.',
    glbFile: 'himalaya_rock_crawler.glb', slug: 'rock-crawler-4x4', triangles: 19222,
    len: 4.64, wid: 2.12, hei: 1.98, clear: 0.48, wheelR: 0.50, mass: 2150, force: 10100, brake: 94, topKmh: 202, drive: 'AWD', grip: 3.5, offroad: 1.0,
    sound: 'V8_MUSCLE', color: '#ea580c', stats: [55, 70, 65, 71, 100],
  }),
  makeCC0Vehicle({
    id: 'dakar-raid-4x4', name: 'Dakar Raid Pro Desert 4x4', brand: 'Karakoram Motorsport', category: 'Off-Road 4x4', price: 37500,
    description: 'Factory rally-raid desert prototype with long-travel dune suspension and relentless sand traction.',
    glbFile: 'dakar_raid_4x4.glb', slug: 'rally-raid-suv', triangles: 19978,
    len: 4.86, wid: 2.10, hei: 1.92, clear: 0.42, wheelR: 0.46, mass: 2050, force: 10200, brake: 96, topKmh: 242, drive: 'AWD', grip: 3.45, offroad: 0.99,
    sound: 'V8_MUSCLE', color: '#f8fafc', stats: [69, 77, 73, 76, 99],
  }),
  makeCC0Vehicle({
    id: 'baja-trophy-truck', name: 'Baja 1000 V8 Trophy Truck', brand: 'Karakoram Motorsport', category: 'Off-Road 4x4', price: 42000,
    description: '850 HP desert racing trophy truck with massive travel suspension engineered to fly over rough terrain.',
    glbFile: 'baja_trophy_truck.glb', slug: 'baja-trophy-truck', triangles: 19882,
    len: 5.22, wid: 2.22, hei: 1.90, clear: 0.46, wheelR: 0.49, mass: 2180, force: 11200, brake: 98, topKmh: 256, drive: 'AWD', grip: 3.5, offroad: 1.0,
    sound: 'V8_MUSCLE', color: '#f59e0b', stats: [74, 83, 74, 78, 100],
  }),
  makeCC0Vehicle({
    id: 'velar-coupe-suv', name: 'Velar Performance Coupe SUV', brand: 'Monarch Motors', category: 'SUV', price: 41000,
    description: 'Sleek stealth-black sport coupe SUV combining executive comfort with twin-turbocharged AWD pace.',
    glbFile: 'velar_coupe_suv.glb', slug: 'black-coupe-suv', triangles: 19318,
    len: 4.84, wid: 2.02, hei: 1.68, clear: 0.28, wheelR: 0.41, mass: 2080, force: 9800, brake: 98, topKmh: 266, drive: 'AWD', grip: 3.4, offroad: 0.82,
    sound: 'V8_MUSCLE', color: '#0f172a', stats: [75, 78, 76, 79, 82],
  }),
  makeCC0Vehicle({
    id: 'volt-summit-ev-suv', name: 'Volt Summit AWD Electric SUV', brand: 'Volt Motorsport', category: 'Electric Performance', price: 44500,
    description: 'Tri-motor performance electric SUV delivering effortless highway silence and instant mountain pass climb.',
    glbFile: 'volt_summit_ev_suv.glb', slug: 'black-electric-suv', triangles: 19152,
    len: 4.90, wid: 2.02, hei: 1.72, clear: 0.29, wheelR: 0.41, mass: 2240, force: 11400, brake: 100, topKmh: 274, drive: 'AWD', grip: 3.45, offroad: 0.80,
    sound: 'ELECTRIC', color: '#111827', stats: [77, 86, 76, 81, 80],
  }),

  // === CLASSIC SPORTS & HERITAGE LEGENDS ===
  makeCC0Vehicle({
    id: 'belair-57-convertible', name: 'Bel Air 1957 Tailfin Cruiser', brand: 'Heritage Classics', category: 'Classic Sports', price: 27000,
    description: 'Chrome-trimmed 1950s open-top boulevard cruiser built for golden coastal sunset drives.',
    glbFile: 'belair_57_convertible.glb', slug: '1950s-tailfin-convertible', triangles: 19932,
    len: 5.04, wid: 1.94, hei: 1.38, clear: 0.22, wheelR: 0.36, mass: 1680, force: 7400, brake: 80, topKmh: 234, drive: 'RWD', grip: 2.85, offroad: 0.40,
    sound: 'V8_MUSCLE', color: '#06b6d4', spoiler: false, stats: [65, 68, 67, 66, 36],
  }),
  makeCC0Vehicle({
    id: 'silverstone-64-roadster', name: 'Silverstone 1964 Roadster', brand: 'Heritage Classics', category: 'Classic Sports', price: 30000,
    description: 'Lightweight British open-top sports roadster tuned for winding countryside and mountain hairpins.',
    glbFile: 'silverstone_64_roadster.glb', slug: '1960s-british-roadster', triangles: 19946,
    len: 4.18, wid: 1.72, hei: 1.24, clear: 0.19, wheelR: 0.34, mass: 1140, force: 6800, brake: 84, topKmh: 248, drive: 'RWD', grip: 3.1, offroad: 0.42,
    sound: 'V6_TT', color: '#15803d', spoiler: false, stats: [70, 74, 80, 75, 38],
  }),
  makeCC0Vehicle({
    id: 'valkyrie-68-fastback', name: 'Valkyrie 1968 Bullitt Fastback', brand: 'Valkyrie Heritage', category: 'Classic Sports', price: 32500,
    description: 'Classic late-1960s big-block fastback coupe tuned for roaring coastal runs and sweeping powerslides.',
    glbFile: 'valkyrie_68_fastback.glb', slug: '1960s-fastback-coupe', triangles: 19318,
    len: 4.74, wid: 1.88, hei: 1.34, clear: 0.21, wheelR: 0.36, mass: 1540, force: 8200, brake: 86, topKmh: 268, drive: 'RWD', grip: 2.9, offroad: 0.42,
    sound: 'V8_MUSCLE', color: '#14532d', stats: [74, 76, 73, 72, 36],
  }),
  makeCC0Vehicle({
    id: 'monza-66-italian-gt', name: 'Monza 1966 Italian GT', brand: 'Scuderia Heritage', category: 'Classic Sports', price: 39000,
    description: 'Sculpted 1960s Italian grand touring berlinetta with screaming V12 soundtrack and delicate balance.',
    glbFile: 'monza_66_italian_gt.glb', slug: '1960s-italian-sports-car', triangles: 19864,
    len: 4.46, wid: 1.80, hei: 1.26, clear: 0.19, wheelR: 0.35, mass: 1280, force: 8400, brake: 90, topKmh: 282, drive: 'RWD', grip: 3.25, offroad: 0.36,
    sound: 'V12_HYPER', color: '#dc2626', spoiler: false, stats: [80, 81, 82, 79, 32],
  }),
  makeCC0Vehicle({
    id: 'turismo-80s-wedge', name: 'Turismo 1985 Wedge GT', brand: 'Scuderia Heritage', category: 'Classic Sports', price: 46000,
    description: 'Iconic razor-edged 1980s mid-engine wedge sports car with pop-up styling and raw analog grip.',
    glbFile: 'turismo_80s_wedge.glb', slug: '1980s-wedge-sports-car', triangles: 19976,
    len: 4.38, wid: 1.88, hei: 1.18, clear: 0.17, wheelR: 0.35, mass: 1320, force: 8900, brake: 94, topKmh: 294, drive: 'RWD', grip: 3.45, offroad: 0.32,
    sound: 'V8_MUSCLE', color: '#eab308', stats: [83, 83, 85, 83, 28],
  }),

  // === TIER 3: LUXURY SEDANS, GRAND TOURERS & PERFORMANCE WAGONS (38,000 – 72,000 COINS) ===
  makeCC0Vehicle({
    id: 'sovereign-s5-sedan', name: 'Monarch S-Class Executive V8', brand: 'Monarch Motors', category: 'Luxury', price: 38000,
    description: 'Flagship twin-turbo V8 executive saloon combining effortless 286 km/h cruising with AWD grip.',
    glbFile: 'monarch_s_sedan.glb', slug: 'navy-blue-luxury-sedan', triangles: 19474,
    len: 5.14, wid: 1.94, hei: 1.48, clear: 0.22, wheelR: 0.38, mass: 2040, force: 9600, brake: 98, topKmh: 286, drive: 'AWD', grip: 3.35, offroad: 0.52,
    sound: 'V8_MUSCLE', color: '#1e3a5f', stats: [80, 78, 77, 82, 46],
  }),
  makeCC0Vehicle({
    id: 'sovereign-bronze-saloon', name: 'Sovereign V12 Grand Saloon', brand: 'Sovereign Auto', category: 'Luxury', price: 45000,
    description: 'Hand-finished V12 luxury limousine engineered for long-distance continental grand touring.',
    glbFile: 'sovereign_bronze_saloon.glb', slug: 'bronze-luxury-sedan', triangles: 19262,
    len: 5.20, wid: 1.96, hei: 1.49, clear: 0.22, wheelR: 0.38, mass: 2120, force: 10100, brake: 100, topKmh: 292, drive: 'AWD', grip: 3.4, offroad: 0.50,
    sound: 'V12_HYPER', color: '#78350f', stats: [82, 80, 78, 83, 44],
  }),
  makeCC0Vehicle({
    id: 'autobahn-rs-touring', name: 'Autobahn RS6 Avant Touring', brand: 'Bavaria Motorsport', category: 'Luxury', price: 49500,
    description: 'Twin-turbo V8 wide-fender luxury performance estate capable of 305 km/h in any weather.',
    glbFile: 'autobahn_rs_touring.glb', slug: 'luxury-station-wagon', triangles: 19944,
    len: 4.98, wid: 1.96, hei: 1.46, clear: 0.21, wheelR: 0.38, mass: 1980, force: 10600, brake: 104, topKmh: 306, drive: 'AWD', grip: 3.6, offroad: 0.60,
    sound: 'V8_MUSCLE', color: '#475569', stats: [85, 86, 84, 86, 56],
  }),
  makeCC0Vehicle({
    id: 'monarch-w12-luxury', name: 'Imperial W12 Luxury SUV', brand: 'Monarch Motors', category: 'SUV', price: 52000,
    description: 'Twin-turbo W12 full-size flagship luxury SUV merging presidential presence with commanding AWD power.',
    glbFile: 'imperial_luxury_suv.glb', slug: 'silver-luxury-suv', triangles: 18684,
    len: 5.18, wid: 2.08, hei: 1.88, clear: 0.34, wheelR: 0.44, mass: 2420, force: 10800, brake: 102, topKmh: 268, drive: 'AWD', grip: 3.35, offroad: 0.88,
    sound: 'V12_HYPER', color: '#cbd5e1', stats: [75, 79, 71, 80, 86],
  }),
  makeCC0Vehicle({
    id: 'mayfair-luxury-convertible', name: 'Mayfair Grand Convertible', brand: 'Monarch Motors', category: 'Luxury', price: 56000,
    description: 'Handcrafted open-top luxury V12 grand tourer tailored for high-speed coastal boulevards.',
    glbFile: 'mayfair_luxury_convertible.glb', slug: 'luxury-convertible', triangles: 19646,
    len: 5.06, wid: 1.98, hei: 1.38, clear: 0.20, wheelR: 0.38, mass: 2050, force: 10500, brake: 104, topKmh: 304, drive: 'AWD', grip: 3.5, offroad: 0.44,
    sound: 'V12_HYPER', color: '#f8fafc', spoiler: false, stats: [85, 84, 83, 85, 40],
  }),
  makeCC0Vehicle({
    id: 'continental-gt-coupe', name: 'Monarch Continental W12 GT', brand: 'Monarch Motors', category: 'Luxury', price: 61000,
    description: 'Sculpted W12 grand touring coupe with effortless 312 km/h highway poise and plush AWD traction.',
    glbFile: 'continental_gt_coupe.glb', slug: 'luxury-coupe', triangles: 19348,
    len: 4.86, wid: 1.96, hei: 1.40, clear: 0.20, wheelR: 0.38, mass: 1940, force: 10800, brake: 106, topKmh: 312, drive: 'AWD', grip: 3.6, offroad: 0.46,
    sound: 'V12_HYPER', color: '#334155', stats: [87, 85, 84, 86, 42],
  }),

  // === TIER 4: MUSCLE, JDM TUNERS, MODERN SPORTS & RALLY (48,000 – 98,000 COINS) ===
  makeCC0Vehicle({
    id: 'akina-90s-coupe', name: 'Akina 90s Street Tuner Coupe', brand: 'Kyoto Works', category: 'Modern Sports', price: 48000,
    description: 'Lightweight 1990s Japanese turbo coupe tuned for mountain pass hairpins and high-RPM precision.',
    glbFile: 'akina_90s_coupe.glb', slug: '1990s-tuner-coupe', triangles: 19472,
    len: 4.52, wid: 1.84, hei: 1.32, clear: 0.19, wheelR: 0.35, mass: 1360, force: 9200, brake: 98, topKmh: 296, drive: 'RWD', grip: 3.45, offroad: 0.38,
    sound: 'I4_TURBO', color: '#f8fafc', stats: [83, 85, 88, 84, 36],
  }),
  makeCC0Vehicle({
    id: 'dominator-v8-muscle', name: 'Dominator Hellcat SRT V8', brand: 'Dominator Performance', category: 'Muscle', price: 54000,
    description: 'Supercharged 6.2L V8 widebody muscle coupe with thunderous torque and smoky drift power.',
    glbFile: 'dominator_hellcat_muscle.glb', slug: 'modern-muscle-car', triangles: 19644,
    len: 4.98, wid: 1.98, hei: 1.44, clear: 0.21, wheelR: 0.38, mass: 1860, force: 11100, brake: 100, topKmh: 310, drive: 'RWD', grip: 3.1, offroad: 0.40,
    sound: 'V8_MUSCLE', color: '#475569', stats: [86, 88, 79, 81, 34],
  }),
  makeCC0Vehicle({
    id: 'kyoto-jdm-tuner', name: 'Kyoto Twin-Turbo Street GT', brand: 'Kyoto Works', category: 'Modern Sports', price: 58500,
    description: 'Modified twin-turbo JDM icon with intercooler intake, coilovers, and surgical cornering speed.',
    glbFile: 'kyoto_jdm_tuner.glb', slug: 'jdm-tuner-sports-car', triangles: 19656,
    len: 4.58, wid: 1.88, hei: 1.32, clear: 0.18, wheelR: 0.36, mass: 1410, force: 10200, brake: 104, topKmh: 312, drive: 'AWD', grip: 3.7, offroad: 0.38,
    sound: 'V6_TT', color: '#2563eb', stats: [87, 89, 90, 88, 35],
  }),
  makeCC0Vehicle({
    id: 'stratos-classic-rally', name: 'Stratos Heritage Rally Spec', brand: 'Alpine Motorsport', category: 'Rally', price: 59000,
    description: 'Historic wedge-bodied gravel champion with short wheelbase agility and fearless mountain grip.',
    glbFile: 'stratos_classic_rally.glb', slug: 'classic-rally-car', triangles: 19804,
    len: 4.18, wid: 1.86, hei: 1.32, clear: 0.25, wheelR: 0.36, mass: 1150, force: 9400, brake: 102, topKmh: 276, drive: 'AWD', grip: 3.65, offroad: 0.95,
    sound: 'V6_TT', color: '#2563eb', stats: [79, 88, 91, 88, 95],
  }),
  makeCC0Vehicle({
    id: 'alpine-wrc-rally', name: 'Alpine WRC Pro Rally', brand: 'Alpine Motorsport', category: 'Rally', price: 64000,
    description: 'World Rally Championship homologated AWD machine with anti-lag turbo and tarmac-to-gravel agility.',
    glbFile: 'alpine_wrc_rally.glb', slug: 'white-rally-car', triangles: 19102,
    len: 4.34, wid: 1.92, hei: 1.46, clear: 0.26, wheelR: 0.36, mass: 1290, force: 9900, brake: 106, topKmh: 284, drive: 'AWD', grip: 3.75, offroad: 0.96,
    sound: 'I4_TURBO', color: '#f8fafc', stats: [81, 90, 92, 89, 95],
  }),
  makeCC0Vehicle({
    id: 'glacier-snow-rally', name: 'Glacier Pro Snow Rally AWD', brand: 'Alpine Motorsport', category: 'Rally', price: 69000,
    description: 'Studded-tire snow rally machine with roof light bar built specifically for Glacier Peak Summit.',
    glbFile: 'glacier_snow_rally.glb', slug: 'snow-rally-car', triangles: 18742,
    len: 4.40, wid: 1.94, hei: 1.48, clear: 0.28, wheelR: 0.37, mass: 1310, force: 10400, brake: 108, topKmh: 288, drive: 'AWD', grip: 3.85, offroad: 0.98,
    sound: 'I4_TURBO', color: '#0284c7', stats: [82, 91, 93, 90, 98],
  }),
  makeCC0Vehicle({
    id: 'karakoram-groupb-rally', name: 'Karakoram Group-B Legends', brand: 'Alpine Motorsport', category: 'Rally', price: 73000,
    description: 'Homologation Group-B rally icon featuring quad rally lamps, wide fender flares, and ferocious AWD boost.',
    glbFile: 'karakoram_groupb_rally.glb', slug: 'group-b-rally-car', triangles: 19550,
    len: 4.28, wid: 1.94, hei: 1.42, clear: 0.27, wheelR: 0.36, mass: 1210, force: 10500, brake: 108, topKmh: 292, drive: 'AWD', grip: 3.8, offroad: 0.97,
    sound: 'I4_TURBO', color: '#dc2626', stats: [83, 92, 93, 90, 96],
  }),
  makeCC0Vehicle({
    id: 'nitrous-drag-muscle', name: 'Nitrous Pro-Street Dragster', brand: 'Dominator Performance', category: 'Muscle', price: 76000,
    description: 'Blower-fed pro-street muscle monster built for explosive quarter-mile launches and highway dominance.',
    glbFile: 'nitrous_drag_muscle.glb', slug: 'drag-racing-muscle-car', triangles: 19956,
    len: 4.94, wid: 1.98, hei: 1.42, clear: 0.21, wheelR: 0.39, mass: 1620, force: 12400, brake: 102, topKmh: 332, drive: 'RWD', grip: 3.35, offroad: 0.30,
    sound: 'V8_MUSCLE', color: '#dc2626', stats: [92, 96, 76, 80, 26],
  }),
  makeCC0Vehicle({
    id: 'obsidian-matte-coupe', name: 'Obsidian GT-500 Matte Coupe', brand: 'Valkyrie Motorsport', category: 'Modern Sports', price: 78000,
    description: 'Stealth satin-black twin-turbo performance coupe built for nocturnal highway duels and circuit attacks.',
    glbFile: 'obsidian_matte_coupe.glb', slug: 'matte-black-coupe', triangles: 18576,
    len: 4.68, wid: 1.94, hei: 1.34, clear: 0.19, wheelR: 0.36, mass: 1520, force: 10600, brake: 110, topKmh: 318, drive: 'RWD', grip: 3.7, offroad: 0.36,
    sound: 'V8_MUSCLE', color: '#111827', finish: 'matte', stats: [89, 88, 89, 89, 32],
  }),
  makeCC0Vehicle({
    id: 'monaco-gt-coupe', name: 'Monaco V12 Grand Tourer', brand: 'Scuderia Maranello', category: 'Modern Sports', price: 84000,
    description: 'Long-hood front-mid V12 European grand tourer blending effortless speed with sculpted luxury.',
    glbFile: 'monaco_gt_coupe.glb', slug: 'grand-tourer-coupe', triangles: 19884,
    len: 4.74, wid: 1.96, hei: 1.30, clear: 0.18, wheelR: 0.36, mass: 1580, force: 11200, brake: 112, topKmh: 326, drive: 'RWD', grip: 3.75, offroad: 0.32,
    sound: 'V12_HYPER', color: '#991b1b', stats: [91, 90, 90, 91, 30],
  }),
  makeCC0Vehicle({
    id: 'ionica-ev-coupe', name: 'Ionica GT Electric Coupe', brand: 'Volt Motorsport', category: 'Electric Performance', price: 88000,
    description: 'Sleek dual-motor electric sports coupe with low-slung battery center of gravity and instant corner exit.',
    glbFile: 'ionica_ev_coupe.glb', slug: 'electric-coupe', triangles: 19790,
    len: 4.66, wid: 1.94, hei: 1.30, clear: 0.18, wheelR: 0.36, mass: 1680, force: 11800, brake: 114, topKmh: 328, drive: 'AWD', grip: 3.85, offroad: 0.34,
    sound: 'ELECTRIC', color: '#06b6d4', stats: [91, 94, 91, 92, 30],
  }),

  // === TIER 5: RACING CARS, DRIFT PROS & SUPERCARS (96,000 – 220,000 COINS) ===
  makeCC0Vehicle({
    id: 'touge-widebody-drift', name: 'Touge Widebody Pro Drift', brand: 'Kyoto Works', category: 'Racing Car', price: 96000,
    description: 'Formula-Drift spec widebody machine with extreme steering lock, titanium exhaust, and carbon aero.',
    glbFile: 'touge_widebody_drift.glb', slug: 'widebody-drift-car', triangles: 18392,
    len: 4.62, wid: 2.02, hei: 1.30, clear: 0.16, wheelR: 0.36, mass: 1340, force: 11400, brake: 114, topKmh: 322, drive: 'RWD', grip: 3.35, offroad: 0.28,
    sound: 'V6_TT', color: '#e11d48', stats: [90, 92, 95, 91, 24],
  }),
  makeCC0Vehicle({
    id: 'thunderbolt-stock-racer', name: 'Thunderbolt V8 Stock Racer', brand: 'Dominator Performance', category: 'Racing Car', price: 108000,
    description: 'Full-cage 750 HP oval and circuit stock car engineered for pack drafting and 330 km/h endurance runs.',
    glbFile: 'thunderbolt_stock_racer.glb', slug: 'stock-car-racer', triangles: 19408,
    len: 4.92, wid: 1.96, hei: 1.32, clear: 0.16, wheelR: 0.36, mass: 1480, force: 11800, brake: 116, topKmh: 334, drive: 'RWD', grip: 3.9, offroad: 0.26,
    sound: 'V8_MUSCLE', color: '#eab308', stats: [93, 92, 92, 92, 22],
  }),
  makeCC0Vehicle({
    id: 'gt3-championship-racer', name: 'Mobeen GT3 Endurance Racer', brand: 'Mobeen Racing Division', category: 'Racing Car', price: 128000,
    description: 'FIA GT3-spec endurance track weapon with swan-neck carbon wing and high-downforce cornering.',
    glbFile: 'gt3_championship_racer.glb', slug: 'gt-race-car', triangles: 18848,
    len: 4.66, wid: 2.02, hei: 1.24, clear: 0.16, wheelR: 0.36, mass: 1320, force: 11800, brake: 120, topKmh: 336, drive: 'RWD', grip: 4.1, offroad: 0.28,
    sound: 'V10_EXOTIC', color: '#f97316', spoiler: false, stats: [93, 93, 96, 96, 24],
  }),
  makeCC0Vehicle({
    id: 'classic-90s-supercar', name: 'Diablo 1995 V12 Supercar', brand: 'Sant-Agata Exotic', category: 'Supercar', price: 142000,
    description: 'Poster-era 1990s mid-engine V12 supercar with raw naturally-aspirated fury and wide rear stance.',
    glbFile: 'classic_90s_supercar.glb', slug: '1990s-supercar', triangles: 19984,
    len: 4.50, wid: 2.04, hei: 1.14, clear: 0.16, wheelR: 0.35, mass: 1480, force: 12000, brake: 118, topKmh: 340, drive: 'RWD', grip: 3.95, offroad: 0.24,
    sound: 'V12_HYPER', color: '#eab308', stats: [94, 94, 93, 93, 20],
  }),
  makeCC0Vehicle({
    id: 'huracan-v10-supercar', name: 'Huracan Evo V10 Supercar', brand: 'Sant-Agata Exotic', category: 'Supercar', price: 158000,
    description: 'Naturally-aspirated screaming V10 AWD supercar with razor wedge aerodynamics and 344 km/h top speed.',
    glbFile: 'huracan_v10_supercar.glb', slug: 'supercar', triangles: 18666,
    len: 4.54, wid: 1.98, hei: 1.18, clear: 0.16, wheelR: 0.35, mass: 1420, force: 12300, brake: 122, topKmh: 346, drive: 'AWD', grip: 4.15, offroad: 0.26,
    sound: 'V10_EXOTIC', color: '#ea580c', stats: [95, 95, 95, 95, 22],
  }),
  makeCC0Vehicle({
    id: 'aurelia-gullwing-supercar', name: 'Aurelia Gullwing V12 GT', brand: 'Stuttgart Motorsport', category: 'Supercar', price: 172000,
    description: 'Modern gullwing-door supercar combining dramatic sculptural bodywork with blistering V12 pace.',
    glbFile: 'aurelia_gullwing_supercar.glb', slug: 'gullwing-door-supercar', triangles: 19706,
    len: 4.64, wid: 1.98, hei: 1.24, clear: 0.16, wheelR: 0.36, mass: 1520, force: 12500, brake: 124, topKmh: 350, drive: 'RWD', grip: 4.15, offroad: 0.24,
    sound: 'V12_HYPER', color: '#cbd5e1', stats: [96, 95, 95, 96, 22],
  }),
  makeCC0Vehicle({
    id: 'apex-widebody-supercar', name: 'Apex GT-R Widebody Supercar', brand: 'Mobeen Racing Division', category: 'Supercar', price: 196000,
    description: 'Track-widened twin-turbo AWD supercar with carbon splitter, diffuser, and relentless cornering G-force.',
    glbFile: 'apex_widebody_supercar.glb', slug: 'widebody-supercar', triangles: 18608,
    len: 4.62, wid: 2.08, hei: 1.18, clear: 0.15, wheelR: 0.36, mass: 1440, force: 12800, brake: 126, topKmh: 358, drive: 'AWD', grip: 4.25, offroad: 0.24,
    sound: 'V10_EXOTIC', color: '#dc2626', stats: [96, 97, 97, 96, 22],
  }),

  // === TIER 6: HYPERCARS, FORMULA 1 & ELECTRIC HYPERCARS (225,000 – 450,000 COINS) ===
  makeCC0Vehicle({
    id: 'volt-apex-ev', name: 'Volt Zenith Hyper-EV', brand: 'Volt Motorsport', category: 'Electric Performance', price: 225000,
    description: '1,900 HP quad-motor electric hypercar with active torque vectoring and sub-2-second launch.',
    glbFile: 'volt_zenith_hyperev.glb', slug: 'electric-hypercar', triangles: 19330,
    len: 4.72, wid: 2.02, hei: 1.18, clear: 0.16, wheelR: 0.36, mass: 1780, force: 14400, brake: 130, topKmh: 378, drive: 'AWD', grip: 4.3, offroad: 0.28,
    sound: 'ELECTRIC', color: '#f8fafc', stats: [97, 99, 96, 97, 24],
  }),
  makeCC0Vehicle({
    id: 'diablo-scissor-hypercar', name: 'Centenario Scissor V12 Hypercar', brand: 'Sant-Agata Exotic', category: 'Hypercar', price: 255000,
    description: 'Scissor-door flagship carbon V12 hypercar delivering 382 km/h velocity and aerodynamic precision.',
    glbFile: 'diablo_scissor_hypercar.glb', slug: 'supercar-with-scissor-doors', triangles: 19556,
    len: 4.76, wid: 2.08, hei: 1.14, clear: 0.15, wheelR: 0.36, mass: 1460, force: 13800, brake: 132, topKmh: 384, drive: 'AWD', grip: 4.35, offroad: 0.22,
    sound: 'V12_HYPER', color: '#f59e0b', stats: [98, 98, 98, 98, 20],
  }),
  makeCC0Vehicle({
    id: 'valkyrie-amr-hypercar', name: 'Valkyrie AMR Pro Hypercar', brand: 'Valkyrie Motorsport', category: 'Hypercar', price: 285000,
    description: 'Carbon-bodied track hypercar generating massive downforce, ceramic braking, and 388 km/h top end.',
    glbFile: 'valkyrie_amr_hypercar.glb', slug: 'track-only-hypercar', triangles: 19092,
    len: 4.78, wid: 2.06, hei: 1.14, clear: 0.15, wheelR: 0.36, mass: 1260, force: 13900, brake: 134, topKmh: 390, drive: 'AWD', grip: 4.45, offroad: 0.22,
    sound: 'V12_HYPER', color: '#334155', finish: 'carbon', spoiler: false, stats: [99, 98, 99, 99, 18],
  }),
  makeCC0Vehicle({
    id: 'hyperion-aero-hypercar', name: 'Hyperion Neo-Aero Prototype', brand: 'Mobeen Digital Solutions', category: 'Hypercar', price: 340000,
    description: 'Next-generation active-aero hypercar prototype engineered for nocturnal skyline sprints above 395 km/h.',
    glbFile: 'hyperion_aero_hypercar.glb', slug: 'cyberpunk-sports-car', triangles: 19258,
    len: 4.80, wid: 2.06, hei: 1.16, clear: 0.15, wheelR: 0.36, mass: 1320, force: 14500, brake: 136, topKmh: 398, drive: 'AWD', grip: 4.5, offroad: 0.22,
    sound: 'V12_HYPER', color: '#06b6d4', stats: [99, 99, 99, 99, 20],
  }),
  makeCC0Vehicle({
    id: 'mobeen-f1-racer', name: 'Mobeen F1 Grand Prix Car', brand: 'Mobeen Racing Division', category: 'Racing Car', price: 450000,
    description: 'Ultimate open-wheel Formula Grand Prix single-seater with 1,000 HP hybrid V6 and unmatched 5G cornering.',
    glbFile: 'mobeen_f1_racer.glb', slug: 'formula-race-car', triangles: 18402,
    len: 5.10, wid: 2.00, hei: 1.02, clear: 0.12, wheelR: 0.35, mass: 840, force: 13600, brake: 145, topKmh: 405, drive: 'RWD', grip: 4.85, offroad: 0.18,
    sound: 'V10_EXOTIC', color: '#dc2626', spoiler: false, bodyKit: false, stats: [100, 100, 100, 100, 14],
  }),
];

// === 5 HAND-MODELED AAA SHOWCASE COLLECTOR MODELS (MIT / CC BY 4.0) ===
const SHOWCASE_FLEET: VehicleSpec[] = [
  {
    id: 'heritage-vintage-gp',
    name: 'Heritage 1938 Grand Prix Racer',
    brand: 'Heritage Classics',
    category: 'Classic Sports',
    starter: false,
    price: 78000,
    description: 'Hand-modeled CC BY 4.0 vintage Grand Prix racer with exposed mechanical engine bay and open cockpit.',
    modelType: 'glb_showcase',
    glbPath: './assets/models/vehicles/vintage_gp_racer.glb',
    glbLicense: 'CC BY 4.0 (Mateusz Wolinski)',
    glbSource: 'https://github.com/cconsta1/threejs_car_demo',
    glbRotationY: Math.PI / 2,
    hasNativeInterior: true,
    triangles: 48000,
    dimensions: { length: 4.35, width: 1.78, height: 1.24, wheelbase: 2.74, trackWidth: 1.56, wheelRadius: 0.37, wheelWidth: 0.21, groundClearance: 0.22 },
    physics: {
      mass: 1040, maxEngineForce: 9000, maxBrakeForce: 98, maxSpeedKmh: 288, drivetrain: 'RWD',
      suspensionStiffness: 40, suspensionRestLength: 0.31, dampingRelaxation: 3.4, dampingCompression: 4.5,
      frictionSlip: 3.3, rollInfluence: 0.11, offroadCapability: 0.44, maxSteerRad: 0.54, nitroForce: 5800,
    },
    supports: { spoiler: false, bodyKit: false, neon: false, turbo: true, livery: false },
    engineSound: 'V8_MUSCLE',
    defaultColor: '#991b1b',
    defaultFinish: 'metallic',
    stats: { speed: 82, acceleration: 86, handling: 85, braking: 80, offroad: 38 },
  },
  {
    id: 'bmw-m4-competition',
    name: 'BMW M4 Competition M-Sport',
    brand: 'Bavaria Motorsport',
    category: 'Modern Sports',
    starter: false,
    price: 92000,
    description: 'Hand-modeled CC BY 4.0 M4 Competition coupe with twin-turbo inline-6 punch and surgical circuit balance.',
    modelType: 'glb_showcase',
    glbPath: './assets/models/vehicles/bmw_m4_comp.glb',
    glbLicense: 'CC BY 4.0 (SRT Performance)',
    glbSource: 'https://github.com/nawab-safari/Ch-Auto-Workshop',
    glbRotationY: Math.PI / 2,
    hasNativeInterior: true,
    triangles: 92000,
    dimensions: { length: 4.79, width: 1.92, height: 1.39, wheelbase: 2.86, trackWidth: 1.68, wheelRadius: 0.36, wheelWidth: 0.28, groundClearance: 0.19 },
    physics: {
      mass: 1640, maxEngineForce: 11400, maxBrakeForce: 114, maxSpeedKmh: 324, drivetrain: 'AWD',
      suspensionStiffness: 45, suspensionRestLength: 0.28, dampingRelaxation: 3.8, dampingCompression: 5.1,
      frictionSlip: 3.85, rollInfluence: 0.08, offroadCapability: 0.38, maxSteerRad: 0.53, nitroForce: 7200,
    },
    supports: { spoiler: true, bodyKit: false, neon: true, turbo: true, livery: false },
    engineSound: 'V6_TT',
    defaultColor: '#0284c7',
    defaultFinish: 'metallic',
    stats: { speed: 91, acceleration: 91, handling: 93, braking: 92, offroad: 34 },
  },
  {
    id: 'heritage-gt-roadster',
    name: 'Mercedes-Benz 300 SL Gullwing',
    brand: 'Stuttgart Heritage',
    category: 'Classic Sports',
    starter: false,
    price: 118000,
    description: 'Museum-grade CC BY 4.0 300 SL Gullwing with real articulated wheels and timeless chrome bodywork.',
    modelType: 'glb_showcase',
    glbPath: './assets/models/vehicles/mercedes_300sl.glb',
    glbLicense: 'CC BY 4.0 (vecarz / DrivePhysicsLab)',
    glbSource: 'https://github.com/WIKKIwk/DrivePhysicsLab',
    glbRotationY: Math.PI,
    hasNativeInterior: true,
    triangles: 145000,
    dimensions: { length: 4.52, width: 1.80, height: 1.30, wheelbase: 2.42, trackWidth: 1.56, wheelRadius: 0.35, wheelWidth: 0.23, groundClearance: 0.19 },
    physics: {
      mass: 1295, maxEngineForce: 10000, maxBrakeForce: 104, maxSpeedKmh: 296, drivetrain: 'RWD',
      suspensionStiffness: 40, suspensionRestLength: 0.30, dampingRelaxation: 3.5, dampingCompression: 4.7,
      frictionSlip: 3.5, rollInfluence: 0.10, offroadCapability: 0.38, maxSteerRad: 0.52, nitroForce: 6400,
    },
    supports: { spoiler: false, bodyKit: false, neon: false, turbo: true, livery: false },
    engineSound: 'V6_TT',
    defaultColor: '#e2e8f0',
    defaultFinish: 'metallic',
    stats: { speed: 86, acceleration: 87, handling: 88, braking: 86, offroad: 35 },
  },
  {
    id: 'ferrari-458-italia',
    name: 'Ferrari 458 Italia GT',
    brand: 'Scuderia Maranello',
    category: 'Supercar',
    starter: false,
    price: 185000,
    description: '358,788-triangle MIT Ferrari 458 Italia with articulated wheels, sculpted interior, and 9,000 RPM scream.',
    modelType: 'glb_ferrari',
    glbPath: './assets/models/ferrari.glb',
    glbLicense: 'MIT (Three.js official model by vicent091036)',
    glbSource: 'https://github.com/mrdoob/three.js/blob/dev/examples/models/gltf/ferrari.glb',
    glbRotationY: Math.PI,
    hasNativeInterior: true,
    triangles: 358788,
    dimensions: { length: 4.54, width: 1.96, height: 1.22, wheelbase: 2.66, trackWidth: 1.74, wheelRadius: 0.35, wheelWidth: 0.30, groundClearance: 0.17 },
    physics: {
      mass: 1420, maxEngineForce: 12400, maxBrakeForce: 124, maxSpeedKmh: 348, drivetrain: 'RWD',
      suspensionStiffness: 49, suspensionRestLength: 0.27, dampingRelaxation: 4.0, dampingCompression: 5.3,
      frictionSlip: 4.15, rollInfluence: 0.06, offroadCapability: 0.26, maxSteerRad: 0.51, nitroForce: 8400,
    },
    supports: { spoiler: true, bodyKit: false, neon: true, turbo: true, livery: false },
    engineSound: 'V10_EXOTIC',
    defaultColor: '#dc2626',
    defaultFinish: 'metallic',
    stats: { speed: 96, acceleration: 96, handling: 96, braking: 96, offroad: 22 },
  },
  {
    id: 'mobeen-zenith-hyper',
    name: 'Mobeen Zenith V12 Hypercar',
    brand: 'Mobeen Digital Solutions',
    category: 'Hypercar',
    starter: false,
    price: 380000,
    description: '213,347-triangle Khronos CC-BY-4.0 flagship hypercar with twin-turbo V12 and 400 km/h velocity.',
    modelType: 'glb_khronos',
    glbPath: './assets/models/vehicles/car_concept.glb',
    glbLicense: 'CC-BY-4.0 (Khronos / Darmstadt Graphics Group)',
    glbSource: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept',
    glbRotationY: Math.PI,
    hasNativeInterior: true,
    triangles: 213347,
    dimensions: { length: 4.78, width: 2.04, height: 1.18, wheelbase: 2.80, trackWidth: 1.82, wheelRadius: 0.36, wheelWidth: 0.33, groundClearance: 0.15 },
    physics: {
      mass: 1340, maxEngineForce: 14600, maxBrakeForce: 136, maxSpeedKmh: 400, drivetrain: 'AWD',
      suspensionStiffness: 54, suspensionRestLength: 0.25, dampingRelaxation: 4.3, dampingCompression: 5.6,
      frictionSlip: 4.5, rollInfluence: 0.04, offroadCapability: 0.25, maxSteerRad: 0.50, nitroForce: 9800,
    },
    supports: { spoiler: true, bodyKit: false, neon: true, turbo: true, livery: false },
    engineSound: 'V12_HYPER',
    defaultColor: '#f59e0b',
    defaultFinish: 'metallic',
    stats: { speed: 100, acceleration: 99, handling: 99, braking: 99, offroad: 20 },
  },
];

// Sort cleanly: 3 Starters first, then ascending progressive coin price across all 56 distinct GLB vehicles
export const VEHICLES: VehicleSpec[] = [...CC0_FLEET, ...SHOWCASE_FLEET].sort((a, b) => {
  if (a.starter && !b.starter) return -1;
  if (!a.starter && b.starter) return 1;
  return a.price - b.price;
});

export const STARTER_VEHICLE_IDS = VEHICLES.filter((v) => v.starter).map((v) => v.id);

export const DEFAULT_UPGRADES: VehicleUpgrades = {
  engine: 0,
  acceleration: 0,
  brakes: 0,
  handling: 0,
  suspension: 0,
  tires: 0,
  transmission: 0,
  nitro: 0,
};

export function getDefaultUpgrades(): VehicleUpgrades {
  return { ...DEFAULT_UPGRADES };
}

export function getVehicleById(id: string): VehicleSpec {
  return VEHICLES.find((v) => v.id === id) ?? VEHICLES[0];
}

export function getDefaultCustomization(spec: VehicleSpec): VehicleCustomization {
  return {
    color: spec.defaultColor,
    finish: spec.defaultFinish,
    livery: 'none',
    rimStyle:
      spec.category === 'SUV' || spec.category === 'Off-Road 4x4' || spec.category === 'Pickup Truck'
        ? 'beadlock_offroad'
        : 'mesh_gt',
    rimColor: '#e2e8f0',
    spoiler: 'none',
    bodyKit: 'stock',
    windowTint: 0.45,
    headlightTint: 'xenon',
    neon: 'none',
  };
}

export const UPGRADE_CATALOG: Array<{
  key: keyof VehicleUpgrades;
  label: string;
  description: string;
  baseCost: number;
  maxLevel: number;
}> = [
  { key: 'engine', label: 'Engine Block & ECU', description: 'Increases peak horsepower and top speed.', baseCost: 1400, maxLevel: 5 },
  { key: 'acceleration', label: 'Turbo / Launch Torque', description: 'Boosts low-to-mid RPM thrust and 0–100 launch.', baseCost: 1550, maxLevel: 5 },
  { key: 'brakes', label: 'Carbon-Ceramic Brakes', description: 'Improves stopping power and late-apex control.', baseCost: 1100, maxLevel: 5 },
  { key: 'handling', label: 'Steering & Aero Balance', description: 'Sharpens steering turn-in and high-speed downforce.', baseCost: 1300, maxLevel: 5 },
  { key: 'suspension', label: 'Coilover Suspension', description: 'Reduces body roll and stabilizes rough terrain.', baseCost: 1250, maxLevel: 5 },
  { key: 'tires', label: 'Semi-Slick Compound', description: 'Increases dry/wet lateral grip and corner speed.', baseCost: 1350, maxLevel: 5 },
  { key: 'transmission', label: 'Sequential Gearbox', description: 'Shortens shift duration and optimizes gear ratios.', baseCost: 1200, maxLevel: 5 },
  { key: 'nitro', label: 'Nitrous Oxide System', description: 'Expands boost thrust, tank capacity, and recharge.', baseCost: 1500, maxLevel: 5 },
];

export function getUpgradeCost(key: keyof VehicleUpgrades, nextLevel: number, vehiclePrice: number): number {
  const item = UPGRADE_CATALOG.find((u) => u.key === key)!;
  const tierFactor = 1 + Math.min(2.2, vehiclePrice / 90000);
  return Math.round(item.baseCost * nextLevel * (0.85 + nextLevel * 0.25) * tierFactor);
}

export function computeEffectiveStats(spec: VehicleSpec, upgrades: Partial<VehicleUpgrades>): VehicleSpec['stats'] {
  const u = { ...DEFAULT_UPGRADES, ...upgrades };
  return {
    speed: Math.min(100, Math.round(spec.stats.speed + u.engine * 2.4 + u.transmission * 1.1 + u.nitro * 0.8)),
    acceleration: Math.min(100, Math.round(spec.stats.acceleration + u.engine * 1.6 + u.acceleration * 2.5 + u.transmission * 1.4 + u.nitro * 1.0)),
    handling: Math.min(100, Math.round(spec.stats.handling + u.handling * 2.4 + u.suspension * 1.8 + u.tires * 2.2)),
    braking: Math.min(100, Math.round(spec.stats.braking + u.brakes * 3.4 + u.tires * 1.2)),
    offroad: Math.min(100, Math.round(spec.stats.offroad + u.suspension * 1.6 + u.tires * 1.8)),
  };
}
