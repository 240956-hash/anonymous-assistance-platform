import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import { useLayoutEffect, useSyncExternalStore } from 'react';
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
// while the platform is open, and on the screens outside it that call
// useBlockCapture(), such as the first code setup: FLAG_SECURE on Android.
// The calculator alone never blocks them.
const CAPTURE_KEY = 'platform';
// After locking, the screen shows the platform until the calculator is
// drawn: at once after quick exit, but after leaving the app only when it
// comes back; the same goes for a screen that blocked capture. So capture is
// allowed again only when the calculator has been in the foreground this
// long, and no frame of either gets into a screen recording.
const ALLOW_CAPTURE_DELAY_MS = 1000;
let captureBlocked = false;
let allowCaptureTimer: ReturnType<typeof setTimeout> | undefined;
// Screens outside the platform that block capture now.
let blockingScreens = 0;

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

// Blocks capture until the returned function is called. Calling it again
// does nothing, so it never ends the block of another screen.
export function blockCapture(): () => void {
  blockingScreens += 1;
  updateCapture();
  let ended = false;
  return () => {
    if (ended) {
      return;
    }
    ended = true;
    blockingScreens -= 1;
    updateCapture();
  };
}

// Blocks capture while the screen that calls it is shown. A layout effect,
// so the flag is requested before the screen is drawn.
export function useBlockCapture(): void {
  useLayoutEffect(() => blockCapture(), []);
}

function updateCapture() {
  clearTimeout(allowCaptureTimer);
  if (unlocked || blockingScreens > 0) {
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

// The one exception to locking in the background (AAP-70): while Android asks
// for the location permission. Its dialog is another activity, so AppState
// reports background when it opens and active when it closes. React Native
// passes the answer on only after that active, so at the answer the app is in
// the foreground again. Timers stand still in the background, so the limit is
// checked when the state changes.
// Residual: Home pressed on the dialog causes no event of its own. Coming back
// within the limit looks like an answer, and the platform is still open.
const LOCATION_PROMPT_LIMIT_MS = 30_000;
// When the request that is open now started, otherwise null.
let locationPromptSince: number | null = null;

// Wraps only the permission request itself.
export async function duringLocationPrompt<T>(request: () => Promise<T>): Promise<T> {
  locationPromptSince = Date.now();
  try {
    return await request();
  } finally {
    locationPromptSince = null;
    // Answered, but the app is still away: from here on it is locked as usual.
    if (!foreground) {
      lock();
    }
  }
}

function locationPromptOpen(): boolean {
  return (
    locationPromptSince !== null && Date.now() - locationPromptSince <= LOCATION_PROMPT_LIMIT_MS
  );
}

// Leaving the app locks the platform: home, recent apps, another app, the
// screen turned off. Android reports only active and background; iOS also
// reports inactive, for example in the app switcher. Coming back does not
// unlock. Registered once, on first import.
AppState.addEventListener('change', (state: AppStateStatus) => {
  foreground = state === 'active';
  // Coming back to a request that took too long locks too.
  const promptExpired = locationPromptSince !== null && !locationPromptOpen();
  if (promptExpired || (!foreground && !locationPromptOpen())) {
    lock();
  }
  updateCapture();
});
