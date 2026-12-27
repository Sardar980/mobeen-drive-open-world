import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';
import { ScreenOrientation } from '@capacitor/screen-orientation';

export const isNativeAndroid = (): boolean => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

export async function initializeNativeShell(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.hide();
  } catch {
    // ignore on unsupported WebViews
  }
  try {
    await ScreenOrientation.lock({ orientation: 'landscape' });
  } catch {
    // allow user rotation if device blocks lock
  }
}

/**
 * Shares multiplayer room invite via Android native share sheet (including WhatsApp when installed),
 * with Web Share API and clipboard fallbacks on desktop browsers.
 */
export async function shareRoomInvite(roomCode: string, hostName: string): Promise<'shared' | 'copied' | 'failed'> {
  const inviteUrl = `https://mobeen-drive.app/join?room=${encodeURIComponent(roomCode)}`;
  const text = `Join ${hostName} in MOBEEN DRIVE: OPEN WORLD!\nRoom Code: ${roomCode}\nInvite Link: ${inviteUrl}\nCREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS`;

  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({
        title: 'MOBEEN DRIVE: OPEN WORLD — Race Invite',
        text,
        url: inviteUrl,
        dialogTitle: 'Invite Friends via WhatsApp or Apps',
      });
      return 'shared';
    } catch {
      return 'failed';
    }
  }

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: 'MOBEEN DRIVE: OPEN WORLD', text, url: inviteUrl });
      return 'shared';
    } catch {
      // fall through to clipboard
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {
      return 'failed';
    }
  }

  return 'failed';
}

export function openWhatsAppDirectShare(roomCode: string, hostName: string): void {
  const text = encodeURIComponent(
    `Race with me in MOBEEN DRIVE: OPEN WORLD! Room Code: ${roomCode} (Host: ${hostName})`
  );
  window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
}

export async function triggerHapticImpact(heavy = false): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.impact({ style: heavy ? ImpactStyle.Heavy : ImpactStyle.Light });
  } catch {
    // ignore
  }
}
