import React from 'react';
import {
  Car,
  Coins,
  Compass,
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
  Volume2,
} from 'lucide-react';
import { computeEffectiveStats, DEFAULT_UPGRADES, getVehicleById } from '../data/vehicles';
import { PlayerProfile } from '../types/game';
import { xpForLevel } from '../services/StorageService';

interface Props {
  profile: PlayerProfile;
  dailyAvailable: boolean;
  onClaimDaily: () => void;
  onPlayQuickRace: () => void;
  onOpenWorldDrive: () => void;
  onOpenCareer: () => void;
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
  onClaimDaily,
  onPlayQuickRace,
  onOpenWorldDrive,
  onOpenCareer,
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
      {/* Top Status Bar */}
      <header className="lobby-topbar glass-panel">
        <div className="lobby-brand">
          <div className="lobby-logo-badge">MD</div>
          <div>
            <div className="lobby-title">MOBEEN DRIVE: OPEN WORLD</div>
            <div className="lobby-credit">CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS</div>
          </div>
        </div>

        <div className="lobby-player-strip">
          <div className="stat-chip coin-chip" title="Coin Balance">
            <Coins size={16} className="text-amber" />
            <span>{profile.coins.toLocaleString()}</span>
          </div>
          <div className="stat-chip" title="Driver Level & XP">
            <Trophy size={15} className="text-cyan" />
            <span>LVL {profile.level} ({profile.xp}/{xpGoal} XP)</span>
          </div>
          <button className="stat-chip clickable" onClick={onOpenProfile}>
            <User size={15} />
            <span>{profile.username} {profile.isGuest ? '(Guest)' : ''}</span>
          </button>
          <button id="btn-settings" className="icon-btn" onClick={onOpenSettings} title="Settings">
            <Settings size={18} />
          </button>
          <button id="btn-logout" className="icon-btn" onClick={onLogout} title="Logout / Account">
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {/* Left Primary Navigation Rail */}
      <aside className="lobby-left-nav">
        <button id="btn-play" className="nav-card nav-primary" onClick={onPlayQuickRace}>
          <Play size={20} />
          <div>
            <strong>PLAY (3-LAP RACE)</strong>
            <span>Instant Grid Race (AI Pack)</span>
          </div>
        </button>

        <button id="btn-open-world" className="nav-card" onClick={onOpenWorldDrive}>
          <Compass size={19} className="text-cyan" />
          <div>
            <strong>OPEN WORLD</strong>
            <span>Free Drive • 16 Biomes</span>
          </div>
        </button>

        <button id="btn-career" className="nav-card" onClick={onOpenCareer}>
          <Trophy size={19} className="text-amber" />
          <div>
            <strong>CAREER & CUPS</strong>
            <span>{completedCount}/120 Missions • 6 Cups</span>
          </div>
        </button>

        <button id="btn-multiplayer" className="nav-card" onClick={onOpenMultiplayer}>
          <Users size={19} className="text-emerald" />
          <div>
            <strong>MULTIPLAYER</strong>
            <span>2–6 Humans + AI Rooms</span>
          </div>
        </button>

        <div className="nav-grid-2">
          <button id="btn-garage" className="nav-mini" onClick={onOpenGarage}>
            <Car size={18} /> <span>GARAGE</span>
          </button>
          <button id="btn-library" className="nav-mini" onClick={onOpenLibrary}>
            <Library size={18} /> <span>LIBRARY</span>
          </button>
          <button id="btn-missions" className="nav-mini" onClick={onOpenMissions}>
            <Flag size={18} /> <span>MISSIONS</span>
          </button>
          <button id="btn-worldmap" className="nav-mini" onClick={onOpenWorldMap}>
            <Map size={18} /> <span>WORLD MAP</span>
          </button>
          <button id="btn-store" className="nav-mini" onClick={onOpenStore}>
            <ShoppingBag size={18} /> <span>STORE</span>
          </button>
          <button id="btn-profile" className="nav-mini" onClick={onOpenProfile}>
            <User size={18} /> <span>PROFILE</span>
          </button>
        </div>
      </aside>

      {/* Right Selected Vehicle Card over 3D Showroom */}
      <aside className="lobby-right-panel">
        {dailyAvailable && (
          <button className="daily-banner" onClick={onClaimDaily}>
            <Gift size={18} />
            <div>
              <strong>DAILY LOGIN REWARD READY!</strong>
              <span>Tap to claim streak coins + XP</span>
            </div>
          </button>
        )}

        <div className="glass-panel vehicle-showcase-card">
          <div className="badge-row">
            <span className="pill-cat">{car.category}</span>
            <span className="pill-drive">{car.physics.drivetrain} • {car.engineSound.replace('_', ' ')}</span>
          </div>
          <h2 className="car-title">{car.name}</h2>
          <div className="car-brand">{car.brand} • {car.physics.maxSpeedKmh} km/h Stock Top Speed</div>

          <div className="stat-bars">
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
            <button id="btn-rev-engine" className="btn btn-amber" onClick={onRevEngine}>
              <Flame size={15} /> REV ENGINE
            </button>
            <button className="btn btn-outline" onClick={onOpenGarage}>
              <Car size={15} /> TUNE & CUSTOMIZE
            </button>
          </div>
          <div className="hint-line">
            <Volume2 size={13} /> Drag anywhere on the 3D car to rotate • Scroll to zoom
          </div>
        </div>
      </aside>
    </div>
  );
};
