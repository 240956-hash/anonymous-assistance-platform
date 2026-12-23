import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { BUNDLED_GUIDES } from './bundled-guides';
import { supabase } from './supabase';

// Guides for five situations (FR10, AAP-71). Every guide opens without
// internet: the app has a built-in copy, and with internet it downloads the
// published guides and keeps them on the phone. A failed download changes
// nothing on the screen and shows no error.

// In the order of the list on the screen.
export const SITUATIONS = [
  'abuser_nearby',
  'locked_in',
  'child_nearby',
  'threatened',
  'leave_unnoticed',
] as const;

export type Situation = (typeof SITUATIONS)[number];

export type Guide = {
  steps: string[];
  source: string;
};

export type Guides = Record<Situation, Guide>;

export const SITUATION_TITLES: Record<Situation, string> = {
  abuser_nearby: 'Агрессор рядом',
  locked_in: 'Вас заперли',
  child_nearby: 'Рядом ребёнок',
  threatened: 'Угрожают физической расправой',
  leave_unnoticed: 'Нужно незаметно уйти из дома',
};

// The downloaded rows, as a JSON array of { situation, steps, source }.
// AsyncStorage, not SecureStore: the texts are the same for everyone and the
// app already holds a copy, and a SecureStore value is limited to 2048 bytes.
const STORE_KEY = 'guides';

// The limits of the guides table (20261207215736_content_tables.sql).
const MIN_STEPS = 3;
const MAX_STEPS = 7;
const MAX_SOURCE_LENGTH = 300;

export function isSituation(value: unknown): value is Situation {
  return (SITUATIONS as readonly unknown[]).includes(value);
}

let guides: Guides = BUNDLED_GUIDES;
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

export function getGuides(): Guides {
  return guides;
}

// The guides to show now: downloaded or kept ones, otherwise the built-in
// copy.
export function useGuides(): Guides {
  return useSyncExternalStore(subscribe, getGuides);
}

// Shows the kept guides, then downloads the published ones and keeps them.
// Never throws: without internet the screen keeps what it shows.
export function refreshGuides(): Promise<void> {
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
      .from('guides')
      .select('situation, steps, source')
      .eq('language', 'ru')
      .eq('is_published', true);
    if (error) {
      return;
    }
    rows = data;
  } catch {
    return;
  }
  const valid = validRows(rows);
  show(valid);
  try {
    await AsyncStorage.setItem(STORE_KEY, JSON.stringify(valid));
  } catch {
    // Shown now; the next download tries to keep them again.
  }
}

async function readStored(): Promise<void> {
  try {
    show(validRows(JSON.parse((await AsyncStorage.getItem(STORE_KEY)) ?? '[]')));
  } catch {
    // Nothing kept that can be read: the built-in copy stays.
  }
}

type Row = Guide & { situation: Situation };

// A guide the server does not give, for example one unpublished later, is
// shown from the built-in copy.
function show(rows: Row[]) {
  const next = { ...BUNDLED_GUIDES };
  for (const { situation, steps, source } of rows) {
    next[situation] = { steps, source };
  }
  guides = next;
  listeners.forEach((listener) => listener());
}

function validRows(value: unknown): Row[] {
  return Array.isArray(value) ? value.filter(isRow) : [];
}

function isRow(value: unknown): value is Row {
  const row = value as Partial<Record<keyof Row, unknown>> | null;
  return (
    typeof row === 'object' &&
    row !== null &&
    isSituation(row.situation) &&
    Array.isArray(row.steps) &&
    row.steps.length >= MIN_STEPS &&
    row.steps.length <= MAX_STEPS &&
    row.steps.every((step) => typeof step === 'string' && step.trim() !== '') &&
    typeof row.source === 'string' &&
    row.source.trim() !== '' &&
    row.source.length <= MAX_SOURCE_LENGTH
  );
}
