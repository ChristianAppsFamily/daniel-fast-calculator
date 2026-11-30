import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Current time in ms, refreshed on an interval while enabled and immediately on foreground.
 */
export function useNow(intervalMs: number = 1000, enabled: boolean = true): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [intervalMs, enabled]);

  return now;
}
