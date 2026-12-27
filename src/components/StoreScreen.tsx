import React, { useState } from 'react';
import { ArrowLeft, Check, Coins, ShoppingBag } from 'lucide-react';
import { VEHICLES } from '../data/vehicles';
import { PlayerProfile } from '../types/game';

interface Props {
  profile: PlayerProfile;
  onBack: () => void;
  onBuyVehicle: (vehicleId: string) => { ok: boolean; error?: string };
  onBuyStoreItem: (itemId: string, price: number, label: string) => { ok: boolean; error?: string };
}

const COSMETIC_PACKS = [
  { id: 'pack-mobeen-livery', name: 'Mobeen Signature Gold Livery Pack', category: 'Racing Skins', price: 3200, desc: 'Unlocks official Mobeen Digital Solutions gold carbon livery flair.' },
  { id: 'pack-carbon-rims', name: 'Forged Carbon Aero Rim Set', category: 'Wheel Rims', price: 2400, desc: 'Lightweight track-spec carbon wheel styling for your fleet.' },
  { id: 'pack-widebody', name: 'Pro Widebody Fender Kit Pass', category: 'Body Kits', price: 4500, desc: 'Aggressive flared arches and aero skirts across supported chassis.' },
  { id: 'pack-neon-rgb', name: 'Midnight Neon Underglow Kit', category: 'Lighting', price: 1800, desc: 'Full spectrum street underglow emitters for night metropolis runs.' },
];

export const StoreScreen: React.FC<Props> = ({ profile, onBack, onBuyVehicle, onBuyStoreItem }) => {
  const [msg, setMsg] = useState<string | null>(null);
  const lockedCars = VEHICLES.filter((v) => !profile.ownedVehicleIds.includes(v.id));

  return (
    <div className="full-screen-panel">
      <header className="screen-topbar glass-panel">
        <button className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} /> LOBBY
        </button>
        <div className="row-gap">
          <ShoppingBag size={18} className="text-amber" />
          <h2>DEALERSHIP & CUSTOMIZATION STORE (EARNED COINS ONLY)</h2>
        </div>
        <div className="stat-chip coin-chip">
          <Coins size={15} className="text-amber" />
          <span>{profile.coins.toLocaleString()}</span>
        </div>
      </header>

      {msg && <div className="alert-info mx-16">{msg}</div>}

      <div className="store-content">
        <h3 className="section-heading">LOCKED DEALERSHIP VEHICLES ({lockedCars.length} AVAILABLE)</h3>
        <div className="store-grid">
          {lockedCars.map((v) => (
            <div key={v.id} className="store-card glass-panel">
              <div className="mission-card-head">
                <span className="pill-cat">{v.category}</span>
                <span className="tier-tag">{v.physics.maxSpeedKmh} KM/H</span>
              </div>
              <h4>{v.name}</h4>
              <p className="muted-sm">{v.description}</p>
              <div className="store-card-foot">
                <strong className="text-amber">{v.price.toLocaleString()} COINS</strong>
                <button
                  className="btn btn-sm btn-amber"
                  disabled={profile.coins < v.price}
                  onClick={() => {
                    const res = onBuyVehicle(v.id);
                    setMsg(res.ok ? `Purchased ${v.name}!` : res.error ?? 'Not enough coins.');
                  }}
                >
                  BUY NOW
                </button>
              </div>
            </div>
          ))}
        </div>

        <h3 className="section-heading mt-16">CUSTOMIZATION PACKS & VISUAL ITEMS</h3>
        <div className="store-grid">
          {COSMETIC_PACKS.map((p) => {
            const owned = profile.ownedStoreItems.includes(p.id);
            return (
              <div key={p.id} className="store-card glass-panel">
                <span className="pill-cat">{p.category}</span>
                <h4>{p.name}</h4>
                <p className="muted-sm">{p.desc}</p>
                <div className="store-card-foot">
                  <strong className="text-amber">{p.price.toLocaleString()} COINS</strong>
                  <button
                    className={`btn btn-sm ${owned ? 'btn-emerald' : 'btn-cyan'}`}
                    disabled={owned || profile.coins < p.price}
                    onClick={() => {
                      const res = onBuyStoreItem(p.id, p.price, p.name);
                      setMsg(res.ok ? `Unlocked ${p.name}!` : res.error ?? 'Insufficient coins.');
                    }}
                  >
                    {owned ? <><Check size={14} /> OWNED</> : 'UNLOCK'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
