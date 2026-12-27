import React from 'react';
import {
  Car,
  Coins,
  Compass,
  Eye,
  Flag,
  Flame,
  Gift,
  Library,
  LogOut,
  Map,
  Play,
  Settings,
  ShoppingBag,
  Trophy,
  User,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { computeEffectiveStats, DEFAULT_UPGRADES, getVehicleById, VEHICLES } from '../data/vehicles';
import { PlayerProfile, ShowroomCameraPreset } from '../types/game';
import { xpForLevel } from '../services/StorageService';

interface Props {
  profile: PlayerProfile;
  dailyAvailable: boolean;
  showroomPreset: ShowroomCameraPreset;
  onSetShowroomPreset: (p: ShowroomCameraPreset) => void;
  onZoomShowroom: (delta: number) => void;
  onClaimDaily: () => void;
  onPlayQuickRace: () => void;
  onOpenWorldDrive: () => void;
  onOpenCareer: () => void;
  onOpenChampionships: () => void;
  onOpenMissions: () => void;
  onOpenMultiplayer: () => void;
  onOpenGarage: () => void;
  onOpenLibrary: () => void;
  onOpenWorldMap: () => void;
  onOpenStore: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  onRevEngine: () => void;
}

export const MainLobby: React.FC<Props> = ({
  profile,
  dailyAvailable,
  showroomPreset,
  onSetShowroomPreset,
  onZoomShowroom,
  onClaimDaily,
  onPlayQuickRace,
  onOpenWorldDrive,
  onOpenCareer,
  onOpenChampionships,
  onOpenMissions,
  onOpenMultiplayer,
  onOpenGarage,
  onOpenLibrary,
  onOpenWorldMap,
  onOpenStore,
  onOpenProfile,
  onOpenSettings,
  onLogout,
  onRevEngine,
}) => {
  const car = getVehicleById(profile.selectedVehicleId);
  const upg = profile.upgrades[car.id] ?? DEFAULT_UPGRADES;
  const stats = computeEffectiveStats(car, upg);
  const completedCount = Object.keys(profile.completedMissions).length;
  const xpGoal = xpForLevel(profile.level);

  return (
    <div className="lobby-shell">
      {/* Row 1: Single Sleek Non-Overlapping Top Navigation Bar */}
      <header className="lobby-topbar glass-panel">
        <div className="lobby-brand">
          <img src="./assets/logo.png" alt="Mobeen Drive Emblem" className="lobby-logo-img" />
          <div className="lobby-brand-text">
            <div className="lobby-title">MOBEEN DRIVE: OPEN WORLD</div>
            <div className="lobby-credit">CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS</div>
          </div>
        </div>

        <div className="lobby-player-strip">
          <div className="stat-chip coin-chip" title="Coin Balance">
            <Coins size={14} className="text-amber" />
            <span>{profile.coins.toLocaleString()}</span>
          </div>
          <div className="stat-chip xp-chip" title="Driver Level & XP">
            <Trophy size={13} className="text-cyan" />
            <span>LVL {profile.level} • {profile.xp}/{xpGoal} XP</span>
          </div>
          <button id="btn-profile-chip" className="stat-chip clickable" onClick={onOpenProfile} title="Driver Profile">
            <User size={14} />
            <span className="truncate-name">{profile.username}</span>
          </button>
          <button id="btn-settings" className="icon-btn" onClick={onOpenSettings} title="Settings">
            <Settings size={16} />
          </button>
          <button id="btn-logout" className="icon-btn" onClick={onLogout} title="Logout">
            <LogOut size={15} />
          </button>
        </div>
      </header>

      {/* Row 2: Three-Column Non-Overlapping Flex Stage over 3D Showroom */}
      <div className="lobby-stage">
        {/* Left Navigation Column */}
        <aside className="lobby-left-col">
          <button id="btn-play" className="nav-card nav-primary" onClick={onPlayQuickRace}>
            <Play size={18} />
            <div>
              <strong>PLAY RACE</strong>
              <span>3-Lap Grid Race</span>
            </div>
          </button>

          <button id="btn-open-world" className="nav-card" onClick={onOpenWorldDrive}>
            <Compass size={17} className="text-cyan" />
            <div>
              <strong>OPEN WORLD</strong>
              <span>Free Drive • 16 Biomes</span>
            </div>
          </button>

          <button id="btn-career" className="nav-card" onClick={onOpenCareer}>
            <Flag size={17} className="text-amber" />
            <div>
              <strong>MISSIONS</strong>
              <span>{completedCount}/120 Progressive</span>
            </div>
          </button>

          <button id="btn-championships" className="nav-card" onClick={onOpenChampionships}>
            <Trophy size={17} className="text-amber" />
            <div>
              <strong>CHAMPIONSHIPS</strong>
              <span>6 Pro Cup Series</span>
            </div>
          </button>

          <button id="btn-multiplayer" className="nav-card" onClick={onOpenMultiplayer}>
            <Users size={17} className="text-emerald" />
            <div>
              <strong>MULTIPLAYER</strong>
              <span>2–6 Humans + AI</span>
            </div>
          </button>

          <div className="nav-grid-2">
            <button id="btn-garage" className="nav-mini" onClick={onOpenGarage}>
              <Car size={15} /> <span>GARAGE ({VEHICLES.length})</span>
            </button>
            <button id="btn-store" className="nav-mini" onClick={onOpenStore}>
              <ShoppingBag size={15} /> <span>STORE</span>
            </button>
            <button id="btn-worldmap" className="nav-mini" onClick={onOpenWorldMap}>
              <Map size={15} /> <span>WORLD MAP</span>
            </button>
            <button id="btn-library" className="nav-mini" onClick={onOpenLibrary}>
              <Library size={15} /> <span>LIBRARY</span>
            </button>
          </div>
        </aside>

        {/* Center Unobstructed 3D Showroom Viewport + Compact Bottom Camera Bar */}
        <div className="lobby-center-stage">
          <div className="showroom-cam-bar glass-panel">
            {(['orbit', 'front', 'rear', 'side', 'interior'] as ShowroomCameraPreset[]).map((p) => (
              <button
                key={p}
                className={`cam-pill ${showroomPreset === p ? 'active' : ''}`}
                onClick={() => onSetShowroomPreset(p)}
              >
                {p === 'orbit' ? '360°' : p === 'interior' ? <><Eye size={12} /> CABIN</> : p.toUpperCase()}
              </button>
            ))}
            <button className="cam-pill" onClick={() => onZoomShowroom(-0.7)} title="Zoom In">
              <ZoomIn size={13} />
            </button>
            <button className="cam-pill" onClick={() => onZoomShowroom(0.7)} title="Zoom Out">
              <ZoomOut size={13} />
            </button>
          </div>
        </div>

        {/* Right Selected Vehicle Showcase Column */}
        <aside className="lobby-right-col">
          {dailyAvailable && (
            <button className="daily-banner" onClick={onClaimDaily}>
              <Gift size={16} />
              <div>
                <strong>DAILY REWARD READY!</strong>
                <span>Tap to claim streak coins + XP</span>
              </div>
            </button>
          )}

          <div className="glass-panel vehicle-showcase-card">
            <div className="badge-row">
              <span className="pill-cat">{car.category}</span>
              <span className="pill-drive">{car.physics.drivetrain} • {car.physics.maxSpeedKmh} km/h</span>
            </div>
            <h2 className="car-title">{car.name}</h2>
            <div className="car-brand">{car.brand} • {profile.ownedVehicleIds.length}/{VEHICLES.length} Owned</div>

            <div className="stat-bars compact">
              {[
                ['SPEED', stats.speed],
                ['ACCEL', stats.acceleration],
                ['HANDLING', stats.handling],
                ['BRAKING', stats.braking],
                ['OFF-ROAD', stats.offroad],
              ].map(([label, val]) => (
                <div key={String(label)} className="stat-row">
                  <span>{label}</span>
                  <div className="bar-bg"><div className="bar-fg" style={{ width: `${val}%` }} /></div>
                  <strong>{val}</strong>
                </div>
              ))}
            </div>

            <div className="showcase-actions">
              <button id="btn-rev-engine" className="btn btn-sm btn-amber" onClick={onRevEngine}>
                <Flame size={14} /> REV
              </button>
              <button className="btn btn-sm btn-outline" onClick={onOpenGarage}>
                <Car size={14} /> GARAGE
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
