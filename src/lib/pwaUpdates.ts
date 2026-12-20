import { registerSW } from 'virtual:pwa-register';

export interface PwaUpdateState {
  updateAvailable: boolean;
  backgroundReady: boolean;
  checking: boolean;
  applying: boolean;
  statusText: string | null;
  lastCheckedAt: number | null;
}

type Listener = (state: PwaUpdateState) => void;

const JUST_UPDATED_KEY = 'meshbridge_sw_just_updated';
const LAST_UPDATE_KEY = 'meshbridge_last_update_ts';

let state: PwaUpdateState = {
  updateAvailable: false,
  backgroundReady: false,
  checking: false,
  applying: false,
  statusText: null,
  lastCheckedAt: null,
};

const listeners = new Set<Listener>();
let initialized = false;
let swUpdateRunner: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swRegistration: ServiceWorkerRegistration | null = null;
let statusClearTimer: number | null = null;

function notify() {
  const snapshot = { ...state };
  for (const fn of listeners) fn(snapshot);
}

function setStatus(text: string | null, autoClearMs = 3200) {
  if (statusClearTimer !== null) {
    window.clearTimeout(statusClearTimer);
    statusClearTimer = null;
  }
  state = { ...state, statusText: text };
  notify();
  if (text && autoClearMs > 0 && typeof window !== 'undefined') {
    statusClearTimer = window.setTimeout(() => {
      state = { ...state, statusText: null };
      statusClearTimer = null;
      notify();
    }, autoClearMs);
  }
}

export function getPwaUpdateState(): PwaUpdateState {
  return { ...state };
}

export function subscribePwaUpdate(listener: Listener): () => void {
  listeners.add(listener);
  listener({ ...state });
  return () => {
    listeners.delete(listener);
  };
}

export function consumeJustUpdatedFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const val = localStorage.getItem(JUST_UPDATED_KEY);
    if (val === '1') {
      localStorage.removeItem(JUST_UPDATED_KEY);
      return true;
    }
  } catch {
    // Ignore storage errors.
  }
  return false;
}

export function initPwaUpdater() {
  if (initialized || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  initialized = true;

  const markBackgroundUpdateReady = () => {
    // Update is silently downloaded in the background; ready to activate upon close & reopen.
    state = {
      ...state,
      updateAvailable: true,
      backgroundReady: true,
      checking: false,
      statusText: 'Update ready on reopen',
    };
    notify();
  };

  swUpdateRunner = registerSW({
    immediate: true,
    onNeedRefresh() {
      markBackgroundUpdateReady();
    },
    onOfflineReady() {
      setStatus('Ready offline', 2500);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      swRegistration = registration;
      state.lastCheckedAt = Date.now();

      if (registration.waiting) {
        markBackgroundUpdateReady();
      }

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            markBackgroundUpdateReady();
          }
        });
      });

      // Background periodic check every 20 minutes when internet is connected
      window.setInterval(() => {
        if (navigator.onLine) {
          void registration.update().catch(() => {});
          state.lastCheckedAt = Date.now();
        }
      }, 20 * 60 * 1000);
    },
    onRegisterError() {
      // Non-blocking
    },
  });

  // When window unloads (app close or navigation), activate waiting SW so next launch is latest version
  const prepareActivationOnClose = () => {
    if (swRegistration?.waiting) {
      try {
        localStorage.setItem(JUST_UPDATED_KEY, '1');
        localStorage.setItem(LAST_UPDATE_KEY, String(Date.now()));
        swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      } catch {
        // Ignore storage errors.
      }
    }
  };

  window.addEventListener('pagehide', prepareActivationOnClose);
  window.addEventListener('beforeunload', prepareActivationOnClose);

  // Background check on window focus when online
  window.addEventListener('focus', () => {
    if (navigator.onLine && swRegistration) {
      void swRegistration.update().catch(() => {});
      state.lastCheckedAt = Date.now();
    }
  });

  // Background check when transitioning from offline to online
  window.addEventListener('online', () => {
    if (swRegistration) {
      void swRegistration.update().catch(() => {});
      state.lastCheckedAt = Date.now();
    }
  });
}

export async function checkForAppUpdate(): Promise<'update-ready' | 'up-to-date' | 'reloaded'> {
  state = { ...state, checking: true, statusText: 'Checking...' };
  notify();

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = swRegistration || (await navigator.serviceWorker.getRegistration());
      if (reg) {
        swRegistration = reg;
        await reg.update();
        state.lastCheckedAt = Date.now();

        if (reg.waiting) {
          state = {
            ...state,
            checking: false,
            updateAvailable: true,
            backgroundReady: true,
            statusText: 'Update ready on reopen',
          };
          notify();
          return 'update-ready';
        }

        if (reg.installing) {
          await new Promise<void>((resolve) => {
            const worker = reg.installing!;
            const timeout = window.setTimeout(resolve, 4000);
            worker.addEventListener('statechange', () => {
              if (worker.state === 'installed' || worker.state === 'redundant' || worker.state === 'activated') {
                window.clearTimeout(timeout);
                resolve();
              }
            });
          });

          if (reg.waiting || state.updateAvailable) {
            state = {
              ...state,
              checking: false,
              updateAvailable: true,
              backgroundReady: true,
              statusText: 'Update ready on reopen',
            };
            notify();
            return 'update-ready';
          }
        }
      }
    }

    // Network cache buster ping
    await fetch(`/?_upd=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
    state = { ...state, checking: false, lastCheckedAt: Date.now() };
    setStatus('Up to date', 2600);
    return 'up-to-date';
  } catch {
    state = { ...state, checking: false };
    setStatus('Check failed', 2600);
    return 'up-to-date';
  }
}

export async function applyAppUpdate(): Promise<void> {
  state = { ...state, applying: true, statusText: 'Updating...' };
  notify();

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(JUST_UPDATED_KEY, '1');
      localStorage.setItem(LAST_UPDATE_KEY, String(Date.now()));
    }
    if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    if (swUpdateRunner) {
      await swUpdateRunner(true);
    }
  } catch {
    // Fall back to direct reload
  }

  window.location.reload();
}
