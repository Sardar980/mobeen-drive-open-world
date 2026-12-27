import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Car,
  CheckCircle2,
  Download,
  Flag,
  HardDrive,
  Library,
  Map,
  Trash2,
  Trophy,
  User,
  XCircle,
} from 'lucide-react';
import { WORLD_ZONES } from '../data/biomes';
import { DRIVERS } from '../data/drivers';
import { CHAMPIONSHIPS, MISSIONS } from '../data/missions';
import { VEHICLES } from '../data/vehicles';
import {
  AssetPackManager,
  HDPackDef,
  HDPacksManifest,
  PackDownloadProgress,
  StorageCheckResult,
} from '../services/AssetPackManager';
import { PlayerProfile } from '../types/game';

interface Props {
  profile: PlayerProfile;
  onBack: () => void;
  onOpenGarage: () => void;
  onOpenMissions: () => void;
  onFastTravel: (zoneId: (typeof WORLD_ZONES)[number]['id']) => void;
}

type LibTab = 'vehicles' | 'tracks' | 'championships' | 'drivers' | 'packs';

const CORE_BUNDLED_MODULES = [
  {
    id: 'core-vehicles-glb',
    name: '28 Realistic Licensed GLB Vehicles (Zero Toy Models)',
    sizeMiB: 74.6,
    desc: 'Ferrari 458 Italia (358k tris), Khronos Concept Hypercar (213k), Mercedes 300 SL Gullwing (145k), BMW M4 Competition (92k), Vintage GP Racer (48k) + 23 visually-verified realistic PBR CC0 vehicles.',
  },
  {
    id: 'core-env-models',
    name: 'Realistic 3D Architectural, Trees & Photogrammetry Nature Pack',
    sizeMiB: 45.4,
    desc: 'Modern Petrol Station, Auto Repair Garage, Glass Office Tower, Art Deco Skyscraper, Apartment Block, 1-Kanal House, Heritage Villa, Shophouse Row, Spruce/Palm/Oak Trees, Street Lamps, VirtualCity & Poly Haven Boulders.',
  },
  {
    id: 'core-pbr-hdri',
    name: 'Poly Haven CC0 PBR Biome Textures & 9 Sky HDRIs',
    sizeMiB: 38.2,
    desc: '10 Poly Haven 1K Diffuse+Normal+Roughness biome PBR sets (Asphalt, Pit Lane, Snow, Mountain Rock, Desert Sand, Mud, Brick, Concrete) + 9 HDRI reflection domes.',
  },
  {
    id: 'core-audio-libs',
    name: 'Genuine Recorded CC0 Engine/Weather Audio & Offline Decoders',
    sizeMiB: 23.3,
    desc: '4 real CC0 vehicle motor loops, rain drops, night nature ambience, thunder & collision impacts, licensed racing soundtrack, plus offline Draco, Meshopt & Basis WASM decoders.',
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
  const [manifest, setManifest] = useState<HDPacksManifest | null>(null);
  const [storage, setStorage] = useState<StorageCheckResult | null>(null);
  const [installedIds, setInstalledIds] = useState<string[]>(() => AssetPackManager.getInstalledPackIds());
  const [activeProgress, setActiveProgress] = useState<Record<string, PackDownloadProgress>>({});
  const [packMessages, setPackMessages] = useState<Record<string, string>>({});

  const completedMissions = Object.keys(profile.completedMissions).length;

  useEffect(() => {
    void AssetPackManager.loadManifest().then((m) => setManifest(m));
    void AssetPackManager.checkStorage().then((s) => setStorage(s));
  }, []);

  const refreshStorage = () => {
    void AssetPackManager.checkStorage().then((s) => setStorage(s));
  };

  const handleDownloadPack = async (pack: HDPackDef) => {
    setPackMessages((prev) => ({ ...prev, [pack.id]: 'Starting download...' }));
    const res = await AssetPackManager.downloadPack(pack, (p) => {
      setActiveProgress((prev) => ({ ...prev, [pack.id]: p }));
    });
    setActiveProgress((prev) => {
      const next = { ...prev };
      delete next[pack.id];
      return next;
    });
    if (res.ok) {
      setInstalledIds(AssetPackManager.getInstalledPackIds());
      setPackMessages((prev) => ({ ...prev, [pack.id]: 'Installed & cached offline!' }));
    } else {
      setPackMessages((prev) => ({ ...prev, [pack.id]: res.error || 'Download failed' }));
    }
    refreshStorage();
  };

  const handleCancelPack = (packId: string) => {
    AssetPackManager.cancelDownload(packId);
  };

  const handleRemovePack = async (pack: HDPackDef) => {
    await AssetPackManager.removePack(pack);
    setInstalledIds(AssetPackManager.getInstalledPackIds());
    setPackMessages((prev) => ({ ...prev, [pack.id]: 'Removed from offline cache.' }));
    refreshStorage();
  };

  const installedHdMiB =
    manifest?.packs
      .filter((p) => installedIds.includes(p.id))
      .reduce((sum, p) => sum + p.totalMiB, 0) ?? 0;

  return (
    <div className="full-screen-panel">
      <header className="screen-topbar glass-panel">
        <button className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} /> LOBBY
        </button>
        <div className="row-gap">
          <Library size={18} className="text-amber" />
          <h2>MOBEEN DRIVE GAME LIBRARY &amp; COLLECTION</h2>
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
                    <span>{v.triangles ? `${Math.round(v.triangles / 1000)}k tris` : 'PBR GLB'}</span>
                  </div>
                  <div className="store-card-foot">
                    <span className="muted-sm">{v.glbLicense.split(' ')[0]} · {v.glbPath.split('/').pop()}</span>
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
          <div className="col-gap">
            <div className="glass-panel" style={{ padding: '14px 18px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <strong>CORE OFFLINE CONTENT:</strong> {manifest?.coreBundledMiB.toFixed(1) ?? '181.5'} MiB Installed
                <span className="muted-sm" style={{ marginLeft: 12 }}>
                  + {installedHdMiB.toFixed(1)} MiB / {manifest?.hdPacksTotalMiB.toFixed(1) ?? '496.2'} MiB Optional 4K HD Packs
                </span>
              </div>
              <div className="muted-sm">
                <strong>TOTAL FULL LIBRARY:</strong> {manifest?.combinedTotalMiB.toFixed(1) ?? '677.7'} MiB
                {storage?.supported ? ` · Device Free Storage: ${storage.availableMiB.toLocaleString()} MiB` : ''}
              </div>
            </div>

            <div className="store-grid">
              {CORE_BUNDLED_MODULES.map((m) => (
                <div key={m.id} className="store-card glass-panel">
                  <div className="mission-card-head">
                    <span className="ownership-tag owned">
                      <CheckCircle2 size={12} /> INSTALLED OFFLINE
                    </span>
                    <span className="tier-tag">{m.sizeMiB.toFixed(1)} MiB</span>
                  </div>
                  <h4>{m.name}</h4>
                  <p className="muted-sm">{m.desc}</p>
                  <div className="store-card-foot">
                    <span className="muted-sm">Bundled in Core APK &amp; Web App</span>
                    <Award size={15} className="text-emerald" />
                  </div>
                </div>
              ))}

              {manifest?.packs.map((pack) => {
                const isInstalled = installedIds.includes(pack.id);
                const prog = activeProgress[pack.id];
                const msg = packMessages[pack.id];
                return (
                  <div key={pack.id} className="store-card glass-panel">
                    <div className="mission-card-head">
                      <span className={`ownership-tag ${isInstalled ? 'owned' : 'locked'}`}>
                        {isInstalled ? (
                          <><CheckCircle2 size={12} /> CACHED OFFLINE</>
                        ) : (
                          <><Download size={12} /> 4K HD EXPANSION</>
                        )}
                      </span>
                      <span className="tier-tag">{pack.totalMiB.toFixed(1)} MiB · {pack.fileCount} files</span>
                    </div>
                    <h4>{pack.title}</h4>
                    <p className="muted-sm">{pack.description}</p>
                    <div className="mission-meta">
                      <span>License: {pack.license}</span>
                      <span>Profile: {pack.recommendedTier}</span>
                    </div>

                    {prog && (
                      <div style={{ margin: '8px 0' }}>
                        <div className="stat-bar">
                          <div className="stat-fill" style={{ width: `${prog.percent}%` }} />
                        </div>
                        <div className="muted-sm" style={{ marginTop: 4 }}>
                          {prog.percent}% — {(prog.loadedBytes / (1024 * 1024)).toFixed(1)} / {pack.totalMiB.toFixed(1)} MiB ({prog.currentFileIndex}/{prog.totalFiles})
                        </div>
                      </div>
                    )}
                    {msg && !prog && <div className="muted-sm" style={{ marginTop: 4 }}>{msg}</div>}

                    <div className="store-card-foot">
                      {prog ? (
                        <button className="btn btn-sm btn-outline" onClick={() => handleCancelPack(pack.id)}>
                          <XCircle size={13} /> CANCEL
                        </button>
                      ) : isInstalled ? (
                        <button className="btn btn-sm btn-outline" onClick={() => void handleRemovePack(pack)}>
                          <Trash2 size={13} /> REMOVE PACK
                        </button>
                      ) : (
                        <button className="btn btn-sm btn-cyan" onClick={() => void handleDownloadPack(pack)}>
                          <Download size={13} /> DOWNLOAD
                        </button>
                      )}
                      <span className="muted-sm">{isInstalled ? 'Offline Ready' : 'Wi-Fi Recommended'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
