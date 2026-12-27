import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Coins,
  Eye,
  Lock,
  Paintbrush,
  Sliders,
  User,
  Wrench,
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
  SpoilerStyle,
  UpgradeKey,
  VehicleCategory,
  VehicleCustomization,
} from '../types/game';

interface Props {
  profile: PlayerProfile;
  onBack: () => void;
  onSelectVehicle: (vehicleId: string) => void;
  onPreviewVehicle: (vehicleId: string) => void;
  onPurchaseVehicle: (vehicleId: string) => { ok: boolean; error?: string };
  onUpdateCustomization: (vehicleId: string, patch: Partial<VehicleCustomization>) => void;
  onPurchaseUpgrade: (vehicleId: string, key: UpgradeKey) => { ok: boolean; error?: string };
  onSelectDriver: (driverId: string, outfit: DriverCharacter['outfitStyle'], helmet: DriverCharacter['helmetStyle']) => void;
  onToggleInteriorCam: (inspect: boolean) => void;
}

type GarageTab = 'vehicles' | 'visual' | 'tuning' | 'driver';

const PAINT_SWATCHES = [
  '#dc2626', '#e11d48', '#f97316', '#eab308', '#15803d', '#06b6d4',
  '#2563eb', '#4f46e5', '#7c3aed', '#f8fafc', '#94a3b8', '#111827',
];

const RIM_COLORS = ['#cbd5e1', '#111827', '#f59e0b', '#dc2626', '#38bdf8', '#f8fafc'];

export const GarageScreen: React.FC<Props> = ({
  profile,
  onBack,
  onSelectVehicle,
  onPreviewVehicle,
  onPurchaseVehicle,
  onUpdateCustomization,
  onPurchaseUpgrade,
  onSelectDriver,
  onToggleInteriorCam,
}) => {
  const [tab, setTab] = useState<GarageTab>('vehicles');
  const [viewedId, setViewedId] = useState(profile.selectedVehicleId);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'OWNED' | VehicleCategory>('ALL');
  const [inspectInterior, setInspectInterior] = useState(false);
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

  const spec = VEHICLES.find((v) => v.id === viewedId) ?? VEHICLES[0];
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

  const handleConfirmPurchase = () => {
    if (!confirmBuyId) return;
    const res = onPurchaseVehicle(confirmBuyId);
    setConfirmBuyId(null);
    if (res.ok) setFeedback('Vehicle purchased and added to your Garage!');
    else setFeedback(res.error ?? 'Purchase failed.');
  };

  return (
    <div className="garage-shell">
      <header className="screen-topbar glass-panel">
        <button className="btn btn-ghost" onClick={() => { onToggleInteriorCam(false); onBack(); }}>
          <ArrowLeft size={16} /> LOBBY
        </button>
        <div className="screen-tabs">
          <button className={tab === 'vehicles' ? 'active' : ''} onClick={() => setTab('vehicles')}>
            <Sliders size={14} /> VEHICLES ({profile.ownedVehicleIds.length}/{VEHICLES.length})
          </button>
          <button className={tab === 'visual' ? 'active' : ''} onClick={() => setTab('visual')}>
            <Paintbrush size={14} /> CUSTOMIZE
          </button>
          <button className={tab === 'tuning' ? 'active' : ''} onClick={() => setTab('tuning')}>
            <Wrench size={14} /> PERFORMANCE TUNING
          </button>
          <button className={tab === 'driver' ? 'active' : ''} onClick={() => setTab('driver')}>
            <User size={14} /> DRIVER
          </button>
        </div>
        <div className="topbar-right">
          <button
            className={`btn btn-sm ${inspectInterior ? 'btn-amber' : 'btn-outline'}`}
            onClick={() => {
              const next = !inspectInterior;
              setInspectInterior(next);
              onToggleInteriorCam(next);
            }}
          >
            <Eye size={14} /> {inspectInterior ? 'EXTERIOR CAM' : 'INTERIOR CAM'}
          </button>
          <div className="stat-chip coin-chip">
            <Coins size={15} className="text-amber" />
            <span>{profile.coins.toLocaleString()}</span>
          </div>
        </div>
      </header>

      <div className="garage-sidepanel glass-panel">
        {feedback && <div className="alert-info">{feedback}</div>}

        <div className="car-meta-head">
          <span className="pill-cat">{spec.category}</span>
          <h2>{spec.name}</h2>
          <p className="muted-sm">{spec.description}</p>
        </div>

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

        <div className="garage-primary-cta">
          {isOwned ? (
            <button
              className={`btn btn-full ${isSelected ? 'btn-emerald' : 'btn-amber'}`}
              onClick={() => onSelectVehicle(spec.id)}
              disabled={isSelected}
            >
              <Check size={16} /> {isSelected ? 'ACTIVE SELECTED VEHICLE' : 'SELECT THIS VEHICLE'}
            </button>
          ) : (
            <button
              id="btn-buy-vehicle"
              className="btn btn-amber btn-full"
              onClick={() => setConfirmBuyId(spec.id)}
              disabled={profile.coins < spec.price}
            >
              <Lock size={15} /> BUY FOR {spec.price.toLocaleString()} COINS
            </button>
          )}
        </div>

        {/* TAB 1: VEHICLE LIST */}
        {tab === 'vehicles' && (
          <div className="garage-scroll">
            <div className="filter-pills">
              <button className={categoryFilter === 'ALL' ? 'active' : ''} onClick={() => setCategoryFilter('ALL')}>All</button>
              <button className={categoryFilter === 'OWNED' ? 'active' : ''} onClick={() => setCategoryFilter('OWNED')}>Owned</button>
              {categories.map((c) => (
                <button key={c} className={categoryFilter === c ? 'active' : ''} onClick={() => setCategoryFilter(c)}>
                  {c}
                </button>
              ))}
            </div>
            <div className="vehicle-list">
              {filteredVehicles.map((v) => {
                const owned = profile.ownedVehicleIds.includes(v.id);
                const active = v.id === viewedId;
                return (
                  <button
                    key={v.id}
                    className={`vehicle-row ${active ? 'active' : ''}`}
                    onClick={() => handlePreview(v.id)}
                  >
                    <div>
                      <strong>{v.name}</strong>
                      <span>{v.category} • {v.physics.maxSpeedKmh} km/h</span>
                    </div>
                    <div className={`ownership-tag ${owned ? 'owned' : 'locked'}`}>
                      {owned ? (profile.selectedVehicleId === v.id ? 'EQUIPPED' : 'OWNED') : `${v.price.toLocaleString()} C`}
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
            {!isOwned && <div className="alert-info">Previewing customization. Purchase vehicle to drive with these mods.</div>}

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
              <label>RACING SKINS / LIVERIES {!spec.supports.livery && '(Unsupported on this GLB)'}</label>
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
              <label>REAR SPOILER {!spec.supports.spoiler && '(Not supported on this vehicle)'}</label>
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
              <label>BODY KIT {!spec.supports.bodyKit && '(Not supported on this vehicle)'}</label>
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
              <label>NEON UNDERGLOW {!spec.supports.neon && '(Unavailable)'}</label>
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

        {/* TAB 3: 7-CATEGORY PERFORMANCE TUNING */}
        {tab === 'tuning' && (
          <div className="garage-scroll">
            {UPGRADE_CATALOG.map((u) => {
              const lvl = upg[u.key] ?? 0;
              const isMax = lvl >= u.maxLevel;
              const unsupported = u.key === 'turbo' && !spec.supports.turbo;
              const nextCost = isMax ? 0 : getUpgradeCost(u.key, lvl + 1, spec.price);
              return (
                <div key={u.key} className="upgrade-card">
                  <div className="upgrade-head">
                    <div>
                      <strong>{u.label}</strong>
                      <span>{u.description}</span>
                    </div>
                    <span className="lvl-badge">LVL {lvl}/{u.maxLevel}</span>
                  </div>
                  <div className="lvl-pips">
                    {[1, 2, 3, 4, 5].map((p) => (
                      <span key={p} className={p <= lvl ? 'filled' : ''} />
                    ))}
                  </div>
                  <button
                    className="btn btn-sm btn-amber"
                    disabled={!isOwned || isMax || unsupported || profile.coins < nextCost}
                    onClick={() => {
                      const res = onPurchaseUpgrade(spec.id, u.key);
                      setFeedback(res.ok ? `${u.label} upgraded to Level ${lvl + 1}! Physics updated.` : res.error ?? 'Upgrade failed');
                    }}
                  >
                    {unsupported
                      ? 'NOT COMPATIBLE (EV)'
                      : !isOwned
                        ? 'BUY VEHICLE FIRST'
                        : isMax
                          ? 'MAXED OUT'
                          : `UPGRADE LVL ${lvl + 1} • ${nextCost.toLocaleString()} C`}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 4: HUMAN DRIVER CHARACTERS */}
        {tab === 'driver' && (
          <div className="garage-scroll">
            <div className="cust-group">
              <label>OUTFIT STYLE</label>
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
              <label>HELMET OPTION</label>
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

            <div className="vehicle-list mt-8">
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
      </div>

      {/* Purchase Confirmation Modal */}
      {confirmBuyId && (
        <div className="modal-backdrop">
          <div className="modal-box glass-panel">
            <h3>Confirm Vehicle Purchase</h3>
            <p>
              Buy <strong>{spec.name}</strong> ({spec.category}) for{' '}
              <strong className="text-amber">{spec.price.toLocaleString()} Coins</strong>?
            </p>
            <p className="muted-sm">Remaining balance: {(profile.coins - spec.price).toLocaleString()} Coins</p>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setConfirmBuyId(null)}>CANCEL</button>
              <button className="btn btn-amber" onClick={handleConfirmPurchase}>CONFIRM PURCHASE</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
