import * as THREE from 'three';
import { sampleTerrainHeight } from '../data/biomes';
import { getDefaultCustomization, VEHICLES } from '../data/vehicles';
import { AssetManager } from './AssetManager';
import { buildVehicleRig, BuiltVehicleRig } from './VehicleBuilder';

export interface AIRacerInstance {
  id: string;
  name: string;
  vehicleId: string;
  vehicleName: string;
  rig: BuiltVehicleRig;
  badge: THREE.Sprite;
  pos: THREE.Vector3;
  heading: number;
  speedMs: number;
  maxSpeedMs: number;
  waypointIndex: number;
  lap: number;
  finished: boolean;
  finishTimeSec?: number;
  laneOffset: number;
  skillFactor: number;
}

const AI_NAMES = [
  'Zain [AI]', 'Bilal [AI]', 'Omar [AI]', 'Hina [AI]', 'Kamil [AI]', 'Lina [AI]',
  'Farhan [AI]', 'Sana [AI]', 'Tarek [AI]', 'Maya [AI]', 'Rami [AI]', 'Noor [AI]',
  'Dante [AI]', 'Yuki [AI]', 'Viktor [AI]', 'Chloe [AI]', 'Hassan [AI]', 'Aria [AI]',
];

function createAIBadge(text: string, isBoss = false): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = isBoss ? 'rgba(185, 28, 28, 0.88)' : 'rgba(15, 23, 42, 0.82)';
  ctx.roundRect(8, 8, 240, 48, 12);
  ctx.fill();
  ctx.strokeStyle = isBoss ? '#facc15' : '#38bdf8';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.8, 0.95, 1);
  sprite.position.set(0, 2.35, 0);
  return sprite;
}

export class AIOpponentManager {
  public racers: AIRacerInstance[] = [];
  private container = new THREE.Group();
  private waypoints: Array<[number, number]> = [];
  private totalLaps = 1;

  constructor(scene: THREE.Scene) {
    scene.add(this.container);
  }

  public spawnRacers(
    count: number,
    waypoints: Array<[number, number]>,
    laps: number,
    difficulty: number,
    assets: AssetManager,
    maxAllowedAI: number,
    bossName?: string
  ): void {
    this.clear();
    this.waypoints = waypoints;
    this.totalLaps = laps;
    const actualCount = Math.max(0, Math.min(count, maxAllowedAI, 18));
    if (actualCount === 0 || waypoints.length < 2) return;

    const p0 = waypoints[0];
    const p1 = waypoints[1];
    const baseHeading = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
    const forwardX = Math.sin(baseHeading);
    const forwardZ = Math.cos(baseHeading);
    const rightX = Math.cos(baseHeading);
    const rightZ = -Math.sin(baseHeading);

    // Use preloaded realistic PBR CC0 GLB vehicles for the AI grid (zero toy models, smooth multi-car FPS)
    const preloadedAiIds = new Set([
      'mobeen-gt-hatch',
      'valkyrie-78-classic',
      'khyber-trail-suv',
      'dominator-v8-muscle',
      'huracan-v10-supercar',
      'alpine-wrc-rally',
      'ferrari-458-italia',
    ]);
    const aiPool = VEHICLES.filter((v) => preloadedAiIds.has(v.id));

    for (let i = 0; i < actualCount; i++) {
      const spec = bossName && i === 0 ? aiPool[aiPool.length - 1] : aiPool[(i * 2 + 1) % aiPool.length];
      const cust = getDefaultCustomization(spec);
      const rig = buildVehicleRig(spec, cust, assets, undefined, false);

      const label = bossName && i === 0 ? `${bossName.replace('Rival Boss: ', '')} [AI BOSS]` : AI_NAMES[i % AI_NAMES.length];
      const badge = createAIBadge(label, Boolean(bossName && i === 0));
      rig.root.add(badge);

      // Grid placement behind/beside start line
      const row = Math.floor((i + 1) / 2);
      const col = (i + 1) % 2 === 0 ? -1 : 1;
      const sx = p0[0] - forwardX * (row * 9.5 + 4) + rightX * (col * 3.4);
      const sz = p0[1] - forwardZ * (row * 9.5 + 4) + rightZ * (col * 3.4);
      const sy = sampleTerrainHeight(sx, sz) + spec.dimensions.wheelRadius + 0.25;

      rig.root.position.set(sx, sy, sz);
      rig.root.rotation.y = baseHeading;
      this.container.add(rig.root);

      const skill = difficulty * (0.86 + ((i * 17) % 24) * 0.01);
      const maxSpeedMs = ((spec.physics.maxSpeedKmh * skill) / 3.6) * 0.85;

      this.racers.push({
        id: `ai-${i + 1}`,
        name: label,
        vehicleId: spec.id,
        vehicleName: spec.name,
        rig,
        badge,
        pos: new THREE.Vector3(sx, sy, sz),
        heading: baseHeading,
        speedMs: 0,
        maxSpeedMs,
        waypointIndex: 1 % waypoints.length,
        lap: 1,
        finished: false,
        laneOffset: ((i % 3) - 1) * 3.2,
        skillFactor: skill,
      });
    }
  }

  public update(dt: number, raceActive: boolean, elapsedSec: number, playerPos: THREE.Vector3, nightMode: boolean): void {
    if (!raceActive || this.waypoints.length < 2) return;
    const clampedDt = Math.min(dt, 0.05);

    for (let i = 0; i < this.racers.length; i++) {
      const ai = this.racers[i];
      if (ai.finished) {
        ai.speedMs = Math.max(0, ai.speedMs - 14 * clampedDt);
      } else {
        const wp = this.waypoints[ai.waypointIndex];
        const nextWp = this.waypoints[(ai.waypointIndex + 1) % this.waypoints.length];
        const tx = wp[0] + Math.cos(ai.heading) * ai.laneOffset;
        const tz = wp[1] - Math.sin(ai.heading) * ai.laneOffset;

        const dx = tx - ai.pos.x;
        const dz = tz - ai.pos.z;
        const dist = Math.hypot(dx, dz);

        const desiredHeading = Math.atan2(dx, dz);
        let diff = desiredHeading - ai.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;

        // Avoid colliding with player or other AI cars (overtaking sway)
        const pdx = ai.pos.x - playerPos.x;
        const pdz = ai.pos.z - playerPos.z;
        if (Math.hypot(pdx, pdz) < 5.2) {
          diff += pdx * Math.cos(ai.heading) - pdz * Math.sin(ai.heading) > 0 ? 0.25 : -0.25;
        }

        ai.heading += Math.max(-2.6 * clampedDt, Math.min(2.6 * clampedDt, diff * 3.8 * clampedDt));

        // Corner braking lookahead
        const upcomingAngle = Math.abs(Math.atan2(nextWp[0] - wp[0], nextWp[1] - wp[1]) - desiredHeading);
        const cornerSlowdown = Math.abs(diff) > 0.45 || (dist < 40 && upcomingAngle > 0.8) ? 0.55 : 1.0;
        const targetSpeed = ai.maxSpeedMs * cornerSlowdown;

        if (ai.speedMs < targetSpeed) {
          ai.speedMs = Math.min(targetSpeed, ai.speedMs + 16 * ai.skillFactor * clampedDt);
        } else {
          ai.speedMs = Math.max(targetSpeed, ai.speedMs - 24 * clampedDt);
        }

        // Advance checkpoint
        if (dist < 24) {
          ai.waypointIndex++;
          if (ai.waypointIndex >= this.waypoints.length) {
            if (ai.lap >= this.totalLaps) {
              ai.finished = true;
              ai.finishTimeSec = elapsedSec;
            } else {
              ai.lap++;
              ai.waypointIndex = 0;
            }
          }
        }
      }

      ai.pos.x += Math.sin(ai.heading) * ai.speedMs * clampedDt;
      ai.pos.z += Math.cos(ai.heading) * ai.speedMs * clampedDt;
      const groundY = sampleTerrainHeight(ai.pos.x, ai.pos.z);
      ai.pos.y = groundY + 0.58;

      ai.rig.root.position.copy(ai.pos);
      ai.rig.root.rotation.set(0, ai.heading, 0);
      ai.rig.setLightsState(nightMode, ai.speedMs < 8, false, ai.speedMs > 55);

      // Spin AI wheels
      for (const w of ai.rig.wheels) {
        w.rotation.x += ai.speedMs * clampedDt * 2.4;
      }
    }
  }

  public getProgressScore(ai: AIRacerInstance): number {
    if (ai.finished) return 1_000_000 - (ai.finishTimeSec ?? 999);
    const wp = this.waypoints[ai.waypointIndex] ?? [0, 0];
    const dist = Math.hypot(wp[0] - ai.pos.x, wp[1] - ai.pos.z);
    return ai.lap * 10000 + ai.waypointIndex * 200 - dist * 0.2;
  }

  public clear(): void {
    for (const r of this.racers) {
      this.container.remove(r.rig.root);
      r.rig.dispose();
      (r.badge.material as THREE.SpriteMaterial).map?.dispose();
      (r.badge.material as THREE.SpriteMaterial).dispose();
    }
    this.racers = [];
  }
}
