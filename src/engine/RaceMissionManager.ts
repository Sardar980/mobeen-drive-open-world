import * as THREE from 'three';
import { sampleTerrainHeight } from '../data/biomes';
import { ActiveRaceState, MissionDef, RaceResultSummary, RemoteVehiclePacket } from '../types/game';
import { AIOpponentManager } from './AIOpponentManager';
import { VehiclePhysicsSnapshot } from './VehiclePhysics';

export class RaceMissionManager {
  public state: ActiveRaceState = {
    active: false,
    mode: 'free_drive',
    title: 'Free Drive',
    phase: 'racing',
    countdownValue: 0,
    elapsedSec: 0,
    lap: 1,
    totalLaps: 1,
    checkpointIndex: 0,
    totalCheckpoints: 0,
    position: 1,
    totalRacers: 1,
    bestLapSec: 0,
    currentLapStartSec: 0,
    cargoIntegrity: 100,
    maxJumpMeters: 0,
    maxSpeedHitKmh: 0,
    driftScoreTotal: 0,
    claimToken: '',
  };

  private checkpointVisual = new THREE.Group();
  private gateMesh: THREE.Mesh;
  private beaconMesh: THREE.Mesh;
  private nextGateMesh: THREE.Mesh;
  private waypoints: Array<[number, number]> = [];
  private airborneStartPos: THREE.Vector3 | null = null;
  private lastCountdownInt = 4;

  constructor(scene: THREE.Scene) {
    const gateGeo = new THREE.TorusGeometry(8.5, 0.45, 10, 28, Math.PI);
    const gateMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    this.gateMesh = new THREE.Mesh(gateGeo, gateMat);

    const beaconGeo = new THREE.CylinderGeometry(0.4, 2.2, 48, 10, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    this.beaconMesh.position.y = 24;

    const nextGeo = new THREE.RingGeometry(4.5, 6.2, 20);
    nextGeo.rotateX(-Math.PI / 2);
    const nextMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
    this.nextGateMesh = new THREE.Mesh(nextGeo, nextMat);

    this.checkpointVisual.add(this.gateMesh, this.beaconMesh, this.nextGateMesh);
    this.checkpointVisual.visible = false;
    scene.add(this.checkpointVisual);
  }

  public startFreeDrive(): void {
    this.waypoints = [];
    this.checkpointVisual.visible = false;
    this.state = {
      active: false,
      mode: 'free_drive',
      title: 'Open World Free Drive',
      phase: 'racing',
      countdownValue: 0,
      elapsedSec: 0,
      lap: 1,
      totalLaps: 1,
      checkpointIndex: 0,
      totalCheckpoints: 0,
      position: 1,
      totalRacers: 1,
      bestLapSec: 0,
      currentLapStartSec: 0,
      cargoIntegrity: 100,
      maxJumpMeters: 0,
      maxSpeedHitKmh: 0,
      driftScoreTotal: 0,
      claimToken: '',
    };
  }

  public startEvent(
    mode: 'mission' | 'quick_race' | 'multiplayer',
    title: string,
    waypoints: Array<[number, number]>,
    laps: number,
    totalRacers: number,
    mission?: MissionDef
  ): void {
    this.waypoints = waypoints;
    this.airborneStartPos = null;
    this.lastCountdownInt = 4;

    this.state = {
      active: true,
      mode,
      mission,
      title,
      phase: 'countdown',
      countdownValue: 3.4,
      elapsedSec: 0,
      timeRemainingSec: mission?.timeLimitSec,
      lap: 1,
      totalLaps: Math.max(1, laps),
      checkpointIndex: 1 % Math.max(1, waypoints.length),
      totalCheckpoints: waypoints.length,
      position: totalRacers,
      totalRacers: Math.max(1, totalRacers),
      bestLapSec: 0,
      currentLapStartSec: 0,
      cargoIntegrity: 100,
      maxJumpMeters: 0,
      maxSpeedHitKmh: 0,
      driftScoreTotal: 0,
      claimToken: `${mode}:${mission?.id ?? 'race'}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
    };
    this.updateGateVisual();
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    phys: VehiclePhysicsSnapshot,
    aiManager: AIOpponentManager,
    remotePlayers: RemoteVehiclePacket[],
    localName: string,
    localVehicleName: string,
    onCountdownBeep: (isGo: boolean) => void
  ): { finishedJustNow: boolean; failedJustNow: boolean } {
    if (!this.state.active || this.state.phase === 'finished' || this.state.phase === 'failed') {
      return { finishedJustNow: false, failedJustNow: false };
    }

    // Countdown sequence 3 -> 2 -> 1 -> GO!
    if (this.state.phase === 'countdown') {
      this.state.countdownValue -= dt;
      const curInt = Math.ceil(this.state.countdownValue);
      if (curInt < this.lastCountdownInt && curInt >= 1 && curInt <= 3) {
        this.lastCountdownInt = curInt;
        onCountdownBeep(false);
      }
      if (this.state.countdownValue <= 0) {
        this.state.phase = 'racing';
        this.state.countdownValue = 0;
        this.state.currentLapStartSec = 0;
        onCountdownBeep(true);
      }
      return { finishedJustNow: false, failedJustNow: false };
    }

    // Racing phase
    this.state.elapsedSec += dt;
    if (this.state.timeRemainingSec !== undefined) {
      this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - dt);
    }

    // Track speed trap, drift score, jump distance, and fragile cargo damage
    this.state.maxSpeedHitKmh = Math.max(this.state.maxSpeedHitKmh, phys.speedKmh);
    if (phys.isDrifting) {
      this.state.driftScoreTotal += Math.round(phys.driftRatePerSec * dt);
    }
    if (this.state.mission?.fragileCargo && phys.lastImpactImpulse > 6) {
      this.state.cargoIntegrity = Math.max(0, this.state.cargoIntegrity - Math.round(phys.lastImpactImpulse * 2.2));
      if (this.state.cargoIntegrity <= 0) {
        this.state.phase = 'failed';
        this.state.failReason = 'Fragile cargo destroyed from heavy impact!';
        return { finishedJustNow: false, failedJustNow: true };
      }
    }

    if (phys.airborne && !this.airborneStartPos) {
      this.airborneStartPos = playerPos.clone();
    } else if (!phys.airborne && this.airborneStartPos) {
      const jumpDist = Math.hypot(playerPos.x - this.airborneStartPos.x, playerPos.z - this.airborneStartPos.z);
      this.state.maxJumpMeters = Math.max(this.state.maxJumpMeters, Math.round(jumpDist));
      this.airborneStartPos = null;
    }

    // Sequential checkpoint validation (prevents shortcuts / false finishes)
    if (this.waypoints.length > 0) {
      const targetWp = this.waypoints[this.state.checkpointIndex];
      const distToGate = Math.hypot(playerPos.x - targetWp[0], playerPos.z - targetWp[1]);
      if (distToGate < 24) {
        this.state.checkpointIndex++;
        if (this.state.checkpointIndex >= this.waypoints.length) {
          const lapTime = this.state.elapsedSec - this.state.currentLapStartSec;
          if (this.state.bestLapSec === 0 || lapTime < this.state.bestLapSec) {
            this.state.bestLapSec = lapTime;
          }
          this.state.currentLapStartSec = this.state.elapsedSec;

          if (this.state.lap >= this.state.totalLaps) {
            // Check special mission target conditions at finish
            const m = this.state.mission;
            if (m?.targetSpeedKmh && this.state.maxSpeedHitKmh < m.targetSpeedKmh) {
              this.state.phase = 'failed';
              this.state.failReason = `Top speed ${Math.round(this.state.maxSpeedHitKmh)} km/h was below target ${m.targetSpeedKmh} km/h.`;
              return { finishedJustNow: false, failedJustNow: true };
            }
            if (m?.targetDriftScore && this.state.driftScoreTotal < m.targetDriftScore) {
              this.state.phase = 'failed';
              this.state.failReason = `Drift score ${this.state.driftScoreTotal} was below target ${m.targetDriftScore}.`;
              return { finishedJustNow: false, failedJustNow: true };
            }
            if (m?.targetJumpMeters && this.state.maxJumpMeters < m.targetJumpMeters) {
              this.state.phase = 'failed';
              this.state.failReason = `Best jump ${this.state.maxJumpMeters}m was below target ${m.targetJumpMeters}m.`;
              return { finishedJustNow: false, failedJustNow: true };
            }
            if (m?.fragileCargo && this.state.cargoIntegrity < 40) {
              this.state.phase = 'failed';
              this.state.failReason = `Cargo integrity (${this.state.cargoIntegrity}%) dropped below 40% minimum.`;
              return { finishedJustNow: false, failedJustNow: true };
            }

            this.completeRace(aiManager, remotePlayers, localName, localVehicleName);
            return { finishedJustNow: true, failedJustNow: false };
          } else {
            this.state.lap++;
            this.state.checkpointIndex = 0;
          }
        }
        this.updateGateVisual();
      }
    }

    // Immediate completion for Drift / Stunt / Speed Trap if target met + timer expires
    if (this.state.timeRemainingSec !== undefined && this.state.timeRemainingSec <= 0) {
      const m = this.state.mission;
      const metDrift = m?.targetDriftScore && this.state.driftScoreTotal >= m.targetDriftScore;
      const metSpeed = m?.targetSpeedKmh && this.state.maxSpeedHitKmh >= m.targetSpeedKmh;
      const metJump = m?.targetJumpMeters && this.state.maxJumpMeters >= m.targetJumpMeters;
      if (metDrift || metSpeed || metJump) {
        this.completeRace(aiManager, remotePlayers, localName, localVehicleName);
        return { finishedJustNow: true, failedJustNow: false };
      }
      this.state.phase = 'failed';
      this.state.failReason = 'Time expired before reaching the objective!';
      return { finishedJustNow: false, failedJustNow: true };
    }

    // Live position calculation across Local + Remote Humans + AI Racers
    const wp = this.waypoints[this.state.checkpointIndex] ?? [0, 0];
    const myDist = Math.hypot(wp[0] - playerPos.x, wp[1] - playerPos.z);
    const myScore = this.state.lap * 10000 + this.state.checkpointIndex * 200 - myDist * 0.2;

    let aheadCount = 0;
    for (const ai of aiManager.racers) {
      if (aiManager.getProgressScore(ai) > myScore) aheadCount++;
    }
    for (const rp of remotePlayers) {
      const rpScore = rp.finished
        ? 1_000_000 - (rp.finishTimeSec ?? 999)
        : rp.lap * 10000 + rp.checkpoint * 200;
      if (rpScore > myScore) aheadCount++;
    }
    this.state.totalRacers = 1 + aiManager.racers.length + remotePlayers.length;
    this.state.position = aheadCount + 1;

    return { finishedJustNow: false, failedJustNow: false };
  }

  private completeRace(
    aiManager: AIOpponentManager,
    remotePlayers: RemoteVehiclePacket[],
    localName: string,
    localVehicleName: string
  ): void {
    this.state.phase = 'finished';
    this.checkpointVisual.visible = false;

    const entries: RaceResultSummary['standings'] = [
      {
        id: 'local',
        name: localName,
        isAI: false,
        isLocal: true,
        vehicleName: localVehicleName,
        position: 1,
        finishTimeSec: this.state.elapsedSec,
        finished: true,
      },
      ...remotePlayers.map((rp) => ({
        id: rp.playerId,
        name: rp.username,
        isAI: false,
        isLocal: false,
        vehicleName: rp.vehicleId,
        position: 2,
        finishTimeSec: rp.finishTimeSec,
        finished: rp.finished,
      })),
      ...aiManager.racers.map((ai) => ({
        id: ai.id,
        name: ai.name,
        isAI: true,
        isLocal: false,
        vehicleName: ai.vehicleName,
        position: 2,
        finishTimeSec: ai.finishTimeSec,
        finished: ai.finished,
      })),
    ];

    entries.sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTimeSec ?? 9999) - (b.finishTimeSec ?? 9999);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return 0;
    });
    entries.forEach((e, idx) => {
      e.position = idx + 1;
    });

    const localStanding = entries.find((e) => e.isLocal)!;
    const pos = localStanding.position;
    const total = entries.length;
    const won = total === 1 ? true : pos === 1;

    const stars = total === 1
      ? this.state.timeRemainingSec !== undefined && this.state.timeRemainingSec > 18
        ? 3
        : this.state.timeRemainingSec !== undefined && this.state.timeRemainingSec > 7
          ? 2
          : 3
      : pos === 1
        ? 3
        : pos <= Math.max(2, Math.ceil(total * 0.4))
          ? 2
          : 1;

    const baseCoins = this.state.mission?.rewardCoins ?? (2200 + total * 350);
    const baseXp = this.state.mission?.rewardXp ?? (320 + total * 45);
    const mult = stars === 3 ? 1.0 : stars === 2 ? 0.72 : 0.45;

    this.state.position = pos;
    this.state.results = {
      won,
      position: pos,
      totalRacers: total,
      elapsedSec: this.state.elapsedSec,
      bestLapSec: this.state.bestLapSec || this.state.elapsedSec,
      stars,
      coinsEarned: Math.round(baseCoins * mult),
      xpEarned: Math.round(baseXp * mult),
      standings: entries,
    };
  }

  private updateGateVisual(): void {
    if (this.waypoints.length === 0) {
      this.checkpointVisual.visible = false;
      return;
    }
    this.checkpointVisual.visible = true;
    const cur = this.waypoints[this.state.checkpointIndex];
    const next = this.waypoints[(this.state.checkpointIndex + 1) % this.waypoints.length];
    const cy = sampleTerrainHeight(cur[0], cur[1]);
    const ny = sampleTerrainHeight(next[0], next[1]);

    this.gateMesh.position.set(cur[0], cy, cur[1]);
    this.gateMesh.rotation.y = Math.atan2(next[0] - cur[0], next[1] - cur[1]);
    this.beaconMesh.position.set(cur[0], cy + 24, cur[1]);
    this.nextGateMesh.position.set(next[0], ny + 0.5, next[1]);
  }
}
