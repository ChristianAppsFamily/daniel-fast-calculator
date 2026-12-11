import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { daysBetweenKeys, localDateKey } from '@/utils/fastSession';

/** Session-scoped Daniel Fast day check-ins (local date keys). */
const DANIEL_CHECKINS_KEY = '@daniel_checkins_v1';

interface StoredCheckIns {
  /** Checked-in local `YYYY-MM-DD` keys keyed by fasting session id. */
  bySession: Record<string, string[]>;
}

const EMPTY: StoredCheckIns = { bySession: {} };

function parseCheckIns(raw: string | null): StoredCheckIns {
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredCheckIns>;
    const bySession: Record<string, string[]> = {};
    if (parsed.bySession && typeof parsed.bySession === 'object') {
      for (const [sessionId, days] of Object.entries(parsed.bySession)) {
        if (!Array.isArray(days)) continue;
        const cleaned = [
          ...new Set(days.filter((key): key is string => typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key))),
        ].sort();
        if (cleaned.length > 0) bySession[sessionId] = cleaned;
      }
    }
    return { bySession };
  } catch {
    return EMPTY;
  }
}

/** Day 1 is the start date. Returns 0 when there is no start. */
export function getPlanDayNumber(startDateKey: string | null, nowMs: number): number {
  if (!startDateKey) return 0;
  return daysBetweenKeys(startDateKey, localDateKey(nowMs)) + 1;
}

/** Local date key for day N of a plan (1-based). */
export function dateKeyForPlanDay(startDateKey: string, dayNumber: number): string {
  const start = new Date(`${startDateKey}T12:00:00`);
  start.setDate(start.getDate() + (dayNumber - 1));
  return localDateKey(start.getTime());
}

export const [GuidedPlanProvider, useGuidedPlan] = createContextHook(() => {
  const [store, setStore] = useState<StoredCheckIns>(EMPTY);
  const [isLoaded, setIsLoaded] = useState(false);
  const storeRef = useRef<StoredCheckIns>(EMPTY);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(DANIEL_CHECKINS_KEY)
      .then((raw) => {
        if (cancelled) return;
        const loaded = parseCheckIns(raw);
        storeRef.current = loaded;
        setStore(loaded);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback((next: StoredCheckIns) => {
    storeRef.current = next;
    setStore(next);
    writeQueueRef.current = writeQueueRef.current
      .then(() => AsyncStorage.setItem(DANIEL_CHECKINS_KEY, JSON.stringify(next)))
      .catch((error) => console.error('Error saving Daniel Fast check-ins', error));
  }, []);

  const checkedDaysForSession = useCallback(
    (sessionId: string | null | undefined): string[] => {
      if (!sessionId) return [];
      return store.bySession[sessionId] ?? [];
    },
    [store.bySession],
  );

  const isDayChecked = useCallback(
    (sessionId: string | null | undefined, dateKey: string): boolean => {
      if (!sessionId) return false;
      return (store.bySession[sessionId] ?? []).includes(dateKey);
    },
    [store.bySession],
  );

  /**
   * Marks a local day checked in for a Daniel Fast session.
   * Returns false when the day is already checked or outside the allowed window.
   */
  const checkInDay = useCallback(
    (
      sessionId: string,
      dateKey: string,
      options: { startDateKey: string; lengthDays: number; todayKey: string },
    ): boolean => {
      if (!sessionId || !dateKey) return false;
      const { startDateKey, lengthDays, todayKey } = options;
      const lastPlanKey = dateKeyForPlanDay(startDateKey, lengthDays);
      const maxAllowed = todayKey < lastPlanKey ? todayKey : lastPlanKey;
      if (dateKey < startDateKey || dateKey > maxAllowed) return false;

      const existing = storeRef.current.bySession[sessionId] ?? [];
      if (existing.includes(dateKey)) return false;

      const nextDays = [...existing, dateKey].sort();
      persist({
        bySession: {
          ...storeRef.current.bySession,
          [sessionId]: nextDays,
        },
      });
      return true;
    },
    [persist],
  );

  return {
    isLoaded,
    checkedDaysForSession,
    isDayChecked,
    checkInDay,
  };
});
