import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { Coordinates } from './location';
import { supabase } from './supabase';

// Help points in Astana (FR9, AAP-70). With internet the app downloads the
// whole list and keeps it on the phone, so it opens without internet too. The
// request holds nothing about the user: the distances are counted here, on
// the phone. A failed download keeps what is shown and is not an error.

export const TYPE_LABELS = {
  crisis_centre: 'Кризисный центр',
  shelter: 'Приют',
  support_centre: 'Центр поддержки',
} as const;

export type HelpPointType = keyof typeof TYPE_LABELS;

export type HelpPoint = {
  id: string;
  type: HelpPointType;
  name: string;
  // Crisis centres and shelters may keep their address secret (AAP-42): then
  // all three are null, and the point is never on the map.
  address: string | null;
  lat: number | null;
  lng: number | null;
  // One number, or two separated by a comma.
  phone: string;
  hours: string;
  source: string;
  // YYYY-MM-DD.
  verified_at: string;
};

const COLUMNS = 'id, type, name, address, lat, lng, phone, hours, source, verified_at';

// AsyncStorage, not SecureStore: the list is the same for everyone and says
// nothing about the user, and a SecureStore value is limited to 2048 bytes.
const STORE_KEY = 'help_points';

// Undefined until the phone is read, and null if it keeps no list.
let points: HelpPoint[] | null | undefined;
// Read once, before the first download.
let stored: Promise<void> | null = null;
// The download that is running, so a second screen does not start another.
let downloading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getHelpPoints(): HelpPoint[] | null | undefined {
  return points;
}

export function useHelpPoints(): HelpPoint[] | null | undefined {
  return useSyncExternalStore(subscribe, getHelpPoints);
}

// Shows the kept points, then downloads the active ones and keeps them. Never
// throws: without internet the screen keeps what it shows.
export function refreshHelpPoints(): Promise<void> {
  downloading ??= download().finally(() => {
    downloading = null;
  });
  return downloading;
}

async function download(): Promise<void> {
  stored ??= readStored();
  await stored;
  let rows: unknown;
  try {
    const { data, error } = await supabase
      .from('safe_points')
      .select(COLUMNS)
      .eq('is_active', true)
      .order('name');
    if (error) {
      return;
    }
    rows = data;
  } catch {
    return;
  }
  const valid = validRows(rows);
  // An empty list is an answer; a list the app cannot read is not, and must
  // not replace the kept one.
  if (!valid) {
    return;
  }
  show(valid);
  try {
    await AsyncStorage.setItem(STORE_KEY, JSON.stringify(valid));
  } catch {
    // Shown now; the next download tries to keep them again.
  }
}

async function readStored(): Promise<void> {
  let kept: HelpPoint[] | null = null;
  try {
    kept = validRows(JSON.parse((await AsyncStorage.getItem(STORE_KEY)) ?? 'null'));
  } catch {
    // Nothing kept that can be read.
  }
  show(kept);
}

function show(next: HelpPoint[] | null) {
  points = next;
  listeners.forEach((listener) => listener());
}

// Null if this is not a list, or if no row of it can be used.
function validRows(value: unknown): HelpPoint[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const valid = value.filter(isRow);
  return valid.length === 0 && value.length > 0 ? null : valid;
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isWithin(value: unknown, limit: number): boolean {
  return typeof value === 'number' && Math.abs(value) <= limit;
}

// The limits of the safe_points table (20261207215736_content_tables.sql and
// 20261208094251_safe_points_confidential_address.sql).
function isRow(value: unknown): value is HelpPoint {
  const row = value as Partial<Record<keyof HelpPoint, unknown>> | null;
  return (
    typeof row === 'object' &&
    row !== null &&
    isText(row.id) &&
    typeof row.type === 'string' &&
    Object.hasOwn(TYPE_LABELS, row.type) &&
    isText(row.name) &&
    (row.address === null || isText(row.address)) &&
    ((row.lat === null && row.lng === null) ||
      (row.address !== null && isWithin(row.lat, 90) && isWithin(row.lng, 180))) &&
    isText(row.phone) &&
    phoneNumbers(row.phone).length > 0 &&
    isText(row.hours) &&
    isText(row.source) &&
    typeof row.verified_at === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(row.verified_at)
  );
}

export type PhoneNumber = {
  // As written by the organisation.
  text: string;
  // For the dialer: digits and a leading plus.
  dial: string;
};

export function phoneNumbers(phone: string): PhoneNumber[] {
  return phone
    .split(',')
    .map((part) => ({ text: part.trim(), dial: part.replace(/[^\d+]/g, '') }))
    .filter(({ dial }) => dial.length >= 3);
}

// 2026-12-23 → 23.12.2026, without a time zone in between.
export function formatDay(day: string): string {
  return day.split('-').reverse().join('.');
}

export function coordinatesOf({ lat, lng }: HelpPoint): Coordinates | null {
  return lat === null || lng === null ? null : { lat, lng };
}

export type ListedPoint = {
  point: HelpPoint;
  // Null without the user's position or without the point's coordinates.
  metres: number | null;
};

// The order of the list: the nearest first, and the points without
// coordinates at the bottom. Without a position, or at the same distance, the
// order of the server stays.
export function listPoints(all: HelpPoint[], position: Coordinates | null): ListedPoint[] {
  const withPlace: ListedPoint[] = [];
  const withoutPlace: ListedPoint[] = [];
  for (const point of all) {
    const place = coordinatesOf(point);
    if (place) {
      withPlace.push({ point, metres: position && distance(position, place) });
    } else {
      withoutPlace.push({ point, metres: null });
    }
  }
  withPlace.sort((a, b) => (a.metres ?? 0) - (b.metres ?? 0));
  return [...withPlace, ...withoutPlace];
}

const EARTH_RADIUS_M = 6_371_000;

// Metres in a straight line (haversine).
export function distance(from: Coordinates, to: Coordinates): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const a =
    Math.sin(radians(to.lat - from.lat) / 2) ** 2 +
    Math.cos(radians(from.lat)) *
      Math.cos(radians(to.lat)) *
      Math.sin(radians(to.lng - from.lng) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

// «350 м», «1,2 км», «12 км».
export function formatDistance(metres: number): string {
  const tens = Math.max(10, Math.round(metres / 10) * 10);
  if (tens < 1000) {
    return `${tens} м`;
  }
  const km = metres / 1000;
  return `${km < 9.95 ? km.toFixed(1).replace('.', ',') : Math.round(km)} км`;
}

export type Place = Coordinates & { id: string; points: HelpPoint[] };

// One mark on the map for all points at the same place: two offices in one
// building would otherwise cover each other.
export function placesOf(all: HelpPoint[]): Place[] {
  const places = new Map<string, Place>();
  for (const point of all) {
    const at = coordinatesOf(point);
    if (!at) {
      continue;
    }
    const id = `${at.lat},${at.lng}`;
    const place = places.get(id) ?? { ...at, id, points: [] };
    place.points.push(point);
    places.set(id, place);
  }
  return [...places.values()];
}
