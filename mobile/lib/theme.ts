import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { useColorScheme } from 'react-native';

// Colours of the calculator and code screens, Material 3 tones in light and
// dark.
export type Palette = {
  background: string;
  text: string;
  // The result preview and secondary text.
  muted: string;
  digit: string;
  operator: string;
  operatorText: string;
  clear: string;
  clearText: string;
  // The = key; also the accent of menus and dialogs.
  equals: string;
  equalsText: string;
  error: string;
  ripple: string;
  // Menus and dialogs, and the shade behind a dialog.
  surface: string;
  scrim: string;
};

export type Scheme = 'light' | 'dark';

export const PALETTES: Record<Scheme, Palette> = {
  light: {
    background: '#F8F9FF',
    text: '#191C20',
    muted: '#5F6368',
    digit: '#E6E8EE',
    operator: '#D3E3FD',
    operatorText: '#041E49',
    clear: '#FFD8E4',
    clearText: '#31111D',
    equals: '#0B57D0',
    equalsText: '#FFFFFF',
    error: '#B3261E',
    ripple: 'rgba(0, 0, 0, 0.12)',
    surface: '#F0F4F9',
    scrim: 'rgba(0, 0, 0, 0.4)',
  },
  dark: {
    background: '#111318',
    text: '#E2E2E9',
    muted: '#9AA0A6',
    digit: '#2C2F35',
    operator: '#0842A0',
    operatorText: '#D3E3FD',
    clear: '#633B48',
    clearText: '#FFD8E4',
    equals: '#A8C7FA',
    equalsText: '#062E6F',
    error: '#F2B8B5',
    ripple: 'rgba(255, 255, 255, 0.16)',
    surface: '#282A2F',
    scrim: 'rgba(0, 0, 0, 0.4)',
  },
};

// The three SOS levels (AAP-69). Dark text on orange and yellow: white on them
// is hard to read.
export const SOS_COLORS = {
  red: { background: '#B3261E', text: '#FFFFFF' },
  orange: { background: '#FB8C00', text: '#191C20' },
  yellow: { background: '#FDD835', text: '#191C20' },
} as const;

// The theme chosen in the menu. Only the choice is stored.
export type ThemeSetting = Scheme | 'system';

const SETTING_KEY = 'calc_theme';

let setting: ThemeSetting = 'system';
let chosenNow = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function apply(next: ThemeSetting) {
  setting = next;
  listeners.forEach((listener) => listener());
}

// Read once at start. Until then, or if it cannot be read, the theme follows
// the system.
AsyncStorage.getItem(SETTING_KEY)
  .then((saved) => {
    if (!chosenNow && (saved === 'light' || saved === 'dark')) {
      apply(saved);
    }
  })
  .catch(() => {});

export function setThemeSetting(next: ThemeSetting) {
  chosenNow = true;
  apply(next);
  AsyncStorage.setItem(SETTING_KEY, next).catch(() => {});
}

export function useThemeSetting(): ThemeSetting {
  return useSyncExternalStore(subscribe, () => setting);
}

// Dark or light: as chosen in the menu, otherwise as set in the system.
export function useScheme(): Scheme {
  const system = useColorScheme();
  const chosen = useThemeSetting();
  if (chosen !== 'system') {
    return chosen;
  }
  return system === 'dark' ? 'dark' : 'light';
}
