import { EngineSoundType, GameSettings, WeatherType } from '../types/game';

interface EngineVoiceProfile {
  baseHz: number;
  maxHz: number;
  waveA: OscillatorType;
  waveB: OscillatorType;
  harmonicRatio: number;
  filterBase: number;
  hasTurbo: boolean;
}

const ENGINE_PROFILES: Record<EngineSoundType, EngineVoiceProfile> = {
  I4_TURBO: { baseHz: 46, maxHz: 245, waveA: 'sawtooth', waveB: 'triangle', harmonicRatio: 2.0, filterBase: 520, hasTurbo: true },
  V6_TT: { baseHz: 52, maxHz: 280, waveA: 'sawtooth', waveB: 'square', harmonicRatio: 1.5, filterBase: 620, hasTurbo: true },
  V8_MUSCLE: { baseHz: 34, maxHz: 185, waveA: 'sawtooth', waveB: 'sawtooth', harmonicRatio: 1.33, filterBase: 410, hasTurbo: false },
  V10_EXOTIC: { baseHz: 66, maxHz: 375, waveA: 'sawtooth', waveB: 'triangle', harmonicRatio: 2.5, filterBase: 860, hasTurbo: false },
  V12_HYPER: { baseHz: 74, maxHz: 430, waveA: 'sawtooth', waveB: 'sine', harmonicRatio: 3.0, filterBase: 980, hasTurbo: true },
  ELECTRIC: { baseHz: 110, maxHz: 920, waveA: 'sine', waveB: 'triangle', harmonicRatio: 2.01, filterBase: 1800, hasTurbo: false },
  DIESEL_V8: { baseHz: 28, maxHz: 130, waveA: 'square', waveB: 'sawtooth', harmonicRatio: 1.25, filterBase: 310, hasTurbo: true },
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private envGain: GainNode | null = null;

  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineMaster: GainNode | null = null;
  private turboGain: GainNode | null = null;

  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private envNoiseGain: GainNode | null = null;
  private envNoiseFilter: BiquadFilterNode | null = null;

  private currentProfile: EngineSoundType = 'I4_TURBO';
  private initialized = false;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private volumes = {
    music: 0.45,
    engine: 0.78,
    sfx: 0.80,
    environment: 0.55,
  };

  public applySettings(s: GameSettings): void {
    this.volumes = {
      music: s.musicVolume,
      engine: s.engineVolume,
      sfx: s.sfxVolume,
      environment: s.environmentVolume,
    };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.musicGain?.gain.setTargetAtTime(this.volumes.music * 0.22, now, 0.05);
    this.engineGain?.gain.setTargetAtTime(this.volumes.engine * 0.42, now, 0.05);
    this.sfxGain?.gain.setTargetAtTime(this.volumes.sfx * 0.55, now, 0.05);
    this.envGain?.gain.setTargetAtTime(this.volumes.environment * 0.30, now, 0.05);
  }

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.initialized = true;

      this.musicGain = this.ctx.createGain();
      this.engineGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.envGain = this.ctx.createGain();

      this.musicGain.connect(this.ctx.destination);
      this.engineGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this.envGain.connect(this.ctx.destination);

      // Engine synth chain
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 500;
      this.engineFilter.Q.value = 3.5;

      this.engineMaster = this.ctx.createGain();
      this.engineMaster.gain.value = 0.0;

      this.oscA = this.ctx.createOscillator();
      this.oscB = this.ctx.createOscillator();
      this.oscA.connect(this.engineFilter);
      this.oscB.connect(this.engineFilter);
      this.engineFilter.connect(this.engineMaster);
      this.engineMaster.connect(this.engineGain);
      this.oscA.start();
      this.oscB.start();

      // Turbo whine oscillator
      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 1800;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.engineGain);
      this.turboOsc.start();

      // Shared white noise buffer for tire screech & rain/wind ambience
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1450;
      this.screechFilter.Q.value = 5.0;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      screechSrc.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.sfxGain);
      screechSrc.start();

      const envSrc = this.ctx.createBufferSource();
      envSrc.buffer = noiseBuf;
      envSrc.loop = true;
      this.envNoiseFilter = this.ctx.createBiquadFilter();
      this.envNoiseFilter.type = 'lowpass';
      this.envNoiseFilter.frequency.value = 600;
      this.envNoiseGain = this.ctx.createGain();
      this.envNoiseGain.gain.value = 0.06;
      envSrc.connect(this.envNoiseFilter);
      this.envNoiseFilter.connect(this.envNoiseGain);
      this.envNoiseGain.connect(this.envGain);
      envSrc.start();

      this.setEngineType(this.currentProfile);
      this.applySettings({
        musicVolume: this.volumes.music,
        engineVolume: this.volumes.engine,
        sfxVolume: this.volumes.sfx,
        environmentVolume: this.volumes.environment,
      } as GameSettings);

      this.startBackgroundMusicLoop();
    } catch {
      // Headless browser audio fallback
    }
  }

  public setEngineType(type: EngineSoundType): void {
    this.currentProfile = type;
    if (!this.oscA || !this.oscB) return;
    const p = ENGINE_PROFILES[type];
    this.oscA.type = p.waveA;
    this.oscB.type = p.waveB;
  }

  public updateDrivingAudio(
    rpmNorm: number,
    throttle: number,
    isDrifting: boolean,
    speedKmh: number,
    weather: WeatherType,
    active: boolean
  ): void {
    if (!this.ctx || !this.oscA || !this.oscB || !this.engineFilter || !this.engineMaster) return;
    const now = this.ctx.currentTime;
    const p = ENGINE_PROFILES[this.currentProfile];

    if (!active) {
      this.engineMaster.gain.setTargetAtTime(0, now, 0.12);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.08);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const r = Math.max(0, Math.min(1.1, rpmNorm));
    const freq = p.baseHz + (p.maxHz - p.baseHz) * r;
    this.oscA.frequency.setTargetAtTime(freq, now, 0.03);
    this.oscB.frequency.setTargetAtTime(freq * p.harmonicRatio, now, 0.03);
    this.engineFilter.frequency.setTargetAtTime(p.filterBase * (0.65 + r * 1.9 + throttle * 0.6), now, 0.04);
    this.engineMaster.gain.setTargetAtTime(0.24 + throttle * 0.34 + r * 0.18, now, 0.05);

    if (this.turboOsc && this.turboGain) {
      const turboLvl = p.hasTurbo ? Math.max(0, (r - 0.35) * throttle) * 0.08 : 0;
      this.turboOsc.frequency.setTargetAtTime(1600 + r * 3800, now, 0.05);
      this.turboGain.gain.setTargetAtTime(turboLvl, now, 0.06);
    }

    if (this.screechGain) {
      const screech = isDrifting ? Math.min(0.42, 0.14 + (speedKmh / 240) * 0.28) : 0;
      this.screechGain.gain.setTargetAtTime(screech, now, 0.05);
    }

    if (this.envNoiseGain && this.envNoiseFilter) {
      const isWet = weather === 'rain' || weather === 'heavy_rain' || weather === 'storm';
      const windLevel = Math.min(0.32, (speedKmh / 350) * 0.24) + (isWet ? 0.16 : 0.04);
      this.envNoiseGain.gain.setTargetAtTime(windLevel, now, 0.15);
      this.envNoiseFilter.frequency.setTargetAtTime(isWet ? 1600 : 480 + speedKmh * 2.5, now, 0.15);
    }
  }

  /** Interactive lobby showroom rev */
  public playRevBurst(): void {
    this.unlock();
    if (!this.ctx || !this.oscA || !this.oscB || !this.engineMaster) return;
    const now = this.ctx.currentTime;
    const p = ENGINE_PROFILES[this.currentProfile];
    this.engineMaster.gain.cancelScheduledValues(now);
    this.engineMaster.gain.setValueAtTime(0.28, now);
    this.engineMaster.gain.linearRampToValueAtTime(0.62, now + 0.32);
    this.engineMaster.gain.exponentialRampToValueAtTime(0.18, now + 1.15);

    this.oscA.frequency.cancelScheduledValues(now);
    this.oscA.frequency.setValueAtTime(p.baseHz * 1.15, now);
    this.oscA.frequency.exponentialRampToValueAtTime(p.maxHz * 0.85, now + 0.36);
    this.oscA.frequency.exponentialRampToValueAtTime(p.baseHz * 1.12, now + 1.15);

    this.oscB.frequency.cancelScheduledValues(now);
    this.oscB.frequency.setValueAtTime(p.baseHz * 1.15 * p.harmonicRatio, now);
    this.oscB.frequency.exponentialRampToValueAtTime(p.maxHz * 0.85 * p.harmonicRatio, now + 0.36);
    this.oscB.frequency.exponentialRampToValueAtTime(p.baseHz * 1.12 * p.harmonicRatio, now + 1.15);
  }

  public playGearShift(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.08);
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playCollision(intensity: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    const vol = Math.min(0.75, Math.max(0.12, intensity * 0.04));
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playHorn(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (const hz of [392, 493.88]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = hz;
      g.gain.setValueAtTime(0.18, now);
      g.gain.setValueAtTime(0.18, now + 0.26);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.35);
    }
  }

  public playCountdownBeep(isGo = false): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = isGo ? 880 : 440;
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.45 : 0.22));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.46 : 0.24));
  }

  public playUIClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.05);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  private bgMusicEl: HTMLAudioElement | null = null;

  private startBackgroundMusicLoop(): void {
    if (typeof Audio !== 'undefined' && !this.bgMusicEl) {
      try {
        const audio = new Audio('./assets/audio/music_racing_main.ogg');
        audio.loop = true;
        audio.volume = Math.max(0, Math.min(1, this.volumes.music * 0.35));
        this.bgMusicEl = audio;
        void audio.play().catch(() => {
          // Will start automatically on next user gesture
        });
      } catch {
        // Fallback to procedural loop
      }
    }
    if (this.musicTimer !== null) return;
    const notes = [55, 55, 65.41, 73.42, 55, 55, 82.41, 73.42];
    this.musicTimer = window.setInterval(() => {
      if (this.bgMusicEl) {
        this.bgMusicEl.volume = Math.max(0, Math.min(1, this.volumes.music * 0.35));
        if (this.volumes.music > 0.01 && this.bgMusicEl.paused) {
          void this.bgMusicEl.play().catch(() => {});
        }
        return;
      }
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running' || this.volumes.music <= 0.01) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = notes[this.musicStep % notes.length];
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.4);
      this.musicStep++;
    }, 440);
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.bgMusicEl) {
      this.bgMusicEl.pause();
      this.bgMusicEl.src = '';
      this.bgMusicEl = null;
    }
    void this.ctx?.close();
    this.ctx = null;
    this.initialized = false;
  }
}
