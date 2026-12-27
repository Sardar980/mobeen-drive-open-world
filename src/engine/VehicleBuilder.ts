import * as THREE from 'three';
import {
  DriverCharacter,
  HeadlightTint,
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
  reverseLightMats: THREE.MeshStandardMaterial[];
  headlightSpotLeft: THREE.SpotLight | null;
  headlightSpotRight: THREE.SpotLight | null;
  neonLight: THREE.PointLight | null;
  neonPlane: THREE.Mesh | null;
  nitroFlames: THREE.Mesh[];
  smokePuffs: THREE.Mesh[];
  bodyMaterials: THREE.MeshPhysicalMaterial[];
  glassMaterials: THREE.MeshPhysicalMaterial[];
  cockpitAnchor: THREE.Vector3;
  hoodAnchor: THREE.Vector3;
  usesExternalWheelTransform: boolean;
  applyCustomization: (cust: VehicleCustomization, assets: AssetManager) => void;
  setLightsState: (headlightsOn: boolean, braking: boolean, reversing: boolean, nitroActive: boolean) => void;
  setDamageVisual: (damagePercent: number, dt: number) => void;
  dispose: () => void;
}

const HEADLIGHT_COLORS: Record<HeadlightTint, number> = {
  halogen: 0xffe4b5,
  xenon: 0xf8fafc,
  ice_blue: 0x7dd3fc,
  rally_yellow: 0xfacc15,
};

function buildSpoilerMesh(style: SpoilerStyle, width: number, color: string, carbonMap: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  if (style === 'none') return g;
  const isCarbon = style === 'carbon_aero';
  const mat = new THREE.MeshPhysicalMaterial({
    color: isCarbon ? 0xffffff : color,
    map: isCarbon ? carbonMap : null,
    metalness: isCarbon ? 0.35 : 0.78,
    roughness: isCarbon ? 0.28 : 0.22,
    clearcoat: 0.9,
  });
  if (style === 'lip') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.07, 0.16), mat);
    lip.position.set(0, 0.04, 0);
    g.add(lip);
  } else {
    const wingH = style === 'carbon_aero' ? 0.30 : 0.24;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 0.045, 0.28), mat);
    blade.position.set(0, wingH, 0);
    blade.rotation.x = 0.14;
    g.add(blade);
    const strutGeo = new THREE.BoxGeometry(0.05, wingH, 0.18);
    const strutMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.7, roughness: 0.35 });
    for (const sx of [-width * 0.28, width * 0.28]) {
      const strut = new THREE.Mesh(strutGeo, strutMat);
      strut.position.set(sx, wingH * 0.5, 0.02);
      g.add(strut);
    }
    const plateGeo = new THREE.BoxGeometry(0.03, 0.18, 0.34);
    for (const ex of [-width * 0.47, width * 0.47]) {
      const plate = new THREE.Mesh(plateGeo, mat);
      plate.position.set(ex, wingH, 0);
      g.add(plate);
    }
  }
  return g;
}

function buildCockpitInterior(spec: VehicleSpec, driver?: DriverCharacter): { group: THREE.Group; steeringWheel: THREE.Object3D } {
  const g = new THREE.Group();
  const { width, height, length } = spec.dimensions;
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.8, metalness: 0.12 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
  const dashY = height * 0.46;
  const dashZ = length * 0.12;

  // Dashboard console
  const dash = new THREE.Mesh(new THREE.BoxGeometry(width * 0.66, 0.20, 0.34), interiorMat);
  dash.position.set(0, dashY, dashZ);
  g.add(dash);

  // Digital instrument cluster
  const cluster = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.11),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  cluster.position.set(-width * 0.18, dashY + 0.05, dashZ - 0.175);
  cluster.rotation.y = Math.PI;
  g.add(cluster);

  // Rotating 3D Steering Wheel
  const steer = new THREE.Group();
  steer.position.set(-width * 0.18, dashY + 0.06, dashZ - 0.22);
  steer.rotation.x = -0.32;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 18), interiorMat);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10), trimMat);
  hub.rotation.x = Math.PI / 2;
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.028, 0.024), trimMat);
  steer.add(ring, hub, spoke);
  g.add(steer);

  // Twin bucket seats
  for (const sx of [-width * 0.18, width * 0.18]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.09), interiorMat);
    seat.position.set(sx, dashY + 0.04, dashZ - 0.56);
    seat.rotation.x = -0.18;
    g.add(seat);
  }

  // Seated Driver Helmet & Shoulders visible through glass
  const suitMat = new THREE.MeshStandardMaterial({ color: driver?.suitColor ?? '#dc2626', roughness: 0.65 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.24, 6, 10), suitMat);
  torso.position.set(-width * 0.18, dashY + 0.04, dashZ - 0.42);
  g.add(torso);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 12, 10),
    new THREE.MeshPhysicalMaterial({ color: 0x0f172a, metalness: 0.5, roughness: 0.2, clearcoat: 1.0 })
  );
  helmet.position.set(-width * 0.18, dashY + 0.30, dashZ - 0.42);
  g.add(helmet);

  return { group: g, steeringWheel: steer };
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
  const reverseLightMats: THREE.MeshStandardMaterial[] = [];
  const bodyMaterials: THREE.MeshPhysicalMaterial[] = [];
  const glassMaterials: THREE.MeshPhysicalMaterial[] = [];
  const nitroFlames: THREE.Mesh[] = [];
  const smokePuffs: THREE.Mesh[] = [];
  let steeringWheel: THREE.Object3D | null = null;
  let spoilerGroup: THREE.Group | null = null;
  let neonLight: THREE.PointLight | null = null;
  let neonPlane: THREE.Mesh | null = null;
  let headlightSpotLeft: THREE.SpotLight | null = null;
  let headlightSpotRight: THREE.SpotLight | null = null;
  let currentLiveryTex: THREE.CanvasTexture | null = null;

  const { length, width, height, groundClearance } = spec.dimensions;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: customization.color,
    metalness: 0.82,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    metalness: 0.2,
    roughness: 0.08,
    transparent: true,
    opacity: Math.max(0.35, customization.windowTint),
    clearcoat: 1.0,
  });
  bodyMaterials.push(bodyMat);
  glassMaterials.push(glassMat);

  const hlColor = HEADLIGHT_COLORS[customization.headlightTint];
  const primaryHeadlightMat = new THREE.MeshStandardMaterial({
    color: hlColor,
    emissive: hlColor,
    emissiveIntensity: 0.9,
    roughness: 0.1,
  });
  const primaryTaillightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.85,
    roughness: 0.15,
  });
  const reverseMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.15,
  });
  headlightMats.push(primaryHeadlightMat);
  taillightMats.push(primaryTaillightMat);
  reverseLightMats.push(reverseMat);

  // Look up cached GLB model (or fallback to starter hatchbackSports.glb while lazy-loading)
  const gltf = assets.getCachedGLB(spec.glbPath) ?? assets.getCachedGLB('./assets/models/vehicles/hatchbackSports.glb');

  if (gltf) {
    const model = gltf.scene.clone(true);

    // Apply model-specific forward alignment so front always faces +Z
    if (spec.glbRotationY !== undefined) {
      model.rotation.y = spec.glbRotationY;
    }

    // Auto-normalize bounding box to match spec.dimensions.length and sit cleanly at y = 0
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const measuredLen = Math.max(size.z, size.x, 0.001);
    const scaleFactor = length / measuredLen;
    model.scale.multiplyScalar(scaleFactor);

    // Recompute grounded offset after scaling
    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    model.position.x -= scaledCenter.x;
    model.position.z -= scaledCenter.z;
    model.position.y -= scaledBox.min.y + groundClearance + 0.18;

    // Bind PBR materials for customization, glass tint, headlights & brake lights
    model.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mName = ((mesh.material as THREE.Material)?.name || '').toLowerCase();
        const oName = obj.name.toLowerCase();

        if (
          mName.includes('body_color') ||
          mName.startsWith('paint') ||
          mName.includes('paint 1') ||
          oName === 'body'
        ) {
          mesh.material = bodyMat;
        } else if (mName.includes('glass') || mName === 'window' || oName === 'glass') {
          mesh.material = glassMat;
        } else if (mName.includes('taillight') || mName === 'lightback' || oName === 'lights_red') {
          mesh.material = primaryTaillightMat;
        } else if (mName.includes('projector') || mName === 'lightfront' || oName === 'lights') {
          mesh.material = primaryHeadlightMat;
        }
      }
    });

    // Discover standard wheel nodes across Ferrari & Kenney GLB hierarchies
    const wFL = model.getObjectByName('wheel_fl') ?? model.getObjectByName('wheel_frontLeft');
    const wFR = model.getObjectByName('wheel_fr') ?? model.getObjectByName('wheel_frontRight');
    const wRL = model.getObjectByName('wheel_rl') ?? model.getObjectByName('wheel_backLeft');
    const wRR = model.getObjectByName('wheel_rr') ?? model.getObjectByName('wheel_backRight');
    if (wFL && wFR && wRL && wRR) {
      wheels.push(wFL, wFR, wRL, wRR);
    }

    steeringWheel = model.getObjectByName('steering_wheel') ?? null;

    // Ground AO contact shadow under vehicle
    const aoTex = assets.getTexture('./assets/textures/ferrari_ao.png');
    if (aoTex) {
      const aoMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width * 1.32, length * 1.15),
        new THREE.MeshBasicMaterial({
          map: aoTex,
          blending: THREE.MultiplyBlending,
          premultipliedAlpha: true,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
        })
      );
      aoMesh.rotation.x = -Math.PI / 2;
      aoMesh.position.y = -groundClearance - 0.16;
      chassisVisual.add(aoMesh);
    }

    chassisVisual.add(model);
  }

  // Augment cockpit interior (dashboard, steering wheel, seats, driver) on vehicles without native interiors
  if (!spec.hasNativeInterior) {
    const interior = buildCockpitInterior(spec, driver);
    interior.group.position.y = -groundClearance - 0.15;
    chassisVisual.add(interior.group);
    if (!steeringWheel) steeringWheel = interior.steeringWheel;
  }

  // Dedicated Reverse Light lenses on rear bumper (glow bright white in Reverse gear)
  for (const rx of [-width * 0.24, width * 0.24]) {
    const revLens = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.05), reverseMat);
    revLens.position.set(rx, 0.12, -length * 0.495);
    chassisVisual.add(revLens);
  }

  // Optional rear spoiler mount
  spoilerGroup = new THREE.Group();
  spoilerGroup.position.set(0, height * 0.45, -length * 0.44);
  chassisVisual.add(spoilerGroup);

  // Nitro exhaust flames
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameGeo = new THREE.ConeGeometry(0.08, 0.72, 10);
  flameGeo.rotateX(-Math.PI / 2);
  for (const fx of [-width * 0.22, width * 0.22]) {
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(fx, -0.05, -length * 0.54);
    flame.visible = false;
    chassisVisual.add(flame);
    nitroFlames.push(flame);
  }

  // Engine Damage Smoke Puffs (shown when damagePercent > 35%)
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x334155,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const smokeGeo = new THREE.SphereGeometry(0.24, 8, 6);
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(smokeGeo, smokeMat);
    puff.position.set((i - 1.5) * 0.14, height * 0.36 + i * 0.2, length * 0.34);
    puff.visible = false;
    chassisVisual.add(puff);
    smokePuffs.push(puff);
  }

  // Neon underglow plane + light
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
  neonPlane.position.y = -groundClearance - 0.14;
  neonPlane.visible = false;
  chassisVisual.add(neonPlane);

  if (enableSpotlights) {
    neonLight = new THREE.PointLight(0x00e5ff, 0, 7.5);
    neonLight.position.set(0, -0.14, 0);
    chassisVisual.add(neonLight);

    headlightSpotLeft = new THREE.SpotLight(hlColor, 0, 75, Math.PI / 5.5, 0.55, 1.4);
    headlightSpotLeft.position.set(-width * 0.32, 0.22, length * 0.46);
    const targetL = new THREE.Object3D();
    targetL.position.set(-width * 0.32, -0.45, length * 0.5 + 18);
    chassisVisual.add(targetL);
    headlightSpotLeft.target = targetL;
    chassisVisual.add(headlightSpotLeft);

    headlightSpotRight = new THREE.SpotLight(hlColor, 0, 75, Math.PI / 5.5, 0.55, 1.4);
    headlightSpotRight.position.set(width * 0.32, 0.22, length * 0.46);
    const targetR = new THREE.Object3D();
    targetR.position.set(width * 0.32, -0.45, length * 0.5 + 18);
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

    const hColor = HEADLIGHT_COLORS[cust.headlightTint];
    for (const hlm of headlightMats) {
      hlm.color.setHex(hColor);
      hlm.emissive.setHex(hColor);
    }
    if (headlightSpotLeft) headlightSpotLeft.color.setHex(hColor);
    if (headlightSpotRight) headlightSpotRight.color.setHex(hColor);

    const hasNeon = spec.supports.neon && cust.neon !== 'none';
    if (neonPlane) {
      neonPlane.visible = hasNeon;
      if (hasNeon) (neonPlane.material as THREE.MeshBasicMaterial).color.set(cust.neon);
    }
    if (neonLight) {
      neonLight.intensity = hasNeon ? 3.5 : 0;
      if (hasNeon) neonLight.color.set(cust.neon);
    }

    if (spoilerGroup && spec.supports.spoiler) {
      spoilerGroup.clear();
      spoilerGroup.add(buildSpoilerMesh(cust.spoiler, width, cust.color, am.proceduralTextures.carbonMap));
    }
  };

  applyCustomization(customization, assets);

  const setLightsState = (headlightsOn: boolean, braking: boolean, reversing: boolean, nitroActive: boolean) => {
    for (const hlm of headlightMats) hlm.emissiveIntensity = headlightsOn ? 2.6 : 0.6;
    if (headlightSpotLeft) headlightSpotLeft.intensity = headlightsOn ? 24 : 0;
    if (headlightSpotRight) headlightSpotRight.intensity = headlightsOn ? 24 : 0;

    for (const tlm of taillightMats) tlm.emissiveIntensity = braking ? 3.5 : headlightsOn ? 1.4 : 0.5;
    for (const rlm of reverseLightMats) rlm.emissiveIntensity = reversing ? 3.2 : 0.0;

    for (const fl of nitroFlames) {
      fl.visible = nitroActive;
      if (nitroActive) fl.scale.set(1, 1, 0.8 + Math.random() * 0.55);
    }
  };

  let smokeClock = 0;
  const setDamageVisual = (damagePercent: number, dt: number) => {
    const smoking = damagePercent >= 35;
    smokeClock += dt * (1.8 + damagePercent * 0.02);
    for (let i = 0; i < smokePuffs.length; i++) {
      const p = smokePuffs[i];
      p.visible = smoking;
      if (smoking) {
        const phase = (smokeClock + i * 0.25) % 1;
        p.position.y = height * 0.34 + phase * 1.4;
        p.scale.setScalar(0.5 + phase * 1.4);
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
    reverseLightMats,
    headlightSpotLeft,
    headlightSpotRight,
    neonLight,
    neonPlane,
    nitroFlames,
    smokePuffs,
    bodyMaterials,
    glassMaterials,
    cockpitAnchor: new THREE.Vector3(-width * 0.18, height * 0.52, -length * 0.04),
    hoodAnchor: new THREE.Vector3(0, height * 0.42, length * 0.28),
    usesExternalWheelTransform: false,
    applyCustomization,
    setLightsState,
    setDamageVisual,
    dispose: () => {
      currentLiveryTex?.dispose();
    },
  };
}
