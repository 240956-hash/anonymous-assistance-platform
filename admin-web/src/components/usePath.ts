import { useCallback, useSyncExternalStore } from 'react';

// The current address path and a way to change it without a reload. The
// back and forward buttons of the browser work too.

const CHANGE = 'aap-path-change';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  window.addEventListener(CHANGE, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(CHANGE, onChange);
  };
}

function current(): string {
  return window.location.pathname;
}

export function navigate(path: string, replace = false): void {
  if (path === window.location.pathname) {
    return;
  }
  if (replace) {
    window.history.replaceState(null, '', path);
  } else {
    window.history.pushState(null, '', path);
  }
  window.dispatchEvent(new Event(CHANGE));
}

export function usePath(): [string, (path: string, replace?: boolean) => void] {
  const path = useSyncExternalStore(subscribe, current, () => '/');
  const go = useCallback((target: string, replace?: boolean) => navigate(target, replace), []);
  return [path, go];
}
