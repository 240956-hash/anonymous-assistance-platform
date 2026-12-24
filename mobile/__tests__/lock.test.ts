import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { AppStateStatus } from 'react-native';

type LockModule = typeof import('../lib/lock');

let lock: LockModule;
// The AppState listener that lib/lock.ts registers when it is loaded.
let setAppState: (state: AppStateStatus) => void;

// The lock lives in module state, so every test loads a fresh copy: the app
// right after start, in the foreground.
beforeEach(() => {
  jest.resetModules();
  lock = jest.requireActual<LockModule>('../lib/lock');
  const { AppState } = jest.requireActual<typeof import('react-native')>('react-native');
  const addEventListener = jest.mocked(AppState.addEventListener);
  expect(addEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  setAppState = addEventListener.mock.calls[0][1] as (state: AppStateStatus) => void;
});

describe('lock', () => {
  test('the app starts locked', () => {
    expect(lock.isUnlocked()).toBe(false);
  });

  test('the code unlocks the platform and quick exit locks it', () => {
    lock.unlock();
    expect(lock.isUnlocked()).toBe(true);
    lock.lock();
    expect(lock.isUnlocked()).toBe(false);
  });

  test('every change is announced, so the platform screens close at once', () => {
    const listener = jest.fn();
    lock.onLockChange(listener);
    lock.unlock();
    lock.lock();
    // Already locked: nothing changes.
    lock.lock();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  test('a listener that unsubscribed hears nothing', () => {
    const listener = jest.fn();
    const unsubscribe = lock.onLockChange(listener);
    unsubscribe();
    lock.unlock();
    expect(listener).not.toHaveBeenCalled();
  });

  test.each<AppStateStatus>(['background', 'inactive'])('going to %s locks the platform', (state) => {
    lock.unlock();
    setAppState(state);
    expect(lock.isUnlocked()).toBe(false);
  });

  test('coming back does not unlock: only the code opens the platform again', () => {
    lock.unlock();
    setAppState('background');
    setAppState('active');
    expect(lock.isUnlocked()).toBe(false);
    lock.unlock();
    expect(lock.isUnlocked()).toBe(true);
  });

  test('a code checked after the app has left does not unlock', () => {
    setAppState('background');
    lock.unlock();
    expect(lock.isUnlocked()).toBe(false);
  });
});

// Android reports the app under its permission dialog as background (AAP-70).
describe('a system dialog the app asked for', () => {
  let answer: () => void;
  let request: Promise<void>;

  beforeEach(() => {
    jest.useFakeTimers();
    lock.unlock();
    request = lock.duringSystemDialog(() => new Promise((resolve) => (answer = resolve)));
    setAppState('background');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('does not lock the platform', async () => {
    expect(lock.isUnlocked()).toBe(true);
    answer();
    await request;
    setAppState('active');
    expect(lock.isUnlocked()).toBe(true);
  });

  test('leaving the app after the answer locks as usual', async () => {
    answer();
    await request;
    setAppState('active');
    setAppState('background');
    expect(lock.isUnlocked()).toBe(false);
  });

  test('coming back to it after too long locks', () => {
    jest.advanceTimersByTime(31_000);
    setAppState('active');
    expect(lock.isUnlocked()).toBe(false);
  });
});

test('a request that shows no dialog leaves no exception behind', async () => {
  lock.unlock();
  await expect(lock.duringSystemDialog(() => Promise.reject(new Error('no')))).rejects.toThrow();
  setAppState('background');
  expect(lock.isUnlocked()).toBe(false);
});

// The native side of expo-screen-capture, mocked by jest-expo. On Android
// preventScreenCapture sets FLAG_SECURE and allowScreenCapture clears it. The
// JavaScript side of the library, which counts the keys, is the real one.
type NativeCall = jest.Mock<() => Promise<void>>;
type NativeScreenCapture = {
  preventScreenCapture: NativeCall;
  allowScreenCapture: NativeCall;
};

describe('screen capture', () => {
  let native: NativeScreenCapture;

  // Whether FLAG_SECURE is set now: the later of the native calls decides.
  function captureBlocked(): boolean {
    const last = (call: NativeCall) => call.mock.invocationCallOrder.at(-1) ?? 0;
    return last(native.preventScreenCapture) > last(native.allowScreenCapture);
  }

  beforeEach(() => {
    jest.useFakeTimers();
    native = jest.requireActual<{ default: NativeScreenCapture }>(
      'expo-screen-capture/build/ExpoScreenCapture',
    ).default;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('the calculator alone never blocks capture', () => {
    lock.lock();
    setAppState('background');
    setAppState('active');
    jest.runAllTimers();
    expect(native.preventScreenCapture).not.toHaveBeenCalled();
  });

  test('the platform blocks screenshots, screen recording and the recent apps preview', () => {
    lock.unlock();
    expect(captureBlocked()).toBe(true);
  });

  test('after quick exit capture is allowed again once the calculator is on screen', () => {
    lock.unlock();
    lock.lock();
    // The platform stays on screen until the calculator is drawn.
    expect(captureBlocked()).toBe(true);
    jest.advanceTimersByTime(1000);
    expect(captureBlocked()).toBe(false);
  });

  test('after leaving the app capture stays blocked until the app is back', () => {
    lock.unlock();
    setAppState('background');
    // The calculator is drawn only when the app comes back.
    jest.advanceTimersByTime(60_000);
    expect(captureBlocked()).toBe(true);
    setAppState('active');
    expect(captureBlocked()).toBe(true);
    jest.advanceTimersByTime(1000);
    expect(captureBlocked()).toBe(false);
  });

  test('leaving the app right after quick exit keeps capture blocked until the app is back', () => {
    lock.unlock();
    lock.lock();
    setAppState('background');
    jest.advanceTimersByTime(60_000);
    expect(captureBlocked()).toBe(true);
    setAppState('active');
    jest.advanceTimersByTime(1000);
    expect(captureBlocked()).toBe(false);
  });

  test('opening the platform again blocks capture again', () => {
    lock.unlock();
    lock.lock();
    jest.advanceTimersByTime(1000);
    lock.unlock();
    expect(captureBlocked()).toBe(true);
  });

  test('opening the platform again right after quick exit keeps capture blocked', () => {
    lock.unlock();
    lock.lock();
    lock.unlock();
    jest.advanceTimersByTime(60_000);
    expect(captureBlocked()).toBe(true);
  });

  test('a screen outside the platform, such as the first code setup, blocks capture', () => {
    const end = lock.blockCapture();
    expect(captureBlocked()).toBe(true);
    end();
    // The screen stays until the calculator is drawn.
    expect(captureBlocked()).toBe(true);
    jest.advanceTimersByTime(1000);
    expect(captureBlocked()).toBe(false);
  });

  test('such a screen keeps capture blocked in the background', () => {
    const end = lock.blockCapture();
    setAppState('background');
    jest.advanceTimersByTime(60_000);
    expect(captureBlocked()).toBe(true);
    setAppState('active');
    jest.advanceTimersByTime(60_000);
    expect(captureBlocked()).toBe(true);
    end();
    jest.advanceTimersByTime(1000);
    expect(captureBlocked()).toBe(false);
  });

  test('with the platform open as well, capture is allowed only when both are gone', () => {
    // The screen ends first.
    const end = lock.blockCapture();
    lock.unlock();
    end();
    jest.advanceTimersByTime(60_000);
    expect(captureBlocked()).toBe(true);
    lock.lock();
    jest.advanceTimersByTime(1000);
    expect(captureBlocked()).toBe(false);

    // The platform is locked first.
    const endAgain = lock.blockCapture();
    lock.unlock();
    lock.lock();
    jest.advanceTimersByTime(60_000);
    expect(captureBlocked()).toBe(true);
    endAgain();
    jest.advanceTimersByTime(1000);
    expect(captureBlocked()).toBe(false);
  });

  test('ending a screen twice does not end another one', () => {
    const endFirst = lock.blockCapture();
    const endSecond = lock.blockCapture();
    endFirst();
    endFirst();
    jest.advanceTimersByTime(60_000);
    expect(captureBlocked()).toBe(true);
    endSecond();
    jest.advanceTimersByTime(1000);
    expect(captureBlocked()).toBe(false);
  });

  test('an error on the native side does not keep the platform closed', async () => {
    native.preventScreenCapture.mockRejectedValueOnce(new Error('No activity'));
    lock.unlock();
    expect(lock.isUnlocked()).toBe(true);
    // The rejection is handled, not left unhandled.
    await jest.runAllTimersAsync();
  });
});
