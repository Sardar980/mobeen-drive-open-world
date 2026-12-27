import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Eye,
  Lock,
  Paintbrush,
  Sliders,
  User,
  Wrench,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DRIVERS } from '../data/drivers';
import {
  computeEffectiveStats,
  DEFAULT_UPGRADES,
  getDefaultCustomization,
  getUpgradeCost,
  UPGRADE_CATALOG,
  VEHICLES,
} from '../data/vehicles';
import {
  BodyKitStyle,
  DriverCharacter,
  HeadlightTint,
  LiveryId,
  NeonColor,
  PaintFinish,
  PlayerProfile,
  RimStyle,
  ShowroomCameraPreset,
  SpoilerStyle,
  UpgradeKey,
  VehicleCategory,
  VehicleCustomization,
} from '../types/game';

interface Props {
  profile: PlayerProfile;
  showroomPreset: ShowroomCameraPreset;
  showroomLoading: boolean;
  onSetShowroomPreset: (preset: ShowroomCameraPreset) => void;
  onZoomShowroom: (delta: number) => void;
  onBack: () => void;
  onSelectVehicle: (vehicleId: string) => void;
  onPreviewVehicle: (vehicleId: string) => void;
  onPurchaseVehicle: (vehicleId: string) => { ok: boolean; error?: string };
  onUpdateCustomization: (vehicleId: string, patch: Partial<VehicleCustomization>) => void;
  onPurchaseUpgrade: (vehicleId: string, key: UpgradeKey) => { ok: boolean; error?: string };
  onSelectDriver: (driverId: string, outfit: DriverCharacter['outfitStyle'], helmet: DriverCharacter['helmetStyle']) => void;
}

type GarageTab = 'vehicles' | 'visual' | 'tuning' | 'driver';

const PAINT_SWATCHES = [
  '#dc2626', '#e11d48', '#f97316', '#eab308', '#15803d', '#06b6d4',
  '#2563eb', '#4f46e5', '#7c3aed', '#f8fafc', '#94a3b8', '#111827',
];

const RIM_COLORS = ['#cbd5e1', '#111827', '#f59e0b', '#dc2626', '#38bdf8', '#f8fafc'];

export const GarageScreen: React.FC<Props> = ({
  profile,
  showroomPreset,
  showroomLoading,
  onSetShowroomPreset,
  onZoomShowroom,
  onBack,
  onSelectVehicle,
  onPreviewVehicle,
  onPurchaseVehicle,
  onUpdateCustomization,
  onPurchaseUpgrade,
  onSelectDriver,
}) => {
  const [tab, setTab] = useState<GarageTab>('vehicles');
  const [viewedId, setViewedId] = useState(profile.selectedVehicleId);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'OWNED' | VehicleCategory>('ALL');
  const [confirmBuyId, setConfirmBuyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const categories = useMemo(
    () => Array.from(new Set(VEHICLES.map((v) => v.category))),
    []
  );

  const filteredVehicles = useMemo(() => {
    return VEHICLES.filter((v) => {
      if (categoryFilter === 'ALL') return true;
      if (categoryFilter === 'OWNED') return profile.ownedVehicleIds.includes(v.id);
      return v.category === categoryFilter;
    });
  }, [categoryFilter, profile.ownedVehicleIds]);

  const currentIdx = Math.max(0, filteredVehicles.findIndex((v) => v.id === viewedId));
  const spec = filteredVehicles[currentIdx] ?? VEHICLES.find((v) => v.id === viewedId) ?? VEHICLES[0];
  const isOwned = profile.ownedVehicleIds.includes(spec.id);
  const isSelected = profile.selectedVehicleId === spec.id;
  const cust = profile.customizations[spec.id] ?? getDefaultCustomization(spec);
  const upg = profile.upgrades[spec.id] ?? DEFAULT_UPGRADES;
  const effStats = computeEffectiveStats(spec, upg);

  const handlePreview = (id: string) => {
    setViewedId(id);
    onPreviewVehicle(id);
    setFeedback(null);
  };

  const stepVehicle = (delta: number) => {
    if (filteredVehicles.length === 0) return;
    const nextIdx = (currentIdx + delta + filteredVehicles.length) % filteredVehicles.length;
    handlePreview(filteredVehicles[nextIdx].id);
  };

  const handleConfirmPurchase = () => {
    if (!confirmBuyId) return;
    const res = onPurchaseVehicle(confirmBuyId);
    setConfirmBuyId(null);
    if (res.ok) setFeedback(`Unlocked ${spec.name} and added to your Garage!`);
    else setFeedback(res.error ?? 'Insufficient coins.');
  };

  return (
    <div className="garage-shell">
      {/* Row 1: Compact Single-Line Top Bar */}
      <header className="screen-topbar glass-panel">
        <button className="btn btn-sm btn-ghost" onClick={() => { onSetShowroomPreset('orbit'); onBack(); }}>
          <ArrowLeft size={14} /> LOBBY
        </button>

        <div className="screen-tabs">
          <button id="tab-garage-vehicles" className={tab === 'vehicles' ? 'active' : ''} onClick={() => setTab('vehicles')}>
            <Sliders size={13} /> ALL CARS ({VEHICLES.length})
          </button>
          <button id="tab-garage-visual" className={tab === 'visual' ? 'active' : ''} onClick={() => setTab('visual')}>
            <Paintbrush size={13} /> CUSTOMIZE
          </button>
          <button id="tab-garage-tuning" className={tab === 'tuning' ? 'active' : ''} onClick={() => setTab('tuning')}>
            <Wrench size={13} /> TUNING
          </button>
          <button id="tab-garage-driver" className={tab === 'driver' ? 'active' : ''} onClick={() => setTab('driver')}>
            <User size={13} /> DRIVER
          </button>
        </div>

        <div className="topbar-right">
          <div className="stat-chip coin-chip">
            <Coins size={14} className="text-amber" />
            <span>{profile.coins.toLocaleString()}</span>
          </div>
        </div>
      </header>

      {/* Row 2: Open 3D Showroom Stage + Large Left/Right Browser Arrows + Sleek Right Drawer */}
      <div className="garage-stage">
        {/* Left/Center Live 3D Showroom Viewport */}
        <div className="garage-viewport">
          {/* Category Filter Strip across top of showroom */}
          <div className="garage-cat-strip glass-panel">
            <button
              className={categoryFilter === 'ALL' ? 'active' : ''}
              onClick={() => { setCategoryFilter('ALL'); handlePreview(VEHICLES[0].id); }}
            >
              ALL ({VEHICLES.length})
            </button>
            <button
              className={categoryFilter === 'OWNED' ? 'active' : ''}
              onClick={() => {
                setCategoryFilter('OWNED');
                const firstOwned = VEHICLES.find((v) => profile.ownedVehicleIds.includes(v.id));
                if (firstOwned) handlePreview(firstOwned.id);
              }}
            >
              OWNED ({profile.ownedVehicleIds.length})
            </button>
            {categories.map((c) => (
              <button
                key={c}
                className={categoryFilter === c ? 'active' : ''}
                onClick={() => {
                  setCategoryFilter(c);
                  const first = VEHICLES.find((v) => v.category === c);
                  if (first) handlePreview(first.id);
                }}
              >
                {c}
              </button>
            ))}
          </div>

          {/* Large Left / Right 3D Showroom Navigation Arrows */}
          <div className="showroom-arrows-row">
            <button
              id="btn-garage-prev"
              className="showroom-arrow-btn"
              onClick={() => stepVehicle(-1)}
              title="Previous Vehicle"
            >
              <ChevronLeft size={28} />
            </button>

            {showroomLoading && (
              <div className="showroom-loading-pill glass-panel">
                Loading 3D Model: {spec.name}...
              </div>
            )}

            <button
              id="btn-garage-next"
              className="showroom-arrow-btn"
              onClick={() => stepVehicle(1)}
              title="Next Vehicle"
            >
              <ChevronRight size={28} />
            </button>
          </div>

          {/* Bottom Showroom Vehicle Banner & Camera Controls */}
          <div className="showroom-bottom-hud">
            <div className="showroom-car-pill glass-panel">
              <span className="pill-cat">#{currentIdx + 1}/{filteredVehicles.length} • {spec.category}</span>
              <strong>{spec.name}</strong>
              <span className="muted-xs">{spec.brand} • {spec.physics.maxSpeedKmh} km/h • {spec.physics.drivetrain}</span>
            </div>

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
              <button className="cam-pill" onClick={() => onZoomShowroom(-0.7)} title="Zoom In"><ZoomIn size={13} /></button>
              <button className="cam-pill" onClick={() => onZoomShowroom(0.7)} title="Zoom Out"><ZoomOut size={13} /></button>
            </div>
          </div>
        </div>

        {/* Right Side Control Drawer (Stats + Vehicle List / Customize / Tuning / Driver) */}
        <aside className="garage-sidepanel glass-panel">
          {feedback && <div className="alert-info">{feedback}</div>}

          <div className="garage-sticky-cta">
            <div className="stat-bars compact">
              {[
                ['SPEED', effStats.speed],
                ['ACCEL', effStats.acceleration],
                ['HANDLING', effStats.handling],
                ['BRAKING', effStats.braking],
                ['OFF-ROAD', effStats.offroad],
              ].map(([lbl, val]) => (
                <div key={String(lbl)} className="stat-row">
                  <span>{lbl}</span>
                  <div className="bar-bg"><div className="bar-fg" style={{ width: `${val}%` }} /></div>
                  <strong>{val}</strong>
                </div>
              ))}
            </div>

            {isOwned ? (
              <button
                id="btn-select-vehicle"
                className={`btn btn-sm btn-full mt-6 ${isSelected ? 'btn-emerald' : 'btn-amber'}`}
                onClick={() => onSelectVehicle(spec.id)}
                disabled={isSelected}
              >
                <Check size={14} /> {isSelected ? 'SELECTED VEHICLE' : 'SELECT VEHICLE'}
              </button>
            ) : (
              <button
                id="btn-buy-vehicle"
                className="btn btn-sm btn-amber btn-full mt-6"
                onClick={() => {
                  if (profile.coins < spec.price) {
                    setFeedback(`Insufficient coins! You need ${spec.price.toLocaleString()} Coins (balance: ${profile.coins.toLocaleString()}).`);
                  } else {
                    setConfirmBuyId(spec.id);
                  }
                }}
              >
                <Lock size={13} /> UNLOCK FOR {spec.price.toLocaleString()} COINS
              </button>
            )}
          </div>

          {/* TAB 1: ALL 56 VEHICLES LIST */}
          {tab === 'vehicles' && (
            <div className="garage-scroll">
              <div className="vehicle-list">
                {filteredVehicles.map((v, idx) => {
                  const owned = profile.ownedVehicleIds.includes(v.id);
                  const active = v.id === spec.id;
                  return (
                    <button
                      key={v.id}
                      className={`vehicle-row ${active ? 'active' : ''}`}
                      onClick={() => handlePreview(v.id)}
                    >
                      <div className="vehicle-row-info">
                        <strong>#{idx + 1} {v.name}</strong>
                        <span>{v.category} • {v.physics.maxSpeedKmh} km/h</span>
                      </div>
                      <div className={`ownership-tag ${owned ? 'owned' : 'locked'}`}>
                        {owned ? (profile.selectedVehicleId === v.id ? 'ACTIVE' : 'OWNED') : `${v.price.toLocaleString()} C`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: FULL VISUAL CUSTOMIZATION */}
          {tab === 'visual' && (
            <div className="garage-scroll">
              {!isOwned && <div className="alert-info">Previewing live 3D mods. Unlock car to save for driving.</div>}

              <div className="cust-group">
                <label>BODY PAINT COLOR</label>
                <div className="swatch-row">
                  {PAINT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      className={`swatch ${cust.color === hex ? 'active' : ''}`}
                      style={{ background: hex }}
                      onClick={() => onUpdateCustomization(spec.id, { color: hex })}
                    />
                  ))}
                </div>
              </div>

              <div className="cust-group">
                <label>PAINT FINISH</label>
                <div className="chip-row">
                  {(['metallic', 'matte', 'chrome', 'carbon'] as PaintFinish[]).map((f) => (
                    <button
                      key={f}
                      className={cust.finish === f ? 'active' : ''}
                      onClick={() => onUpdateCustomization(spec.id, { finish: f })}
                    >
                      {f.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cust-group">
                <label>RACING SKINS / LIVERIES {!spec.supports.livery && '(Fixed Factory Paint)'}</label>
                <div className="chip-row">
                  {(['none', 'racing_stripes', 'rally_pro', 'cyber_carbon', 'mobeen_edition'] as LiveryId[]).map((lv) => (
                    <button
                      key={lv}
                      disabled={!spec.supports.livery}
                      className={cust.livery === lv ? 'active' : ''}
                      onClick={() => onUpdateCustomization(spec.id, { livery: lv })}
                    >
                      {lv.replace('_', ' ').toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cust-group">
                <label>WHEEL RIMS & COLOR</label>
                <div className="chip-row">
                  {(['stock_5spoke', 'mesh_gt', 'deep_dish', 'carbon_aero', 'beadlock_offroad'] as RimStyle[]).map((rm) => (
                    <button
                      key={rm}
                      className={cust.rimStyle === rm ? 'active' : ''}
                      onClick={() => onUpdateCustomization(spec.id, { rimStyle: rm })}
                    >
                      {rm.replace('_', ' ').toUpperCase()}
                    </button>
                  ))}
                </div>
                <div className="swatch-row mt-6">
                  {RIM_COLORS.map((hex) => (
                    <button
                      key={hex}
                      className={`swatch ${cust.rimColor === hex ? 'active' : ''}`}
                      style={{ background: hex }}
                      onClick={() => onUpdateCustomization(spec.id, { rimColor: hex })}
                    />
                  ))}
                </div>
              </div>

              <div className="cust-group">
                <label>REAR SPOILER {!spec.supports.spoiler && '(Factory Aero Fixed)'}</label>
                <div className="chip-row">
                  {(['none', 'lip', 'gt_wing', 'carbon_aero'] as SpoilerStyle[]).map((sp) => (
                    <button
                      key={sp}
                      disabled={!spec.supports.spoiler}
                      className={cust.spoiler === sp ? 'active' : ''}
                      onClick={() => onUpdateCustomization(spec.id, { spoiler: sp })}
                    >
                      {sp.replace('_', ' ').toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cust-group">
                <label>BODY KIT {!spec.supports.bodyKit && '(Factory Body Fixed)'}</label>
                <div className="chip-row">
                  {(['stock', 'street_aero', 'widebody'] as BodyKitStyle[]).map((bk) => (
                    <button
                      key={bk}
                      disabled={!spec.supports.bodyKit}
                      className={cust.bodyKit === bk ? 'active' : ''}
                      onClick={() => onUpdateCustomization(spec.id, { bodyKit: bk })}
                    >
                      {bk.replace('_', ' ').toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cust-group">
                <label>WINDOW TINT ({Math.round(cust.windowTint * 100)}%)</label>
                <input
                  type="range"
                  min={0.2}
                  max={0.88}
                  step={0.05}
                  value={cust.windowTint}
                  onChange={(e) => onUpdateCustomization(spec.id, { windowTint: parseFloat(e.target.value) })}
                />
              </div>

              <div className="cust-group">
                <label>HEADLIGHTS</label>
                <div className="chip-row">
                  {(['halogen', 'xenon', 'ice_blue', 'rally_yellow'] as HeadlightTint[]).map((hl) => (
                    <button
                      key={hl}
                      className={cust.headlightTint === hl ? 'active' : ''}
                      onClick={() => onUpdateCustomization(spec.id, { headlightTint: hl })}
                    >
                      {hl.replace('_', ' ').toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cust-group">
                <label>NEON UNDERGLOW</label>
                <div className="chip-row">
                  {(['none', '#00e5ff', '#ff2a55', '#ffb800', '#00ff88', '#a855f7'] as NeonColor[]).map((nc) => (
                    <button
                      key={nc}
                      disabled={!spec.supports.neon}
                      className={cust.neon === nc ? 'active' : ''}
                      onClick={() => onUpdateCustomization(spec.id, { neon: nc })}
                    >
                      {nc === 'none' ? 'OFF' : <span className="neon-dot" style={{ background: nc }} />}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PERFORMANCE TUNING */}
          {tab === 'tuning' && (
            <div className="garage-scroll">
              {UPGRADE_CATALOG.map((u) => {
                const lvl = upg[u.key] ?? 0;
                const isMax = lvl >= u.maxLevel;
                const nextCost = isMax ? 0 : getUpgradeCost(u.key, lvl + 1, spec.price);
                return (
                  <div key={u.key} className="upgrade-card">
                    <div className="upgrade-head">
                      <div>
                        <strong>{u.label}</strong>
                        <span>{u.description}</span>
                      </div>
                      <span className="lvl-badge">LV {lvl}/{u.maxLevel}</span>
                    </div>
                    <div className="lvl-pips">
                      {[1, 2, 3, 4, 5].map((p) => (
                        <span key={p} className={p <= lvl ? 'filled' : ''} />
                      ))}
                    </div>
                    <button
                      className="btn btn-sm btn-amber"
                      disabled={!isOwned || isMax}
                      onClick={() => {
                        const res = onPurchaseUpgrade(spec.id, u.key);
                        setFeedback(res.ok ? `${u.label} upgraded to Lv.${lvl + 1}! Physics updated.` : res.error ?? 'Insufficient coins.');
                      }}
                    >
                      {!isOwned ? 'UNLOCK CAR FIRST' : isMax ? 'MAXED OUT' : `UPGRADE LV.${lvl + 1} • ${nextCost.toLocaleString()} C`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 4: DRIVER CHARACTERS */}
          {tab === 'driver' && (
            <div className="garage-scroll">
              <div className="cust-group">
                <label>RACING OUTFIT</label>
                <div className="chip-row">
                  {(['pro_racing', 'street_casual', 'rally_gear', 'carbon_track'] as DriverCharacter['outfitStyle'][]).map((o) => (
                    <button
                      key={o}
                      className={profile.driverOutfit === o ? 'active' : ''}
                      onClick={() => onSelectDriver(profile.selectedDriverId, o, profile.driverHelmet)}
                    >
                      {o.replace('_', ' ').toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              <div className="cust-group">
                <label>HELMET</label>
                <div className="chip-row">
                  {(['full_carbon', 'open_classic', 'neon_visor', 'none'] as DriverCharacter['helmetStyle'][]).map((h) => (
                    <button
                      key={h}
                      className={profile.driverHelmet === h ? 'active' : ''}
                      onClick={() => onSelectDriver(profile.selectedDriverId, profile.driverOutfit, h)}
                    >
                      {h.replace('_', ' ').toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              <div className="vehicle-list mt-6">
                {DRIVERS.map((d) => (
                  <button
                    key={d.id}
                    className={`vehicle-row ${profile.selectedDriverId === d.id ? 'active' : ''}`}
                    onClick={() => onSelectDriver(d.id, d.outfitStyle, d.helmetStyle)}
                  >
                    <div>
                      <strong>{d.name} ({d.gender === 'male' ? 'M' : 'F'})</strong>
                      <span>{d.nationality} • {d.specialty}</span>
                    </div>
                    <span className="swatch-mini" style={{ background: d.suitColor }} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Purchase Confirmation Modal */}
      {confirmBuyId && (
        <div className="modal-backdrop">
          <div className="modal-box glass-panel">
            <h3>Confirm Vehicle Purchase</h3>
            <p>
              Unlock <strong>{spec.name}</strong> ({spec.category}) for{' '}
              <strong className="text-amber">{spec.price.toLocaleString()} Coins</strong>?
            </p>
            <p className="muted-sm">Remaining balance: {(profile.coins - spec.price).toLocaleString()} Coins</p>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setConfirmBuyId(null)}>CANCEL</button>
              <button id="btn-confirm-buy" className="btn btn-amber" onClick={handleConfirmPurchase}>CONFIRM UNLOCK</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
