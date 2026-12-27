import * as THREE from 'three';
import {
  DriverCharacter,
  HeadlightTint,
  RimStyle,
  SpoilerStyle,
  VehicleCustomization,
  VehicleSpec,
} from '../types/game';
import { AssetManager } from './AssetManager';
import { createLiveryTexture } from './ProceduralTextures';

export interface BuiltVehicleRig {
  root: THREE.Group;
  chassisVisual: THREE.Group;
  wheels: THREE.Object3D[]; // [FL, FR, RL, RR]
  steeringWheel: THREE.Object3D | null;
  headlightMats: THREE.MeshStandardMaterial[];
  taillightMats: THREE.MeshStandardMaterial[];
  headlightSpotLeft: THREE.SpotLight | null;
  headlightSpotRight: THREE.SpotLight | null;
  neonLight: THREE.PointLight | null;
  neonPlane: THREE.Mesh | null;
  nitroFlames: THREE.Mesh[];
  bodyMaterials: THREE.MeshPhysicalMaterial[];
  glassMaterials: THREE.MeshPhysicalMaterial[];
  cockpitAnchor: THREE.Vector3;
  hoodAnchor: THREE.Vector3;
  usesExternalWheelTransform: boolean;
  applyCustomization: (cust: VehicleCustomization, assets: AssetManager) => void;
  setLightsState: (headlightsOn: boolean, braking: boolean, reversing: boolean, nitroActive: boolean) => void;
  dispose: () => void;
}

const HEADLIGHT_COLORS: Record<HeadlightTint, number> = {
  halogen: 0xffe4b5,
  xenon: 0xf8fafc,
  ice_blue: 0x7dd3fc,
  rally_yellow: 0xfacc15,
};

function createCarBodyProfile(spec: VehicleSpec): THREE.Shape {
  const L = spec.dimensions.length;
  const H = spec.dimensions.height;
  const halfL = L * 0.5;
  const base = 0.08;
  const shape = new THREE.Shape();

  switch (spec.bodyArchetype) {
    case 'hatchback':
    case 'rally': {
      shape.moveTo(-halfL, base);
      shape.lineTo(halfL, base);
      shape.lineTo(halfL, H * 0.42);
      shape.lineTo(halfL * 0.88, H * 0.52);
      shape.lineTo(halfL * 0.42, H * 0.58);
      shape.lineTo(halfL * 0.14, H * 0.96);
      shape.lineTo(-halfL * 0.68, H * 0.96);
      shape.lineTo(-halfL * 0.94, H * 0.56);
      shape.lineTo(-halfL, H * 0.44);
      shape.closePath();
      break;
    }
    case 'suv':
    case 'offroad_4x4': {
      shape.moveTo(-halfL, base);
      shape.lineTo(halfL, base);
      shape.lineTo(halfL, H * 0.48);
      shape.lineTo(halfL * 0.92, H * 0.56);
      shape.lineTo(halfL * 0.44, H * 0.59);
      shape.lineTo(halfL * 0.22, H * 0.98);
      shape.lineTo(-halfL * 0.86, H * 0.98);
      shape.lineTo(-halfL * 0.98, H * 0.58);
      shape.lineTo(-halfL, H * 0.42);
      shape.closePath();
      break;
    }
    case 'pickup': {
      shape.moveTo(-halfL, base);
      shape.lineTo(halfL, base);
      shape.lineTo(halfL, H * 0.48);
      shape.lineTo(halfL * 0.92, H * 0.58);
      shape.lineTo(halfL * 0.44, H * 0.60);
      shape.lineTo(halfL * 0.24, H * 0.98);
      shape.lineTo(-halfL * 0.16, H * 0.98);
      shape.lineTo(-halfL * 0.22, H * 0.58);
      shape.lineTo(-halfL * 0.98, H * 0.58);
      shape.lineTo(-halfL, H * 0.44);
      shape.closePath();
      break;
    }
    case 'supercar':
    case 'hypercar':
    case 'ev_hyper': {
      shape.moveTo(-halfL, base);
      shape.lineTo(halfL, base);
      shape.lineTo(halfL, H * 0.30);
      shape.lineTo(halfL * 0.85, H * 0.46);
      shape.lineTo(halfL * 0.36, H * 0.56);
      shape.lineTo(halfL * 0.04, H * 0.96);
      shape.lineTo(-halfL * 0.44, H * 0.94);
      shape.lineTo(-halfL * 0.88, H * 0.62);
      shape.lineTo(-halfL, H * 0.52);
      shape.closePath();
      break;
    }
    case 'muscle':
    case 'classic_sports': {
      shape.moveTo(-halfL, base);
      shape.lineTo(halfL, base);
      shape.lineTo(halfL, H * 0.42);
      shape.lineTo(halfL * 0.92, H * 0.54);
      shape.lineTo(halfL * 0.26, H * 0.58);
      shape.lineTo(halfL * 0.02, H * 0.96);
      shape.lineTo(-halfL * 0.46, H * 0.95);
      shape.lineTo(-halfL * 0.88, H * 0.60);
      shape.lineTo(-halfL, H * 0.54);
      shape.closePath();
      break;
    }
    default: {
      // Sedan, modern sports coupe, luxury GT
      shape.moveTo(-halfL, base);
      shape.lineTo(halfL, base);
      shape.lineTo(halfL, H * 0.38);
      shape.lineTo(halfL * 0.90, H * 0.52);
      shape.lineTo(halfL * 0.38, H * 0.57);
      shape.lineTo(halfL * 0.10, H * 0.96);
      shape.lineTo(-halfL * 0.48, H * 0.96);
      shape.lineTo(-halfL * 0.78, H * 0.62);
      shape.lineTo(-halfL * 0.98, H * 0.56);
      shape.lineTo(-halfL, H * 0.44);
      shape.closePath();
      break;
    }
  }
  return shape;
}

function buildWheelMesh(
  radius: number,
  width: number,
  rimStyle: RimStyle,
  rimColor: string
): THREE.Group {
  const group = new THREE.Group();

  // Tire rubber with sidewall bevel
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x17191d,
    roughness: 0.86,
    metalness: 0.08,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  group.add(tire);

  // Outer rim barrel
  const rimRadius = radius * 0.67;
  const barrelGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, width * 1.02, 20);
  barrelGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimStyle === 'carbon_aero' ? 0x1f242c : rimColor,
    metalness: rimStyle === 'carbon_aero' ? 0.45 : 0.88,
    roughness: rimStyle === 'carbon_aero' ? 0.32 : 0.18,
  });
  const barrel = new THREE.Mesh(barrelGeo, rimMat);
  group.add(barrel);

  // Brake disc rotor inside rim
  const rotorGeo = new THREE.CylinderGeometry(rimRadius * 0.78, rimRadius * 0.78, width * 0.25, 16);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.9, roughness: 0.35 });
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  group.add(rotor);

  // Caliper accent
  const caliperGeo = new THREE.BoxGeometry(width * 0.32, rimRadius * 0.45, rimRadius * 0.26);
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.6, roughness: 0.3 });
  const caliper = new THREE.Mesh(caliperGeo, caliperMat);
  caliper.position.set(0, rimRadius * 0.42, rimRadius * 0.28);
  group.add(caliper);

  // Spokes by rimStyle
  const spokeCount =
    rimStyle === 'mesh_gt'
      ? 10
      : rimStyle === 'beadlock_offroad'
        ? 6
        : rimStyle === 'deep_dish'
          ? 5
          : rimStyle === 'carbon_aero'
            ? 8
            : 5;

  const spokeThickness = rimStyle === 'beadlock_offroad' ? 0.065 : rimStyle === 'mesh_gt' ? 0.025 : 0.04;
  const spokeGeo = new THREE.BoxGeometry(width * 1.04, rimRadius * 1.82, spokeThickness);
  for (let i = 0; i < spokeCount; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = (i / spokeCount) * Math.PI;
    group.add(spoke);
  }

  // Center hubcap
  const hubGeo = new THREE.CylinderGeometry(rimRadius * 0.22, rimRadius * 0.22, width * 1.06, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(
    hubGeo,
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.9, roughness: 0.2 })
  );
  group.add(hub);

  return group;
}

function buildSpoilerMesh(style: SpoilerStyle, width: number, color: string, carbonMap: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  if (style === 'none') return g;

  const isCarbon = style === 'carbon_aero';
  const mat = new THREE.MeshPhysicalMaterial({
    color: isCarbon ? 0xffffff : color,
    map: isCarbon ? carbonMap : null,
    metalness: isCarbon ? 0.35 : 0.75,
    roughness: isCarbon ? 0.28 : 0.22,
    clearcoat: 0.9,
  });

  if (style === 'lip') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.07, 0.16), mat);
    lip.position.set(0, 0.04, 0);
    g.add(lip);
  } else {
    const wingH = style === 'carbon_aero' ? 0.30 : 0.24;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, 0.045, 0.28), mat);
    blade.position.set(0, wingH, 0);
    blade.rotation.x = 0.14;
    blade.castShadow = true;
    g.add(blade);

    const strutGeo = new THREE.BoxGeometry(0.05, wingH, 0.18);
    const strutMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.7, roughness: 0.35 });
    for (const sx of [-width * 0.28, width * 0.28]) {
      const strut = new THREE.Mesh(strutGeo, strutMat);
      strut.position.set(sx, wingH * 0.5, 0.02);
      g.add(strut);
    }
    const endplateGeo = new THREE.BoxGeometry(0.03, 0.18, 0.34);
    for (const ex of [-width * 0.48, width * 0.48]) {
      const plate = new THREE.Mesh(endplateGeo, mat);
      plate.position.set(ex, wingH, 0);
      g.add(plate);
    }
  }
  return g;
}

function buildSeatedDriver(driver?: DriverCharacter): THREE.Group {
  const g = new THREE.Group();
  const suitColor = driver?.suitColor ?? '#dc2626';
  const accentColor = driver?.accentColor ?? '#f59e0b';
  const helmetStyle = driver?.helmetStyle ?? 'full_carbon';

  const suitMat = new THREE.MeshStandardMaterial({ color: suitColor, roughness: 0.65, metalness: 0.1 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.5, metalness: 0.25 });

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.28, 6, 10), suitMat);
  torso.position.set(0, 0.26, 0);
  torso.rotation.x = -0.18;
  g.add(torso);

  // Shoulders stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.22), accentMat);
  stripe.position.set(0, 0.35, -0.02);
  g.add(stripe);

  // Arms reaching forward to steering wheel
  const armGeo = new THREE.CapsuleGeometry(0.045, 0.32, 4, 8);
  for (const sx of [-0.17, 0.17]) {
    const arm = new THREE.Mesh(armGeo, suitMat);
    arm.position.set(sx, 0.30, 0.18);
    arm.rotation.x = Math.PI * 0.42;
    g.add(arm);
  }

  // Head / Helmet
  if (helmetStyle === 'none') {
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xd9a882, roughness: 0.7 })
    );
    head.position.set(0, 0.56, -0.03);
    g.add(head);
  } else {
    const helmetColor =
      helmetStyle === 'full_carbon' ? 0x181c22 : helmetStyle === 'neon_visor' ? 0x0f172a : 0xf1f5f9;
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 14, 12),
      new THREE.MeshPhysicalMaterial({ color: helmetColor, metalness: 0.4, roughness: 0.2, clearcoat: 1.0 })
    );
    helmet.position.set(0, 0.56, -0.03);
    g.add(helmet);

    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.138, 0.138, 0.08, 12, 1, true, -Math.PI * 0.35, Math.PI * 0.7),
      new THREE.MeshPhysicalMaterial({
        color: helmetStyle === 'neon_visor' ? 0x00e5ff : 0x090d16,
        emissive: helmetStyle === 'neon_visor' ? 0x00a8cc : 0x000000,
        emissiveIntensity: 0.7,
        metalness: 0.9,
        roughness: 0.08,
      })
    );
    visor.position.set(0, 0.56, -0.02);
    g.add(visor);
  }

  return g;
}

export function buildVehicleRig(
  spec: VehicleSpec,
  customization: VehicleCustomization,
  assets: AssetManager,
  driver?: DriverCharacter,
  enableSpotlights = true
): BuiltVehicleRig {
  const root = new THREE.Group();
  const chassisVisual = new THREE.Group();
  root.add(chassisVisual);

  const wheels: THREE.Object3D[] = [];
  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const taillightMats: THREE.MeshStandardMaterial[] = [];
  const bodyMaterials: THREE.MeshPhysicalMaterial[] = [];
  const glassMaterials: THREE.MeshPhysicalMaterial[] = [];
  const nitroFlames: THREE.Mesh[] = [];
  let steeringWheel: THREE.Object3D | null = null;
  let spoilerGroup: THREE.Group | null = null;
  let bodyKitGroup: THREE.Group | null = null;
  let neonLight: THREE.PointLight | null = null;
  let neonPlane: THREE.Mesh | null = null;
  let headlightSpotLeft: THREE.SpotLight | null = null;
  let headlightSpotRight: THREE.SpotLight | null = null;
  let currentLiveryTex: THREE.CanvasTexture | null = null;

  const { length, width, height, wheelbase, trackWidth, wheelRadius, wheelWidth } = spec.dimensions;

  const glbFerrari = spec.modelType === 'glb_ferrari' ? assets.getCachedGLB('./assets/models/ferrari.glb') : null;
  const glbTruck = spec.modelType === 'glb_truck' ? assets.getCachedGLB('./assets/models/delivery_truck.glb') : null;

  let usesExternalWheelTransform = true;

  // === PATH A: REAL DRACO GLB FERRARI 458 ITALIA ===
  if (glbFerrari) {
    const model = glbFerrari.scene.clone(true);
    // Ferrari GLB faces -Z in Three.js example -> rotate PI so front faces +Z to match our vehicle forward axis
    model.rotation.y = Math.PI;
    model.position.y = -spec.dimensions.groundClearance - 0.16;

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: customization.color,
      metalness: 0.85,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      metalness: 0.2,
      roughness: 0.08,
      transmission: 0.35,
      transparent: true,
      opacity: 0.85,
    });
    bodyMaterials.push(bodyMat);
    glassMaterials.push(glassMat);

    model.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mName = ((mesh.material as THREE.Material)?.name || '').toLowerCase();
        const oName = obj.name.toLowerCase();
        if (mName.includes('body_color') || oName === 'body') {
          mesh.material = bodyMat;
        } else if (mName.includes('glass') || oName === 'glass') {
          mesh.material = glassMat;
        } else if (mName.includes('taillight') || oName === 'lights_red') {
          const tl = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xef4444, emissiveIntensity: 0.8, roughness: 0.2 });
          mesh.material = tl;
          taillightMats.push(tl);
        } else if (mName.includes('projector') || oName === 'lights') {
          const hl = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.1 });
          mesh.material = hl;
          headlightMats.push(hl);
        }
      }
    });

    const wFL = model.getObjectByName('wheel_fl');
    const wFR = model.getObjectByName('wheel_fr');
    const wRL = model.getObjectByName('wheel_rl');
    const wRR = model.getObjectByName('wheel_rr');
    steeringWheel = model.getObjectByName('steering_wheel') ?? null;

    if (wFL && wFR && wRL && wRR) {
      wheels.push(wFL, wFR, wRL, wRR);
      usesExternalWheelTransform = false; // Animate wheels cleanly in local GLB space
    }

    // Ground AO shadow under Ferrari
    const aoTex = assets.getTexture('./assets/textures/ferrari_ao.png');
    if (aoTex) {
      const aoMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 5.2),
        new THREE.MeshBasicMaterial({ map: aoTex, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, opacity: 0.65, depthWrite: false })
      );
      aoMesh.rotation.x = -Math.PI / 2;
      aoMesh.position.y = 0.02;
      model.add(aoMesh);
    }

    // Add optional rear spoiler mount on Ferrari
    spoilerGroup = new THREE.Group();
    spoilerGroup.position.set(0, 0.84, -length * 0.44);
    chassisVisual.add(spoilerGroup);

    chassisVisual.add(model);
  }
  // === PATH B: REAL GLB DELIVERY TRUCK ===
  else if (glbTruck) {
    const model = glbTruck.scene.clone(true);
    model.rotation.y = Math.PI / 2;
    model.scale.setScalar(0.84);
    model.position.y = -spec.dimensions.groundClearance - 0.14;
    model.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    chassisVisual.add(model);
    usesExternalWheelTransform = false;
  }
  // === PATH C: SCULPTED MULTI-PART PBR AUTOMOTIVE CHASSIS ===
  else {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: customization.color,
      metalness: 0.78,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x11141a,
      metalness: 0.4,
      roughness: 0.55,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.95,
      roughness: 0.1,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x09111f,
      metalness: 0.18,
      roughness: 0.06,
      transparent: true,
      opacity: Math.max(0.35, customization.windowTint),
      clearcoat: 1.0,
    });
    const interiorMat = new THREE.MeshStandardMaterial({ color: 0x17191f, roughness: 0.82, metalness: 0.08 });

    bodyMaterials.push(bodyMat);
    glassMaterials.push(glassMat);

    // 1. Sculpted Lower Body Shell (Full Width up to Beltline — leaves upper greenhouse distinct)
    const lowerShape = new THREE.Shape();
    const halfL = length * 0.5;
    const beltY = height * 0.50;
    const baseY = 0.08;
    lowerShape.moveTo(-halfL, baseY);
    lowerShape.lineTo(halfL, baseY);
    lowerShape.lineTo(halfL, beltY * 0.72);
    lowerShape.lineTo(halfL * 0.88, beltY * 0.95);
    lowerShape.lineTo(halfL * 0.40, beltY);
    lowerShape.lineTo(-halfL * 0.86, beltY * 1.04);
    lowerShape.lineTo(-halfL, beltY * 0.86);
    lowerShape.closePath();

    const lowerDepth = width * 0.88;
    const lowerGeo = new THREE.ExtrudeGeometry(lowerShape, {
      depth: lowerDepth,
      bevelEnabled: true,
      bevelThickness: width * 0.055,
      bevelSize: 0.05,
      bevelSegments: 3,
    });
    lowerGeo.translate(0, 0, -lowerDepth * 0.5);
    lowerGeo.rotateY(-Math.PI / 2);

    const lowerMesh = new THREE.Mesh(lowerGeo, bodyMat);
    lowerMesh.position.y = -height * 0.28;
    lowerMesh.castShadow = true;
    lowerMesh.receiveShadow = true;
    chassisVisual.add(lowerMesh);

    // 1b. Tapered Upper Roofline / Greenhouse Pillars (narrower than beltline so glass sits visibly recessed)
    const upperProfile = createCarBodyProfile(spec);
    const cabinW = width * 0.76;
    const cabinL = spec.bodyArchetype === 'pickup' ? length * 0.34 : length * 0.46;
    const cabinH = height * 0.38;
    const cabinZ = spec.bodyArchetype === 'pickup' ? length * 0.08 : -length * 0.04;
    const cabinY = height * 0.38;

    // Glossy Smoked Glass Greenhouse Core
    const greenhouseGeo = new THREE.ExtrudeGeometry(upperProfile, {
      depth: cabinW * 0.94,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    greenhouseGeo.translate(0, 0, -cabinW * 0.47);
    greenhouseGeo.rotateY(-Math.PI / 2);
    const greenhouseMesh = new THREE.Mesh(greenhouseGeo, glassMat);
    greenhouseMesh.position.y = -height * 0.27;
    chassisVisual.add(greenhouseMesh);

    // Painted Roof Panel Cap + A/B/C Pillars framing the glass
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(cabinW * 0.92, 0.07, cabinL * 0.86),
      bodyMat
    );
    roofCap.position.set(0, height * 0.67, cabinZ - length * 0.03);
    roofCap.castShadow = true;
    chassisVisual.add(roofCap);

    // Sculpted Wheel Arch Cutouts / Dark Trim Fenders around all 4 wheels
    const archGeo = new THREE.TorusGeometry(wheelRadius * 1.14, 0.055, 8, 16, Math.PI);
    archGeo.rotateY(Math.PI / 2);
    for (const [ax, az] of [
      [-width * 0.485, wheelbase * 0.5],
      [width * 0.485, wheelbase * 0.5],
      [-width * 0.485, -wheelbase * 0.5],
      [width * 0.485, -wheelbase * 0.5],
    ]) {
      const arch = new THREE.Mesh(archGeo, trimMat);
      arch.position.set(ax, -height * 0.16, az);
      chassisVisual.add(arch);
    }

    // Side body crease trim & chrome door handles
    for (const sx of [-width * 0.505, width * 0.505]) {
      const skirtLine = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, wheelbase * 0.76), trimMat);
      skirtLine.position.set(sx, -height * 0.20, 0);
      chassisVisual.add(skirtLine);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.18), chromeMat);
      handle.position.set(sx, height * 0.12, -length * 0.02);
      chassisVisual.add(handle);
    }

    // 3. Detailed Interior (Dashboard, Seats, Rotating Steering Wheel, Gauge Cluster)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.84, 0.22, 0.36), interiorMat);
    dash.position.set(0, cabinY - 0.14, cabinZ + cabinL * 0.32);
    chassisVisual.add(dash);

    const gaugeGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.11),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    gaugeGlow.position.set(-cabinW * 0.24, cabinY - 0.05, cabinZ + cabinL * 0.14);
    gaugeGlow.rotation.y = Math.PI;
    chassisVisual.add(gaugeGlow);

    // Working 3D Steering Wheel
    const steerGroup = new THREE.Group();
    steerGroup.position.set(-cabinW * 0.24, cabinY - 0.06, cabinZ + cabinL * 0.16);
    steerGroup.rotation.x = -0.35;
    const steerRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 18), interiorMat);
    const steerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10), chromeMat);
    steerHub.rotation.x = Math.PI / 2;
    const steerSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.025), chromeMat);
    steerGroup.add(steerRing, steerHub, steerSpoke);
    chassisVisual.add(steerGroup);
    steeringWheel = steerGroup;

    // Bucket seats + Seated 3D Driver
    for (const sx of [-cabinW * 0.24, cabinW * 0.24]) {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.09), interiorMat);
      seatBack.position.set(sx, cabinY - 0.08, cabinZ - cabinL * 0.18);
      seatBack.rotation.x = -0.18;
      chassisVisual.add(seatBack);
    }
    const seatedDriver = buildSeatedDriver(driver);
    seatedDriver.position.set(-cabinW * 0.24, cabinY - 0.34, cabinZ - cabinL * 0.06);
    chassisVisual.add(seatedDriver);

    // 4. Front Grille, Lower Splitter, Rear Diffuser & Quad Exhausts
    const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.62, height * 0.20, 0.08), trimMat);
    grille.position.set(0, -height * 0.02, length * 0.50);
    chassisVisual.add(grille);

    const splitter = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 0.06, 0.22), trimMat);
    splitter.position.set(0, -height * 0.20, length * 0.46);
    chassisVisual.add(splitter);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 0.14, 0.18), trimMat);
    diffuser.position.set(0, -height * 0.17, -length * 0.49);
    chassisVisual.add(diffuser);

    const exhaustGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.18, 12);
    exhaustGeo.rotateX(Math.PI / 2);
    for (const ex of [-width * 0.28, -width * 0.20, width * 0.20, width * 0.28]) {
      const tip = new THREE.Mesh(exhaustGeo, chromeMat);
      tip.position.set(ex, -height * 0.17, -length * 0.51);
      chassisVisual.add(tip);
    }

    // 5. Side Mirrors
    for (const sx of [-width * 0.54, width * 0.54]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.14), bodyMat);
      mirror.position.set(sx, cabinY - 0.12, cabinZ + cabinL * 0.36);
      chassisVisual.add(mirror);
    }

    // 6. Working Headlights & Taillights
    const hlColor = HEADLIGHT_COLORS[customization.headlightTint];
    const hlMat = new THREE.MeshStandardMaterial({
      color: hlColor,
      emissive: hlColor,
      emissiveIntensity: 0.9,
      roughness: 0.1,
    });
    headlightMats.push(hlMat);
    const tlMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 0.8,
      roughness: 0.15,
    });
    taillightMats.push(tlMat);

    for (const sx of [-width * 0.34, width * 0.34]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(width * 0.22, height * 0.10, 0.08), hlMat);
      hl.position.set(sx, height * 0.07, length * 0.49);
      chassisVisual.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(width * 0.26, height * 0.09, 0.07), tlMat);
      tl.position.set(sx, height * 0.12, -length * 0.495);
      chassisVisual.add(tl);
    }

    // 7. Spoiler & Body Kit containers
    spoilerGroup = new THREE.Group();
    spoilerGroup.position.set(0, height * 0.28, -length * 0.45);
    chassisVisual.add(spoilerGroup);

    bodyKitGroup = new THREE.Group();
    chassisVisual.add(bodyKitGroup);

    // 8. 4 Realistic Wheel Meshes (synced to cannon-es RaycastVehicle wheels)
    const wheelOffsets: Array<[number, number, number]> = [
      [-trackWidth * 0.5, -height * 0.20, wheelbase * 0.5],
      [trackWidth * 0.5, -height * 0.20, wheelbase * 0.5],
      [-trackWidth * 0.5, -height * 0.20, -wheelbase * 0.5],
      [trackWidth * 0.5, -height * 0.20, -wheelbase * 0.5],
    ];
    for (const [wx, wy, wz] of wheelOffsets) {
      const wm = buildWheelMesh(wheelRadius, wheelWidth, customization.rimStyle, customization.rimColor);
      wm.position.set(wx, wy, wz);
      root.add(wm);
      wheels.push(wm);
    }
  }

  // === COMMON VISUAL FX: NITRO FLAMES, NEON UNDERGLOW, NIGHT HEADLIGHT SPOTLIGHTS ===
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameGeo = new THREE.ConeGeometry(0.08, 0.72, 10);
  flameGeo.rotateX(-Math.PI / 2);
  for (const fx of [-width * 0.24, width * 0.24]) {
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(fx, -height * 0.16, -length * 0.56);
    flame.visible = false;
    chassisVisual.add(flame);
    nitroFlames.push(flame);
  }

  // Neon underglow
  neonPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 1.05, length * 0.95),
    new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  neonPlane.rotation.x = -Math.PI / 2;
  neonPlane.position.y = -height * 0.26;
  neonPlane.visible = false;
  chassisVisual.add(neonPlane);

  if (enableSpotlights) {
    neonLight = new THREE.PointLight(0x00e5ff, 0, 7.5);
    neonLight.position.set(0, -height * 0.18, 0);
    chassisVisual.add(neonLight);

    const hlCol = HEADLIGHT_COLORS[customization.headlightTint];
    headlightSpotLeft = new THREE.SpotLight(hlCol, 0, 70, Math.PI / 5.5, 0.55, 1.4);
    headlightSpotLeft.position.set(-width * 0.34, 0.18, length * 0.48);
    const targetL = new THREE.Object3D();
    targetL.position.set(-width * 0.34, -0.45, length * 0.5 + 16);
    chassisVisual.add(targetL);
    headlightSpotLeft.target = targetL;
    chassisVisual.add(headlightSpotLeft);

    headlightSpotRight = new THREE.SpotLight(hlCol, 0, 70, Math.PI / 5.5, 0.55, 1.4);
    headlightSpotRight.position.set(width * 0.34, 0.18, length * 0.48);
    const targetR = new THREE.Object3D();
    targetR.position.set(width * 0.34, -0.45, length * 0.5 + 16);
    chassisVisual.add(targetR);
    headlightSpotRight.target = targetR;
    chassisVisual.add(headlightSpotRight);
  }

  const applyCustomization = (cust: VehicleCustomization, am: AssetManager) => {
    currentLiveryTex?.dispose();
    currentLiveryTex = null;

    const liveryTex = spec.supports.livery ? createLiveryTexture(cust.color, cust.livery) : null;
    currentLiveryTex = liveryTex;

    for (const mat of bodyMaterials) {
      if (liveryTex) {
        mat.map = liveryTex;
        mat.color.set('#ffffff');
      } else if (cust.finish === 'carbon') {
        mat.map = am.proceduralTextures.carbonMap;
        mat.color.set(cust.color);
      } else {
        mat.map = null;
        mat.color.set(cust.color);
      }

      if (cust.finish === 'matte') {
        mat.metalness = 0.15;
        mat.roughness = 0.72;
        mat.clearcoat = 0.05;
      } else if (cust.finish === 'chrome') {
        mat.metalness = 0.98;
        mat.roughness = 0.06;
        mat.clearcoat = 1.0;
      } else if (cust.finish === 'carbon') {
        mat.metalness = 0.35;
        mat.roughness = 0.28;
        mat.clearcoat = 0.85;
      } else {
        // Metallic
        mat.metalness = 0.82;
        mat.roughness = 0.22;
        mat.clearcoat = 1.0;
      }
      mat.needsUpdate = true;
    }

    for (const gm of glassMaterials) {
      gm.opacity = Math.max(0.28, Math.min(0.95, cust.windowTint));
      gm.needsUpdate = true;
    }

    // Headlight tint
    const hColor = HEADLIGHT_COLORS[cust.headlightTint];
    for (const hlm of headlightMats) {
      hlm.color.setHex(hColor);
      hlm.emissive.setHex(hColor);
    }
    if (headlightSpotLeft) headlightSpotLeft.color.setHex(hColor);
    if (headlightSpotRight) headlightSpotRight.color.setHex(hColor);

    // Neon underglow
    const hasNeon = spec.supports.neon && cust.neon !== 'none';
    if (neonPlane) {
      neonPlane.visible = hasNeon;
      if (hasNeon) (neonPlane.material as THREE.MeshBasicMaterial).color.set(cust.neon);
    }
    if (neonLight) {
      neonLight.intensity = hasNeon ? 3.5 : 0;
      if (hasNeon) neonLight.color.set(cust.neon);
    }

    // Spoiler update
    if (spoilerGroup && spec.supports.spoiler) {
      spoilerGroup.clear();
      spoilerGroup.add(buildSpoilerMesh(cust.spoiler, width, cust.color, am.proceduralTextures.carbonMap));
    }

    // Body kit update (side skirts + widebody fender flares)
    if (bodyKitGroup && spec.supports.bodyKit) {
      bodyKitGroup.clear();
      if (cust.bodyKit !== 'stock') {
        const kitMat = new THREE.MeshStandardMaterial({
          color: 0x11151d,
          map: am.proceduralTextures.carbonMap,
          metalness: 0.4,
          roughness: 0.3,
        });
        const skirtH = cust.bodyKit === 'widebody' ? 0.14 : 0.09;
        const skirtW = cust.bodyKit === 'widebody' ? 0.16 : 0.08;
        for (const sx of [-width * 0.50, width * 0.50]) {
          const skirt = new THREE.Mesh(new THREE.BoxGeometry(skirtW, skirtH, wheelbase * 0.84), kitMat);
          skirt.position.set(sx, -height * 0.22, 0);
          bodyKitGroup.add(skirt);
        }
        if (cust.bodyKit === 'widebody') {
          const flareGeo = new THREE.CylinderGeometry(wheelRadius * 1.18, wheelRadius * 1.18, 0.15, 14, 1, false, 0, Math.PI);
          flareGeo.rotateZ(Math.PI / 2);
          for (const [fx, fz] of [
            [-width * 0.51, wheelbase * 0.5],
            [width * 0.51, wheelbase * 0.5],
            [-width * 0.51, -wheelbase * 0.5],
            [width * 0.51, -wheelbase * 0.5],
          ]) {
            const flare = new THREE.Mesh(flareGeo, kitMat);
            flare.position.set(fx, -height * 0.14, fz);
            bodyKitGroup.add(flare);
          }
        }
      }
    }

    // Rebuild procedural wheel rims when rim style/color changes
    if (usesExternalWheelTransform && wheels.length === 4) {
      for (let i = 0; i < 4; i++) {
        const old = wheels[i];
        const pos = old.position.clone();
        const quat = old.quaternion.clone();
        root.remove(old);
        const nw = buildWheelMesh(wheelRadius, wheelWidth, cust.rimStyle, cust.rimColor);
        nw.position.copy(pos);
        nw.quaternion.copy(quat);
        root.add(nw);
        wheels[i] = nw;
      }
    }
  };

  applyCustomization(customization, assets);

  const setLightsState = (headlightsOn: boolean, braking: boolean, _reversing: boolean, nitroActive: boolean) => {
    for (const hlm of headlightMats) {
      hlm.emissiveIntensity = headlightsOn ? 2.4 : 0.55;
    }
    if (headlightSpotLeft) headlightSpotLeft.intensity = headlightsOn ? 22 : 0;
    if (headlightSpotRight) headlightSpotRight.intensity = headlightsOn ? 22 : 0;

    for (const tlm of taillightMats) {
      tlm.emissiveIntensity = braking ? 3.2 : headlightsOn ? 1.3 : 0.45;
    }
    for (const fl of nitroFlames) {
      fl.visible = nitroActive;
      if (nitroActive) {
        fl.scale.set(1, 1, 0.8 + Math.random() * 0.55);
      }
    }
  };

  return {
    root,
    chassisVisual,
    wheels,
    steeringWheel,
    headlightMats,
    taillightMats,
    headlightSpotLeft,
    headlightSpotRight,
    neonLight,
    neonPlane,
    nitroFlames,
    bodyMaterials,
    glassMaterials,
    cockpitAnchor: new THREE.Vector3(-width * 0.22, height * 0.44, -length * 0.02),
    hoodAnchor: new THREE.Vector3(0, height * 0.36, length * 0.26),
    usesExternalWheelTransform,
    applyCustomization,
    setLightsState,
    dispose: () => {
      currentLiveryTex?.dispose();
    },
  };
}
