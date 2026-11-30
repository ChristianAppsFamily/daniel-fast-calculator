import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { daysBetweenKeys, localDateKey } from '@/utils/fastSession';

const GUIDED_PLAN_KEY = '@guided_plan_v1';
export const GUIDED_PLAN_LENGTH_DAYS = 21;

interface StoredPlan {
  startDateKey: string | null;
  /** Check-in notes by local `YYYY-MM-DD`. Stored only on this device. */
  notes: Record<string, string>;
}

const EMPTY_PLAN: StoredPlan = { startDateKey: null, notes: {} };

function parsePlan(raw: string | null): StoredPlan {
  if (!raw) return EMPTY_PLAN;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredPlan>;
    const notes: Record<string, string> = {};
    if (parsed.notes && typeof parsed.notes === 'object') {
      for (const [key, value] of Object.entries(parsed.notes)) {
        if (typeof value === 'string') notes[key] = value;
      }
    }
    return {
      startDateKey: typeof parsed.startDateKey === 'string' ? parsed.startDateKey : null,
      notes,
    };
  } catch {
    return EMPTY_PLAN;
  }
}

export interface GuidedPlanState {
  isLoaded: boolean;
  started: boolean;
  /** 1 to 21 while running; above 21 once the plan has finished. */
  dayNumber: number;
  finished: boolean;
  todayKey: string;
  todayNote: string;
  start: () => void;
  restart: () => void;
  saveTodayNote: (note: string) => void;
}

/** Local-only 21-day plan: a start date plus one note per calendar day. */
export function useGuidedPlan(nowMs: number): GuidedPlanState {
  const [plan, setPlan] = useState<StoredPlan>(EMPTY_PLAN);
  const [isLoaded, setIsLoaded] = useState(false);
  const planRef = useRef<StoredPlan>(EMPTY_PLAN);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(GUIDED_PLAN_KEY)
      .then((raw) => {
        if (cancelled) return;
        const loaded = parsePlan(raw);
        planRef.current = loaded;
        setPlan(loaded);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback((next: StoredPlan) => {
    planRef.current = next;
    setPlan(next);
    AsyncStorage.setItem(GUIDED_PLAN_KEY, JSON.stringify(next)).catch((error) =>
      console.error('Error saving guided plan', error),
    );
  }, []);

  const todayKey = localDateKey(nowMs);
  const started = plan.startDateKey !== null;
  const dayNumber = plan.startDateKey ? daysBetweenKeys(plan.startDateKey, todayKey) + 1 : 0;

  const start = useCallback(() => {
    persist({ ...planRef.current, startDateKey: localDateKey(Date.now()) });
  }, [persist]);

  const restart = start;

  const saveTodayNote = useCallback(
    (note: string) => {
      const key = localDateKey(Date.now());
      const notes = { ...planRef.current.notes };
      const trimmed = note.trim();
      if (trimmed) notes[key] = trimmed;
      else delete notes[key];
      persist({ ...planRef.current, notes });
    },
    [persist],
  );

  return {
    isLoaded,
    started,
    dayNumber,
    finished: started && dayNumber > GUIDED_PLAN_LENGTH_DAYS,
    todayKey,
    todayNote: plan.notes[todayKey] ?? '',
    start,
    restart,
    saveTodayNote,
  };
}
