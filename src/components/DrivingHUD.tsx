import React, { useRef, useState } from 'react';
import {
  Camera,
  CloudRain,
  Flame,
  Map,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Star,
  Volume2,
} from 'lucide-react';
import { CAMERA_MODE_LABELS } from '../engine/CameraSystem';
import { ActiveRaceState, GameSettings, TelemetryData, TimeOfDay, WeatherType } from '../types/game';

interface Props {
  telemetry: TelemetryData;
  raceState: ActiveRaceState;
  settings: GameSettings;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  paused: boolean;
  onTogglePause: () => void;
  onCycleCamera: () => void;
  onOpenWorldMap: () => void;
  onOpenSettings: () => void;
  onResetCar: () => void;
  onHorn: () => void;
  onExitToLobby: () => void;
  onRetryRace: () => void;
  onChangeWeatherTime: (w: WeatherType, t: TimeOfDay) => void;
  onTouchInput: (patch: Partial<{ throttle: number; brake: number; steer: number; handbrake: boolean; nitro: boolean }>) => void;
  onShift: (dir: 'up' | 'down') => void;
}

const WEATHER_LIST: WeatherType[] = ['clear', 'cloudy', 'rain', 'heavy_rain', 'fog', 'snow', 'dust', 'storm'];
const TIME_LIST: TimeOfDay[] = ['sunrise', 'day', 'sunset', 'night'];

export const DrivingHUD: React.FC<Props> = ({
  telemetry,
  raceState,
  settings,
  weather,
  timeOfDay,
  paused,
  onTogglePause,
  onCycleCamera,
  onOpenWorldMap,
  onOpenSettings,
  onResetCar,
  onHorn,
  onExitToLobby,
  onRetryRace,
  onChangeWeatherTime,
  onTouchInput,
  onShift,
}) => {
  const [wheelAngle, setWheelAngle] = useState(0);
  const wheelCenter = useRef<[number, number]>([0, 0]);
  const [showEnvMenu, setShowEnvMenu] = useState(false);

  const displaySpeed =
    settings.unit === 'MPH' ? Math.round(telemetry.speedKmh * 0.621371) : telemetry.speedKmh;
  const rpmPct = Math.min(100, Math.round((telemetry.rpm / Math.max(1000, telemetry.maxRpm)) * 100));
  const gearLabel = telemetry.gear === -1 ? 'R' : telemetry.gear === 0 ? 'N' : String(telemetry.gear);

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    const dx = e.clientX - wheelCenter.current[0];
    const norm = Math.max(-1, Math.min(1, -dx / 55));
    setWheelAngle(-norm * 110);
    onTouchInput({ steer: norm });
  };

  return (
    <div className="hud-root">
      {/* Top Bar */}
      <div className="hud-top">
        <div className="hud-zone-card glass-panel">
          <div className="hud-zone-title">{telemetry.zoneName}</div>
          <div className="hud-zone-sub">
            {telemetry.surface.toUpperCase()} • {weather.replace('_', ' ').toUpperCase()} • {timeOfDay.toUpperCase()} • {telemetry.fps} FPS
          </div>
          {raceState.active && (
            <div className="hud-race-strip">
              <span>POS <strong>P{raceState.position}/{raceState.totalRacers}</strong></span>
              <span>LAP <strong>{raceState.lap}/{raceState.totalLaps}</strong></span>
              <span>CP <strong>{raceState.checkpointIndex}/{raceState.totalCheckpoints}</strong></span>
              <span>TIME <strong>{raceState.elapsedSec.toFixed(1)}s</strong></span>
              {raceState.timeRemainingSec !== undefined && (
                <span className="text-amber">LEFT <strong>{raceState.timeRemainingSec.toFixed(1)}s</strong></span>
              )}
              {raceState.mission?.fragileCargo && (
                <span>CARGO <strong>{raceState.cargoIntegrity}%</strong></span>
              )}
              {raceState.mission?.targetDriftScore && (
                <span>DRIFT <strong>{raceState.driftScoreTotal}/{raceState.mission.targetDriftScore}</strong></span>
              )}
              {raceState.mission?.targetSpeedKmh && (
                <span>MAX <strong>{Math.round(raceState.maxSpeedHitKmh)}/{raceState.mission.targetSpeedKmh}</strong></span>
              )}
            </div>
          )}
        </div>

        <div className="hud-quick-btns">
          <button id="hud-btn-cam" className="hud-icon-btn" onClick={onCycleCamera} title="Switch Camera (C)">
            <Camera size={16} /> <span>{CAMERA_MODE_LABELS[telemetry.cameraMode]}</span>
          </button>
          <button className="hud-icon-btn" onClick={() => setShowEnvMenu((s) => !s)} title="Weather & Time">
            <CloudRain size={16} />
          </button>
          <button className="hud-icon-btn" onClick={onOpenWorldMap} title="World Map">
            <Map size={16} />
          </button>
          <button className="hud-icon-btn" onClick={onHorn} title="Horn (H)">
            <Volume2 size={16} />
          </button>
          <button className="hud-icon-btn" onClick={onResetCar} title="Reset Car (R)">
            <RotateCcw size={16} />
          </button>
          <button id="hud-btn-pause" className="hud-icon-btn" onClick={onTogglePause} title="Pause">
            <Pause size={16} />
          </button>
        </div>
      </div>

      {/* Quick Weather & Time Picker */}
      {showEnvMenu && (
        <div className="hud-env-popover glass-panel">
          <div className="chip-row">
            {WEATHER_LIST.map((w) => (
              <button key={w} className={weather === w ? 'active' : ''} onClick={() => onChangeWeatherTime(w, timeOfDay)}>
                {w.replace('_', ' ').toUpperCase()}
              </button>
            ))}
          </div>
          <div className="chip-row mt-6">
            {TIME_LIST.map((t) => (
              <button key={t} className={timeOfDay === t ? 'active' : ''} onClick={() => onChangeWeatherTime(weather, t)}>
                {t.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Wrong-Way Alert & Recovery */}
      {(telemetry.wrongWay || raceState.wrongWay) && (
        <div className="drift-banner" style={{ background: 'rgba(239,68,68,0.95)', color: '#fff', pointerEvents: 'auto' }}>
          <span>⚠ WRONG WAY! </span>
          <button className="btn btn-sm btn-outline" onClick={onResetCar} style={{ marginLeft: 8 }}>
            RECOVER TO TRACK (R)
          </button>
        </div>
      )}

      {/* Drift Toast */}
      {telemetry.isDrifting && !telemetry.wrongWay && (
        <div className="drift-banner">
          DRIFTING! +{telemetry.driftScoreCurrent}/s • TOTAL {telemetry.driftScoreTotal.toLocaleString()}
        </div>
      )}

      {/* Race Countdown Overlay */}
      {raceState.active && raceState.phase === 'countdown' && (
        <div className="countdown-center">
          <div className="countdown-num">
            {raceState.countdownValue > 0.6 ? Math.ceil(raceState.countdownValue) : 'GO!'}
          </div>
          <div className="countdown-sub">{raceState.title}</div>
        </div>
      )}

      {/* Bottom Controls & Speedometer */}
      <div
        className="hud-bottom"
        style={{ flexDirection: settings.controlLayout === 'left_handed' ? 'row-reverse' : 'row' }}
      >
        {/* Left: Touch Steering Controls */}
        <div className="hud-steer-zone">
          {settings.controlScheme === 'wheel' ? (
            <div
              className="touch-wheel"
              style={{ transform: `rotate(${wheelAngle}deg)` }}
              onPointerDown={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                wheelCenter.current = [r.left + r.width / 2, r.top + r.height / 2];
                e.currentTarget.setPointerCapture(e.pointerId);
                handleWheelMove(e);
              }}
              onPointerMove={handleWheelMove}
              onPointerUp={() => { setWheelAngle(0); onTouchInput({ steer: 0 }); }}
              onPointerCancel={() => { setWheelAngle(0); onTouchInput({ steer: 0 }); }}
            >
              <div className="wheel-spoke" />
            </div>
          ) : settings.controlScheme === 'tilt' ? (
            <div className="tilt-badge glass-panel">TILT STEERING ACTIVE</div>
          ) : (
            <div className="touch-steer-pair">
              <button
                className="touch-btn"
                onPointerDown={() => onTouchInput({ steer: 1 })}
                onPointerUp={() => onTouchInput({ steer: 0 })}
                onPointerLeave={() => onTouchInput({ steer: 0 })}
              >
                ◀
              </button>
              <button
                className="touch-btn"
                onPointerDown={() => onTouchInput({ steer: -1 })}
                onPointerUp={() => onTouchInput({ steer: 0 })}
                onPointerLeave={() => onTouchInput({ steer: 0 })}
              >
                ▶
              </button>
            </div>
          )}
        </div>

        {/* Center-Right: Digital Tachometer, Gear, Speed & Nitro */}
        <div className="hud-cluster glass-panel">
          <div className="rpm-bar-track">
            <div className="rpm-bar-fill" style={{ width: `${rpmPct}%`, background: rpmPct > 84 ? '#ef4444' : '#f59e0b' }} />
          </div>
          <div className="cluster-main">
            <div className="gear-box">{gearLabel}</div>
            <div className="speed-readout">
              <strong>{displaySpeed}</strong>
              <span>{settings.unit}</span>
            </div>
            <div className="nitro-meter">
              <Flame size={14} className="text-cyan" />
              <div className="nitro-track"><div className="nitro-fill" style={{ height: `${telemetry.nitro}%` }} /></div>
            </div>
          </div>
          {settings.transmission === 'manual' && (
            <div className="manual-shift-row">
              <button className="btn btn-sm btn-outline" onClick={() => onShift('down')}>GEAR - (Q)</button>
              <button className="btn btn-sm btn-outline" onClick={() => onShift('up')}>GEAR + (E)</button>
            </div>
          )}
        </div>

        {/* Right: Pedals (Brake/Rev, Handbrake, Nitro, Gas) */}
        <div className="hud-pedals">
          <button
            className="touch-btn nitro-btn"
            onPointerDown={() => onTouchInput({ nitro: true })}
            onPointerUp={() => onTouchInput({ nitro: false })}
            onPointerLeave={() => onTouchInput({ nitro: false })}
          >
            N2O
          </button>
          <button
            className="touch-btn drift-btn"
            onPointerDown={() => onTouchInput({ handbrake: true })}
            onPointerUp={() => onTouchInput({ handbrake: false })}
            onPointerLeave={() => onTouchInput({ handbrake: false })}
          >
            DRIFT
          </button>
          <button
            className="touch-btn brake-btn"
            onPointerDown={() => onTouchInput({ brake: 1 })}
            onPointerUp={() => onTouchInput({ brake: 0 })}
            onPointerLeave={() => onTouchInput({ brake: 0 })}
          >
            BRAKE
          </button>
          <button
            className="touch-btn gas-btn"
            onPointerDown={() => onTouchInput({ throttle: 1 })}
            onPointerUp={() => onTouchInput({ throttle: 0 })}
            onPointerLeave={() => onTouchInput({ throttle: 0 })}
          >
            GAS
          </button>
        </div>
      </div>

      {/* Pause Overlay */}
      {paused && (
        <div className="modal-backdrop">
          <div className="modal-box glass-panel">
            <h2>GAME PAUSED</h2>
            <p className="muted-sm">{raceState.title} • {telemetry.zoneName}</p>
            <div className="pause-actions">
              <button className="btn btn-amber btn-full" onClick={onTogglePause}><Play size={16} /> RESUME DRIVING</button>
              <button className="btn btn-outline btn-full" onClick={onOpenSettings}><Settings size={16} /> SETTINGS</button>
              <button className="btn btn-outline btn-full" onClick={onOpenWorldMap}><Map size={16} /> WORLD MAP</button>
              <button className="btn btn-ghost btn-full" onClick={onExitToLobby}>EXIT TO MAIN LOBBY</button>
            </div>
          </div>
        </div>
      )}

      {/* Race Results / Mission Failed Overlay */}
      {raceState.active && (raceState.phase === 'finished' || raceState.phase === 'failed') && (
        <div className="modal-backdrop">
          <div className="results-modal glass-panel">
            <h2>{raceState.phase === 'finished' ? (raceState.results?.won ? 'VICTORY!' : 'EVENT COMPLETE') : 'MISSION FAILED'}</h2>
            <p className="muted-sm">{raceState.title}</p>

            {raceState.phase === 'failed' ? (
              <div className="alert-error">{raceState.failReason || 'Objective not completed.'}</div>
            ) : raceState.results ? (
              <>
                <div className="results-stars">
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      size={28}
                      className={s <= raceState.results!.stars ? 'star-on' : 'star-off'}
                      fill={s <= raceState.results!.stars ? '#f59e0b' : 'none'}
                    />
                  ))}
                </div>
                <div className="results-rewards">
                  <div><strong>P{raceState.results.position}/{raceState.results.totalRacers}</strong><span>POSITION</span></div>
                  <div><strong>{raceState.results.elapsedSec.toFixed(2)}s</strong><span>FINISH TIME</span></div>
                  <div><strong className="text-amber">+{raceState.results.coinsEarned.toLocaleString()}</strong><span>COINS</span></div>
                  <div><strong className="text-cyan">+{raceState.results.xpEarned}</strong><span>XP</span></div>
                </div>
                <div className="standings-list">
                  {raceState.results.standings.slice(0, 8).map((st) => (
                    <div key={st.id} className={`standing-row ${st.isLocal ? 'me' : ''}`}>
                      <span>#{st.position} {st.name}</span>
                      <span>{st.vehicleName}</span>
                      <strong>{st.finished && st.finishTimeSec ? `${st.finishTimeSec.toFixed(2)}s` : 'DNF / Racing'}</strong>
                    </div>
                  ))}
                </div>
              </>
            ) : null}

            <div className="modal-actions mt-16">
              <button className="btn btn-outline" onClick={onRetryRace}>RETRY</button>
              <button className="btn btn-amber" onClick={onExitToLobby}>RETURN TO LOBBY</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
