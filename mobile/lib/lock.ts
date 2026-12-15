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
  listeners.forEach((listener) => listener());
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
});
