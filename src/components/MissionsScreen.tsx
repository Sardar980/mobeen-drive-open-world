import React, { useMemo, useState } from 'react';
import { ArrowLeft, Coins, Flag, Lock, Play, Star, Trophy } from 'lucide-react';
import { getZoneById } from '../data/biomes';
import { CHAMPIONSHIPS, MISSIONS } from '../data/missions';
import { MissionCategory, MissionDef, PlayerProfile } from '../types/game';

interface Props {
  profile: PlayerProfile;
  initialShowChamps?: boolean;
  onBack: () => void;
  onLaunchMission: (mission: MissionDef) => void;
}

const CATEGORIES: Array<'ALL' | MissionCategory> = [
  'ALL',
  'City Racing',
  'Mountain Racing',
  'Highway Racing',
  'Off-Road Racing',
  'Forest Racing',
  'Drift Challenges',
  'Time Trials',
  'Championship Events',
  'Multiplayer Events',
  'Special Challenges',
];

export const MissionsScreen: React.FC<Props> = ({
  profile,
  initialShowChamps = false,
  onBack,
  onLaunchMission,
}) => {
  const [tier, setTier] = useState<number>(0);
  const [category, setCategory] = useState<'ALL' | MissionCategory>('ALL');
  const [showChamps, setShowChamps] = useState(initialShowChamps);

  const completedCount = Object.keys(profile.completedMissions).length;
  const totalStars = Object.values(profile.completedMissions).reduce((s, m) => s + m.stars, 0);

  const isMissionUnlocked = (m: MissionDef): boolean => {
    if (m.index === 1) return true;
    const prevId = `mission-${String(m.index - 1).padStart(3, '0')}`;
    return Boolean(profile.completedMissions[prevId]) || completedCount >= m.unlockRequirementCount;
  };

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
        <button className="btn btn-sm btn-ghost" onClick={onBack}>
          <ArrowLeft size={15} /> LOBBY
        </button>
        <div className="row-gap">
          <Flag size={16} className="text-amber" />
          <h2>CAREER & 3–5 LAP MISSIONS ({completedCount}/120 • {totalStars}/360 ★)</h2>
        </div>
        <div className="row-gap">
          <button
            className={`btn btn-sm ${showChamps ? 'btn-amber' : 'btn-outline'}`}
            onClick={() => setShowChamps((s) => !s)}
          >
            <Trophy size={14} /> {showChamps ? 'ALL 120 MISSIONS' : 'CHAMPIONSHIPS (6)'}
          </button>
          <div className="stat-chip coin-chip">
            <Coins size={14} className="text-amber" />
            <span>{profile.coins.toLocaleString()}</span>
          </div>
        </div>
      </header>

      {showChamps ? (
        <div className="missions-grid">
          {CHAMPIONSHIPS.map((ch, chIdx) => {
            const pts = profile.championshipPoints?.[ch.id] ?? 0;
            const rounds = ch.missionIds.map((id) => MISSIONS.find((m) => m.id === id)!).filter(Boolean);
            return (
              <div key={ch.id} className="mission-card glass-panel">
                <div className="mission-card-head">
                  <span className="pill-cat">CHAMPIONSHIP TIER {ch.tier}</span>
                  <span className="tier-tag">{pts} PTS</span>
                </div>
                <h3>{ch.title}</h3>
                <p className="muted-sm">{ch.subtitle}</p>
                <div className="reward-line">
                  Series Bonus: +{ch.bonusCoins.toLocaleString()} C • +{ch.bonusXp} XP
                </div>
                <div className="vehicle-list mt-6">
                  {rounds.map((r, idx) => {
                    const done = Boolean(profile.completedMissions[r.id]);
                    const prevRoundDone = idx === 0 ? (chIdx === 0 || completedCount >= chIdx * 3) : Boolean(profile.completedMissions[rounds[idx - 1].id]);
                    return (
                      <div key={r.id} className="history-row">
                        <div>
                          <strong>Round {idx + 1}: {r.title}</strong>
                          <span>{r.laps} Laps • {r.aiCount} AI • {done ? 'Cleared ✓' : prevRoundDone ? 'Ready' : 'Locked'}</span>
                        </div>
                        <button
                          className={`btn btn-sm ${prevRoundDone ? 'btn-amber' : 'btn-ghost'}`}
                          disabled={!prevRoundDone}
                          onClick={() => onLaunchMission(r)}
                        >
                          {prevRoundDone ? <><Play size={12} /> RACE</> : <><Lock size={12} /> LOCKED</>}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <>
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
              const unlocked = isMissionUnlocked(m);
              const zone = getZoneById(m.zoneId);
              return (
                <div key={m.id} className={`mission-card glass-panel ${unlocked ? '' : 'locked'}`}>
                  <div className="mission-card-head">
                    <span className="pill-cat">#{m.index} • {m.category}</span>
                    <span className="tier-tag">TIER {m.tier} • {m.laps} LAPS</span>
                  </div>
                  <h3>{m.title}</h3>
                  <p className="muted-sm">{m.description}</p>
                  <div className="mission-meta">
                    <span>{zone.name}</span>
                    <span>{m.weather.replace('_', ' ').toUpperCase()} • {m.timeOfDay.toUpperCase()}</span>
                    {m.aiCount > 0 && <span>{m.aiCount} AI</span>}
                    {m.championshipId && <span className="text-amber">Championship Event</span>}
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
                          <Lock size={13} /> Clear #{m.index - 1}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
