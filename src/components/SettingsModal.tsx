import React from 'react';
import { Film, Gamepad2, Globe, LogOut, Monitor, Shield, Volume2, X } from 'lucide-react';
import { detectHardwareCapabilities, GRAPHICS_CONFIGS } from '../engine/GraphicsProfile';
import {
  AppLanguage,
  ControlLayout,
  ControlScheme,
  GameSettings,
  GraphicsTier,
  TransmissionMode,
} from '../types/game';

interface Props {
  settings: GameSettings;
  onChange: (patch: Partial<GameSettings>) => void;
  onCalibrateTilt: () => void;
  onReplayIntro: () => void;
  onLogout: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<Props> = ({
  settings,
  onChange,
  onCalibrateTilt,
  onReplayIntro,
  onLogout,
  onClose,
}) => {
  const hw = detectHardwareCapabilities();

  return (
    <div className="modal-backdrop">
      <div className="settings-modal glass-panel">
        <header className="worldmap-header">
          <h2>GAME SETTINGS, PERFORMANCE & PRIVACY</h2>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </header>

        <div className="settings-scroll">
          {/* GRAPHICS, RESOLUTION & FPS */}
          <section className="settings-section">
            <h3><Monitor size={16} /> GRAPHICS, RESOLUTION & FRAME RATE</h3>
            <p className="muted-sm">
              Detected Hardware: {hw.rendererName} • ~{hw.deviceMemoryGb}GB RAM • {hw.cpuCores} Cores • Recommended: <strong>{hw.recommendedTier}</strong>
            </p>
            <div className="chip-row mt-6">
              {(['LOW', 'MEDIUM', 'HIGH', 'ULTRA'] as GraphicsTier[]).map((t) => {
                const blocked = t === 'ULTRA' && !hw.ultraSupported;
                return (
                  <button
                    key={t}
                    disabled={blocked}
                    className={settings.graphics === t ? 'active' : ''}
                    onClick={() => onChange({ graphics: t })}
                  >
                    {t} {blocked ? '(Unsupported)' : ''}
                  </button>
                );
              })}
            </div>
            <div className="slider-row">
              <span>RENDER RESOLUTION</span>
              <input
                type="range"
                min={0.6}
                max={1.5}
                step={0.1}
                value={settings.resolutionScale}
                onChange={(e) => onChange({ resolutionScale: parseFloat(e.target.value) })}
              />
              <strong>{Math.round(settings.resolutionScale * 100)}%</strong>
            </div>
            <div className="cust-group mt-6">
              <label>TARGET FRAME RATE</label>
              <div className="chip-row">
                {([30, 45, 60] as const).map((fps) => (
                  <button key={fps} className={settings.targetFps === fps ? 'active' : ''} onClick={() => onChange({ targetFps: fps })}>
                    {fps} FPS
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* INDEPENDENT AUDIO VOLUMES */}
          <section className="settings-section">
            <h3><Volume2 size={16} /> AUDIO MIXER (INDEPENDENT CHANNELS)</h3>
            {[
              ['MUSIC VOLUME', 'musicVolume'] as const,
              ['ENGINE VOLUME', 'engineVolume'] as const,
              ['SFX VOLUME', 'sfxVolume'] as const,
              ['ENVIRONMENT VOLUME', 'environmentVolume'] as const,
            ].map(([label, key]) => (
              <div key={key} className="slider-row">
                <span>{label}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings[key]}
                  onChange={(e) => onChange({ [key]: parseFloat(e.target.value) })}
                />
                <strong>{Math.round(settings[key] * 100)}%</strong>
              </div>
            ))}
          </section>

          {/* CONTROLS, LAYOUT & SENSITIVITY */}
          <section className="settings-section">
            <h3><Gamepad2 size={16} /> CONTROLS, LAYOUT & AI DIFFICULTY</h3>
            <div className="cust-group">
              <label>MOBILE STEERING METHOD</label>
              <div className="chip-row">
                {(['buttons', 'wheel', 'tilt'] as ControlScheme[]).map((c) => (
                  <button
                    key={c}
                    className={settings.controlScheme === c ? 'active' : ''}
                    onClick={() => onChange({ controlScheme: c })}
                  >
                    {c === 'buttons' ? 'LEFT / RIGHT BUTTONS' : c === 'wheel' ? 'STEERING WHEEL' : 'TILT STEERING'}
                  </button>
                ))}
              </div>
            </div>

            <div className="cust-group mt-6">
              <label>TOUCH CONTROL LAYOUT</label>
              <div className="chip-row">
                {(['standard', 'compact', 'left_handed'] as ControlLayout[]).map((ly) => (
                  <button
                    key={ly}
                    className={settings.controlLayout === ly ? 'active' : ''}
                    onClick={() => onChange({ controlLayout: ly })}
                  >
                    {ly.replace('_', ' ').toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="cust-group mt-6">
              <label>TRANSMISSION & SPEED UNIT</label>
              <div className="chip-row">
                {(['auto', 'manual'] as TransmissionMode[]).map((tr) => (
                  <button key={tr} className={settings.transmission === tr ? 'active' : ''} onClick={() => onChange({ transmission: tr })}>
                    {tr.toUpperCase()}
                  </button>
                ))}
                {(['KMH', 'MPH'] as const).map((u) => (
                  <button key={u} className={settings.unit === u ? 'active' : ''} onClick={() => onChange({ unit: u })}>
                    {u}
                  </button>
                ))}
              </div>
            </div>

            <div className="cust-group mt-6">
              <label>AI OPPONENT DIFFICULTY</label>
              <div className="chip-row">
                {([['EASY', 0.78], ['NORMAL', 1.0], ['PRO', 1.18]] as const).map(([lbl, val]) => (
                  <button
                    key={lbl}
                    className={Math.abs(settings.aiDifficultyMultiplier - val) < 0.05 ? 'active' : ''}
                    onClick={() => onChange({ aiDifficultyMultiplier: val })}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="slider-row">
              <span>STEERING SENSITIVITY</span>
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.05}
                value={settings.steeringSensitivity}
                onChange={(e) => onChange({ steeringSensitivity: parseFloat(e.target.value) })}
              />
              <strong>{settings.steeringSensitivity.toFixed(2)}x</strong>
            </div>
            <div className="slider-row">
              <span>TILT / GYRO SENSITIVITY</span>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={settings.tiltSensitivity ?? 1.0}
                onChange={(e) => onChange({ tiltSensitivity: parseFloat(e.target.value) })}
              />
              <strong>{(settings.tiltSensitivity ?? 1.0).toFixed(2)}x</strong>
            </div>
            <div className="row-gap mt-6">
              <button className="btn btn-sm btn-outline" onClick={onCalibrateTilt}>
                CALIBRATE TILT CENTER ({(settings.tiltCalibrationOffset ?? 0).toFixed(1)}°)
              </button>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => onChange({ tiltCalibrationOffset: 0 })}
              >
                RESET ZERO
              </button>
            </div>
            <div className="slider-row">
              <span>CAMERA SENSITIVITY</span>
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.05}
                value={settings.cameraSensitivity}
                onChange={(e) => onChange({ cameraSensitivity: parseFloat(e.target.value) })}
              />
              <strong>{settings.cameraSensitivity.toFixed(2)}x</strong>
            </div>
          </section>

          {/* LANGUAGE & ACCOUNT / PRIVACY */}
          <section className="settings-section">
            <h3><Globe size={16} /> LANGUAGE & ACCOUNT PRIVACY</h3>
            <div className="chip-row">
              {([['en', 'English'], ['ur', 'اردو (Urdu)'], ['ar', 'العربية'], ['es', 'Español'], ['fr', 'Français']] as Array<[AppLanguage, string]>).map(([code, name]) => (
                <button key={code} className={settings.language === code ? 'active' : ''} onClick={() => onChange({ language: code })}>
                  {name}
                </button>
              ))}
            </div>
            <p className="muted-sm mt-6">
              <Shield size={12} /> Local profile data is stored safely on-device; online accounts sync encrypted credentials via HTTPS/WSS.
            </p>
            <div className="row-gap mt-8">
              <button className="btn btn-outline" onClick={onReplayIntro}>
                <Film size={15} /> REPLAY CINEMATIC INTRO
              </button>
              <button id="btn-settings-logout" className="btn btn-ghost" onClick={onLogout}>
                <LogOut size={15} /> LOGOUT / SWITCH ACCOUNT
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
