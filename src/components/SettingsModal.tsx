import React from 'react';
import { Film, Gamepad2, Monitor, Volume2, X } from 'lucide-react';
import { detectHardwareCapabilities, GRAPHICS_CONFIGS } from '../engine/GraphicsProfile';
import { ControlScheme, GameSettings, GraphicsTier, TransmissionMode } from '../types/game';

interface Props {
  settings: GameSettings;
  onChange: (patch: Partial<GameSettings>) => void;
  onReplayIntro: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<Props> = ({ settings, onChange, onReplayIntro, onClose }) => {
  const hw = detectHardwareCapabilities();

  return (
    <div className="modal-backdrop">
      <div className="settings-modal glass-panel">
        <header className="worldmap-header">
          <h2>GAME SETTINGS & HARDWARE OPTIMIZATION</h2>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </header>

        <div className="settings-scroll">
          {/* GRAPHICS */}
          <section className="settings-section">
            <h3><Monitor size={16} /> ADAPTIVE GRAPHICS PROFILE</h3>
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
                    title={blocked ? 'Hardware does not meet ULTRA tier requirements' : GRAPHICS_CONFIGS[t].description}
                  >
                    {t} {blocked ? '(Unsupported)' : ''}
                  </button>
                );
              })}
            </div>
            <p className="muted-sm mt-6">{GRAPHICS_CONFIGS[settings.graphics].description}</p>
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

          {/* CONTROLS & TRANSMISSION */}
          <section className="settings-section">
            <h3><Gamepad2 size={16} /> DRIVING CONTROLS & TRANSMISSION</h3>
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

            <div className="cust-group">
              <label>TRANSMISSION</label>
              <div className="chip-row">
                {(['auto', 'manual'] as TransmissionMode[]).map((tr) => (
                  <button
                    key={tr}
                    className={settings.transmission === tr ? 'active' : ''}
                    onClick={() => onChange({ transmission: tr })}
                  >
                    {tr.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="cust-group">
              <label>SPEED UNIT</label>
              <div className="chip-row">
                {(['KMH', 'MPH'] as const).map((u) => (
                  <button key={u} className={settings.unit === u ? 'active' : ''} onClick={() => onChange({ unit: u })}>
                    {u}
                  </button>
                ))}
              </div>
            </div>

            <div className="slider-row">
              <span>STEERING SENSITIVITY</span>
              <input
                type="range"
                min={0.6}
                max={1.5}
                step={0.05}
                value={settings.steeringSensitivity}
                onChange={(e) => onChange({ steeringSensitivity: parseFloat(e.target.value) })}
              />
              <strong>{settings.steeringSensitivity.toFixed(2)}x</strong>
            </div>
          </section>

          {/* CINEMATIC INTRO */}
          <section className="settings-section">
            <button className="btn btn-outline" onClick={onReplayIntro}>
              <Film size={15} /> REPLAY CINEMATIC INTRO
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
