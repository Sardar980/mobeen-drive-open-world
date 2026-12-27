import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  Car,
  CheckCircle2,
  Download,
  Flag,
  HardDrive,
  Library,
  Lock,
  Map,
  Trophy,
  User,
} from 'lucide-react';
import { WORLD_ZONES } from '../data/biomes';
import { DRIVERS } from '../data/drivers';
import { CHAMPIONSHIPS, MISSIONS } from '../data/missions';
import { VEHICLES } from '../data/vehicles';
import { PlayerProfile } from '../types/game';

interface Props {
  profile: PlayerProfile;
  onBack: () => void;
  onOpenGarage: () => void;
  onOpenMissions: () => void;
  onFastTravel: (zoneId: (typeof WORLD_ZONES)[number]['id']) => void;
}

type LibTab = 'vehicles' | 'tracks' | 'championships' | 'drivers' | 'packs';

const ASSET_PACKS = [
  {
    id: 'core-vehicles-glb',
    name: 'Core 21-Vehicle Licensed GLB Pack',
    sizeMb: 21.1,
    status: 'INSTALLED',
    desc: 'All 21 individual GLB models (Ferrari 458 Draco, Khronos Concept Hypercar, Classic Roadster, Cesium Truck, 17 Kenney CC0 vehicles).',
  },
  {
    id: 'world-hdri-pbr',
    name: 'Open-World PBR Textures, VirtualCity GLB & 3x HDRI Pack',
    sizeMb: 12.8,
    status: 'INSTALLED',
    desc: 'Venice Sunset, Pedestrian Overpass & Quarry HDRIs, VirtualCity architectural plaza, grass/brick/water normal maps.',
  },
  {
    id: 'audio-music-pack',
    name: 'Licensed OGG Soundtrack & UI Audio Pack',
    sizeMb: 6.8,
    status: 'INSTALLED',
    desc: 'Racing soundtrack, lobby music, victory cue, and UI sound effects integrated into AudioEngine.',
  },
  {
    id: 'draco-basis-decoders',
    name: 'Offline Draco WASM & Basis KTX2 Decoders',
    sizeMb: 2.5,
    status: 'INSTALLED',
    desc: 'Bundled locally inside public/libs/ for 100% offline mobile & desktop 3D decoding.',
  },
  {
    id: 'ultra-4k-dlc',
    name: 'Optional 4K Ultra Environment & Multi-Track DLC Pack (Delivery Mode B)',
    sizeMb: 520.0,
    status: 'DOWNLOADABLE',
    desc: 'Optional high-resolution expansion architecture (compact APK + downloadable packs comparison in docs/ASSET_INVENTORY.md). Requires external CDN hosting.',
  },
];

export const LibraryScreen: React.FC<Props> = ({
  profile,
  onBack,
  onOpenGarage,
  onOpenMissions,
  onFastTravel,
}) => {
  const [tab, setTab] = useState<LibTab>('vehicles');
  const completedMissions = Object.keys(profile.completedMissions).length;

  return (
    <div className="full-screen-panel">
      <header className="screen-topbar glass-panel">
        <button className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} /> LOBBY
        </button>
        <div className="row-gap">
          <Library size={18} className="text-amber" />
          <h2>MOBEEN DRIVE GAME LIBRARY & COLLECTION</h2>
        </div>
        <div className="screen-tabs">
          <button className={tab === 'vehicles' ? 'active' : ''} onClick={() => setTab('vehicles')}>
            <Car size={14} /> VEHICLES ({profile.ownedVehicleIds.length}/{VEHICLES.length})
          </button>
          <button className={tab === 'tracks' ? 'active' : ''} onClick={() => setTab('tracks')}>
            <Map size={14} /> TRACKS ({WORLD_ZONES.length})
          </button>
          <button className={tab === 'championships' ? 'active' : ''} onClick={() => setTab('championships')}>
            <Trophy size={14} /> CHAMPIONSHIPS ({CHAMPIONSHIPS.length})
          </button>
          <button className={tab === 'drivers' ? 'active' : ''} onClick={() => setTab('drivers')}>
            <User size={14} /> DRIVERS ({DRIVERS.length})
          </button>
          <button className={tab === 'packs' ? 'active' : ''} onClick={() => setTab('packs')}>
            <HardDrive size={14} /> ASSET PACKS
          </button>
        </div>
      </header>

      <div className="store-content">
        {tab === 'vehicles' && (
          <div className="store-grid">
            {VEHICLES.map((v) => {
              const owned = profile.ownedVehicleIds.includes(v.id);
              return (
                <div key={v.id} className="store-card glass-panel">
                  <div className="mission-card-head">
                    <span className="pill-cat">{v.category}</span>
                    <span className={`ownership-tag ${owned ? 'owned' : 'locked'}`}>
                      {owned ? 'UNLOCKED' : `${v.price.toLocaleString()} C`}
                    </span>
                  </div>
                  <h4>{v.name}</h4>
                  <p className="muted-sm">{v.description}</p>
                  <div className="mission-meta">
                    <span>{v.physics.maxSpeedKmh} km/h</span>
                    <span>{v.physics.drivetrain}</span>
                    <span>{v.glbLicense.split(' ')[0]} GLB</span>
                  </div>
                  <div className="store-card-foot">
                    <span className="muted-sm">{v.glbPath.split('/').pop()}</span>
                    <button className="btn btn-sm btn-outline" onClick={onOpenGarage}>
                      {owned ? 'INSPECT IN GARAGE' : 'VIEW IN GARAGE'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'tracks' && (
          <div className="store-grid">
            {WORLD_ZONES.map((z) => {
              const mCount = MISSIONS.filter((m) => m.zoneId === z.id).length;
              return (
                <div key={z.id} className="store-card glass-panel">
                  <div className="mission-card-head">
                    <span className="pill-cat">{z.surface.toUpperCase()}</span>
                    <span className="tier-tag">{mCount} MISSIONS</span>
                  </div>
                  <h4>{z.name}</h4>
                  <p className="muted-sm">{z.subtitle}</p>
                  <div className="store-card-foot">
                    <span className="muted-sm">Default: {z.defaultWeather.replace('_', ' ')}</span>
                    <button className="btn btn-sm btn-cyan" onClick={() => onFastTravel(z.id)}>
                      DRIVE HERE
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'championships' && (
          <div className="store-grid">
            {CHAMPIONSHIPS.map((c) => {
              const pts = profile.championshipPoints?.[c.id] ?? 0;
              const cleared = c.missionIds.filter((id) => Boolean(profile.completedMissions[id])).length;
              return (
                <div key={c.id} className="store-card glass-panel">
                  <div className="mission-card-head">
                    <span className="pill-cat">TIER {c.tier} SERIES</span>
                    <span className="tier-tag">{pts} PTS</span>
                  </div>
                  <h4>{c.title}</h4>
                  <p className="muted-sm">{c.subtitle}</p>
                  <div className="mission-meta">
                    <span>Rounds: {cleared}/{c.missionIds.length}</span>
                    <span>Bonus: +{c.bonusCoins.toLocaleString()} C</span>
                  </div>
                  <div className="store-card-foot">
                    <span className="muted-sm"><Flag size={13} /> {completedMissions}/120 Career Total</span>
                    <button className="btn btn-sm btn-amber" onClick={onOpenMissions}>
                      ENTER SERIES
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'drivers' && (
          <div className="store-grid">
            {DRIVERS.map((d) => (
              <div key={d.id} className="store-card glass-panel">
                <div className="mission-card-head">
                  <span className="pill-cat">{d.nationality}</span>
                  <span className="tier-tag">{d.gender.toUpperCase()}</span>
                </div>
                <h4>{d.name}</h4>
                <p className="muted-sm">Specialty: {d.specialty}</p>
                <div className="store-card-foot">
                  <span className="muted-sm">Outfit: {d.outfitStyle.replace('_', ' ')}</span>
                  <button className="btn btn-sm btn-outline" onClick={onOpenGarage}>
                    {profile.selectedDriverId === d.id ? 'EQUIPPED' : 'SELECT IN GARAGE'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'packs' && (
          <div className="store-grid">
            {ASSET_PACKS.map((p) => {
              const installed = p.status === 'INSTALLED';
              return (
                <div key={p.id} className="store-card glass-panel">
                  <div className="mission-card-head">
                    <span className={`ownership-tag ${installed ? 'owned' : 'locked'}`}>
                      {installed ? <><CheckCircle2 size={12} /> INSTALLED</> : <><Download size={12} /> OPTIONAL CDN PACK</>}
                    </span>
                    <span className="tier-tag">{p.sizeMb.toFixed(1)} MB</span>
                  </div>
                  <h4>{p.name}</h4>
                  <p className="muted-sm">{p.desc}</p>
                  <div className="store-card-foot">
                    <span className="muted-sm">
                      {installed ? 'Bundled offline in app assets' : <><Lock size={12} /> External CDN setup required</>}
                    </span>
                    <Award size={15} className={installed ? 'text-emerald' : 'muted-sm'} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
