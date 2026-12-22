import { useCallback, useEffect, useState } from 'react';

import { errorText } from '../../lib/errors';

export type Load<T> = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; data: T };

type Loaded<T> = { attempt: number; result: Load<T> };

// Loads data once and again on reload(). `load` must be a stable function,
// for example one from lib/. update() changes the loaded data in place after
// a save, without a new request.
export function useLoad<T>(
  load: () => Promise<T>,
  fallback: string,
): { state: Load<T>; reload: () => void; update: (change: (data: T) => T) => void } {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);

  useEffect(() => {
    let active = true;
    load().then(
      (data) => {
        if (active) {
          setLoaded({ attempt, result: { kind: 'ready', data } });
        }
      },
      (error: unknown) => {
        if (active) {
          setLoaded({ attempt, result: { kind: 'error', message: errorText(error, fallback) } });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [load, fallback, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const update = useCallback((change: (data: T) => T) => {
    setLoaded((current) =>
      current && current.result.kind === 'ready'
        ? { ...current, result: { kind: 'ready', data: change(current.result.data) } }
        : current,
    );
  }, []);

  const state: Load<T> = !loaded || loaded.attempt !== attempt ? { kind: 'loading' } : loaded.result;
  return { state, reload, update };
}
