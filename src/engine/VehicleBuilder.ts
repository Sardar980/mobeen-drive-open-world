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
  reverseLightMats: THREE.MeshStandardMaterial[];
  indicatorLeftMat: THREE.MeshStandardMaterial;
  indicatorRightMat: THREE.MeshStandardMaterial;
  headlightSpotLeft: THREE.SpotLight | null;
  headlightSpotRight: THREE.SpotLight | null;
  neonLight: THREE.PointLight | null;
  neonPlane: THREE.Mesh | null;
  nitroFlames: THREE.Mesh[];
  smokePuffs: THREE.Mesh[];
  bodyMaterials: THREE.MeshPhysicalMaterial[];
  pbrTexturedMaterials: THREE.MeshPhysicalMaterial[];
  glassMaterials: THREE.MeshPhysicalMaterial[];
  cockpitAnchor: THREE.Vector3;
  hoodAnchor: THREE.Vector3;
  usesExternalWheelTransform: boolean;
  applyCustomization: (cust: VehicleCustomization, assets: AssetManager) => void;
  setLightsState: (
    headlightsOn: boolean,
    braking: boolean,
    reversing: boolean,
    nitroActive: boolean,
    steerSignal?: number
  ) => void;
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
    roughness: isCarbon ? 0.25 : 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  if (style === 'lip') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.065, 0.15), mat);
    lip.position.set(0, 0.035, 0);
    g.add(lip);
  } else {
    const wingH = style === 'carbon_aero' ? 0.28 : 0.22;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.042, 0.26), mat);
    blade.position.set(0, wingH, 0);
    blade.rotation.x = 0.14;
    g.add(blade);
    const strutGeo = new THREE.BoxGeometry(0.045, wingH, 0.16);
    const strutMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.75, roughness: 0.3 });
    for (const sx of [-width * 0.28, width * 0.28]) {
      const strut = new THREE.Mesh(strutGeo, strutMat);
      strut.position.set(sx, wingH * 0.5, 0.02);
      g.add(strut);
    }
    const plateGeo = new THREE.BoxGeometry(0.028, 0.16, 0.32);
    for (const ex of [-width * 0.46, width * 0.46]) {
      const plate = new THREE.Mesh(plateGeo, mat);
      plate.position.set(ex, wingH, 0);
      g.add(plate);
    }
  }
  return g;
}

/**
 * Builds realistic spinning PBR multi-spoke alloy rim & ventilated brake disc assemblies
 * for single-mesh PBR CC0 vehicles so wheels visually spin and glint at speed.
 */
function buildAlloySpinnerWheel(
  radius: number,
  rimStyle: RimStyle,
  rimColor: string,
  sideSign: number
): THREE.Group {
  const wheel = new THREE.Group();
  const rimR = radius * 0.68;
  const spokeCount = rimStyle === 'mesh_gt' ? 10 : rimStyle === 'beadlock_offroad' ? 6 : 5;
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: rimColor,
    metalness: 0.92,
    roughness: 0.16,
    clearcoat: 0.8,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.88,
    roughness: 0.32,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.5,
    roughness: 0.3,
  });

  // Outer lip ring
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.018, 8, 20), rimMat);
  lip.rotation.y = Math.PI / 2;
  lip.position.x = sideSign * 0.02;
  wheel.add(lip);

  // Center hub
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.26, rimR * 0.26, 0.035, 14), rimMat);
  hub.rotation.z = Math.PI / 2;
  hub.position.x = sideSign * 0.015;
  wheel.add(hub);

  // Radial spokes
  const spokeGeo = new THREE.BoxGeometry(0.022, rimR * 0.88, 0.032);
  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.position.set(sideSign * 0.018, Math.sin(angle) * rimR * 0.45, Math.cos(angle) * rimR * 0.45);
    spoke.rotation.x = angle;
    wheel.add(spoke);
  }

  // Ventilated brake rotor + red performance caliper tucked just inside spokes
  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, 0.016, 18), discMat);
  rotor.rotation.z = Math.PI / 2;
  rotor.position.x = -sideSign * 0.025;
  wheel.add(rotor);

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.04, rimR * 0.42, rimR * 0.22), caliperMat);
  caliper.position.set(-sideSign * 0.015, rimR * 0.28, -rimR * 0.34);
  wheel.add(caliper);

  return wheel;
}

function buildCockpitInterior(spec: VehicleSpec, driver?: DriverCharacter): { group: THREE.Group; steeringWheel: THREE.Object3D } {
  const g = new THREE.Group();
  const { width, height, length } = spec.dimensions;
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x131720, roughness: 0.72, metalness: 0.14 });
  const carbonTrim = new THREE.MeshStandardMaterial({ color: 0x263142, metalness: 0.75, roughness: 0.26 });
  const dashY = height * 0.46;
  const dashZ = length * 0.13;

  // Sculpted dashboard console & center tunnel
  const dash = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.21, 0.36), leatherMat);
  dash.position.set(0, dashY, dashZ);
  g.add(dash);

  const consoleTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, length * 0.32), carbonTrim);
  consoleTunnel.position.set(0, dashY - 0.16, dashZ - length * 0.14);
  g.add(consoleTunnel);

  // Digital OLED tachometer / navigation display
  const cluster = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.11),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  cluster.position.set(-width * 0.18, dashY + 0.055, dashZ - 0.185);
  cluster.rotation.y = Math.PI;
  g.add(cluster);

  const infotain = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9 })
  );
  infotain.position.set(0, dashY + 0.04, dashZ - 0.185);
  infotain.rotation.y = Math.PI;
  g.add(infotain);

  // Live Rotating 3D Performance Steering Wheel
  const steer = new THREE.Group();
  steer.position.set(-width * 0.18, dashY + 0.06, dashZ - 0.23);
  steer.rotation.x = -0.32;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.021, 10, 22), leatherMat);
  const topMarker = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.032, 0.032),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  topMarker.position.set(0, 0.145, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 12), carbonTrim);
  hub.rotation.x = Math.PI / 2;
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.028, 0.024), carbonTrim);
  steer.add(ring, topMarker, hub, spoke);
  g.add(steer);

  // Twin bolstered racing seats
  for (const sx of [-width * 0.18, width * 0.18]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.09), leatherMat);
    seat.position.set(sx, dashY + 0.04, dashZ - 0.56);
    seat.rotation.x = -0.18;
    g.add(seat);
  }

  // Seated Driver Helmet & Racing Suit tucked back against seat headrest (clear of cockpit camera)
  const suitMat = new THREE.MeshStandardMaterial({ color: driver?.suitColor ?? '#dc2626', roughness: 0.62 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.22, 6, 10), suitMat);
  torso.position.set(-width * 0.18, dashY + 0.02, dashZ - 0.56);
  g.add(torso);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 14, 12),
    new THREE.MeshPhysicalMaterial({ color: 0x0f172a, metalness: 0.55, roughness: 0.18, clearcoat: 1.0 })
  );
  helmet.position.set(-width * 0.18, dashY + 0.28, dashZ - 0.56);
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
  const pbrTexturedMaterials: THREE.MeshPhysicalMaterial[] = [];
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

  const { length, width, height, wheelbase, trackWidth, wheelRadius, groundClearance } = spec.dimensions;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: customization.color,
    metalness: 0.84,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.65,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    metalness: 0.22,
    roughness: 0.06,
    transparent: true,
    opacity: Math.max(0.32, customization.windowTint),
    clearcoat: 1.0,
    envMapIntensity: 1.8,
  });
  bodyMaterials.push(bodyMat);
  glassMaterials.push(glassMat);

  const hlColor = HEADLIGHT_COLORS[customization.headlightTint];
  const primaryHeadlightMat = new THREE.MeshStandardMaterial({
    color: hlColor,
    emissive: hlColor,
    emissiveIntensity: 1.2,
    roughness: 0.08,
  });
  const primaryTaillightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.9,
    roughness: 0.14,
  });
  const reverseMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.14,
  });
  const indicatorLeftMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.0,
    roughness: 0.15,
  });
  const indicatorRightMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.0,
    roughness: 0.15,
  });
  headlightMats.push(primaryHeadlightMat);
  taillightMats.push(primaryTaillightMat);
  reverseLightMats.push(reverseMat);

  // Look up cached realistic GLB model (fallback to realistic starter hot-hatch while lazy-loading)
  const gltf =
    assets.getCachedGLB(spec.glbPath) ??
    assets.getCachedGLB('./assets/models/vehicles/mobeen_hot_hatch.glb') ??
    assets.getCachedGLB('./assets/models/ferrari.glb');

  if (gltf) {
    const model = gltf.scene.clone(true);

    // Apply model-specific forward alignment so front always faces +Z
    if (spec.glbRotationY !== undefined) {
      model.rotation.y = spec.glbRotationY;
    }

    // Auto-normalize bounding box to match spec.dimensions.length and sit cleanly grounded
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);

    // Auto-rotate if X axis is significantly longer than Z axis and no explicit rotation was specified
    if (spec.glbRotationY === undefined && size.x > size.z * 1.15) {
      model.rotation.y = Math.PI / 2;
      model.updateMatrixWorld(true);
      box.setFromObject(model);
      box.getSize(size);
    }

    const measuredLen = Math.max(size.z, size.x, 0.001);
    const scaleFactor = length / measuredLen;
    model.scale.multiplyScalar(scaleFactor);

    // Recompute grounded offset after scaling so tyres kiss the road cleanly
    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    model.position.x -= scaledCenter.x;
    model.position.z -= scaledCenter.z;
    model.position.y -= scaledBox.min.y + groundClearance + 0.18;

    // Bind / upgrade PBR materials for automotive clearcoat realism & customization
    model.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const origMat = mesh.material as THREE.MeshStandardMaterial;
        const mName = (origMat?.name || '').toLowerCase();
        const oName = obj.name.toLowerCase();

        if (spec.modelType === 'glb_pbr_cc0') {
          // Preserve real photographic PBR BaseColor + Normal + Roughness maps while upgrading to physical automotive clearcoat
          const upgraded = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#ffffff'),
            map: origMat?.map ?? null,
            normalMap: origMat?.normalMap ?? null,
            roughnessMap: origMat?.roughnessMap ?? null,
            metalnessMap: origMat?.metalnessMap ?? null,
            metalness: Math.max(0.28, origMat?.metalness ?? 0.35),
            roughness: Math.min(0.45, origMat?.roughness ?? 0.32),
            clearcoat: 0.92,
            clearcoatRoughness: 0.08,
            envMapIntensity: 1.55,
          });
          mesh.material = upgraded;
          pbrTexturedMaterials.push(upgraded);
        } else if (
          mName.includes('body_color') ||
          mName.startsWith('paint') ||
          mName.includes('paint 1') ||
          mName.includes('carpaint') ||
          mName.includes('car_paint') ||
          oName === 'body'
        ) {
          mesh.material = bodyMat;
        } else if (mName.includes('glass') || mName.includes('windshield') || mName === 'window' || oName === 'glass') {
          mesh.material = glassMat;
        } else if (mName.includes('taillight') || mName.includes('rearlight') || oName === 'lights_red') {
          mesh.material = primaryTaillightMat;
        } else if (mName.includes('projector') || mName.includes('headlight') || oName === 'lights') {
          mesh.material = primaryHeadlightMat;
        } else if (origMat && origMat.isMeshStandardMaterial) {
          origMat.envMapIntensity = 1.45;
        }
      }
    });

    // Discover native articulated wheel nodes (Ferrari 458, Mercedes 300 SL, Vintage GP, etc.)
    const findWheel = (patterns: string[]): THREE.Object3D | null => {
      let found: THREE.Object3D | null = null;
      model.traverse((o) => {
        if (found) return;
        const n = o.name.toLowerCase();
        if (patterns.some((p) => n === p || n.includes(p))) found = o;
      });
      return found;
    };

    const wFL = findWheel(['wheel_fl', 'front left wheel', 'wheel_lf']);
    const wFR = findWheel(['wheel_fr', 'front right wheel', 'wheel_rf']);
    const wRL = findWheel(['wheel_rl', 'rear left wheel', 'wheel_lr']);
    const wRR = findWheel(['wheel_rr', 'rear right wheel', 'wheel_rr']);
    if (wFL && wFR && wRL && wRR) {
      wheels.push(wFL, wFR, wRL, wRR);
    } else {
      // Attach slim recessed spinning hub discs aligned tightly inside existing wheel arches
      const wheelY = -groundClearance - 0.18 + wheelRadius;
      const halfTrack = trackWidth * 0.455;
      const halfBase = wheelbase * 0.48;
      const positions: Array<[number, number, number, number]> = [
        [-halfTrack, wheelY, halfBase, -1],
        [halfTrack, wheelY, halfBase, 1],
        [-halfTrack, wheelY, -halfBase, -1],
        [halfTrack, wheelY, -halfBase, 1],
      ];
      for (const [wx, wy, wz, side] of positions) {
        const spinner = buildAlloySpinnerWheel(wheelRadius * 0.65, customization.rimStyle, customization.rimColor, side);
        spinner.position.set(wx, wy, wz);
        chassisVisual.add(spinner);
        wheels.push(spinner);
      }
    }

    steeringWheel =
      model.getObjectByName('steering_wheel') ??
      model.getObjectByName('InteriorSteeringWheel01') ??
      null;

    // Ground AO contact shadow under vehicle
    const aoTex = assets.getTexture('./assets/textures/ferrari_ao.png');
    if (aoTex) {
      const aoMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width * 1.18, length * 1.06),
        new THREE.MeshBasicMaterial({
          map: aoTex,
          blending: THREE.MultiplyBlending,
          premultipliedAlpha: true,
          transparent: true,
          opacity: 0.58,
          depthWrite: false,
        })
      );
      aoMesh.rotation.x = -Math.PI / 2;
      aoMesh.position.y = -groundClearance - 0.16;
      chassisVisual.add(aoMesh);
    }

    chassisVisual.add(model);
  }

  // Augment cockpit interior (dashboard, live rotating steering wheel, seats, driver) for Cockpit Camera
  if (!spec.hasNativeInterior) {
    const interior = buildCockpitInterior(spec, driver);
    interior.group.position.y = -groundClearance - 0.14;
    chassisVisual.add(interior.group);
    if (!steeringWheel) steeringWheel = interior.steeringWheel;
  }

  // Sleek additive LED glow halos tucked flush to front/rear light clusters (only glow when actively lit; zero protruding blocks)
  const lightY = Math.max(0.10, height * 0.22 - groundClearance * 0.25);
  const glowHalos: { head: THREE.Mesh[]; tail: THREE.Mesh[]; rev: THREE.Mesh[]; indL: THREE.Mesh[]; indR: THREE.Mesh[] } = {
    head: [],
    tail: [],
    rev: [],
    indL: [],
    indR: [],
  };
  const haloGeo = new THREE.PlaneGeometry(0.24, 0.08);
  const indGeo = new THREE.PlaneGeometry(0.11, 0.055);
  for (const sx of [-1, 1]) {
    const hlGlow = new THREE.Mesh(haloGeo, primaryHeadlightMat);
    hlGlow.position.set(sx * width * 0.30, lightY, length * 0.485);
    hlGlow.visible = false;
    chassisVisual.add(hlGlow);
    glowHalos.head.push(hlGlow);

    const tlGlow = new THREE.Mesh(haloGeo, primaryTaillightMat);
    tlGlow.rotation.y = Math.PI;
    tlGlow.position.set(sx * width * 0.30, lightY + 0.03, -length * 0.485);
    tlGlow.visible = false;
    chassisVisual.add(tlGlow);
    glowHalos.tail.push(tlGlow);

    const revGlow = new THREE.Mesh(indGeo, reverseMat);
    revGlow.rotation.y = Math.PI;
    revGlow.position.set(sx * width * 0.16, lightY, -length * 0.488);
    revGlow.visible = false;
    chassisVisual.add(revGlow);
    glowHalos.rev.push(revGlow);

    const indMat = sx < 0 ? indicatorLeftMat : indicatorRightMat;
    const indF = new THREE.Mesh(indGeo, indMat);
    indF.position.set(sx * width * 0.38, lightY - 0.01, length * 0.478);
    indF.visible = false;
    const indR = new THREE.Mesh(indGeo, indMat);
    indR.rotation.y = Math.PI;
    indR.position.set(sx * width * 0.38, lightY - 0.01, -length * 0.478);
    indR.visible = false;
    chassisVisual.add(indF, indR);
    if (sx < 0) glowHalos.indL.push(indF, indR);
    else glowHalos.indR.push(indF, indR);
  }

  // Optional rear spoiler mount
  spoilerGroup = new THREE.Group();
  spoilerGroup.position.set(0, height * 0.45, -length * 0.44);
  chassisVisual.add(spoilerGroup);

  // Nitro exhaust flames
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameGeo = new THREE.ConeGeometry(0.085, 0.78, 10);
  flameGeo.rotateX(-Math.PI / 2);
  for (const fx of [-width * 0.22, width * 0.22]) {
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(fx, -0.05, -length * 0.54);
    flame.visible = false;
    chassisVisual.add(flame);
    nitroFlames.push(flame);
  }

  // Engine Damage Smoke Puffs (shown when damagePercent >= 35%)
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x334155,
    transparent: true,
    opacity: 0.5,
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
      opacity: 0.38,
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

    headlightSpotLeft = new THREE.SpotLight(hlColor, 0, 80, Math.PI / 5.2, 0.55, 1.35);
    headlightSpotLeft.position.set(-width * 0.32, 0.22, length * 0.46);
    const targetL = new THREE.Object3D();
    targetL.position.set(-width * 0.32, -0.45, length * 0.5 + 20);
    chassisVisual.add(targetL);
    headlightSpotLeft.target = targetL;
    chassisVisual.add(headlightSpotLeft);

    headlightSpotRight = new THREE.SpotLight(hlColor, 0, 80, Math.PI / 5.2, 0.55, 1.35);
    headlightSpotRight.position.set(width * 0.32, 0.22, length * 0.46);
    const targetR = new THREE.Object3D();
    targetR.position.set(width * 0.32, -0.45, length * 0.5 + 20);
    chassisVisual.add(targetR);
    headlightSpotRight.target = targetR;
    chassisVisual.add(headlightSpotRight);
  }

  const applyCustomization = (cust: VehicleCustomization, am: AssetManager) => {
    currentLiveryTex?.dispose();
    currentLiveryTex = null;

    const liveryTex = spec.supports.livery && cust.livery !== 'none' ? createLiveryTexture(cust.color, cust.livery) : null;
    currentLiveryTex = liveryTex;

    // Multi-material showcase vehicles (Ferrari, CarConcept, Mercedes 300SL, BMW M4)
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
        mat.metalness = 0.16;
        mat.roughness = 0.72;
        mat.clearcoat = 0.05;
      } else if (cust.finish === 'chrome') {
        mat.metalness = 0.98;
        mat.roughness = 0.05;
        mat.clearcoat = 1.0;
      } else if (cust.finish === 'carbon') {
        mat.metalness = 0.38;
        mat.roughness = 0.25;
        mat.clearcoat = 0.88;
      } else {
        mat.metalness = 0.84;
        mat.roughness = 0.18;
        mat.clearcoat = 1.0;
      }
      mat.needsUpdate = true;
    }

    // Photorealistic single-mesh PBR CC0 vehicles — preserve original detail map while allowing subtle color tint & finish tuning
    const isDefaultColor = cust.color.toLowerCase() === spec.defaultColor.toLowerCase();
    for (const pmat of pbrTexturedMaterials) {
      if (isDefaultColor) {
        pmat.color.set('#ffffff');
      } else {
        // Blend user paint hue softly so headlights, grille, windows, and tyres remain natural
        const blended = new THREE.Color('#ffffff').lerp(new THREE.Color(cust.color), 0.58);
        pmat.color.copy(blended);
      }
      if (cust.finish === 'matte') {
        pmat.metalness = 0.12;
        pmat.roughness = 0.72;
        pmat.clearcoat = 0.05;
      } else if (cust.finish === 'chrome') {
        pmat.metalness = 0.92;
        pmat.roughness = 0.10;
        pmat.clearcoat = 1.0;
      } else if (cust.finish === 'carbon') {
        pmat.metalness = 0.45;
        pmat.roughness = 0.32;
        pmat.clearcoat = 0.85;
      } else {
        pmat.metalness = 0.36;
        pmat.roughness = 0.26;
        pmat.clearcoat = 0.95;
      }
      pmat.needsUpdate = true;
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
      neonLight.intensity = hasNeon ? 3.8 : 0;
      if (hasNeon) neonLight.color.set(cust.neon);
    }

    if (spoilerGroup && spec.supports.spoiler) {
      spoilerGroup.clear();
      spoilerGroup.add(buildSpoilerMesh(cust.spoiler, width, cust.color, am.proceduralTextures.carbonMap));
    }
  };

  applyCustomization(customization, assets);

  const setLightsState = (
    headlightsOn: boolean,
    braking: boolean,
    reversing: boolean,
    nitroActive: boolean,
    steerSignal = 0
  ) => {
    for (const hlm of headlightMats) hlm.emissiveIntensity = headlightsOn ? 2.8 : 0.7;
    if (headlightSpotLeft) headlightSpotLeft.intensity = headlightsOn ? 26 : 0;
    if (headlightSpotRight) headlightSpotRight.intensity = headlightsOn ? 26 : 0;

    for (const tlm of taillightMats) tlm.emissiveIntensity = braking ? 3.8 : headlightsOn ? 1.5 : 0.55;
    for (const rlm of reverseLightMats) rlm.emissiveIntensity = reversing ? 3.4 : 0.0;

    // Blink turn indicators when turning sharply (|steerSignal| > 0.45)
    const blinkOn = Math.floor(performance.now() / 320) % 2 === 0;
    const leftBlink = steerSignal > 0.45 && blinkOn;
    const rightBlink = steerSignal < -0.45 && blinkOn;
    indicatorLeftMat.emissiveIntensity = leftBlink ? 3.2 : 0.0;
    indicatorRightMat.emissiveIntensity = rightBlink ? 3.2 : 0.0;

    for (const m of glowHalos.head) m.visible = false; // Show spotlights & native lenses cleanly without floating strips
    for (const m of glowHalos.tail) m.visible = braking;
    for (const m of glowHalos.rev) m.visible = reversing;
    for (const m of glowHalos.indL) m.visible = leftBlink;
    for (const m of glowHalos.indR) m.visible = rightBlink;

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
    indicatorLeftMat,
    indicatorRightMat,
    headlightSpotLeft,
    headlightSpotRight,
    neonLight,
    neonPlane,
    nitroFlames,
    smokePuffs,
    bodyMaterials,
    pbrTexturedMaterials,
    glassMaterials,
    cockpitAnchor: new THREE.Vector3(-width * 0.18, height * 0.44, length * 0.05),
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
