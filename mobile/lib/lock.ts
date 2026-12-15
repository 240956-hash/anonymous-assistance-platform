import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import { useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

// Whether the platform is open (AAP-66, AAP-67). The flag lives only in
// memory, so the app starts locked every time. Only the right code on the
// calculator sets it; a link such as simplecalc://home does not. Quick exit
// and leaving the app clear it, and the platform screens give way to the
// calculator at once.
let unlocked = false;
// Updated by AppState; the app starts in the foreground.
let foreground = true;
const listeners = new Set<() => void>();

// Screenshots, screen recording and the recent apps preview are blocked
// while the platform is open: FLAG_SECURE on Android. The calculator alone
// never blocks them.
const CAPTURE_KEY = 'platform';
// After locking, the screen shows the platform until the calculator is
// drawn: at once after quick exit, but after leaving the app only when it
// comes back. So capture is allowed again only when the calculator has
// been in the foreground this long, and no frame of the platform gets into
// a screen recording.
const ALLOW_CAPTURE_DELAY_MS = 1000;
let captureBlocked = false;
let allowCaptureTimer: ReturnType<typeof setTimeout> | undefined;

export function isUnlocked(): boolean {
  return unlocked;
}

// Calls the listener after every lock and unlock. Returns the function that
// removes it.
export function onLockChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useUnlocked(): boolean {
  return useSyncExternalStore(onLockChange, isUnlocked);
}

// A code that is checked only after the app has left the screen does not
// open the platform.
export function unlock(): void {
  if (foreground) {
    setUnlocked(true);
  }
}

// Quick exit. Opening the platform again takes the code.
export function lock(): void {
  setUnlocked(false);
}

function setUnlocked(next: boolean) {
  if (unlocked === next) {
    return;
  }
  unlocked = next;
  // Before the listeners, so the flag is on before the platform is drawn.
  updateCapture();
  listeners.forEach((listener) => listener());
}

function updateCapture() {
  clearTimeout(allowCaptureTimer);
  if (unlocked) {
    setCaptureBlocked(true);
  } else if (captureBlocked && foreground) {
    allowCaptureTimer = setTimeout(() => setCaptureBlocked(false), ALLOW_CAPTURE_DELAY_MS);
  }
}

function setCaptureBlocked(next: boolean) {
  if (captureBlocked === next) {
    return;
  }
  captureBlocked = next;
  const call = next ? preventScreenCaptureAsync(CAPTURE_KEY) : allowScreenCaptureAsync(CAPTURE_KEY);
  // An error, for example without an activity, does not keep the platform
  // closed.
  call.catch(() => {});
}

// Leaving the app locks the platform: home, recent apps, another app, the
// screen turned off. Android reports only active and background; iOS also
// reports inactive, for example in the app switcher. Coming back does not
// unlock. Registered once, on first import.
AppState.addEventListener('change', (state: AppStateStatus) => {
  foreground = state === 'active';
  if (!foreground) {
    lock();
  }
  updateCapture();
});
