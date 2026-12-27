import * as CANNON from 'cannon-es';
import { getSurfaceAtPosition, sampleTerrainHeight } from '../data/biomes';
import { TransmissionMode, VehicleSpec, VehicleUpgrades, WeatherType } from '../types/game';

export interface VehicleInput {
  throttle: number;   // 0..1
  brake: number;      // 0..1
  reverse?: number;   // 0..1 explicit reverse pedal
  steer: number;      // -1..1 (+1 = left)
  handbrake: boolean;
  nitro: boolean;
  shiftUp?: boolean;
  shiftDown?: boolean;
}

export interface VehiclePhysicsSnapshot {
  speedKmh: number;
  forwardSpeedMs: number;
  rpm: number;
  maxRpm: number;
  gear: number; // -1 = R, 0 = N, 1..6
  nitro: number; // 0..100
  isDrifting: boolean;
  driftRatePerSec: number;
  damagePercent: number;
  surface: string;
  airborne: boolean;
  steeringAngle: number;
  braking: boolean;
  reversing: boolean;
  nitroActive: boolean;
  lastImpactImpulse: number;
  wheelSpinDelta: number;
}

const GEAR_RATIOS = [3.4, 2.35, 1.72, 1.30, 1.02, 0.82];

const SURFACE_FRICTION: Record<string, number> = {
  asphalt: 1.0,
  cobble: 0.88,
  dirt: 0.66,
  sand: 0.62,
  snow: 0.54,
};

const WEATHER_FRICTION: Record<WeatherType, number> = {
  clear: 1.0,
  cloudy: 0.98,
  fog: 0.94,
  dust: 0.86,
  rain: 0.80,
  heavy_rain: 0.69,
  storm: 0.66,
  snow: 0.58,
};

export class VehiclePhysicsController {
  public world: CANNON.World;
  public chassisBody: CANNON.Body;
  public vehicle: CANNON.RaycastVehicle;
  public spec: VehicleSpec;
  public upgrades: VehicleUpgrades;

  public gear = 1;
  public rpm = 950;
  public maxRpm = 8000;
  public nitro = 100;
  public damagePercent = 0;
  public lastImpactImpulse = 0;
  private shiftCooldown = 0;
  private currentSteer = 0;
  private wheelSpinAngle = 0;
  private terrainGroundBody: CANNON.Body;
  private obstacleBodies: CANNON.Body[] = [];

  constructor(spec: VehicleSpec, upgrades: VehicleUpgrades, spawnX = 0, spawnZ = 0, headingRad = 0) {
    this.spec = spec;
    this.upgrades = upgrades;
    this.maxRpm = spec.engineSound === 'ELECTRIC' ? 14000 : spec.engineSound === 'V12_HYPER' || spec.engineSound === 'V10_EXOTIC' ? 9000 : 7500;

    this.world = new CANNON.World();
    this.world.gravity.set(0, -9.81, 0);
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.defaultContactMaterial.friction = 0.25;
    this.world.defaultContactMaterial.restitution = 0.08;

    // Infinite terrain ground plane synced beneath the vehicle to continuous heightmap height & slope normal
    this.terrainGroundBody = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.STATIC,
      shape: new CANNON.Plane(),
    });
    this.terrainGroundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(this.terrainGroundBody);

    // Chassis physics body
    const { length, width, height, wheelbase, trackWidth, wheelRadius } = spec.dimensions;
    const effectiveMass = spec.physics.mass * (1 - upgrades.suspension * 0.015);
    this.chassisBody = new CANNON.Body({
      mass: effectiveMass,
      angularDamping: 0.42,
      linearDamping: 0.03,
    });
    // Keep chassis collider cleanly above wheel suspension travel so underbody never snags ground at 350+ km/h
    this.chassisBody.addShape(
      new CANNON.Box(new CANNON.Vec3(width * 0.44, height * 0.18, length * 0.44)),
      new CANNON.Vec3(0, 0.44, 0)
    );

    const groundY = sampleTerrainHeight(spawnX, spawnZ);
    this.terrainGroundBody.position.set(spawnX, groundY, spawnZ);
    this.terrainGroundBody.updateAABB();
    this.chassisBody.position.set(spawnX, groundY + wheelRadius + spec.physics.suspensionRestLength + 0.05, spawnZ);
    this.chassisBody.quaternion.setFromEuler(0, headingRad, 0);

    this.chassisBody.addEventListener('collide', (e: { contact: CANNON.ContactEquation }) => {
      const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (impact > 4.5 && e.contact.bj !== this.terrainGroundBody && e.contact.bi !== this.terrainGroundBody) {
        this.lastImpactImpulse = Math.max(this.lastImpactImpulse, impact);
        this.damagePercent = Math.min(100, this.damagePercent + impact * 0.85);
      }
    });

    // RaycastVehicle with 4 real physical wheels
    this.vehicle = new CANNON.RaycastVehicle({
      chassisBody: this.chassisBody,
      indexRightAxis: 0,
      indexUpAxis: 1,
      indexForwardAxis: 2,
    });

    // Clamp suspension stiffness into numerically stable range (24..44) for rock-solid 400 km/h stability
    const stiffness = Math.min(44, Math.max(24, spec.physics.suspensionStiffness * (1 + upgrades.suspension * 0.04)));
    const restLen = Math.max(0.28, spec.physics.suspensionRestLength);
    const grip = spec.physics.frictionSlip * (1 + upgrades.tires * 0.11);

    const wheelOptions = {
      radius: wheelRadius,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      suspensionStiffness: stiffness,
      suspensionRestLength: restLen,
      frictionSlip: grip,
      dampingRelaxation: Math.max(3.2, spec.physics.dampingRelaxation * (1 + upgrades.suspension * 0.05)),
      dampingCompression: Math.max(4.4, spec.physics.dampingCompression * (1 + upgrades.suspension * 0.05)),
      maxSuspensionForce: effectiveMass * 75,
      rollInfluence: Math.max(0.03, Math.min(0.14, spec.physics.rollInfluence * (1 - upgrades.suspension * 0.07))),
      axleLocal: new CANNON.Vec3(-1, 0, 0),
      chassisConnectionPointLocal: new CANNON.Vec3(),
      maxSuspensionTravel: 0.34,
      customSlidingRotationalSpeed: -30,
      useCustomSlidingRotationalSpeed: true,
    };

    const halfTrack = trackWidth * 0.5;
    const halfBase = wheelbase * 0.5;
    const connY = 0.05;

    const points: Array<[number, number, number]> = [
      [-halfTrack, connY, halfBase],   // 0: FL
      [halfTrack, connY, halfBase],    // 1: FR
      [-halfTrack, connY, -halfBase],  // 2: RL
      [halfTrack, connY, -halfBase],   // 3: RR
    ];

    for (const [x, y, z] of points) {
      this.vehicle.addWheel({
        ...wheelOptions,
        chassisConnectionPointLocal: new CANNON.Vec3(x, y, z),
      });
    }

    this.vehicle.addToWorld(this.world);
  }

  public addStaticBoxCollider(x: number, y: number, z: number, hx: number, hy: number, hz: number): CANNON.Body {
    const body = new CANNON.Body({
      mass: 0,
      shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)),
      position: new CANNON.Vec3(x, y, z),
    });
    this.world.addBody(body);
    this.obstacleBodies.push(body);
    return body;
  }

  public clearStaticColliders(): void {
    for (const b of this.obstacleBodies) {
      this.world.removeBody(b);
    }
    this.obstacleBodies = [];
  }

  public resetAt(x: number, z: number, headingRad = 0): void {
    const y = sampleTerrainHeight(x, z);
    this.terrainGroundBody.position.set(x, y, z);
    this.terrainGroundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.terrainGroundBody.updateAABB();
    this.chassisBody.position.set(x, y + this.spec.dimensions.wheelRadius + this.spec.physics.suspensionRestLength + 0.05, z);
    this.chassisBody.velocity.set(0, 0, 0);
    this.chassisBody.angularVelocity.set(0, 0, 0);
    this.chassisBody.quaternion.setFromEuler(0, headingRad, 0);
    this.gear = 0;
    this.rpm = 1000;
    this.damagePercent = 0;
  }

  public step(
    dt: number,
    input: VehicleInput,
    weather: WeatherType,
    transmission: TransmissionMode
  ): VehiclePhysicsSnapshot {
    const clampedDt = Math.min(dt, 1 / 30);
    this.lastImpactImpulse = 0;

    // Align infinite ground plane smoothly to local terrain height & surface normal under car
    const px = this.chassisBody.position.x;
    const pz = this.chassisBody.position.z;
    const eps = 2.0;
    const hC = sampleTerrainHeight(px, pz);
    const hX = sampleTerrainHeight(px + eps, pz);
    const hZ = sampleTerrainHeight(px, pz + eps);

    // Surface normal of terrain at (px, pz)
    const nx = hC - hX;
    const ny = eps;
    const nz = hC - hZ;
    const invLen = 1 / Math.hypot(nx, ny, nz);
    const nVec = new CANNON.Vec3(nx * invLen, ny * invLen, nz * invLen);
    // CANNON.Plane local normal is (0, 0, 1); rotate (0, 0, 1) -> nVec so infinite plane lies flush on terrain slope!
    const q = new CANNON.Quaternion();
    q.setFromVectors(new CANNON.Vec3(0, 0, 1), nVec);
    this.terrainGroundBody.quaternion.copy(q);
    this.terrainGroundBody.position.set(px, hC, pz);
    this.terrainGroundBody.updateAABB();

    // Local forward & lateral velocities
    const forwardWorld = new CANNON.Vec3(0, 0, 1);
    const rightWorld = new CANNON.Vec3(1, 0, 0);
    this.chassisBody.quaternion.vmult(forwardWorld, forwardWorld);
    this.chassisBody.quaternion.vmult(rightWorld, rightWorld);

    const forwardSpeedMs = this.chassisBody.velocity.dot(forwardWorld);
    const lateralSpeedMs = this.chassisBody.velocity.dot(rightWorld);
    const speedKmh = Math.abs(forwardSpeedMs) * 3.6;

    // Effective upgraded parameters (all 8 tuning categories)
    const upgEngine = this.upgrades.engine ?? 0;
    const upgAccel = this.upgrades.acceleration ?? 0;
    const upgBrakes = this.upgrades.brakes ?? 0;
    const upgHandling = this.upgrades.handling ?? 0;
    const upgTires = this.upgrades.tires ?? 0;
    const upgTrans = this.upgrades.transmission ?? 0;
    const upgNitro = this.upgrades.nitro ?? 0;

    const maxSpeedKmh =
      this.spec.physics.maxSpeedKmh *
      (1 + upgEngine * 0.055 + upgAccel * 0.025 + upgTrans * 0.015);
    const engineMultiplier =
      1 + upgEngine * 0.10 + upgAccel * 0.11;
    const brakeForce = this.spec.physics.maxBrakeForce * (1 + upgBrakes * 0.14);

    // Surface & Weather traction calculation
    const surface = getSurfaceAtPosition(px, pz);
    const rawSurfaceGrip = SURFACE_FRICTION[surface] ?? 1.0;
    // Off-road capability recovers traction on dirt/sand/snow
    const offroadCompensation =
      rawSurfaceGrip < 1.0
        ? rawSurfaceGrip + (1 - rawSurfaceGrip) * this.spec.physics.offroadCapability * 0.68
        : 1.0;
    const weatherGrip = WEATHER_FRICTION[weather] ?? 1.0;
    const baseTireGrip =
      this.spec.physics.frictionSlip *
      (1 + upgTires * 0.11 + upgHandling * 0.05) *
      offroadCompensation *
      weatherGrip;

    // Apply traction per wheel; drop rear traction during handbrake for authentic drift
    for (let i = 0; i < 4; i++) {
      const isRear = i >= 2;
      this.vehicle.wheelInfos[i].frictionSlip = isRear && input.handbrake ? baseTireGrip * 0.34 : baseTireGrip;
    }

    // Speed-sensitive steering smoothing (enhanced by Handling upgrade)
    const speedSteerFactor = Math.max(0.28, 1 - (speedKmh / (maxSpeedKmh * 1.15)) * (0.68 - upgHandling * 0.03));
    const targetSteer = input.steer * (this.spec.physics.maxSteerRad * (1 + upgHandling * 0.03)) * speedSteerFactor;
    this.currentSteer += (targetSteer - this.currentSteer) * Math.min(1, clampedDt * (11 + upgHandling * 1.2));
    this.vehicle.setSteeringValue(this.currentSteer, 0);
    this.vehicle.setSteeringValue(this.currentSteer, 1);

    // Gearbox logic (Automatic & Manual) with explicit Reverse pedal & Neutral idle
    this.shiftCooldown = Math.max(0, this.shiftCooldown - clampedDt);
    const shiftDelay = Math.max(0.06, 0.22 - upgTrans * 0.03);
    const revPedal = Math.max(0, Math.min(1, input.reverse ?? 0));
    const reversing =
      (revPedal > 0.1 && forwardSpeedMs < 2.0) ||
      (transmission === 'auto' && input.brake > 0.15 && input.throttle < 0.05 && forwardSpeedMs <= 0.6);

    if (transmission === 'manual') {
      if (input.shiftUp && this.shiftCooldown <= 0 && this.gear < 6) {
        this.gear = this.gear === -1 ? 1 : this.gear + 1;
        this.shiftCooldown = shiftDelay;
      }
      if (input.shiftDown && this.shiftCooldown <= 0 && this.gear > -1) {
        this.gear = this.gear === 1 ? -1 : this.gear - 1;
        this.shiftCooldown = shiftDelay;
      }
    } else {
      if (reversing) {
        this.gear = -1;
      } else if (input.throttle < 0.05 && speedKmh < 1.2 && revPedal < 0.1) {
        this.gear = 0; // Neutral at standstill
      } else {
        if (this.gear < 1) this.gear = 1;
        const speedNorm = speedKmh / Math.max(120, maxSpeedKmh);
        const autoGear = Math.min(6, Math.max(1, Math.floor(speedNorm * 6) + 1));
        if (autoGear !== this.gear && this.shiftCooldown <= 0) {
          this.gear = autoGear;
          this.shiftCooldown = shiftDelay;
        }
      }
    }

    // Nitro system (only boosts forward)
    const nitroDrainRate = 24 - upgNitro * 2.2;
    const nitroRechargeRate = 4.5 + upgNitro * 1.4;
    const nitroActive = input.nitro && this.nitro > 3 && input.throttle > 0.1 && !reversing;
    if (nitroActive) {
      this.nitro = Math.max(0, this.nitro - nitroDrainRate * clampedDt);
    } else {
      this.nitro = Math.min(100, this.nitro + nitroRechargeRate * clampedDt);
    }

    // Engine & Brake Forces
    const gearRatio = this.gear === -1 ? 2.8 : GEAR_RATIOS[Math.max(0, Math.min(5, Math.max(1, this.gear) - 1))];
    const speedLimitBoost = nitroActive ? 1.16 : 1.0;
    const effectiveMaxSpeed = maxSpeedKmh * speedLimitBoost * (offroadCompensation < 0.8 ? 0.84 : 1.0);
    const speedHeadroom = Math.max(0, 1 - Math.pow(speedKmh / Math.max(60, effectiveMaxSpeed), 2.2));

    let driveForce = 0;
    let appliedBrake = 0;

    if (reversing || (transmission === 'manual' && this.gear === -1)) {
      const revInput = revPedal > 0.1 ? revPedal : transmission === 'manual' ? input.throttle : input.brake;
      driveForce = -revInput * this.spec.physics.maxEngineForce * 0.58 * (speedKmh < 58 ? 1 : 0);
      appliedBrake = input.throttle > 0.1 && forwardSpeedMs < -0.5 ? brakeForce : 0;
    } else if (revPedal > 0.1 && forwardSpeedMs >= 2.0) {
      // Pressing reverse while moving forward rapidly brakes first before shifting into reverse
      driveForce = 0;
      appliedBrake = brakeForce * 1.1;
    } else {
      driveForce =
        input.throttle *
        this.spec.physics.maxEngineForce *
        engineMultiplier *
        (0.68 + gearRatio * 0.26) *
        speedHeadroom;
      appliedBrake = input.brake * brakeForce;
    }

    // Cap peak wheel drive force proportionally to mass & grip so maxed hypercars launch hard (~1.6G) without doing backflips
    const maxStableForce = this.chassisBody.mass * 16.5 * (1 + upgTires * 0.05);
    driveForce = Math.max(-maxStableForce * 0.6, Math.min(maxStableForce, driveForce));

    // Apply drivetrain distribution (FWD / RWD / AWD)
    // Verified mathematically in cannon-es: with indexForwardAxis=2 & axleLocal=(-1,0,0),
    // NEGATIVE applyEngineForce accelerates the chassis strictly FORWARD along +Z,
    // and POSITIVE applyEngineForce moves the chassis BACKWARD along -Z.
    const fForce = -driveForce;
    const dtType = this.spec.physics.drivetrain;
    const frontShare = dtType === 'FWD' ? 0.5 : dtType === 'AWD' ? 0.25 : 0;
    const rearShare = dtType === 'RWD' ? 0.5 : dtType === 'AWD' ? 0.25 : 0;

    this.vehicle.applyEngineForce(fForce * frontShare * 2, 0);
    this.vehicle.applyEngineForce(fForce * frontShare * 2, 1);
    this.vehicle.applyEngineForce(fForce * rearShare * 2, 2);
    this.vehicle.applyEngineForce(fForce * rearShare * 2, 3);

    const rearBrake = input.handbrake ? brakeForce * 1.45 : appliedBrake * 0.85;
    this.vehicle.setBrake(appliedBrake, 0);
    this.vehicle.setBrake(appliedBrake, 1);
    this.vehicle.setBrake(rearBrake, 2);
    this.vehicle.setBrake(rearBrake, 3);

    // Nitro thrust force applied at chassis center of mass (relativePoint = 0,0,0 in cannon-es!)
    if (nitroActive) {
      const boostN = Math.min(this.chassisBody.mass * 12, this.spec.physics.nitroForce * (1 + this.upgrades.nitro * 0.14));
      const flatFwd = new CANNON.Vec3(forwardWorld.x, 0, forwardWorld.z);
      if (flatFwd.lengthSquared() > 1e-4) flatFwd.normalize();
      this.chassisBody.applyForce(flatFwd.scale(boostN), new CANNON.Vec3(0, 0, 0));
    }

    // Progressive aerodynamic downforce applied at center of mass (relativePoint = 0,0,0)
    if (speedKmh > 65) {
      const downforce = Math.min(this.chassisBody.mass * 4.2, speedKmh * speedKmh * 0.035);
      this.chassisBody.applyForce(new CANNON.Vec3(0, -downforce, 0), new CANNON.Vec3(0, 0, 0));
    }

    // Step physics world
    this.world.step(1 / 60, clampedDt, 3);

    // Anti-wheelie / anti-flip stabilization damper (preserves authentic body roll & hill pitch without cartwheeling)
    this.chassisBody.angularVelocity.x *= 0.84;
    this.chassisBody.angularVelocity.z *= 0.86;

    // Keep car inside open-world boundaries (-1960..1960)
    const bound = 1960;
    if (Math.abs(this.chassisBody.position.x) > bound) {
      this.chassisBody.position.x = Math.sign(this.chassisBody.position.x) * bound;
      this.chassisBody.velocity.x *= -0.4;
    }
    if (Math.abs(this.chassisBody.position.z) > bound) {
      this.chassisBody.position.z = Math.sign(this.chassisBody.position.z) * bound;
      this.chassisBody.velocity.z *= -0.4;
    }
    // Safety floor prevents ever falling beneath heightmap
    const floorY = sampleTerrainHeight(this.chassisBody.position.x, this.chassisBody.position.z) + this.spec.dimensions.wheelRadius * 0.7;
    if (this.chassisBody.position.y < floorY) {
      this.chassisBody.position.y = floorY;
      if (this.chassisBody.velocity.y < 0) this.chassisBody.velocity.y = 0;
    }

    // Compute RPM & Drift state
    const gearMinKmh = this.gear <= 1 ? 0 : ((this.gear - 1) / 6) * maxSpeedKmh * 0.82;
    const gearMaxKmh = Math.max(45, (Math.max(1, this.gear) / 6) * maxSpeedKmh);
    const gearFrac = Math.max(0, Math.min(1, (speedKmh - gearMinKmh) / Math.max(25, gearMaxKmh - gearMinKmh)));
    const targetRpm = 950 + (gearFrac * 0.82 + input.throttle * 0.18) * (this.maxRpm - 950);
    this.rpm += (targetRpm - this.rpm) * Math.min(1, clampedDt * 9);

    const slipRatio = Math.abs(lateralSpeedMs) / Math.max(4, Math.abs(forwardSpeedMs));
    const groundedWheels = this.vehicle.wheelInfos.filter((w) => w.isInContact).length;
    const airborne = groundedWheels === 0;
    const isDrifting = !airborne && speedKmh > 32 && (slipRatio > 0.24 || (input.handbrake && Math.abs(lateralSpeedMs) > 3.2));
    const driftRatePerSec = isDrifting ? Math.round((Math.abs(lateralSpeedMs) * 18 + speedKmh * 2.2) * (1 + slipRatio)) : 0;

    // Wheel spin delta for GLB models whose wheels rotate locally
    const wheelSpinDelta = (forwardSpeedMs / Math.max(0.25, this.spec.dimensions.wheelRadius)) * clampedDt;
    this.wheelSpinAngle += wheelSpinDelta;

    return {
      speedKmh,
      forwardSpeedMs,
      rpm: Math.round(this.rpm),
      maxRpm: this.maxRpm,
      gear: this.gear,
      nitro: this.nitro,
      isDrifting,
      driftRatePerSec,
      damagePercent: this.damagePercent,
      surface,
      airborne,
      steeringAngle: this.currentSteer,
      braking: appliedBrake > 4 || input.handbrake,
      reversing,
      nitroActive,
      lastImpactImpulse: this.lastImpactImpulse,
      wheelSpinDelta,
    };
  }
}
