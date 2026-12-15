import { beforeEach, describe, expect, jest, test } from '@jest/globals';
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
