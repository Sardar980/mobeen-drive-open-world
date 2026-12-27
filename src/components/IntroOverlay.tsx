import React from 'react';
import { FastForward, Shield } from 'lucide-react';
import { AssetLoadProgress } from '../engine/AssetManager';
import { INTRO_DURATION_SEC } from '../engine/IntroRenderer';

interface Props {
  progress: AssetLoadProgress;
  elapsed: number;
  actTitle: string;
  actSubtitle: string;
  canSkip: boolean;
  onSkip: () => void;
}

export const IntroOverlay: React.FC<Props> = ({
  progress,
  elapsed,
  actTitle,
  actSubtitle,
  canSkip,
  onSkip,
}) => {
  const ready = progress.percent >= 100;
  const remaining = Math.max(0, Math.ceil(INTRO_DURATION_SEC - elapsed));

  return (
    <div className="intro-overlay">
      <div className="intro-top">
        <div className="brand-pill">
          <Shield size={16} className="text-amber" />
          <span>CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS</span>
        </div>
        {canSkip && (
          <button
            id="btn-skip-intro"
            className="btn btn-amber intro-skip-btn"
            onClick={onSkip}
            disabled={!ready}
          >
            <FastForward size={16} />
            {ready ? 'SKIP INTRO' : `LOADING ${progress.percent}%`}
          </button>
        )}
      </div>

      <div className="intro-center-captions">
        <img src="./assets/logo.png" alt="Mobeen Drive Emblem" className="intro-emblem-img" />
        <div className="intro-act-kicker">{actSubtitle}</div>
        <h1 className="intro-act-title">{actTitle}</h1>
      </div>

      <div className="intro-bottom">
        <div className="intro-title-row">
          <div>
            <div className="intro-game-title">MOBEEN DRIVE: OPEN WORLD</div>
            <div className="intro-stage-label">
              {progress.stage} ({progress.loaded}/{progress.total})
            </div>
          </div>
          <div className="intro-timer-chip">
            {ready ? `CINEMATIC ${remaining}s` : `${progress.percent}%`}
          </div>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progress.percent}%` }} />
        </div>
      </div>
    </div>
  );
};
