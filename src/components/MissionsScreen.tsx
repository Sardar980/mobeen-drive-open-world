import React, { useMemo, useState } from 'react';
import { ArrowLeft, Coins, Flag, Lock, Play, Star } from 'lucide-react';
import { getZoneById } from '../data/biomes';
import { MISSIONS } from '../data/missions';
import { MissionCategory, MissionDef, PlayerProfile } from '../types/game';

interface Props {
  profile: PlayerProfile;
  onBack: () => void;
  onLaunchMission: (mission: MissionDef) => void;
}

const CATEGORIES: Array<'ALL' | MissionCategory> = [
  'ALL',
  'Street Racing',
  'Circuit Racing',
  'Mountain Racing',
  'Off-Road',
  'Rally',
  'Delivery',
  'Time Trial',
  'Speed Trap',
  'Drift Challenge',
  'Stunt Challenge',
  'Checkpoint',
  'Boss Duel',
];

export const MissionsScreen: React.FC<Props> = ({ profile, onBack, onLaunchMission }) => {
  const [tier, setTier] = useState<number>(0); // 0 = All tiers
  const [category, setCategory] = useState<'ALL' | MissionCategory>('ALL');
  const completedCount = Object.keys(profile.completedMissions).length;
  const totalStars = Object.values(profile.completedMissions).reduce((s, m) => s + m.stars, 0);

  const visible = useMemo(() => {
    return MISSIONS.filter((m) => {
      if (tier !== 0 && m.tier !== tier) return false;
      if (category !== 'ALL' && m.category !== category) return false;
      return true;
    });
  }, [tier, category]);

  return (
    <div className="full-screen-panel">
      <header className="screen-topbar glass-panel">
        <button className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} /> LOBBY
        </button>
        <div className="row-gap">
          <Flag size={18} className="text-amber" />
          <h2>CAREER & MISSIONS ({completedCount}/120 COMPLETED • {totalStars}/360 ★)</h2>
        </div>
        <div className="stat-chip coin-chip">
          <Coins size={15} className="text-amber" />
          <span>{profile.coins.toLocaleString()}</span>
        </div>
      </header>

      <div className="missions-controls glass-panel">
        <div className="filter-pills">
          {[0, 1, 2, 3, 4, 5, 6].map((t) => (
            <button key={t} className={tier === t ? 'active' : ''} onClick={() => setTier(t)}>
              {t === 0 ? 'ALL TIERS' : `TIER ${t}`}
            </button>
          ))}
        </div>
        <div className="filter-pills mt-6">
          {CATEGORIES.map((c) => (
            <button key={c} className={category === c ? 'active' : ''} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="missions-grid">
        {visible.map((m) => {
          const record = profile.completedMissions[m.id];
          const unlocked = completedCount >= m.unlockRequirementCount;
          const zone = getZoneById(m.zoneId);
          return (
            <div key={m.id} className={`mission-card glass-panel ${unlocked ? '' : 'locked'}`}>
              <div className="mission-card-head">
                <span className="pill-cat">#{m.index} • {m.category}</span>
                <span className="tier-tag">TIER {m.tier}</span>
              </div>
              <h3>{m.title}</h3>
              <p className="muted-sm">{m.description}</p>
              <div className="mission-meta">
                <span>{zone.name}</span>
                <span>{m.weather.replace('_', ' ').toUpperCase()} • {m.timeOfDay.toUpperCase()}</span>
                {m.aiCount > 0 && <span>{m.aiCount} AI</span>}
                {m.laps > 1 && <span>{m.laps} Laps</span>}
              </div>
              <div className="mission-footer">
                <div>
                  <div className="stars-row">
                    {[1, 2, 3].map((s) => (
                      <Star
                        key={s}
                        size={14}
                        className={record && record.stars >= s ? 'star-on' : 'star-off'}
                        fill={record && record.stars >= s ? '#f59e0b' : 'none'}
                      />
                    ))}
                  </div>
                  <div className="reward-line">
                    +{m.rewardCoins.toLocaleString()} C • +{m.rewardXp} XP
                  </div>
                </div>
                <button
                  className={`btn btn-sm ${unlocked ? 'btn-amber' : 'btn-ghost'}`}
                  disabled={!unlocked}
                  onClick={() => onLaunchMission(m)}
                >
                  {unlocked ? (
                    <>
                      <Play size={14} /> RACE
                    </>
                  ) : (
                    <>
                      <Lock size={13} /> Clear {m.unlockRequirementCount}
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
