import { useEffect, useState } from 'react';

let deferredPrompt = null;
let installedThisSession = false;
const listeners = new Set();

function notify() {
  for (const listener of listeners) listener();
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Empêche la mini-infobulle du navigateur : on propose notre propre bouton sur /telecharger.
    event.preventDefault();
    deferredPrompt = event;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedThisSession = true;
    notify();
  });
}

export function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  const media = window.matchMedia?.('(display-mode: standalone)')?.matches;
  return Boolean(media) || window.navigator.standalone === true;
}

function readState() {
  return {
    canInstall: Boolean(deferredPrompt),
    installed: isStandaloneMode() || installedThisSession,
  };
}

export function usePwaInstall() {
  const [state, setState] = useState(readState);

  useEffect(() => {
    const update = () => setState(readState());
    listeners.add(update);
    const media = window.matchMedia?.('(display-mode: standalone)');
    media?.addEventListener?.('change', update);
    update();
    return () => {
      listeners.delete(update);
      media?.removeEventListener?.('change', update);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return 'unavailable';
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice?.outcome === 'accepted') installedThisSession = true;
      return choice?.outcome || 'dismissed';
    } catch {
      return 'unavailable';
    } finally {
      notify();
    }
  };

  return { ...state, install };
}

export function detectPlatform() {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent || '';
  const platform = navigator.userAgentData?.platform || navigator.platform || '';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (/Mac/i.test(platform) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/win/i.test(platform) || /windows/i.test(ua)) return 'windows';
  if (/mac/i.test(platform)) return 'mac';
  return 'other';
}
