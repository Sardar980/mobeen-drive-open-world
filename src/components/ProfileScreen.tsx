import React from 'react';
import { ArrowLeft, Award, Car, Coins, Flag, Link2, Trophy, User } from 'lucide-react';
import { VEHICLES } from '../data/vehicles';
import { xpForLevel } from '../services/StorageService';
import { PlayerProfile } from '../types/game';

interface Props {
  profile: PlayerProfile;
  onBack: () => void;
  onLinkAccount: () => void;
}

export const ProfileScreen: React.FC<Props> = ({ profile, onBack, onLinkAccount }) => {
  const completedMissions = Object.keys(profile.completedMissions).length;
  const xpGoal = xpForLevel(profile.level);

  const achievements = [
    { title: 'First Ignition', desc: 'Complete your first race or mission', done: profile.stats.racesCompleted >= 1 },
    { title: 'Podium Hunter', desc: 'Win 3 races', done: profile.stats.racesWon >= 3 },
    { title: 'Collector', desc: 'Own 5+ vehicles in your Garage', done: profile.ownedVehicleIds.length >= 5 },
    { title: '300 KM/H Club', desc: 'Reach 300 km/h anywhere in Open World', done: profile.stats.topSpeedKmh >= 300 },
    { title: 'Drift Specialist', desc: 'Accumulate 10,000+ total drift score', done: profile.stats.totalDriftScore >= 10000 },
    { title: 'Online Challenger', desc: 'Complete an Online Multiplayer race', done: profile.stats.multiplayerRaces >= 1 },
  ];

  return (
    <div className="full-screen-panel">
      <header className="screen-topbar glass-panel">
        <button className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} /> LOBBY
        </button>
        <div className="row-gap">
          <User size={18} className="text-cyan" />
          <h2>DRIVER PROFILE & CAREER PROGRESSION</h2>
        </div>
        {profile.isGuest && (
          <button className="btn btn-sm btn-amber" onClick={onLinkAccount}>
            <Link2 size={14} /> LINK GUEST TO ACCOUNT
          </button>
        )}
      </header>

      <div className="profile-grid">
        <section className="glass-panel p-20">
          <div className="profile-hero">
            <div className="avatar-circle">{profile.username.slice(0, 2).toUpperCase()}</div>
            <div>
              <h2>{profile.username}</h2>
              <p className="muted-sm">
                {profile.isGuest ? 'Guest Profile (Local Save — Link anytime without losing progress)' : `${profile.email} • Cloud Sync Enabled`}
              </p>
              <div className="xp-bar-wrap">
                <span>LEVEL {profile.level}</span>
                <div className="bar-bg"><div className="bar-fg" style={{ width: `${Math.min(100, (profile.xp / xpGoal) * 100)}%` }} /></div>
                <span>{profile.xp}/{xpGoal} XP</span>
              </div>
            </div>
          </div>

          <div className="kpi-grid mt-16">
            <div className="kpi-card"><Coins size={18} className="text-amber" /><strong>{profile.coins.toLocaleString()}</strong><span>Coins</span></div>
            <div className="kpi-card"><Car size={18} className="text-cyan" /><strong>{profile.ownedVehicleIds.length}/{VEHICLES.length}</strong><span>Owned Cars</span></div>
            <div className="kpi-card"><Flag size={18} className="text-emerald" /><strong>{completedMissions}/120</strong><span>Missions</span></div>
            <div className="kpi-card"><Trophy size={18} className="text-amber" /><strong>{profile.stats.racesWon}/{profile.stats.racesCompleted}</strong><span>Race Wins</span></div>
            <div className="kpi-card"><strong>{profile.stats.topSpeedKmh} km/h</strong><span>Top Speed</span></div>
            <div className="kpi-card"><strong>{profile.stats.totalDistanceKm.toFixed(1)} km</strong><span>Distance Driven</span></div>
          </div>

          <h3 className="mt-16">ACHIEVEMENTS</h3>
          <div className="ach-grid">
            {achievements.map((a) => (
              <div key={a.title} className={`ach-card ${a.done ? 'done' : ''}`}>
                <Award size={16} className={a.done ? 'text-amber' : 'muted-sm'} />
                <div>
                  <strong>{a.title}</strong>
                  <span>{a.desc}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="glass-panel p-20">
          <h3>RECENT RACE HISTORY</h3>
          {profile.raceHistory.length === 0 ? (
            <p className="muted-sm">No races recorded yet. Launch Play, Career, or Multiplayer to log results!</p>
          ) : (
            <div className="history-list">
              {profile.raceHistory.slice(0, 12).map((r) => (
                <div key={r.id} className="history-row">
                  <div>
                    <strong>{r.title}</strong>
                    <span>P{r.position}/{r.totalRacers} • {r.timeSec.toFixed(1)}s • {'★'.repeat(r.stars)}</span>
                  </div>
                  <span className="text-amber">+{r.coinsEarned.toLocaleString()} C</span>
                </div>
              ))}
            </div>
          )}

          <h3 className="mt-16">BEST LAP RECORDS</h3>
          {Object.keys(profile.bestLaps).length === 0 ? (
            <p className="muted-sm">Complete circuit laps to record personal bests.</p>
          ) : (
            Object.entries(profile.bestLaps).map(([track, sec]) => (
              <div key={track} className="history-row">
                <span>{track}</span>
                <strong>{sec.toFixed(2)}s</strong>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
};
