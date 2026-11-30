import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DAY_LENGTH_PRESETS } from '@/constants/danielFastInfo';
import { daysBetweenKeys, localDateKey } from '@/utils/fastSession';

const GUIDED_PLAN_KEY = '@guided_plan_v1';

export const PLAN_LENGTH_PRESETS = DAY_LENGTH_PRESETS;
export const DEFAULT_PLAN_LENGTH_DAYS = 21;
export const MAX_PLAN_LENGTH_DAYS = 365;

interface StoredPlan {
  startDateKey: string | null;
  /** A missing value in older installs reads as 21 days. */
  lengthDays: number;
  /** Check-in notes by local `YYYY-MM-DD`. Stored only on this device. */
  notes: Record<string, string>;
}

const EMPTY_PLAN: StoredPlan = {
  startDateKey: null,
  lengthDays: DEFAULT_PLAN_LENGTH_DAYS,
  notes: {},
};

export function clampPlanLength(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PLAN_LENGTH_DAYS;
  return Math.min(MAX_PLAN_LENGTH_DAYS, Math.max(1, Math.round(value)));
}

function parsePlan(raw: string | null): StoredPlan {
  if (!raw) return EMPTY_PLAN;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredPlan>;
    const notes: Record<string, string> = {};
    if (parsed.notes && typeof parsed.notes === 'object') {
      for (const [key, value] of Object.entries(parsed.notes)) {
        if (typeof value === 'string' && value.trim()) notes[key] = value;
      }
    }
    return {
      startDateKey: typeof parsed.startDateKey === 'string' ? parsed.startDateKey : null,
      lengthDays:
        typeof parsed.lengthDays === 'number' ? clampPlanLength(parsed.lengthDays) : DEFAULT_PLAN_LENGTH_DAYS,
      notes,
    };
  } catch {
    return EMPTY_PLAN;
  }
}

/** Day 1 is the start date. Returns 0 when the plan has not started. */
export function getPlanDayNumber(startDateKey: string | null, nowMs: number): number {
  if (!startDateKey) return 0;
  return daysBetweenKeys(startDateKey, localDateKey(nowMs)) + 1;
}

export const [GuidedPlanProvider, useGuidedPlan] = createContextHook(() => {
  const [plan, setPlan] = useState<StoredPlan>(EMPTY_PLAN);
  const [isLoaded, setIsLoaded] = useState(false);
  const planRef = useRef<StoredPlan>(EMPTY_PLAN);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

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
    writeQueueRef.current = writeQueueRef.current
      .then(() => AsyncStorage.setItem(GUIDED_PLAN_KEY, JSON.stringify(next)))
      .catch((error) => console.error('Error saving guided plan', error));
  }, []);

  const start = useCallback(() => {
    persist({ ...planRef.current, startDateKey: localDateKey(Date.now()) });
  }, [persist]);

  const restart = start;

  const setLengthDays = useCallback(
    (days: number) => {
      persist({ ...planRef.current, lengthDays: clampPlanLength(days) });
    },
    [persist],
  );

  /** Saves the note for a local date; empty text deletes it. Notes survive restarts and length changes. */
  const saveNote = useCallback(
    (dateKey: string, text: string) => {
      const notes = { ...planRef.current.notes };
      const trimmed = text.trim();
      if (trimmed) notes[dateKey] = trimmed;
      else delete notes[dateKey];
      persist({ ...planRef.current, notes });
    },
    [persist],
  );

  const notesList = useMemo(
    () =>
      Object.entries(plan.notes)
        .map(([dateKey, text]) => ({ dateKey, text }))
        .sort((a, b) => (a.dateKey < b.dateKey ? 1 : -1)),
    [plan.notes],
  );

  return {
    isLoaded,
    startDateKey: plan.startDateKey,
    lengthDays: plan.lengthDays,
    notes: plan.notes,
    notesList,
    start,
    restart,
    setLengthDays,
    saveNote,
  };
});
