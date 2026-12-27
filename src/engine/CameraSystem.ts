import * as THREE from 'three';
import { sampleTerrainHeight } from '../data/biomes';
import { CameraMode } from '../types/game';
import { BuiltVehicleRig } from './VehicleBuilder';

export const CAMERA_MODE_ORDER: CameraMode[] = [
  'chase',
  'close_chase',
  'cockpit',
  'hood',
  'cinematic',
  'free',
];

export const CAMERA_MODE_LABELS: Record<CameraMode, string> = {
  chase: 'Chase Cam',
  close_chase: 'Close Chase',
  cockpit: 'Cockpit Interior',
  hood: 'Hood Cam',
  cinematic: 'Cinematic Cam',
  free: 'Free Orbit',
};

export class CameraSystem {
  public mode: CameraMode = 'chase';
  private currentPos = new THREE.Vector3(0, 4, -8);
  private currentLook = new THREE.Vector3(0, 1, 0);
  private freeYaw = 0;
  private freePitch = 0.25;
  private freeDist = 8.5;
  private cinematicAngle = 0;

  // Cockpit smooth free-look angles (strictly bounded inside cabin — never clips doors/roof/seats)
  private cockpitYawTarget = 0;
  private cockpitPitchTarget = -0.14;
  private cockpitYaw = 0;
  private cockpitPitch = -0.14;

  public cycleMode(): CameraMode {
    const idx = CAMERA_MODE_ORDER.indexOf(this.mode);
    this.mode = CAMERA_MODE_ORDER[(idx + 1) % CAMERA_MODE_ORDER.length];
    if (this.mode === 'cockpit') {
      this.resetCockpitLook();
    }
    return this.mode;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
    if (mode === 'cockpit') {
      this.resetCockpitLook();
    }
  }

  public adjustCockpitLook(deltaX: number, deltaY: number, sensitivity = 1.0): void {
    // Allow full smooth look left (+135°), right (-135°), and back toward rear seats,
    // with pitch clamped (-22°..+16°) so camera stays strictly inside cabin head clearance.
    const maxYaw = (135 * Math.PI) / 180;
    this.cockpitYawTarget = Math.max(
      -maxYaw,
      Math.min(maxYaw, this.cockpitYawTarget - deltaX * 0.0055 * sensitivity)
    );
    this.cockpitPitchTarget = Math.max(
      -0.38,
      Math.min(0.28, this.cockpitPitchTarget - deltaY * 0.004 * sensitivity)
    );
  }

  public setCockpitLookAngles(yawRad: number, pitchRad = -0.14): void {
    const maxYaw = (135 * Math.PI) / 180;
    this.cockpitYawTarget = Math.max(-maxYaw, Math.min(maxYaw, yawRad));
    this.cockpitPitchTarget = Math.max(-0.38, Math.min(0.28, pitchRad));
  }

  public resetCockpitLook(): void {
    this.cockpitYawTarget = 0;
    this.cockpitPitchTarget = -0.14;
  }

  public adjustFreeOrbit(deltaX: number, deltaY: number, deltaZoom = 0): void {
    this.freeYaw -= deltaX * 0.006;
    this.freePitch = Math.max(0.06, Math.min(1.25, this.freePitch + deltaY * 0.005));
    this.freeDist = Math.max(3.8, Math.min(18, this.freeDist + deltaZoom * 0.01));
  }

  public snapToVehicle(camera: THREE.PerspectiveCamera, carPos: THREE.Vector3, carQuat: THREE.Quaternion): void {
    const back = new THREE.Vector3(0, 2.8, -7.8).applyQuaternion(carQuat).add(carPos);
    this.currentPos.copy(back);
    this.currentLook.copy(carPos).add(new THREE.Vector3(0, 1.0, 0));
    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
  }

  public update(
    camera: THREE.PerspectiveCamera,
    carPos: THREE.Vector3,
    carQuat: THREE.Quaternion,
    speedKmh: number,
    rig: BuiltVehicleRig,
    dt: number
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    const speedFactor = Math.min(1, speedKmh / 280);

    // Toggle full 3D cockpit rig vs exterior hull seamlessly with zero clipping
    const isCockpit = this.mode === 'cockpit';
    rig.setCockpitMode(isCockpit);

    // Strict near clipping plane: 0.05 in Cockpit so steering wheel, hands & gauges never clip
    const desiredNear = isCockpit ? 0.05 : 0.15;
    if (Math.abs(camera.near - desiredNear) > 0.001) {
      camera.near = desiredNear;
    }

    const targetFov = isCockpit ? 78 + speedFactor * 5 : 60 + speedFactor * 16;
    camera.fov += (targetFov - camera.fov) * Math.min(1, clampedDt * 6);
    camera.updateProjectionMatrix();

    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(carQuat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(carQuat);

    if (isCockpit) {
      // Strictly follow child cockpitSocket inside chassisVisual so camera NEVER sinks into ground or escapes cabin
      rig.chassisVisual.updateMatrixWorld(true);
      const worldEye = new THREE.Vector3();
      rig.cockpitSocket.getWorldPosition(worldEye);

      // Smoothly interpolate cockpit free-look yaw & pitch
      this.cockpitYaw += (this.cockpitYawTarget - this.cockpitYaw) * Math.min(1, clampedDt * 12);
      this.cockpitPitch += (this.cockpitPitchTarget - this.cockpitPitch) * Math.min(1, clampedDt * 12);

      // Build local forward look direction rotated by cockpit free-look yaw/pitch inside chassis frame
      const localDir = new THREE.Vector3(
        Math.sin(this.cockpitYaw) * Math.cos(this.cockpitPitch),
        Math.sin(this.cockpitPitch),
        Math.cos(this.cockpitYaw) * Math.cos(this.cockpitPitch)
      );
      const worldDir = localDir.applyQuaternion(carQuat);
      const worldUp = up.clone();

      camera.up.copy(worldUp);
      camera.position.copy(worldEye);
      camera.lookAt(worldEye.clone().addScaledVector(worldDir, 20));
      return;
    }

    // Restore standard world-up for exterior camera modes
    camera.up.set(0, 1, 0);

    if (this.mode === 'hood') {
      const worldHood = rig.hoodAnchor.clone().applyQuaternion(carQuat).add(carPos);
      const lookAt = worldHood.clone().addScaledVector(forward, 32).addScaledVector(up, -0.25);
      camera.position.copy(worldHood);
      camera.lookAt(lookAt);
      return;
    }

    let desiredPos = new THREE.Vector3();
    let desiredLook = carPos.clone().add(new THREE.Vector3(0, 1.05, 0));

    if (this.mode === 'chase' || this.mode === 'close_chase') {
      const dist = this.mode === 'close_chase' ? 5.0 + speedFactor * 0.9 : 7.4 + speedFactor * 1.7;
      const height = this.mode === 'close_chase' ? 2.05 : 2.85 + speedFactor * 0.35;
      const flatForward = new THREE.Vector3(forward.x, 0, forward.z);
      if (flatForward.lengthSq() < 1e-4) flatForward.set(0, 0, 1);
      flatForward.normalize();
      desiredPos
        .copy(carPos)
        .addScaledVector(flatForward, -dist)
        .add(new THREE.Vector3(0, height, 0));
      desiredLook.copy(carPos).addScaledVector(flatForward, 6.8).add(new THREE.Vector3(0, 1.0, 0));
    } else if (this.mode === 'cinematic') {
      this.cinematicAngle += clampedDt * 0.35;
      const r = 9.2 + Math.sin(this.cinematicAngle * 0.7) * 2.4;
      desiredPos.set(
        carPos.x + Math.sin(this.cinematicAngle) * r,
        carPos.y + 2.3 + Math.cos(this.cinematicAngle * 1.2) * 1.0,
        carPos.z + Math.cos(this.cinematicAngle) * r
      );
      desiredLook.copy(carPos).add(new THREE.Vector3(0, 0.9, 0));
    } else {
      const horiz = Math.cos(this.freePitch) * this.freeDist;
      desiredPos.set(
        carPos.x + Math.sin(this.freeYaw) * horiz,
        carPos.y + Math.sin(this.freePitch) * this.freeDist + 0.8,
        carPos.z + Math.cos(this.freeYaw) * horiz
      );
      desiredLook.copy(carPos).add(new THREE.Vector3(0, 0.9, 0));
    }

    // Terrain collision avoidance so exterior camera never clips underground
    const minGroundY = sampleTerrainHeight(desiredPos.x, desiredPos.z) + 0.85;
    if (desiredPos.y < minGroundY) desiredPos.y = minGroundY;

    const smooth = this.mode === 'free' ? 14 : 7.5;
    this.currentPos.lerp(desiredPos, Math.min(1, clampedDt * smooth));
    this.currentLook.lerp(desiredLook, Math.min(1, clampedDt * 11));

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
  }
}
