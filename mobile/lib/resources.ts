import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { supabase } from './supabase';

// Podcasts, books and articles about domestic violence (FR11, AAP-75). With
// internet the app downloads the whole list and keeps it on the phone, so it
// opens without internet too. The type is filtered on the phone: the request
// holds nothing about the user. A failed download keeps what is shown and is
// not an error.

// In the order of the filter on the screen.
export const RESOURCE_TYPES = ['podcast', 'book', 'article'] as const;

export type ResourceType = (typeof RESOURCE_TYPES)[number];

export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  podcast: 'Подкаст',
  book: 'Книга',
  article: 'Статья',
};

// The language of the material itself.
export const LANGUAGE_LABELS = {
  ru: 'на русском',
  kk: 'на казахском',
  en: 'на английском',
} as const;

export type Resource = {
  id: string;
  type: ResourceType;
  title: string;
  description: string;
  url: string;
  language: keyof typeof LANGUAGE_LABELS;
};

const COLUMNS = 'id, type, title, description, url, language';

// AsyncStorage, not SecureStore: the list is the same for everyone and says
// nothing about the user, and a SecureStore value is limited to 2048 bytes.
const STORE_KEY = 'resources';

const MAX_URL_LENGTH = 500;

// Undefined until the phone is read, and null if it keeps no list.
let resources: Resource[] | null | undefined;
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

export function getResources(): Resource[] | null | undefined {
  return resources;
}

export function useResources(): Resource[] | null | undefined {
  return useSyncExternalStore(subscribe, getResources);
}

// Shows the kept list, then downloads the published one and keeps it. Never
// throws: without internet the screen keeps what it shows.
export function refreshResources(): Promise<void> {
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
    // The type is an enum, so the server sorts it in the order of
    // RESOURCE_TYPES.
    const { data, error } = await supabase
      .from('resources')
      .select(COLUMNS)
      .eq('is_published', true)
      .order('type')
      .order('title');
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
  let kept: Resource[] | null = null;
  try {
    kept = validRows(JSON.parse((await AsyncStorage.getItem(STORE_KEY)) ?? 'null'));
  } catch {
    // Nothing kept that can be read.
  }
  show(kept);
}

function show(next: Resource[] | null) {
  resources = next;
  listeners.forEach((listener) => listener());
}

// Null if this is not a list, or if no row of it can be used.
function validRows(value: unknown): Resource[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const valid = value.filter(isRow);
  return valid.length === 0 && value.length > 0 ? null : valid;
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

// The limits of the resources table (20261207215736_content_tables.sql). Only
// web links: any other scheme could open another app.
function isRow(value: unknown): value is Resource {
  const row = value as Partial<Record<keyof Resource, unknown>> | null;
  return (
    typeof row === 'object' &&
    row !== null &&
    isText(row.id) &&
    (RESOURCE_TYPES as readonly unknown[]).includes(row.type) &&
    isText(row.title) &&
    isText(row.description) &&
    typeof row.url === 'string' &&
    row.url.length <= MAX_URL_LENGTH &&
    /^https?:\/\/[^\s/]\S*$/.test(row.url) &&
    typeof row.language === 'string' &&
    Object.hasOwn(LANGUAGE_LABELS, row.language)
  );
}

export type ResourceFilter = ResourceType | 'all';

export function filterResources(all: Resource[], filter: ResourceFilter): Resource[] {
  return filter === 'all' ? all : all.filter(({ type }) => type === filter);
}

// https://www.gov.kz/situations/677 → gov.kz
export function siteOf(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '').split(/[/?#]/)[0];
}
