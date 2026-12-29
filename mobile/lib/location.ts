import * as Location from 'expo-location';

import { duringLocationPrompt } from './lock';

// The user's position (AAP-70). Read once when the help points open, only to
// count the distances on the phone: never sent, stored or logged.

export type Coordinates = { lat: number; lng: number };

export type Position =
  // approximate: Android was allowed to give only an area of a few kilometres.
  | (Coordinates & { status: 'found'; approximate: boolean })
  // The user did not allow it.
  | { status: 'denied' }
  // Allowed, but location is off in the phone or there is no signal.
  | { status: 'unavailable' };

// A position this fresh is good enough and comes at once.
const MAX_AGE_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 15_000;

// Asks for the permission if Android still lets the app ask. Never throws.
export async function findPosition(): Promise<Position> {
  try {
    let permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await duringLocationPrompt(() => Location.requestForegroundPermissionsAsync());
    }
    if (!permission.granted) {
      return { status: 'denied' };
    }
    const found =
      (await Location.getLastKnownPositionAsync({ maxAge: MAX_AGE_MS })) ?? (await current());
    if (!found) {
      return { status: 'unavailable' };
    }
    return {
      status: 'found',
      lat: found.coords.latitude,
      lng: found.coords.longitude,
      approximate: permission.android?.accuracy === 'coarse',
    };
  } catch {
    return { status: 'unavailable' };
  }
}

// Null if there is no signal for too long: the request itself has no limit.
async function current(): Promise<Location.LocationObject | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TIMEOUT_MS);
  });
  try {
    return await Promise.race([
      Location.getCurrentPositionAsync({
        // Also asks the GPS: anything lower waits only for the network
        // location of Google, which may be off.
        accuracy: Location.Accuracy.High,
        // The settings dialog of Google would cover the app and lock it.
        mayShowUserSettingsDialog: false,
      }),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
  }
}
