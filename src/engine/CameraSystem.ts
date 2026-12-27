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

  public cycleMode(): CameraMode {
    const idx = CAMERA_MODE_ORDER.indexOf(this.mode);
    this.mode = CAMERA_MODE_ORDER[(idx + 1) % CAMERA_MODE_ORDER.length];
    return this.mode;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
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
    const targetFov = this.mode === 'cockpit' ? 68 + speedFactor * 8 : 60 + speedFactor * 18;
    camera.fov += (targetFov - camera.fov) * Math.min(1, clampedDt * 6);
    camera.updateProjectionMatrix();

    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(carQuat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(carQuat);

    if (this.mode === 'cockpit') {
      const worldEye = rig.cockpitAnchor.clone().applyQuaternion(carQuat).add(carPos);
      const lookAt = worldEye.clone().addScaledVector(forward, 25).addScaledVector(up, -0.5);
      camera.position.copy(worldEye);
      camera.lookAt(lookAt);
      return;
    }

    if (this.mode === 'hood') {
      const worldHood = rig.hoodAnchor.clone().applyQuaternion(carQuat).add(carPos);
      const lookAt = worldHood.clone().addScaledVector(forward, 32).addScaledVector(up, -0.3);
      camera.position.copy(worldHood);
      camera.lookAt(lookAt);
      return;
    }

    let desiredPos = new THREE.Vector3();
    let desiredLook = carPos.clone().add(new THREE.Vector3(0, 1.05, 0));

    if (this.mode === 'chase' || this.mode === 'close_chase') {
      const dist = this.mode === 'close_chase' ? 5.1 + speedFactor * 0.9 : 7.6 + speedFactor * 1.8;
      const height = this.mode === 'close_chase' ? 2.05 : 2.9 + speedFactor * 0.4;
      const flatForward = new THREE.Vector3(forward.x, 0, forward.z).normalize();
      desiredPos
        .copy(carPos)
        .addScaledVector(flatForward, -dist)
        .add(new THREE.Vector3(0, height, 0));
      desiredLook.copy(carPos).addScaledVector(flatForward, 6.5).add(new THREE.Vector3(0, 1.0, 0));
    } else if (this.mode === 'cinematic') {
      this.cinematicAngle += clampedDt * 0.35;
      const r = 9.5 + Math.sin(this.cinematicAngle * 0.7) * 2.5;
      desiredPos.set(
        carPos.x + Math.sin(this.cinematicAngle) * r,
        carPos.y + 2.4 + Math.cos(this.cinematicAngle * 1.2) * 1.1,
        carPos.z + Math.cos(this.cinematicAngle) * r
      );
      desiredLook.copy(carPos).add(new THREE.Vector3(0, 0.9, 0));
    } else {
      // Free orbit
      const horiz = Math.cos(this.freePitch) * this.freeDist;
      desiredPos.set(
        carPos.x + Math.sin(this.freeYaw) * horiz,
        carPos.y + Math.sin(this.freePitch) * this.freeDist + 0.8,
        carPos.z + Math.cos(this.freeYaw) * horiz
      );
      desiredLook.copy(carPos).add(new THREE.Vector3(0, 0.9, 0));
    }

    // Terrain collision avoidance so camera never clips underground
    const minGroundY = sampleTerrainHeight(desiredPos.x, desiredPos.z) + 0.85;
    if (desiredPos.y < minGroundY) desiredPos.y = minGroundY;

    const smooth = this.mode === 'free' ? 14 : 7.5;
    this.currentPos.lerp(desiredPos, Math.min(1, clampedDt * smooth));
    this.currentLook.lerp(desiredLook, Math.min(1, clampedDt * 11));

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
  }
}
