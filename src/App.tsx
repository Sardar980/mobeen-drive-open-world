import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { AuthScreen } from './components/AuthScreen';
import { DrivingHUD } from './components/DrivingHUD';
import { GarageScreen } from './components/GarageScreen';
import { IntroOverlay } from './components/IntroOverlay';
import { LibraryScreen } from './components/LibraryScreen';
import { MainLobby } from './components/MainLobby';
import { MissionsScreen } from './components/MissionsScreen';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { ProfileScreen } from './components/ProfileScreen';
import { SettingsModal } from './components/SettingsModal';
import { StoreScreen } from './components/StoreScreen';
import { WorldMapModal } from './components/WorldMapModal';
import { getZoneById } from './data/biomes';
import { getDefaultCustomization, getVehicleById } from './data/vehicles';
import { AssetLoadProgress } from './engine/AssetManager';
import { GameEngine } from './engine/GameEngine';
import { GRAPHICS_CONFIGS } from './engine/GraphicsProfile';
import { MultiplayerClient } from './services/MultiplayerClient';
import { initializeNativeShell, triggerHapticImpact } from './services/NativeBridge';
import {
  applyValidatedReward,
  claimDailyLoginReward,
  clearLocalAuthSession,
  loadProfile,
  loadSettings,
  purchaseUpgrade,
  purchaseVehicle,
  recordRaceHistory,
  saveProfile,
  saveSettings,
} from './services/StorageService';
import {
  ActiveRaceState,
  AppScreen,
  BiomeId,
  DriverCharacter,
  GameSettings,
  MissionDef,
  MultiplayerRoomState,
  PlayerProfile,
  ShowroomCameraPreset,
  TelemetryData,
  TimeOfDay,
  UpgradeKey,
  VehicleCustomization,
  WeatherType,
} from './types/game';

const INITIAL_TELEMETRY: TelemetryData = {
  speedKmh: 0,
  rpm: 950,
  maxRpm: 8000,
  gear: 1,
  nitro: 100,
  isDrifting: false,
  driftScoreCurrent: 0,
  driftScoreTotal: 0,
  damagePercent: 0,
  surface: 'asphalt',
  zoneName: 'Mobeen Metropolis',
  position: [0, 0, 0],
  headingRad: 0,
  fps: 60,
  cameraMode: 'chase',
  activeChunks: 0,
  drawCalls: 0,
  wrongWay: false,
};

const INITIAL_RACE: ActiveRaceState = {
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
  wrongWay: false,
  claimToken: '',
};

export const App: React.FC = () => {
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  if (!mpClientRef.current) mpClientRef.current = new MultiplayerClient();

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [screen, setScreen] = useState<AppScreen>(() => (loadSettings().introSeen ? 'auth' : 'intro'));
  const [linkingGuest, setLinkingGuest] = useState(false);

  const [loadProgress, setLoadProgress] = useState<AssetLoadProgress>({
    loaded: 0,
    total: 5,
    percent: 0,
    stage: 'Initializing WebGL2 & Physics Engine...',
  });
  const [introState, setIntroState] = useState({
    elapsed: 0,
    actTitle: 'MOBEEN DIGITAL SOLUTIONS',
    actSubtitle: 'CREATED BY SARDAR MOBEEN',
  });

  const [showWorldMap, setShowWorldMap] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [missionsInitialChamps, setMissionsInitialChamps] = useState(false);
  const [showroomPreset, setShowroomPreset] = useState<ShowroomCameraPreset>('orbit');
  const [showroomLoading, setShowroomLoading] = useState(false);
  const [paused, setPaused] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [telemetry, setTelemetry] = useState<TelemetryData>(INITIAL_TELEMETRY);
  const [raceState, setRaceState] = useState<ActiveRaceState>(INITIAL_RACE);
  const [weather, setWeather] = useState<WeatherType>('clear');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');

  const [mpConnected, setMpConnected] = useState(false);
  const [mpStatus, setMpStatus] = useState('Not connected');
  const [mpRoom, setMpRoom] = useState<MultiplayerRoomState | null>(null);

  const lastLaunchRef = useRef<{
    mode: 'free_drive' | 'mission' | 'quick_race' | 'multiplayer';
    zoneId: BiomeId;
    weather: WeatherType;
    timeOfDay: TimeOfDay;
    mission?: MissionDef;
    aiCount?: number;
    laps?: number;
    waypoints?: Array<[number, number]>;
    startPos?: [number, number, number];
  } | null>(null);

  const profileRef = useRef(profile);
  profileRef.current = profile;

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4200);
  }, []);

  useEffect(() => {
    void initializeNativeShell();
    if (!canvasHostRef.current) return;

    const engine = new GameEngine(canvasHostRef.current, settings);
    engineRef.current = engine;

    engine.onIntroUpdate = (elapsed, actTitle, actSubtitle, finished) => {
      setIntroState({ elapsed, actTitle, actSubtitle });
      if (finished) {
        setSettings((prev) => {
          const next = { ...prev, introSeen: true };
          saveSettings(next);
          return next;
        });
        setScreen('auth');
        engine.setSceneMode('showroom');
      }
    };

    engine.onTelemetry = (t) => setTelemetry(t);
    engine.onRaceUpdate = (r) => setRaceState(r);
    engine.onShowroomLoadingChange = (loading) => setShowroomLoading(loading);

    engine.onRaceComplete = (completed) => {
      setRaceState(completed);
      void triggerHapticImpact(true);
      if (completed.phase === 'finished' && completed.results) {
        const res = completed.results;
        const cur = profileRef.current;
        const distKm = engine.consumeDistanceKm();
        const rewarded = applyValidatedReward(
          {
            ...cur,
            stats: { ...cur.stats, totalDistanceKm: cur.stats.totalDistanceKm + distKm },
          },
          completed.claimToken,
          completed.title,
          res.coinsEarned,
          res.xpEarned
        );
        let updated = recordRaceHistory(
          rewarded.profile,
          {
            id: `rh-${Date.now()}`,
            timestamp: Date.now(),
            mode: completed.mode,
            title: completed.title,
            vehicleId: cur.selectedVehicleId,
            position: res.position,
            totalRacers: res.totalRacers,
            timeSec: res.elapsedSec,
            bestLapSec: res.bestLapSec,
            stars: res.stars,
            coinsEarned: rewarded.applied ? res.coinsEarned : 0,
            xpEarned: rewarded.applied ? res.xpEarned : 0,
          },
          completed.mission?.id,
          completed.driftScoreTotal,
          completed.maxSpeedHitKmh,
          completed.mode === 'multiplayer'
        );
        if (completed.mission?.championshipId && res.championshipPointsEarned) {
          const cid = completed.mission.championshipId;
          updated = {
            ...updated,
            championshipPoints: {
              ...(updated.championshipPoints ?? {}),
              [cid]: (updated.championshipPoints?.[cid] ?? 0) + res.championshipPointsEarned,
            },
          };
          saveProfile(updated);
        }
        setProfile(updated);
        if (!updated.isGuest) {
          void mpClientRef.current?.validateEconomyReward(completed.claimToken, res.coinsEarned, res.xpEarned, completed.title).catch(() => {});
          void mpClientRef.current?.syncProfileToCloud(updated);
        }
        if (rewarded.applied) {
          showNotice(`Earned +${res.coinsEarned.toLocaleString()} Coins & +${res.xpEarned} XP!`);
        }
      }
    };

    void engine.preloadAssets((p) => {
      setLoadProgress(p);
      if (p.percent >= 100) {
        const curProf = profileRef.current;
        const spec = getVehicleById(curProf.selectedVehicleId);
        const cust = curProf.customizations[spec.id] ?? getDefaultCustomization(spec);
        engine.updateShowroomVehicle(spec.id, cust, curProf.selectedDriverId);
        if (settings.introSeen && engine.getSceneMode() === 'intro') {
          engine.setSceneMode('showroom');
        }
      }
    });

    (window as unknown as Record<string, unknown>).__MOBEEN_ENGINE__ = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const mp = mpClientRef.current!;
    mp.onConnectionChange = (ok, text) => {
      setMpConnected(ok);
      setMpStatus(text);
    };
    mp.onRoomUpdate = (room) => setMpRoom(room);
    mp.onServerError = (msg) => showNotice(msg);
    mp.onRemoteVehicle = (pkt) => engineRef.current?.updateRemotePlayerPacket(pkt);
    mp.onPlayerLeft = (pid) => engineRef.current?.removeRemotePlayer(pid);
    mp.onRaceStart = ({ room, waypoints, startPositions }) => {
      const myStart = startPositions[profileRef.current.id];
      setWeather(room.weather);
      setTimeOfDay(room.timeOfDay);
      const launchCfg = {
        mode: 'multiplayer' as const,
        zoneId: room.zoneId,
        weather: room.weather,
        timeOfDay: room.timeOfDay,
        aiCount: room.aiCount,
        laps: room.laps,
        waypoints,
        startPos: myStart,
      };
      lastLaunchRef.current = launchCfg;
      engineRef.current!.onNetworkPacketOut = (pkt) => mp.sendVehicleState(pkt);
      engineRef.current!.startDrivingSession({
        profile: profileRef.current,
        ...launchCfg,
      });
      setScreen('driving');
      setPaused(false);
    };
  }, [showNotice]);

  const refreshShowroom = useCallback((p: PlayerProfile, vehicleIdOverride?: string) => {
    const vid = vehicleIdOverride ?? p.selectedVehicleId;
    const spec = getVehicleById(vid);
    const cust = p.customizations[vid] ?? getDefaultCustomization(spec);
    engineRef.current?.updateShowroomVehicle(vid, cust, p.selectedDriverId);
  }, []);

  const launchDrive = useCallback((opts: NonNullable<typeof lastLaunchRef.current>) => {
    lastLaunchRef.current = opts;
    setWeather(opts.weather);
    setTimeOfDay(opts.timeOfDay);
    setShowWorldMap(false);
    setPaused(false);
    if (opts.mode !== 'multiplayer' && engineRef.current) {
      engineRef.current.onNetworkPacketOut = undefined;
    }
    engineRef.current?.startDrivingSession({
      profile: profileRef.current,
      ...opts,
    });
    setScreen('driving');
  }, []);

  const handleExitToLobby = useCallback(() => {
    const dist = engineRef.current?.consumeDistanceKm() ?? 0;
    if (dist > 0.05) {
      setProfile((prev) => {
        const next = { ...prev, stats: { ...prev.stats, totalDistanceKm: prev.stats.totalDistanceKm + dist } };
        saveProfile(next);
        return next;
      });
    }
    setPaused(false);
    engineRef.current?.setPaused(false);
    engineRef.current?.setSceneMode('showroom');
    refreshShowroom(profileRef.current);
    setScreen('lobby');
  }, [refreshShowroom]);

  const handleLogout = useCallback(() => {
    mpClientRef.current?.disconnect();
    clearLocalAuthSession();
    setShowSettings(false);
    setLinkingGuest(false);
    setScreen('auth');
    showNotice('Logged out. Sign in or continue as Guest.');
  }, [showNotice]);

  const handleSettingsChange = (patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      engineRef.current?.applySettings(next);
      return next;
    });
  };

  const handleSetShowroomPreset = useCallback((preset: ShowroomCameraPreset) => {
    setShowroomPreset(preset);
    engineRef.current?.setShowroomCameraPreset(preset);
  }, []);

  const handleZoomShowroom = useCallback((delta: number) => {
    engineRef.current?.zoomShowroom(delta);
  }, []);

  const handleCalibrateTilt = useCallback(() => {
    const offset = engineRef.current?.calibrateTilt() ?? 0;
    handleSettingsChange({ tiltCalibrationOffset: offset });
    showNotice(`Gyroscope calibrated at ${offset.toFixed(1)}° center.`);
  }, [showNotice]);

  const today = new Date().toISOString().slice(0, 10);
  const dailyAvailable = profile.lastDailyRewardDate !== today;
  const maxAllowedAI = GRAPHICS_CONFIGS[settings.graphics].maxAI;

  return (
    <div className="app-root">
      <div ref={canvasHostRef} className="webgl-host" />
      {toast && <div className="toast-banner">{toast}</div>}

      {screen === 'intro' && (
        <IntroOverlay
          progress={loadProgress}
          elapsed={introState.elapsed}
          actTitle={introState.actTitle}
          actSubtitle={introState.actSubtitle}
          canSkip={true}
          onSkip={() => {
            engineRef.current?.audio.playUIClick();
            handleSettingsChange({ introSeen: true });
            engineRef.current?.setSceneMode('showroom');
            refreshShowroom(profile);
            setScreen('auth');
          }}
        />
      )}

      {screen === 'auth' && (
        <AuthScreen
          mpClient={mpClientRef.current!}
          existingGuestProfile={profile}
          linkingMode={linkingGuest}
          onAuthenticated={(authProfile) => {
            saveProfile(authProfile);
            setProfile(authProfile);
            setLinkingGuest(false);
            engineRef.current?.setSceneMode('showroom');
            refreshShowroom(authProfile);
            setScreen('lobby');
            showNotice(`Welcome, ${authProfile.username}! Cloud profile active.`);
          }}
          onContinueGuest={(name) => {
            engineRef.current?.audio.playUIClick();
            const updated: PlayerProfile = { ...profile, username: name, isGuest: true, authProvider: 'guest' };
            saveProfile(updated);
            setProfile(updated);
            engineRef.current?.setSceneMode('showroom');
            refreshShowroom(updated);
            setScreen('lobby');
          }}
          onCancelLink={() => {
            setLinkingGuest(false);
            setScreen('profile');
          }}
        />
      )}

      {screen === 'lobby' && (
        <MainLobby
          profile={profile}
          dailyAvailable={dailyAvailable}
          showroomPreset={showroomPreset}
          onSetShowroomPreset={handleSetShowroomPreset}
          onZoomShowroom={handleZoomShowroom}
          onClaimDaily={() => {
            engineRef.current?.audio.playUIClick();
            const res = claimDailyLoginReward(profile);
            if (res.claimed) {
              setProfile(res.profile);
              showNotice(`Daily Login Day ${res.streak}: +${res.coins.toLocaleString()} Coins & +120 XP!`);
            }
          }}
          onPlayQuickRace={() => {
            engineRef.current?.audio.playUIClick();
            launchDrive({
              mode: 'quick_race',
              zoneId: 'modern_city',
              weather: 'clear',
              timeOfDay: 'day',
              aiCount: Math.min(7, maxAllowedAI),
              laps: 3,
            });
          }}
          onOpenWorldDrive={() => {
            engineRef.current?.audio.playUIClick();
            launchDrive({ mode: 'free_drive', zoneId: 'modern_city', weather: 'clear', timeOfDay: 'day' });
          }}
          onOpenCareer={() => { engineRef.current?.audio.playUIClick(); setMissionsInitialChamps(false); setScreen('missions'); }}
          onOpenChampionships={() => { engineRef.current?.audio.playUIClick(); setMissionsInitialChamps(true); setScreen('missions'); }}
          onOpenMissions={() => { engineRef.current?.audio.playUIClick(); setMissionsInitialChamps(false); setScreen('missions'); }}
          onOpenMultiplayer={() => { engineRef.current?.audio.playUIClick(); setScreen('multiplayer'); }}
          onOpenGarage={() => {
            engineRef.current?.audio.playUIClick();
            handleSetShowroomPreset('orbit');
            refreshShowroom(profile);
            setScreen('garage');
          }}
          onOpenLibrary={() => { engineRef.current?.audio.playUIClick(); setScreen('library'); }}
          onOpenWorldMap={() => { engineRef.current?.audio.playUIClick(); setShowWorldMap(true); }}
          onOpenStore={() => {
            engineRef.current?.audio.playUIClick();
            handleSetShowroomPreset('orbit');
            setScreen('store');
          }}
          onOpenProfile={() => { engineRef.current?.audio.playUIClick(); setScreen('profile'); }}
          onOpenSettings={() => { engineRef.current?.audio.playUIClick(); setShowSettings(true); }}
          onLogout={handleLogout}
          onRevEngine={() => engineRef.current?.revShowroomEngine()}
        />
      )}

      {screen === 'library' && (
        <LibraryScreen
          profile={profile}
          onBack={() => setScreen('lobby')}
          onOpenGarage={() => { refreshShowroom(profile); setScreen('garage'); }}
          onOpenMissions={() => { setMissionsInitialChamps(false); setScreen('missions'); }}
          onFastTravel={(zoneId) => {
            const z = getZoneById(zoneId);
            launchDrive({ mode: 'free_drive', zoneId, weather: z.defaultWeather, timeOfDay: 'day' });
          }}
        />
      )}

      {screen === 'garage' && (
        <GarageScreen
          profile={profile}
          showroomPreset={showroomPreset}
          showroomLoading={showroomLoading}
          onSetShowroomPreset={handleSetShowroomPreset}
          onZoomShowroom={handleZoomShowroom}
          onBack={() => { handleSetShowroomPreset('orbit'); refreshShowroom(profile); setScreen('lobby'); }}
          onPreviewVehicle={(vid) => refreshShowroom(profile, vid)}
          onSelectVehicle={(vid) => {
            engineRef.current?.audio.playUIClick();
            const next = { ...profile, selectedVehicleId: vid };
            saveProfile(next);
            setProfile(next);
            refreshShowroom(next, vid);
            mpClientRef.current?.updateVehicle(vid, next.customizations[vid]?.color ?? '#e11d48');
          }}
          onPurchaseVehicle={(vid) => {
            const res = purchaseVehicle(profile, vid);
            if (res.ok) {
              setProfile(res.profile);
              refreshShowroom(res.profile, vid);
            }
            return { ok: res.ok, error: res.error };
          }}
          onUpdateCustomization={(vid, patch: Partial<VehicleCustomization>) => {
            const spec = getVehicleById(vid);
            const prevCust = profile.customizations[vid] ?? getDefaultCustomization(spec);
            const merged = { ...prevCust, ...patch };
            const next: PlayerProfile = {
              ...profile,
              customizations: { ...profile.customizations, [vid]: merged },
            };
            saveProfile(next);
            setProfile(next);
            refreshShowroom(next, vid);
          }}
          onPurchaseUpgrade={(vid, key: UpgradeKey) => {
            const res = purchaseUpgrade(profile, vid, key);
            if (res.ok) setProfile(res.profile);
            return { ok: res.ok, error: res.error };
          }}
          onSelectDriver={(driverId, outfit: DriverCharacter['outfitStyle'], helmet: DriverCharacter['helmetStyle']) => {
            const next: PlayerProfile = {
              ...profile,
              selectedDriverId: driverId,
              driverOutfit: outfit,
              driverHelmet: helmet,
            };
            saveProfile(next);
            setProfile(next);
            refreshShowroom(next);
          }}
        />
      )}

      {screen === 'missions' && (
        <MissionsScreen
          profile={profile}
          initialShowChamps={missionsInitialChamps}
          onBack={() => setScreen('lobby')}
          onLaunchMission={(m) => {
            engineRef.current?.audio.playUIClick();
            launchDrive({
              mode: 'mission',
              zoneId: m.zoneId,
              weather: m.weather,
              timeOfDay: m.timeOfDay,
              mission: m,
              aiCount: m.aiCount,
              laps: m.laps,
              waypoints: m.waypoints,
              startPos: m.startPos,
            });
          }}
        />
      )}

      {screen === 'multiplayer' && (
        <MultiplayerLobby
          profile={profile}
          mpClient={mpClientRef.current!}
          room={mpRoom}
          connected={mpConnected}
          connectionStatus={mpStatus}
          maxAllowedAI={maxAllowedAI}
          onBack={() => setScreen('lobby')}
        />
      )}

      {screen === 'store' && (
        <StoreScreen
          profile={profile}
          showroomPreset={showroomPreset}
          showroomLoading={showroomLoading}
          onSetShowroomPreset={handleSetShowroomPreset}
          onZoomShowroom={handleZoomShowroom}
          onPreviewVehicle={(vid) => refreshShowroom(profile, vid)}
          onBack={() => { handleSetShowroomPreset('orbit'); refreshShowroom(profile); setScreen('lobby'); }}
          onBuyVehicle={(vid) => {
            const res = purchaseVehicle(profile, vid);
            if (res.ok) {
              setProfile(res.profile);
              refreshShowroom(res.profile, vid);
            }
            return { ok: res.ok, error: res.error };
          }}
          onBuyStoreItem={(itemId, price, label) => {
            if (profile.ownedStoreItems.includes(itemId)) return { ok: false, error: 'Already owned.' };
            if (profile.coins < price) return { ok: false, error: `Insufficient coins. Need ${price.toLocaleString()} Coins.` };
            const next: PlayerProfile = {
              ...profile,
              coins: profile.coins - price,
              ownedStoreItems: [...profile.ownedStoreItems, itemId],
              purchaseHistory: [
                { id: `cos-${Date.now()}`, timestamp: Date.now(), itemName: label, price, kind: 'cosmetic' },
                ...(profile.purchaseHistory ?? []).slice(0, 59),
              ],
            };
            saveProfile(next);
            setProfile(next);
            return { ok: true };
          }}
        />
      )}

      {screen === 'profile' && (
        <ProfileScreen
          profile={profile}
          onBack={() => setScreen('lobby')}
          onLinkAccount={() => {
            setLinkingGuest(true);
            setScreen('auth');
          }}
        />
      )}

      {screen === 'driving' && (
        <DrivingHUD
          telemetry={telemetry}
          raceState={raceState}
          settings={settings}
          weather={weather}
          timeOfDay={timeOfDay}
          paused={paused}
          onTogglePause={() => {
            const next = !paused;
            setPaused(next);
            engineRef.current?.setPaused(next);
          }}
          onCycleCamera={() => {
            const m = engineRef.current?.cycleCamera();
            if (m) handleSettingsChange({ cameraMode: m });
          }}
          onCockpitLookPreset={(yawRad) => {
            engineRef.current?.cameraSystem.setCockpitLookAngles(yawRad, -0.04);
          }}
          onCalibrateTilt={handleCalibrateTilt}
          onOpenWorldMap={() => setShowWorldMap(true)}
          onOpenSettings={() => setShowSettings(true)}
          onResetCar={() => engineRef.current?.resetVehicle()}
          onHorn={() => engineRef.current?.triggerHorn()}
          onExitToLobby={handleExitToLobby}
          onRetryRace={() => {
            if (lastLaunchRef.current) launchDrive(lastLaunchRef.current);
          }}
          onChangeWeatherTime={(w, t) => {
            setWeather(w);
            setTimeOfDay(t);
            engineRef.current?.setWeatherAndTime(w, t);
          }}
          onTouchInput={(patch) => engineRef.current?.setTouchControls(patch)}
          onShift={(dir) => engineRef.current?.triggerShift(dir)}
        />
      )}

      {showWorldMap && (
        <WorldMapModal
          playerPos={telemetry.position}
          onClose={() => setShowWorldMap(false)}
          onFastTravel={(zoneId) => {
            const z = getZoneById(zoneId);
            if (screen === 'driving') {
              engineRef.current?.fastTravelToZone(zoneId);
              setWeather(z.defaultWeather);
              setShowWorldMap(false);
              showNotice(`Fast traveled to ${z.name}`);
            } else {
              launchDrive({ mode: 'free_drive', zoneId, weather: z.defaultWeather, timeOfDay: 'day' });
            }
          }}
          onStartZoneRace={(zoneId) => {
            const z = getZoneById(zoneId);
            launchDrive({
              mode: 'quick_race',
              zoneId,
              weather: z.defaultWeather,
              timeOfDay: 'day',
              aiCount: Math.min(7, maxAllowedAI),
              laps: 3,
            });
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onCalibrateTilt={handleCalibrateTilt}
          onReplayIntro={() => {
            setShowSettings(false);
            engineRef.current?.setSceneMode('intro');
            setScreen('intro');
          }}
          onLogout={handleLogout}
          onClose={() => setShowSettings(false)}
        />
      )}

      {(import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_ENABLE_VERCEL_ANALYTICS === 'true' &&
        typeof window !== 'undefined' &&
        window.location.protocol === 'https:' &&
        window.location.hostname.endsWith('vercel.app') && (
          <>
            <Analytics />
            <SpeedInsights />
          </>
        )}
    </div>
  );
};
