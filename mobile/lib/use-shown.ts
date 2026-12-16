import { useCallback, useEffect, useRef } from 'react';

import { isUnlocked } from './lock';

// Tells whether the screen that calls it is still there. An answer of the
// server may come after Back or quick exit, and then it must not navigate:
// the calculator is on the screen.
export function useShown(): () => boolean {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return useCallback(() => mounted.current && isUnlocked(), []);
}
