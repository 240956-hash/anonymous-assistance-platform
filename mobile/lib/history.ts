import { useSyncExternalStore } from 'react';

// Finished calculations for the History panel, oldest first. Kept in memory
// only: the list is gone once the app is closed.
export type Entry = {
  id: number;
  expression: string;
  result: string;
};

const MAX_ENTRIES = 100;

let entries: Entry[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function changed() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function addEntry(expression: string, result: string) {
  entries = [...entries, { id: nextId++, expression, result }].slice(-MAX_ENTRIES);
  changed();
}

export function clearHistory() {
  entries = [];
  changed();
}

export function useHistory(): Entry[] {
  return useSyncExternalStore(subscribe, () => entries);
}
