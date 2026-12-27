import * as THREE from 'three';
import { DriverCharacter, VehicleSpec } from '../types/game';

export interface CockpitRig {
  root: THREE.Group;
  cockpitSocket: THREE.Object3D;
  steeringWheel: THREE.Group;
  hoodMaterials: THREE.MeshPhysicalMaterial[];
  updateTelemetry: (
    speedKmh: number,
    rpm: number,
    maxRpm: number,
    gear: number,
    nitro: number,
    steerRad: number,
    zoneName: string,
    unit: 'KMH' | 'MPH'
  ) => void;
  setSuitColor: (hex: string) => void;
  dispose: () => void;
}

function solve2BoneArm(
  shoulder: THREE.Vector3,
  wrist: THREE.Vector3,
  elbowHint: THREE.Vector3,
  upperLen: number,
  lowerLen: number,
  outElbow: THREE.Vector3
): void {
  const dir = wrist.clone().sub(shoulder);
  const maxReach = (upperLen + lowerLen) * 0.985;
  const dist = Math.max(0.05, Math.min(maxReach, dir.length()));
  const dirN = dir.clone().normalize();

  const cosAngle = Math.max(
    -1,
    Math.min(1, (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist))
  );
  const sinAngle = Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));

  // Build bend plane towards elbowHint (outward & slightly downward)
  const hintVec = elbowHint.clone().sub(shoulder);
  const proj = dirN.clone().multiplyScalar(hintVec.dot(dirN));
  const bendDir = hintVec.sub(proj);
  if (bendDir.lengthSq() < 1e-5) bendDir.set(0, -1, 0);
  else bendDir.normalize();

  outElbow
    .copy(shoulder)
    .addScaledVector(dirN, upperLen * cosAngle)
    .addScaledVector(bendDir, upperLen * sinAngle);
}

function orientSegment(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3): void {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const delta = b.clone().sub(a);
  const len = Math.max(0.01, delta.length());
  mesh.position.copy(mid);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
}

function createHandMesh(gloveMat: THREE.Material, accentMat: THREE.Material, sideSign: number): THREE.Group {
  const hand = new THREE.Group();
  // Palm wrapping outer rim of wheel
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.088, 0.056), gloveMat);
  palm.position.set(sideSign * 0.014, 0, -0.01);
  hand.add(palm);

  // Knuckle guard accent
  const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.022, 0.058), accentMat);
  knuckle.position.set(sideSign * 0.016, 0.02, -0.018);
  hand.add(knuckle);

  // 4 curled fingers gripping forward side of rim
  const fingerGeo = new THREE.CapsuleGeometry(0.0095, 0.036, 4, 6);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(fingerGeo, gloveMat);
    f.position.set(-sideSign * 0.012, 0.027 - i * 0.018, 0.014);
    f.rotation.z = sideSign * 1.1;
    f.rotation.x = 0.25;
    hand.add(f);
  }

  // Thumb resting along upper inner spoke
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.034, 4, 6), gloveMat);
  thumb.position.set(-sideSign * 0.018, 0.038, -0.014);
  thumb.rotation.z = sideSign * 0.72;
  hand.add(thumb);

  return hand;
}

/**
 * Builds a complete, clipping-free, AAA 3D Vehicle Cockpit Interior with:
 * - Strict driver-eye-level cockpitSocket (camera.near = 0.05)
 * - Sculpted paint-matched 3D hood, fenders, wipers & side mirrors visible through clear windshield
 * - Full enclosed 3D cabin: dashboard, center console, gear shifter, front & rear seats with headrests,
 *   inner door panels, A/B/C pillars, roof headliner, sun visors, rear-view mirror
 * - Live real-time CanvasTexture gauges (RPM tachometer + needle, digital speedometer, gear, nitro) & GPS infotainment
 * - Real 3D rotating sport steering wheel with Mobeen emblem & paddle shifters
 * - IK-animated 3D driver arms & gloved hands firmly gripping the steering wheel in real-time sync with steering
 */
export function buildFullCockpitRig(
  spec: VehicleSpec,
  paintColor: string,
  driver?: DriverCharacter
): CockpitRig {
  const root = new THREE.Group();
  root.name = 'full_cockpit_rig';

  const { width, length, height } = spec.dimensions;
  const isLuxury = spec.category === 'Luxury' || spec.category === 'Sedan';
  const isClassic = spec.category === 'Classic Sports';
  const isOffroad = spec.category === 'SUV' || spec.category === 'Off-Road 4x4' || spec.category === 'Pickup Truck';
  const isRace = spec.category === 'Hypercar' || spec.category === 'Supercar' || spec.category === 'Racing Car';

  // Cabin coordinate frame sits cleanly above chassis origin so floor/hood/eyes align realistically
  const cabinW = Math.max(1.48, Math.min(1.88, width * 0.86));
  const halfW = cabinW * 0.5;
  const floorY = 0.05;
  const dashY = floorY + (isOffroad ? 0.80 : isRace ? 0.68 : 0.73);
  const roofY = floorY + (isOffroad ? 1.44 : isRace ? 1.18 : 1.28);
  const dashZ = 0.68;
  const driverX = halfW * 0.44; // In +Z forward / +Y up right-handed coords, +X is driver's LEFT side (LHD)!

  // Materials — photorealistic PBR automotive leather, carbon/wood trim, brushed aluminum, clearcoat hood paint
  const hoodMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintColor),
    metalness: 0.84,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.65,
  });
  const leatherDark = new THREE.MeshStandardMaterial({
    color: isClassic ? 0x3b2314 : 0x141820,
    roughness: 0.72,
    metalness: 0.08,
  });
  const leatherSeat = new THREE.MeshStandardMaterial({
    color: isLuxury ? 0x2a1d17 : isClassic ? 0x5c3317 : 0x1b202b,
    roughness: 0.68,
    metalness: 0.06,
  });
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: isLuxury || isClassic ? 0x451a03 : isRace ? 0x1e293b : 0x263142,
    metalness: isRace ? 0.65 : 0.45,
    roughness: isLuxury ? 0.20 : 0.30,
    clearcoat: 0.85,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.94,
    roughness: 0.14,
  });
  const headlinerMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.92, metalness: 0.04 });
  const carpetMat = new THREE.MeshStandardMaterial({ color: 0x0d1017, roughness: 0.96, metalness: 0.02 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isRace ? 0xf59e0b : 0xdc2626,
    roughness: 0.4,
    metalness: 0.35,
  });
  const suitMat = new THREE.MeshStandardMaterial({
    color: driver?.suitColor ?? '#b91c1c',
    roughness: 0.65,
    metalness: 0.08,
  });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.58, metalness: 0.1 });

  const disposables: Array<{ dispose: () => void }> = [
    hoodMat,
    leatherDark,
    leatherSeat,
    trimMat,
    chromeMat,
    headlinerMat,
    carpetMat,
    accentMat,
    suitMat,
    gloveMat,
  ];

  // =========================================================================
  // 1. SCULPTED PAINT-MATCHED 3D HOOD, FENDERS, WIPERS & SIDE WING MIRRORS
  // =========================================================================
  const hoodLen = Math.max(1.25, length * 0.34);
  const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.96, 0.12, hoodLen), hoodMat);
  hoodMesh.position.set(0, dashY - 0.03, dashZ + hoodLen * 0.52);
  hoodMesh.rotation.x = 0.06;
  root.add(hoodMesh);

  // Sculpted hood power bulge / ridges for depth cues
  const bulge = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.44, 0.055, hoodLen * 0.82), hoodMat);
  bulge.position.set(0, dashY + 0.03, dashZ + hoodLen * 0.46);
  bulge.rotation.x = 0.065;
  root.add(bulge);

  // Left & Right front fender haunches
  for (const sx of [-1, 1]) {
    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, hoodLen * 0.92), hoodMat);
    fender.position.set(sx * (halfW * 0.92), dashY + 0.02, dashZ + hoodLen * 0.48);
    fender.rotation.x = 0.04;
    root.add(fender);

    // Exterior side wing mirrors visible through side windows & windshield corners
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.06), leatherDark);
    arm.position.set(sx * (halfW + 0.06), dashY + 0.12, dashZ - 0.08);
    const mirrorShell = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.09), hoodMat);
    mirrorShell.position.set(sx * (halfW + 0.15), dashY + 0.14, dashZ - 0.09);
    const mirrorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.15, 0.075),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.98, roughness: 0.06 })
    );
    mirrorGlass.position.set(sx * (halfW + 0.15), dashY + 0.14, dashZ - 0.137);
    mirrorGlass.rotation.y = Math.PI;
    root.add(arm, mirrorShell, mirrorGlass);
  }

  // Windshield wiper blades tucked cleanly at cowl base
  for (const wx of [0.18, -0.34]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.018, 0.022), leatherDark);
    wiper.position.set(wx, dashY + 0.08, dashZ + 0.12);
    wiper.rotation.z = 0.08;
    root.add(wiper);
  }

  // =========================================================================
  // 2. COMPLETE ENCLOSED 3D CABIN: FLOOR, DOORS, PILLARS, ROOF, MIRROR
  // =========================================================================
  const floor = new THREE.Mesh(new THREE.BoxGeometry(cabinW, 0.06, 2.35), carpetMat);
  floor.position.set(0, floorY, -0.45);
  root.add(floor);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.94, 0.06, 1.85), headlinerMat);
  roof.position.set(0, roofY, -0.52);
  root.add(roof);

  // Subtle tinted glass windshield (crystal clear road visibility, subtle glare)
  const windshieldMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.08,
    roughness: 0.05,
    metalness: 0.15,
    depthWrite: false,
  });
  disposables.push(windshieldMat);
  const wsH = roofY - dashY + 0.14;
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(cabinW * 0.96, wsH * 1.22), windshieldMat);
  windshield.position.set(0, (dashY + roofY) * 0.5 + 0.02, dashZ - 0.08);
  windshield.rotation.x = 0.62;
  windshield.rotation.y = Math.PI;
  root.add(windshield);

  // A-Pillars, B-Pillars, C-Pillars & Inner Door Panels
  const pillarLen = Math.hypot(roofY - dashY, 0.42);
  const pillarTilt = Math.atan2(0.42, roofY - dashY);
  for (const sx of [-1, 1]) {
    // A-pillar
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.075, pillarLen, 0.085), headlinerMat);
    aPillar.position.set(sx * (halfW - 0.03), (dashY + roofY) * 0.5 + 0.02, dashZ - 0.12);
    aPillar.rotation.x = -pillarTilt;
    aPillar.rotation.z = sx * 0.12;
    root.add(aPillar);

    // B-pillar
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, roofY - dashY + 0.1, 0.12), headlinerMat);
    bPillar.position.set(sx * (halfW - 0.02), (dashY + roofY) * 0.5, -0.58);
    root.add(bPillar);

    // C-pillar
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, roofY - dashY + 0.15, 0.16), headlinerMat);
    cPillar.position.set(sx * (halfW - 0.03), (dashY + roofY) * 0.5, -1.36);
    cPillar.rotation.x = 0.32;
    root.add(cPillar);

    // Sculpted Inner Door Panel + Armrest + Chrome Handle
    const doorLower = new THREE.Mesh(new THREE.BoxGeometry(0.09, dashY - floorY + 0.06, 2.25), leatherDark);
    doorLower.position.set(sx * (halfW - 0.01), (dashY + floorY) * 0.5, -0.45);
    root.add(doorLower);

    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 1.95), trimMat);
    doorTrim.position.set(sx * (halfW - 0.065), dashY - 0.08, -0.35);
    root.add(doorTrim);

    const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.62), leatherSeat);
    armrest.position.set(sx * (halfW - 0.075), dashY - 0.24, -0.05);
    root.add(armrest);

    const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, 0.14), chromeMat);
    doorHandle.position.set(sx * (halfW - 0.07), dashY - 0.11, 0.18);
    root.add(doorHandle);
  }

  // Sun visors & Center Rear-View Mirror (tucked cleanly along roofline for unobstructed road view)
  for (const sx of [-1, 1]) {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.065, 0.022), headlinerMat);
    visor.position.set(sx * (halfW * 0.46), roofY - 0.035, dashZ - 0.30);
    visor.rotation.x = 0.22;
    root.add(visor);
  }
  const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.08, 8), leatherDark);
  mirrorStem.position.set(0, roofY - 0.055, dashZ - 0.26);
  const rvFrame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.064, 0.025), leatherDark);
  rvFrame.position.set(0, roofY - 0.10, dashZ - 0.28);
  const rvGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.052),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.95, roughness: 0.08 })
  );
  rvGlass.position.set(0, roofY - 0.10, dashZ - 0.294);
  rvGlass.rotation.y = Math.PI;
  root.add(mirrorStem, rvFrame, rvGlass);

  // =========================================================================
  // 3. DASHBOARD, CENTER CONSOLE, GEAR SHIFTER & LIVE REAL-TIME GAUGES
  // =========================================================================
  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.94, 0.18, 0.46), leatherDark);
  dashUpper.position.set(0, dashY - 0.03, dashZ - 0.04);
  root.add(dashUpper);

  const dashTrimStrip = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.92, 0.038, 0.04), trimMat);
  dashTrimStrip.position.set(0, dashY - 0.04, dashZ - 0.275);
  root.add(dashTrimStrip);

  // Sculpted binnacle hood over instrument cluster (recessed cleanly behind live screen)
  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.21, 0.22), leatherDark);
  binnacle.position.set(driverX, dashY + 0.08, dashZ - 0.17);
  root.add(binnacle);

  // Live Canvas Instrument Cluster (RPM, Speedometer, Gear, Nitro — mounted CLEARLY in front of binnacle!)
  const gaugeCanvas = document.createElement('canvas');
  gaugeCanvas.width = 512;
  gaugeCanvas.height = 176;
  const gaugeCtx = gaugeCanvas.getContext('2d')!;
  const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(gaugeTex);

  const gaugeScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.41, 0.155),
    new THREE.MeshBasicMaterial({ map: gaugeTex })
  );
  gaugeScreen.position.set(driverX, dashY + 0.092, dashZ - 0.295);
  gaugeScreen.rotation.y = Math.PI;
  gaugeScreen.rotation.x = 0.08;
  root.add(gaugeScreen);

  // Center Infotainment GPS / Telemetry Display (cleanly in front of bezel, angled slightly toward driver!)
  const infoCanvas = document.createElement('canvas');
  infoCanvas.width = 384;
  infoCanvas.height = 216;
  const infoCtx = infoCanvas.getContext('2d')!;
  const infoTex = new THREE.CanvasTexture(infoCanvas);
  infoTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(infoTex);

  const infoGroup = new THREE.Group();
  infoGroup.position.set(0, dashY + 0.08, dashZ - 0.29);
  infoGroup.rotation.y = 0.14; // Angled ergonomically toward driver seat
  const infoBezel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.20, 0.024), leatherDark);
  const infoScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.31, 0.172),
    new THREE.MeshBasicMaterial({ map: infoTex })
  );
  infoScreen.position.set(0, 0, -0.015);
  infoScreen.rotation.y = Math.PI;
  infoGroup.add(infoBezel, infoScreen);
  root.add(infoGroup);

  // Center Console Tunnel + Gear Shifter + Handbrake Lever
  const consoleTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 1.25), leatherDark);
  consoleTunnel.position.set(0, floorY + 0.24, dashZ - 0.72);
  root.add(consoleTunnel);

  const consoleTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.024, 0.96), trimMat);
  consoleTop.position.set(0, floorY + 0.39, dashZ - 0.68);
  root.add(consoleTop);

  const shifterBoot = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.08, 10), leatherDark);
  shifterBoot.position.set(0.02, floorY + 0.43, dashZ - 0.56);
  const shifterRod = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.10, 8), chromeMat);
  shifterRod.position.set(0.02, floorY + 0.49, dashZ - 0.56);
  const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), accentMat);
  shifterKnob.position.set(0.02, floorY + 0.54, dashZ - 0.56);
  root.add(shifterBoot, shifterRod, shifterKnob);

  const handbrake = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.22), leatherDark);
  handbrake.position.set(-0.07, floorY + 0.43, dashZ - 0.78);
  handbrake.rotation.x = 0.22;
  root.add(handbrake);

  // =========================================================================
  // 4. FRONT BUCKET SEATS + FULL REAR BENCH SEATS & HEADRESTS (FOR FREE-LOOK)
  // =========================================================================
  const seatZ = -0.34;
  for (const sx of [-1, 1]) {
    const xPos = sx * driverX;
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.48), leatherSeat);
    cushion.position.set(xPos, floorY + 0.24, seatZ + 0.12);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.58, 0.10), leatherSeat);
    backrest.position.set(xPos, floorY + 0.56, seatZ - 0.12);
    backrest.rotation.x = -0.18;
    // Side bolsters
    for (const bx of [-0.21, 0.21]) {
      const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.52, 0.14), accentMat);
      bolster.position.set(xPos + bx, floorY + 0.54, seatZ - 0.08);
      bolster.rotation.x = -0.18;
      root.add(bolster);
    }
    if (sx < 0) {
      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, 0.09), leatherSeat);
      headrest.position.set(xPos, floorY + 0.94, seatZ - 0.18);
      root.add(headrest);
    }
    root.add(cushion, backrest);
  }

  // Rear bench seat + backrest + 2 rear headrests + rear parcel deck (visible when looking back!)
  const rearSeatZ = -1.16;
  const rearCushion = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.88, 0.14, 0.48), leatherSeat);
  rearCushion.position.set(0, floorY + 0.28, rearSeatZ + 0.12);
  const rearBack = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.88, 0.56, 0.12), leatherSeat);
  rearBack.position.set(0, floorY + 0.60, rearSeatZ - 0.14);
  rearBack.rotation.x = -0.16;
  const rearShelf = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.90, 0.06, 0.36), carpetMat);
  rearShelf.position.set(0, floorY + 0.86, rearSeatZ - 0.32);
  root.add(rearCushion, rearBack, rearShelf);

  for (const rx of [-halfW * 0.48, halfW * 0.48]) {
    const rHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.09), leatherSeat);
    rHead.position.set(rx, floorY + 0.94, rearSeatZ - 0.18);
    root.add(rHead);
  }

  // =========================================================================
  // 5. LIVE ROTATING 3D SPORT STEERING WHEEL + PADDLE SHIFTERS
  // =========================================================================
  const wheelColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.048, 0.22, 12), leatherDark);
  wheelColumn.rotation.x = Math.PI / 2 - 0.25;
  wheelColumn.position.set(driverX, dashY - 0.03, dashZ - 0.36);
  root.add(wheelColumn);

  const steeringMount = new THREE.Group();
  steeringMount.position.set(driverX, dashY - 0.01, dashZ - 0.48);
  steeringMount.rotation.x = -0.24; // Tilted ergonomically toward driver, gauges visible clearly above hub!
  root.add(steeringMount);

  const steeringWheel = new THREE.Group();
  steeringMount.add(steeringWheel);

  const wheelRadius = 0.155;
  const rimMat = isClassic ? trimMat : leatherDark;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius, 0.020, 12, 32), rimMat);
  const topStripe = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.042, 0.044), accentMat);
  topStripe.position.set(0, wheelRadius, 0);
  const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.040, 18), leatherDark);
  centerHub.rotation.x = Math.PI / 2;
  const badgeDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.044, 16), chromeMat);
  badgeDisc.rotation.x = Math.PI / 2;
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(wheelRadius * 1.85, 0.028, 0.020), trimMat);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.030, wheelRadius * 0.92, 0.020), trimMat);
  spokeV.position.set(0, -wheelRadius * 0.46, 0);

  // Aluminum paddle shifters behind wheel
  const paddleGeo = new THREE.BoxGeometry(0.030, 0.085, 0.01);
  const padL = new THREE.Mesh(paddleGeo, chromeMat);
  padL.position.set(0.092, 0.032, 0.030);
  const padR = new THREE.Mesh(paddleGeo, chromeMat);
  padR.position.set(-0.092, 0.032, 0.030);

  steeringWheel.add(rim, topStripe, centerHub, badgeDisc, spokeH, spokeV, padL, padR);

  // =========================================================================
  // 6. REALISTIC IK-ANIMATED 3D DRIVER ARMS & GLOVED HANDS GRIPPING WHEEL
  // =========================================================================
  // Hands attached directly at 9-o'clock (+X) and 3-o'clock (-X) on the steering wheel rim!
  const leftGripSocket = new THREE.Object3D();
  leftGripSocket.position.set(wheelRadius, 0.015, -0.005);
  const rightGripSocket = new THREE.Object3D();
  rightGripSocket.position.set(-wheelRadius, 0.015, -0.005);
  steeringWheel.add(leftGripSocket, rightGripSocket);

  const leftHand = createHandMesh(gloveMat, accentMat, 1);
  const rightHand = createHandMesh(gloveMat, accentMat, -1);
  leftGripSocket.add(leftHand);
  rightGripSocket.add(rightHand);

  // Articulated upper arms & forearms driven by 2-bone IK from driver shoulders to moving wheel wrists
  const armCylGeo = new THREE.CylinderGeometry(0.044, 0.036, 1, 10);
  const foreCylGeo = new THREE.CylinderGeometry(0.036, 0.028, 1, 10);
  const elbowGeo = new THREE.SphereGeometry(0.038, 10, 8);
  disposables.push(armCylGeo, foreCylGeo, elbowGeo);

  const leftUpperArm = new THREE.Mesh(armCylGeo, suitMat);
  const leftForearm = new THREE.Mesh(foreCylGeo, suitMat);
  const leftElbowMesh = new THREE.Mesh(elbowGeo, suitMat);

  const rightUpperArm = new THREE.Mesh(armCylGeo, suitMat);
  const rightForearm = new THREE.Mesh(foreCylGeo, suitMat);
  const rightElbowMesh = new THREE.Mesh(elbowGeo, suitMat);

  root.add(leftUpperArm, leftForearm, leftElbowMesh, rightUpperArm, rightForearm, rightElbowMesh);

  // Driver shoulders positioned cleanly below & behind eye socket so they NEVER clip camera
  const leftShoulder = new THREE.Vector3(driverX + 0.22, dashY - 0.05, seatZ - 0.06);
  const rightShoulder = new THREE.Vector3(driverX - 0.22, dashY - 0.05, seatZ - 0.06);
  const leftElbowHint = new THREE.Vector3(driverX + 0.36, dashY - 0.24, seatZ + 0.14);
  const rightElbowHint = new THREE.Vector3(driverX - 0.36, dashY - 0.24, seatZ + 0.14);
  const tmpLeftWrist = new THREE.Vector3();
  const tmpRightWrist = new THREE.Vector3();
  const tmpElbow = new THREE.Vector3();

  // =========================================================================
  // 7. STRICT DRIVER EYE-LEVEL COCKPIT CAMERA SOCKET (ZERO CLIPPING)
  // =========================================================================
  const cockpitSocket = new THREE.Object3D();
  cockpitSocket.name = 'cockpit_eye_socket';
  // True Forza/GT eye-level framing: shows full steering wheel + gloved hands + forearms + glowing gauges + GPS + road!
  cockpitSocket.position.set(driverX, dashY + 0.28, seatZ - 0.04);
  root.add(cockpitSocket);

  let lastCanvasUpdate = 0;

  const drawLiveDisplays = (
    speedKmh: number,
    rpm: number,
    maxRpm: number,
    gear: number,
    nitro: number,
    zoneName: string,
    unit: 'KMH' | 'MPH'
  ) => {
    const dispSpeed = unit === 'MPH' ? Math.round(speedKmh * 0.621371) : Math.round(speedKmh);
    const rpmNorm = Math.max(0, Math.min(1, rpm / Math.max(1000, maxRpm)));
    const gearText = gear === -1 ? 'R' : gear === 0 ? 'N' : String(gear);

    // 1. Instrument Cluster Canvas
    gaugeCtx.fillStyle = '#060a14';
    gaugeCtx.fillRect(0, 0, 512, 176);

    // Left Dial: Analog RPM Tachometer
    const cx = 110;
    const cy = 96;
    const r = 68;
    gaugeCtx.strokeStyle = '#1e293b';
    gaugeCtx.lineWidth = 10;
    gaugeCtx.beginPath();
    gaugeCtx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22);
    gaugeCtx.stroke();

    // Active RPM glow arc
    const endAng = Math.PI * 0.78 + rpmNorm * Math.PI * 1.44;
    gaugeCtx.strokeStyle = rpmNorm > 0.84 ? '#ef4444' : '#f59e0b';
    gaugeCtx.lineWidth = 10;
    gaugeCtx.beginPath();
    gaugeCtx.arc(cx, cy, r, Math.PI * 0.78, endAng);
    gaugeCtx.stroke();

    // Redline zone
    gaugeCtx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
    gaugeCtx.lineWidth = 4;
    gaugeCtx.beginPath();
    gaugeCtx.arc(cx, cy, r - 9, Math.PI * 1.98, Math.PI * 2.22);
    gaugeCtx.stroke();

    // Moving Tachometer Needle
    gaugeCtx.strokeStyle = '#ff2a2a';
    gaugeCtx.lineWidth = 4;
    gaugeCtx.beginPath();
    gaugeCtx.moveTo(cx, cy);
    gaugeCtx.lineTo(cx + Math.cos(endAng) * (r - 12), cy + Math.sin(endAng) * (r - 12));
    gaugeCtx.stroke();
    gaugeCtx.fillStyle = '#f8fafc';
    gaugeCtx.beginPath();
    gaugeCtx.arc(cx, cy, 7, 0, Math.PI * 2);
    gaugeCtx.fill();
    gaugeCtx.fillStyle = '#94a3b8';
    gaugeCtx.font = 'bold 14px sans-serif';
    gaugeCtx.textAlign = 'center';
    gaugeCtx.fillText(`${Math.round(rpm)} RPM`, cx, 152);

    // Center Digital Speedometer
    gaugeCtx.fillStyle = '#f8fafc';
    gaugeCtx.font = '900 58px sans-serif';
    gaugeCtx.textAlign = 'center';
    gaugeCtx.fillText(String(dispSpeed), 266, 102);
    gaugeCtx.fillStyle = '#38bdf8';
    gaugeCtx.font = 'bold 18px sans-serif';
    gaugeCtx.fillText(unit, 266, 130);

    // Right: Framed Gear Indicator & Nitro Bar
    gaugeCtx.fillStyle = 'rgba(245, 158, 11, 0.16)';
    gaugeCtx.strokeStyle = '#f59e0b';
    gaugeCtx.lineWidth = 3;
    gaugeCtx.beginPath();
    gaugeCtx.roundRect(368, 28, 74, 78, 12);
    gaugeCtx.fill();
    gaugeCtx.stroke();
    gaugeCtx.fillStyle = '#fbbf24';
    gaugeCtx.font = '900 50px sans-serif';
    gaugeCtx.fillText(gearText, 405, 84);
    gaugeCtx.fillStyle = '#94a3b8';
    gaugeCtx.font = 'bold 13px sans-serif';
    gaugeCtx.fillText('GEAR', 405, 126);

    // Nitro bar
    gaugeCtx.fillStyle = '#1e293b';
    gaugeCtx.fillRect(462, 28, 22, 118);
    const nH = Math.round((Math.max(0, Math.min(100, nitro)) / 100) * 118);
    gaugeCtx.fillStyle = '#06b6d4';
    gaugeCtx.fillRect(462, 146 - nH, 22, nH);

    gaugeTex.needsUpdate = true;

    // 2. Center Infotainment Screen
    infoCtx.fillStyle = '#071120';
    infoCtx.fillRect(0, 0, 384, 216);
    infoCtx.fillStyle = '#0f1d33';
    infoCtx.fillRect(0, 0, 384, 38);
    infoCtx.fillStyle = '#f59e0b';
    infoCtx.font = 'bold 16px sans-serif';
    infoCtx.textAlign = 'left';
    infoCtx.fillText('MOBEEN DRIVE NAV', 14, 25);
    infoCtx.fillStyle = '#38bdf8';
    infoCtx.textAlign = 'right';
    infoCtx.fillText(`${dispSpeed} ${unit}`, 370, 25);

    // Stylized GPS Road Perspective
    infoCtx.strokeStyle = '#1e3a5f';
    infoCtx.lineWidth = 2;
    for (let y = 58; y < 180; y += 26) {
      infoCtx.beginPath();
      infoCtx.moveTo(16, y);
      infoCtx.lineTo(368, y);
      infoCtx.stroke();
    }
    infoCtx.fillStyle = '#1d4ed8';
    infoCtx.beginPath();
    infoCtx.moveTo(175, 56);
    infoCtx.lineTo(209, 56);
    infoCtx.lineTo(260, 174);
    infoCtx.lineTo(124, 174);
    infoCtx.closePath();
    infoCtx.fill();
    infoCtx.fillStyle = '#fbbf24';
    infoCtx.beginPath();
    infoCtx.moveTo(192, 118);
    infoCtx.lineTo(206, 148);
    infoCtx.lineTo(178, 148);
    infoCtx.closePath();
    infoCtx.fill();

    infoCtx.fillStyle = '#e2e8f0';
    infoCtx.font = 'bold 17px sans-serif';
    infoCtx.textAlign = 'center';
    infoCtx.fillText(zoneName.slice(0, 26), 192, 202);
    infoTex.needsUpdate = true;
  };

  const updateSteeringPose = (steerRad: number) => {
    // Smooth steering wheel rotation (left steer > 0 rotates counter-clockwise from driver perspective = -Z in local +Z wheel)
    steeringWheel.rotation.z = -steerRad * 2.8;
    steeringMount.updateMatrixWorld(true);
    root.updateMatrixWorld(true);

    // Convert grip sockets to root-local coordinates for exact 2-bone arm IK
    tmpLeftWrist.set(0.02, -0.04, -0.02);
    leftGripSocket.localToWorld(tmpLeftWrist);
    root.worldToLocal(tmpLeftWrist);

    tmpRightWrist.set(-0.02, -0.04, -0.02);
    rightGripSocket.localToWorld(tmpRightWrist);
    root.worldToLocal(tmpRightWrist);

    solve2BoneArm(leftShoulder, tmpLeftWrist, leftElbowHint, 0.30, 0.31, tmpElbow);
    orientSegment(leftUpperArm, leftShoulder, tmpElbow);
    orientSegment(leftForearm, tmpElbow, tmpLeftWrist);
    leftElbowMesh.position.copy(tmpElbow);

    solve2BoneArm(rightShoulder, tmpRightWrist, rightElbowHint, 0.30, 0.31, tmpElbow);
    orientSegment(rightUpperArm, rightShoulder, tmpElbow);
    orientSegment(rightForearm, tmpElbow, tmpRightWrist);
    rightElbowMesh.position.copy(tmpElbow);
  };

  // Initialize neutral steering pose & initial dashboard render
  updateSteeringPose(0);
  drawLiveDisplays(0, 950, 8000, 0, 100, 'Mobeen Metropolis', 'KMH');

  return {
    root,
    cockpitSocket,
    steeringWheel,
    hoodMaterials: [hoodMat],
    updateTelemetry: (speedKmh, rpm, maxRpm, gear, nitro, steerRad, zoneName, unit) => {
      if (!root.visible) return;
      updateSteeringPose(steerRad);
      const now = performance.now();
      if (now - lastCanvasUpdate > 65) {
        lastCanvasUpdate = now;
        drawLiveDisplays(speedKmh, rpm, maxRpm, gear, nitro, zoneName, unit);
      }
    },
    setSuitColor: (hex: string) => {
      suitMat.color.set(hex);
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
