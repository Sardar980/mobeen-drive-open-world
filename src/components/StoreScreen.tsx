import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Coins,
  Eye,
  History,
  Lock,
  PlaySquare,
  ShoppingBag,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { VEHICLES } from '../data/vehicles';
import { PlayerProfile, ShowroomCameraPreset } from '../types/game';

interface Props {
  profile: PlayerProfile;
  showroomPreset: ShowroomCameraPreset;
  showroomLoading: boolean;
  onSetShowroomPreset: (preset: ShowroomCameraPreset) => void;
  onZoomShowroom: (delta: number) => void;
  onPreviewVehicle: (vehicleId: string) => void;
  onBack: () => void;
  onBuyVehicle: (vehicleId: string) => { ok: boolean; error?: string };
  onBuyStoreItem: (itemId: string, price: number, label: string) => { ok: boolean; error?: string };
}

const COSMETIC_PACKS = [
  { id: 'pack-mobeen-livery', name: 'Mobeen Signature Gold Livery Pack', category: 'Racing Skins', price: 3200, desc: 'Unlocks official Mobeen Digital Solutions gold carbon racing liveries.' },
  { id: 'pack-carbon-rims', name: 'Forged Carbon Aero Rim Set', category: 'Wheel Rims', price: 2400, desc: 'Lightweight track-spec carbon wheel styling across your fleet.' },
  { id: 'pack-widebody', name: 'Pro Widebody Fender Kit Pass', category: 'Body Kits', price: 4500, desc: 'Aggressive flared wheel arches, carbon splitter & rear diffuser.' },
  { id: 'pack-neon-rgb', name: 'Midnight Neon Underglow Kit', category: 'Lighting', price: 1800, desc: 'Full spectrum street underglow lighting for night runs.' },
];

type StoreTab = 'vehicles' | 'cosmetics' | 'ads' | 'history';

export const StoreScreen: React.FC<Props> = ({
  profile,
  showroomPreset,
  showroomLoading,
  onSetShowroomPreset,
  onZoomShowroom,
  onPreviewVehicle,
  onBack,
  onBuyVehicle,
  onBuyStoreItem,
}) => {
  const lockedCars = useMemo(
    () => VEHICLES.filter((v) => !profile.ownedVehicleIds.includes(v.id)),
    [profile.ownedVehicleIds]
  );

  const [tab, setTab] = useState<StoreTab>('vehicles');
  const [selectedId, setSelectedId] = useState<string>(lockedCars[0]?.id ?? VEHICLES[0].id);
  const [confirmBuyId, setConfirmBuyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const previewCar = VEHICLES.find((v) => v.id === selectedId) ?? lockedCars[0] ?? VEHICLES[0];
  const isOwned = profile.ownedVehicleIds.includes(previewCar.id);

  // Trigger real 3D showroom preview when clicking ANY car in Store
  const handleSelectStoreCar = (vid: string) => {
    setSelectedId(vid);
    onPreviewVehicle(vid);
    setMsg(null);
  };

  return (
    <div className="garage-shell">
      <header className="screen-topbar glass-panel">
        <button className="btn btn-sm btn-ghost" onClick={() => { onSetShowroomPreset('orbit'); onBack(); }}>
          <ArrowLeft size={14} /> LOBBY
        </button>

        <div className="screen-tabs">
          <button className={tab === 'vehicles' ? 'active' : ''} onClick={() => setTab('vehicles')}>
            <ShoppingBag size={13} /> DEALERSHIP ({lockedCars.length})
          </button>
          <button className={tab === 'cosmetics' ? 'active' : ''} onClick={() => setTab('cosmetics')}>
            <Sparkles size={13} /> PACKS
          </button>
          <button className={tab === 'ads' ? 'active' : ''} onClick={() => setTab('ads')}>
            <PlaySquare size={13} /> REWARDED ADS
          </button>
          <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>
            <History size={13} /> HISTORY
          </button>
        </div>

        <div className="stat-chip coin-chip">
          <Coins size={14} className="text-amber" />
          <span>{profile.coins.toLocaleString()}</span>
        </div>
      </header>

      {/* Split Live 3D Showroom Preview (Left/Center) + Store Browser (Right) */}
      <div className="garage-stage">
        <div className="garage-viewport">
          <div className="showroom-top-tag glass-panel">
            <span className="pill-cat">LIVE 3D DEALERSHIP PREVIEW</span>
            <span>Tap any vehicle on the right to inspect its real 3D model before unlocking</span>
          </div>

          {showroomLoading && (
            <div className="showroom-loading-pill glass-panel">
              Loading 3D Model: {previewCar.name}...
            </div>
          )}

          <div className="showroom-bottom-hud">
            <div className="showroom-car-pill glass-panel">
              <span className="pill-cat">{previewCar.category}</span>
              <strong>{previewCar.name}</strong>
              <span className="muted-xs">
                {previewCar.brand} • {previewCar.physics.maxSpeedKmh} km/h •{' '}
                {isOwned ? 'OWNED' : `${previewCar.price.toLocaleString()} COINS`}
              </span>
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

        <aside className="garage-sidepanel glass-panel">
          {msg && <div className="alert-info">{msg}</div>}

          {tab === 'vehicles' && (
            <>
              <div className="garage-sticky-cta">
                <div className="row-between">
                  <strong>{previewCar.name}</strong>
                  <strong className="text-amber">{previewCar.price.toLocaleString()} C</strong>
                </div>
                <p className="muted-xs">{previewCar.description}</p>
                {isOwned ? (
                  <button className="btn btn-sm btn-emerald btn-full mt-6" disabled>
                    <Check size={14} /> ALREADY OWNED IN GARAGE
                  </button>
                ) : (
                  <button
                    id="btn-store-buy"
                    className="btn btn-sm btn-amber btn-full mt-6"
                    onClick={() => {
                      if (profile.coins < previewCar.price) {
                        setMsg(`Insufficient coins! Need ${previewCar.price.toLocaleString()} Coins (you have ${profile.coins.toLocaleString()}). Complete races & missions to earn more.`);
                      } else {
                        setConfirmBuyId(previewCar.id);
                      }
                    }}
                  >
                    <Lock size={13} /> BUY FOR {previewCar.price.toLocaleString()} COINS
                  </button>
                )}
              </div>

              <div className="garage-scroll">
                <div className="vehicle-list">
                  {lockedCars.map((v) => {
                    const active = v.id === previewCar.id;
                    return (
                      <button
                        key={v.id}
                        className={`vehicle-row ${active ? 'active' : ''}`}
                        onClick={() => handleSelectStoreCar(v.id)}
                      >
                        <div className="vehicle-row-info">
                          <strong>{v.name}</strong>
                          <span>{v.category} • {v.physics.maxSpeedKmh} km/h</span>
                        </div>
                        <div className="ownership-tag locked">{v.price.toLocaleString()} C</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'cosmetics' && (
            <div className="garage-scroll">
              {COSMETIC_PACKS.map((p) => {
                const owned = profile.ownedStoreItems.includes(p.id);
                return (
                  <div key={p.id} className="upgrade-card">
                    <div className="upgrade-head">
                      <div>
                        <span className="pill-cat">{p.category}</span>
                        <strong className="mt-6">{p.name}</strong>
                        <span>{p.desc}</span>
                      </div>
                      <strong className="text-amber">{p.price.toLocaleString()} C</strong>
                    </div>
                    <button
                      className={`btn btn-sm ${owned ? 'btn-emerald' : 'btn-cyan'}`}
                      disabled={owned}
                      onClick={() => {
                        const res = onBuyStoreItem(p.id, p.price, p.name);
                        setMsg(res.ok ? `Unlocked ${p.name}!` : res.error ?? 'Insufficient coins.');
                      }}
                    >
                      {owned ? <><Check size={14} /> OWNED</> : `UNLOCK • ${p.price.toLocaleString()} C`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'ads' && (
            <div className="garage-scroll">
              <div className="upgrade-card">
                <div className="row-gap">
                  <AlertTriangle size={18} className="text-amber" />
                  <strong>REWARDED VIDEO ADS — EXTERNAL SETUP REQUIRED</strong>
                </div>
                <p className="muted-sm">
                  To protect coin economy integrity, MOBEEN DRIVE never simulates fake ads or grants unverified free coins.
                </p>
                <p className="muted-xs">
                  <strong>Required to activate live rewarded ads:</strong><br />
                  1. Google AdMob App ID in <code>android/app/src/main/AndroidManifest.xml</code><br />
                  2. AdMob Rewarded Ad Unit ID via <code>VITE_ADMOB_REWARDED_UNIT_ID</code><br />
                  3. Install &amp; sync <code>@capacitor-community/admob</code> plugin so rewards only fire on verified <code>onRewardedVideoAdCompleted</code> callback.
                </p>
                <button className="btn btn-sm btn-ghost" disabled>
                  WATCH REWARDED AD (PROVIDER NOT CONFIGURED)
                </button>
              </div>
            </div>
          )}

          {tab === 'history' && (
            <div className="garage-scroll">
              <div className="section-heading">PURCHASE HISTORY ({(profile.purchaseHistory ?? []).length})</div>
              {(profile.purchaseHistory ?? []).length === 0 ? (
                <p className="muted-sm">No dealership purchases yet. Race missions to earn coins and unlock cars!</p>
              ) : (
                (profile.purchaseHistory ?? []).map((h) => (
                  <div key={h.id} className="history-row">
                    <div>
                      <strong>{h.itemName}</strong>
                      <span>{new Date(h.timestamp).toLocaleString()} • {h.kind.toUpperCase()}</span>
                    </div>
                    <strong className="text-amber">-{h.price.toLocaleString()} C</strong>
                  </div>
                ))
              )}
            </div>
          )}
        </aside>
      </div>

      {confirmBuyId && (
        <div className="modal-backdrop">
          <div className="modal-box glass-panel">
            <h3>Confirm Dealership Purchase</h3>
            <p>
              Buy <strong>{previewCar.name}</strong> for{' '}
              <strong className="text-amber">{previewCar.price.toLocaleString()} Coins</strong>?
            </p>
            <p className="muted-sm">Remaining balance: {(profile.coins - previewCar.price).toLocaleString()} Coins</p>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setConfirmBuyId(null)}>CANCEL</button>
              <button
                className="btn btn-amber"
                onClick={() => {
                  const res = onBuyVehicle(confirmBuyId);
                  setConfirmBuyId(null);
                  setMsg(res.ok ? `Purchased ${previewCar.name}! Added to Garage.` : res.error ?? 'Purchase failed.');
                }}
              >
                CONFIRM PURCHASE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
