import { EngineSoundType, GameSettings, WeatherType } from '../types/game';

interface EngineVoiceProfile {
  baseHz: number;
  maxHz: number;
  waveA: OscillatorType;
  waveB: OscillatorType;
  harmonicRatio: number;
  filterBase: number;
  hasTurbo: boolean;
  sampleUrl: string | null;
  basePlaybackRate: number;
  maxPlaybackRate: number;
}

const ENGINE_PROFILES: Record<EngineSoundType, EngineVoiceProfile> = {
  I4_TURBO: {
    baseHz: 46, maxHz: 245, waveA: 'sawtooth', waveB: 'triangle', harmonicRatio: 2.0,
    filterBase: 540, hasTurbo: true, sampleUrl: './assets/audio/engine_car_loop.ogg',
    basePlaybackRate: 0.78, maxPlaybackRate: 2.15,
  },
  V6_TT: {
    baseHz: 52, maxHz: 280, waveA: 'sawtooth', waveB: 'square', harmonicRatio: 1.5,
    filterBase: 640, hasTurbo: true, sampleUrl: './assets/audio/engine_car_loop.ogg',
    basePlaybackRate: 0.90, maxPlaybackRate: 2.35,
  },
  V8_MUSCLE: {
    baseHz: 34, maxHz: 185, waveA: 'sawtooth', waveB: 'sawtooth', harmonicRatio: 1.33,
    filterBase: 420, hasTurbo: false, sampleUrl: './assets/audio/engine_heavy_loop.ogg',
    basePlaybackRate: 0.72, maxPlaybackRate: 1.95,
  },
  V10_EXOTIC: {
    baseHz: 66, maxHz: 375, waveA: 'sawtooth', waveB: 'triangle', harmonicRatio: 2.5,
    filterBase: 880, hasTurbo: false, sampleUrl: './assets/audio/engine_highrev_loop.ogg',
    basePlaybackRate: 0.85, maxPlaybackRate: 2.45,
  },
  V12_HYPER: {
    baseHz: 74, maxHz: 430, waveA: 'sawtooth', waveB: 'sine', harmonicRatio: 3.0,
    filterBase: 1020, hasTurbo: true, sampleUrl: './assets/audio/engine_highrev_loop.ogg',
    basePlaybackRate: 0.96, maxPlaybackRate: 2.65,
  },
  ELECTRIC: {
    baseHz: 110, maxHz: 940, waveA: 'sine', waveB: 'triangle', harmonicRatio: 2.01,
    filterBase: 1850, hasTurbo: false, sampleUrl: null,
    basePlaybackRate: 1.0, maxPlaybackRate: 2.0,
  },
  DIESEL_V8: {
    baseHz: 28, maxHz: 130, waveA: 'square', waveB: 'sawtooth', harmonicRatio: 1.25,
    filterBase: 320, hasTurbo: true, sampleUrl: './assets/audio/engine_diesel_loop.ogg',
    basePlaybackRate: 0.68, maxPlaybackRate: 1.75,
  },
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private cockpitFilter: BiquadFilterNode | null = null;
  private spatialPanner: StereoPannerNode | null = null;
  private musicGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private envGain: GainNode | null = null;
  private inCockpit = false;

  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineMaster: GainNode | null = null;
  private turboGain: GainNode | null = null;

  // Recorded CC0 audio buffers & active looping nodes
  private decodedBuffers = new Map<string, AudioBuffer>();
  private loadingBuffers = new Set<string>();
  private engineSampleSrc: AudioBufferSourceNode | null = null;
  private engineSampleGain: GainNode | null = null;
  private activeSampleUrl: string | null = null;

  private rainSampleSrc: AudioBufferSourceNode | null = null;
  private rainSampleGain: GainNode | null = null;
  private ambienceSampleSrc: AudioBufferSourceNode | null = null;
  private ambienceSampleGain: GainNode | null = null;
  private lastThunderMs = 0;

  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private envNoiseGain: GainNode | null = null;
  private envNoiseFilter: BiquadFilterNode | null = null;

  private currentProfile: EngineSoundType = 'I4_TURBO';
  private initialized = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private bgMusicEl: HTMLAudioElement | null = null;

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
    this.engineGain?.gain.setTargetAtTime(this.volumes.engine * 0.48, now, 0.05);
    this.sfxGain?.gain.setTargetAtTime(this.volumes.sfx * 0.58, now, 0.05);
    this.envGain?.gain.setTargetAtTime(this.volumes.environment * 0.34, now, 0.05);
  }

  public setCockpitAcoustics(inCockpit: boolean): void {
    if (this.inCockpit === inCockpit) return;
    this.inCockpit = inCockpit;
    if (!this.ctx || !this.cockpitFilter) return;
    const now = this.ctx.currentTime;
    // Warm, realistic cabin acoustic attenuation inside cockpit; full open-air frequency outdoors
    this.cockpitFilter.frequency.setTargetAtTime(inCockpit ? 2400 : 18000, now, 0.08);
  }

  public setSteeringPan(steerNorm: number): void {
    if (!this.ctx || !this.spatialPanner) return;
    const clamped = Math.max(-0.22, Math.min(0.22, -steerNorm * 0.18));
    this.spatialPanner.pan.setTargetAtTime(clamped, this.ctx.currentTime, 0.06);
  }

  private async loadSampleBuffer(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    if (this.decodedBuffers.has(url)) return this.decodedBuffers.get(url)!;
    if (this.loadingBuffers.has(url)) return null;
    this.loadingBuffers.add(url);
    try {
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const arr = await resp.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(arr);
      this.decodedBuffers.set(url, buf);
      return buf;
    } catch {
      return null;
    } finally {
      this.loadingBuffers.delete(url);
    }
  }

  private preloadRecordedSamples(): void {
    const urls = [
      './assets/audio/engine_car_loop.ogg',
      './assets/audio/engine_heavy_loop.ogg',
      './assets/audio/engine_diesel_loop.ogg',
      './assets/audio/engine_highrev_loop.ogg',
      './assets/audio/weather_rain_drops.ogg',
      './assets/audio/ambience_night_nature.ogg',
      './assets/audio/sfx_thunder_impact.ogg',
      './assets/audio/sfx_collision_thump.ogg',
      './assets/audio/ui_press.ogg',
    ];
    for (const u of urls) {
      void this.loadSampleBuffer(u).then((buf) => {
        if (!buf) return;
        if (u === ENGINE_PROFILES[this.currentProfile].sampleUrl && !this.engineSampleSrc) {
          this.attachEngineSampleLoop(u, buf);
        }
        if (u === './assets/audio/weather_rain_drops.ogg' && !this.rainSampleSrc) {
          this.attachEnvLoop(buf, 'rain');
        }
        if (u === './assets/audio/ambience_night_nature.ogg' && !this.ambienceSampleSrc) {
          this.attachEnvLoop(buf, 'ambience');
        }
      });
    }
  }

  private attachEngineSampleLoop(url: string, buf: AudioBuffer): void {
    if (!this.ctx || !this.engineFilter) return;
    try {
      this.engineSampleSrc?.stop();
      this.engineSampleSrc?.disconnect();
    } catch {
      // Ignore already stopped
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.0;
    src.connect(gain);
    gain.connect(this.engineFilter);
    src.start();
    this.engineSampleSrc = src;
    this.engineSampleGain = gain;
    this.activeSampleUrl = url;
  }

  private attachEnvLoop(buf: AudioBuffer, kind: 'rain' | 'ambience'): void {
    if (!this.ctx || !this.envGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = kind === 'ambience' ? 0.14 : 0.0;
    src.connect(g);
    g.connect(this.envGain);
    src.start();
    if (kind === 'rain') {
      this.rainSampleSrc = src;
      this.rainSampleGain = g;
    } else {
      this.ambienceSampleSrc = src;
      this.ambienceSampleGain = g;
    }
  }

  private playOneShotBuffer(url: string, volume: number, rate = 1.0): boolean {
    if (!this.ctx || !this.sfxGain) return false;
    const buf = this.decodedBuffers.get(url);
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(this.sfxGain);
    src.start();
    return true;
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

      this.masterLimiter = this.ctx.createDynamicsCompressor();
      this.masterLimiter.threshold.value = -6;
      this.masterLimiter.knee.value = 12;
      this.masterLimiter.ratio.value = 8;
      this.masterLimiter.attack.value = 0.003;
      this.masterLimiter.release.value = 0.14;
      this.masterLimiter.connect(this.ctx.destination);

      this.cockpitFilter = this.ctx.createBiquadFilter();
      this.cockpitFilter.type = 'lowpass';
      this.cockpitFilter.frequency.value = 18000;
      this.cockpitFilter.Q.value = 0.7;
      this.cockpitFilter.connect(this.masterLimiter);

      this.spatialPanner = typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
      if (this.spatialPanner) {
        this.spatialPanner.pan.value = 0;
        this.spatialPanner.connect(this.cockpitFilter);
      }

      this.musicGain = this.ctx.createGain();
      this.engineGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.envGain = this.ctx.createGain();

      this.musicGain.connect(this.masterLimiter);
      this.engineGain.connect(this.spatialPanner ?? this.cockpitFilter);
      this.sfxGain.connect(this.cockpitFilter);
      this.envGain.connect(this.cockpitFilter);

      // Engine hybrid chain (recorded CC0 motor loops + harmonic synth backing)
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 540;
      this.engineFilter.Q.value = 2.8;

      this.engineMaster = this.ctx.createGain();
      this.engineMaster.gain.value = 0.0;

      const oscGain = this.ctx.createGain();
      oscGain.gain.value = 0.42;

      this.oscA = this.ctx.createOscillator();
      this.oscB = this.ctx.createOscillator();
      this.oscA.connect(oscGain);
      this.oscB.connect(oscGain);
      oscGain.connect(this.engineFilter);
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

      // Filtered noise buffer for tyre skid & wind rush
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1480;
      this.screechFilter.Q.value = 5.2;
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
      this.envNoiseFilter.frequency.value = 560;
      this.envNoiseGain = this.ctx.createGain();
      this.envNoiseGain.gain.value = 0.05;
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

      this.preloadRecordedSamples();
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
    if (p.sampleUrl && p.sampleUrl !== this.activeSampleUrl) {
      const buf = this.decodedBuffers.get(p.sampleUrl);
      if (buf) this.attachEngineSampleLoop(p.sampleUrl, buf);
    }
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
      this.engineSampleGain?.gain.setTargetAtTime(0, now, 0.12);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.08);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.08);
      this.rainSampleGain?.gain.setTargetAtTime(0, now, 0.25);
      return;
    }

    const r = Math.max(0, Math.min(1.1, rpmNorm));
    const freq = p.baseHz + (p.maxHz - p.baseHz) * r;
    this.oscA.frequency.setTargetAtTime(freq, now, 0.03);
    this.oscB.frequency.setTargetAtTime(freq * p.harmonicRatio, now, 0.03);
    this.engineFilter.frequency.setTargetAtTime(p.filterBase * (0.7 + r * 2.0 + throttle * 0.65), now, 0.04);
    this.engineMaster.gain.setTargetAtTime(0.28 + throttle * 0.36 + r * 0.2, now, 0.05);

    if (this.engineSampleSrc && this.engineSampleGain) {
      const rate = p.basePlaybackRate + (p.maxPlaybackRate - p.basePlaybackRate) * r;
      this.engineSampleSrc.playbackRate.setTargetAtTime(rate, now, 0.04);
      this.engineSampleGain.gain.setTargetAtTime(p.sampleUrl ? 0.85 + throttle * 0.35 : 0.0, now, 0.05);
    }

    if (this.turboOsc && this.turboGain) {
      const turboLvl = p.hasTurbo ? Math.max(0, (r - 0.32) * throttle) * 0.085 : 0;
      this.turboOsc.frequency.setTargetAtTime(1650 + r * 3900, now, 0.05);
      this.turboGain.gain.setTargetAtTime(turboLvl, now, 0.06);
    }

    if (this.screechGain) {
      const screech = isDrifting ? Math.min(0.45, 0.15 + (speedKmh / 240) * 0.3) : 0;
      this.screechGain.gain.setTargetAtTime(screech, now, 0.05);
    }

    const isWet = weather === 'rain' || weather === 'heavy_rain' || weather === 'storm';
    if (this.rainSampleGain) {
      const rainTarget = weather === 'storm' ? 0.62 : weather === 'heavy_rain' ? 0.48 : weather === 'rain' ? 0.28 : 0.0;
      this.rainSampleGain.gain.setTargetAtTime(rainTarget, now, 0.25);
    }
    if (this.ambienceSampleGain) {
      this.ambienceSampleGain.gain.setTargetAtTime(Math.max(0.08, 0.24 - speedKmh * 0.0007), now, 0.2);
    }
    if (weather === 'storm' && performance.now() - this.lastThunderMs > 14000) {
      this.lastThunderMs = performance.now();
      this.playOneShotBuffer('./assets/audio/sfx_thunder_impact.ogg', 0.45, 0.72);
    }

    if (this.envNoiseGain && this.envNoiseFilter) {
      const windLevel = Math.min(0.32, (speedKmh / 350) * 0.25) + (isWet ? 0.12 : 0.03);
      this.envNoiseGain.gain.setTargetAtTime(windLevel, now, 0.15);
      this.envNoiseFilter.frequency.setTargetAtTime(isWet ? 1500 : 480 + speedKmh * 2.6, now, 0.15);
    }
  }

  /** Interactive lobby showroom rev */
  public playRevBurst(): void {
    this.unlock();
    if (!this.ctx || !this.oscA || !this.oscB || !this.engineMaster) return;
    const now = this.ctx.currentTime;
    const p = ENGINE_PROFILES[this.currentProfile];
    this.engineMaster.gain.cancelScheduledValues(now);
    this.engineMaster.gain.setValueAtTime(0.3, now);
    this.engineMaster.gain.linearRampToValueAtTime(0.68, now + 0.32);
    this.engineMaster.gain.exponentialRampToValueAtTime(0.18, now + 1.15);

    if (this.engineSampleSrc && this.engineSampleGain && p.sampleUrl) {
      this.engineSampleGain.gain.cancelScheduledValues(now);
      this.engineSampleGain.gain.setValueAtTime(0.95, now);
      this.engineSampleSrc.playbackRate.cancelScheduledValues(now);
      this.engineSampleSrc.playbackRate.setValueAtTime(p.basePlaybackRate * 1.05, now);
      this.engineSampleSrc.playbackRate.exponentialRampToValueAtTime(p.maxPlaybackRate * 0.82, now + 0.36);
      this.engineSampleSrc.playbackRate.exponentialRampToValueAtTime(p.basePlaybackRate * 1.02, now + 1.15);
    }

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
    // Mechanical shift thump + turbo blowoff flutter
    this.playOneShotBuffer('./assets/audio/sfx_collision_thump.ogg', 0.22, 1.8);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.08);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playCollision(intensity: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const vol = Math.min(0.85, Math.max(0.18, intensity * 0.045));
    const played =
      intensity > 12
        ? this.playOneShotBuffer('./assets/audio/sfx_thunder_impact.ogg', vol * 0.85, 1.35)
        : this.playOneShotBuffer('./assets/audio/sfx_collision_thump.ogg', vol, 0.95);
    if (played) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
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
    if (this.playOneShotBuffer('./assets/audio/ui_press.ogg', 0.32, 1.0)) return;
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

  private startBackgroundMusicLoop(): void {
    if (typeof Audio !== 'undefined' && !this.bgMusicEl) {
      try {
        const audio = new Audio('./assets/audio/music_racing_main.ogg');
        audio.loop = true;
        audio.volume = Math.max(0, Math.min(1, this.volumes.music * 0.32));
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
        this.bgMusicEl.volume = Math.max(0, Math.min(1, this.volumes.music * 0.32));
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
    try {
      this.engineSampleSrc?.stop();
      this.rainSampleSrc?.stop();
      this.ambienceSampleSrc?.stop();
    } catch {
      // Ignore
    }
    void this.ctx?.close();
    this.ctx = null;
    this.initialized = false;
  }
}
