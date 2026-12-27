import React, { useEffect, useState } from 'react';
import { KeyRound, LogIn, Mail, Shield, UserCheck, UserPlus, Wifi, WifiOff } from 'lucide-react';
import { MultiplayerClient } from '../services/MultiplayerClient';
import { PlayerProfile } from '../types/game';

interface Props {
  mpClient: MultiplayerClient;
  existingGuestProfile: PlayerProfile;
  linkingMode?: boolean;
  onAuthenticated: (profile: PlayerProfile) => void;
  onContinueGuest: (username: string) => void;
  onCancelLink?: () => void;
}

type AuthTab = 'login' | 'signup' | 'forgot';

export const AuthScreen: React.FC<Props> = ({
  mpClient,
  existingGuestProfile,
  linkingMode = false,
  onAuthenticated,
  onContinueGuest,
  onCancelLink,
}) => {
  const [tab, setTab] = useState<AuthTab>(linkingMode ? 'signup' : 'login');
  const [username, setUsername] = useState(existingGuestProfile.username || 'SardarRacer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStage, setResetStage] = useState<'request' | 'confirm'>('request');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [googleConfigured, setGoogleConfigured] = useState(false);

  useEffect(() => {
    void mpClient.checkHealth().then((h) => {
      setServerOnline(h.ok);
      setGoogleConfigured(Boolean(h.googleOAuthConfigured));
    });
  }, [mpClient]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      if (tab === 'signup') {
        const res = await mpClient.registerEmail(username.trim(), email.trim(), password, existingGuestProfile);
        onAuthenticated({
          ...res.profile,
          id: res.user.id,
          username: res.user.username,
          email: res.user.email,
          isGuest: false,
          authProvider: 'email',
        });
      } else if (tab === 'login') {
        const res = await mpClient.loginEmail(email.trim(), password);
        onAuthenticated({
          ...res.profile,
          id: res.user.id,
          username: res.user.username,
          email: res.user.email,
          isGuest: false,
          authProvider: 'email',
        });
      } else if (tab === 'forgot') {
        if (resetStage === 'request') {
          const res = await mpClient.requestPasswordReset(email.trim());
          setStatusMsg(
            res.resetCodePreview
              ? `${res.message} (Local Dev Reset Code: ${res.resetCodePreview})`
              : res.message
          );
          setResetStage('confirm');
        } else {
          const res = await mpClient.resetPassword(email.trim(), resetCode.trim(), newPassword);
          setStatusMsg(res.message);
          setTab('login');
          setResetStage('request');
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = () => {
    setErrorMsg(null);
    if (!googleConfigured) {
      setStatusMsg(
        'Google Sign-In requires GOOGLE_OAUTH_CLIENT_ID configured on the backend server (not configured in local offline/dev environment). Use Email Sign Up/Login or Continue as Guest.'
      );
      return;
    }
    window.location.href = `${mpClient.getServerUrl()}/api/auth/google`;
  };

  return (
    <div className="auth-backdrop">
      <div className="auth-card glass-panel">
        <div className="auth-header">
          <img src="./assets/logo.png" alt="Mobeen Drive Emblem" className="auth-emblem-img" />
          <div className="brand-pill">
            <Shield size={14} className="text-amber" />
            <span>CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS</span>
          </div>
          <h1 className="auth-title">MOBEEN DRIVE: OPEN WORLD</h1>
          <p className="auth-subtitle">
            {linkingMode
              ? 'Link your Guest Profile to a permanent account — all coins, cars, upgrades, and missions transfer automatically.'
              : 'Sign in for cloud saves, friends, and online multiplayer, or drive immediately offline as a Guest.'}
          </p>
          <div className={`server-status-badge ${serverOnline ? 'online' : 'offline'}`}>
            {serverOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
            <span>
              {serverOnline === null
                ? 'Checking Mobeen Drive Backend...'
                : serverOnline
                  ? 'Online Backend Connected'
                  : 'Offline Mode (Local Server Not Running — Guest Play Full Access)'}
            </span>
          </div>
        </div>

        <div className="auth-tabs">
          <button className={tab === 'login' ? 'active' : ''} onClick={() => { setTab('login'); setErrorMsg(null); }}>
            <LogIn size={14} /> LOGIN
          </button>
          <button className={tab === 'signup' ? 'active' : ''} onClick={() => { setTab('signup'); setErrorMsg(null); }}>
            <UserPlus size={14} /> SIGN UP
          </button>
          <button className={tab === 'forgot' ? 'active' : ''} onClick={() => { setTab('forgot'); setErrorMsg(null); }}>
            <KeyRound size={14} /> FORGOT PASSWORD?
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {tab === 'signup' && (
            <label className="field">
              <span>DRIVER NAME</span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. SardarMobeen"
              />
            </label>
          )}

          <label className="field">
            <span>EMAIL ADDRESS</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="driver@mobeendrive.com"
            />
          </label>

          {tab !== 'forgot' && (
            <label className="field">
              <span>PASSWORD</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
              />
            </label>
          )}

          {tab === 'forgot' && resetStage === 'confirm' && (
            <>
              <label className="field">
                <span>RESET CODE</span>
                <input
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="6-digit code"
                />
              </label>
              <label className="field">
                <span>NEW PASSWORD</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                />
              </label>
            </>
          )}

          {errorMsg && <div className="alert-error">{errorMsg}</div>}
          {statusMsg && <div className="alert-info">{statusMsg}</div>}

          <button type="submit" className="btn btn-amber btn-full" disabled={busy || serverOnline === false}>
            <Mail size={16} />
            {busy
              ? 'PROCESSING...'
              : tab === 'signup'
                ? linkingMode
                  ? 'LINK GUEST PROGRESS & CREATE ACCOUNT'
                  : 'CREATE ACCOUNT'
                : tab === 'login'
                  ? 'LOGIN'
                  : resetStage === 'request'
                    ? 'SEND RECOVERY CODE'
                    : 'CONFIRM PASSWORD RESET'}
          </button>
        </form>

        <div className="auth-divider"><span>OR</span></div>

        <div className="auth-alt-actions">
          <button type="button" className="btn btn-outline btn-full" onClick={handleGoogleSignIn}>
            CONTINUE WITH GOOGLE {!googleConfigured && '(Requires Server OAuth Config)'}
          </button>

          {!linkingMode ? (
            <button
              id="btn-continue-guest"
              type="button"
              className="btn btn-cyan btn-full"
              onClick={() => onContinueGuest(username.trim() || 'Guest Driver')}
            >
              <UserCheck size={16} /> CONTINUE AS GUEST (OFFLINE + LOCAL SAVE)
            </button>
          ) : (
            <button type="button" className="btn btn-ghost btn-full" onClick={onCancelLink}>
              BACK TO PROFILE
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
