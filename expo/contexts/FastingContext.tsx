import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import { consumePendingWatchCancelFastId } from 'watch-fast-sync';
import {
  FastingRecord,
  AppSettings,
  CalculatorDraft,
  DEFAULT_SETTINGS,
} from '@/types/fasting';
import { syncActiveFastToNativeWatch } from '@/lib/watchNativeSync';
import {
  cancelFastReminder,
  reconcileReminders,
  scheduleFastReminder,
  ReminderOutcome,
} from '@/utils/fastReminders';
import {
  CategoryConflict,
  MINUTE_MS,
  findCategoryConflicts,
  getEffectiveEndMs,
  getSessionPhase,
  isOpenSession,
  isValidRecord,
  plannedEndMs,
  startMs,
} from '@/utils/fastSession';

const HISTORY_KEY = 'fasting_history';
const SETTINGS_KEY = 'fasting_settings';
const V2_MIGRATION_KEY = 'fasting_v2_migrated';
const RECONCILE_DELAY_MS = 2500;

export interface SessionInput {
  startTime: Date;
  durationMinutes: number;
  fastingFrom: string[];
  customFastingTypes?: string[];
  reminderPreference: boolean;
}

export type CreateSessionResult =
  | { ok: true; record: FastingRecord; reminder: ReminderOutcome | null }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'category_conflict'; conflicts: CategoryConflict[] };

export type UpdateSessionResult =
  | { ok: true; record: FastingRecord; reminder: ReminderOutcome | null }
  | { ok: false; reason: 'not_found' | 'invalid' }
  | { ok: false; reason: 'category_conflict'; conflicts: CategoryConflict[] };

function newSessionId(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

async function readJson(key: string): Promise<unknown> {
  try {
    const stored = await AsyncStorage.getItem(key);
    if (!stored || stored === 'undefined' || stored === 'null') return null;
    const trimmed = stored.trim();
    if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) {
      await AsyncStorage.removeItem(key);
      return null;
    }
    return JSON.parse(stored);
  } catch {
    console.warn('Error loading', key, 'clearing corrupted data');
    try {
      await AsyncStorage.removeItem(key);
    } catch {
      // Ignore cleanup errors
    }
    return null;
  }
}

/**
 * V1 let an expired `active` record sit around as history. V2 treats `active` as an open
 * session that waits for End & Save, so stale V1 records become saved sessions once.
 */
function migrateFromV1(records: FastingRecord[], nowMs: number): FastingRecord[] {
  return records.map((record) => {
    const base: FastingRecord = {
      ...record,
      fastingFrom: record.fastingFrom?.length ? record.fastingFrom : ['Food'],
    };
    if (base.status === 'active' && plannedEndMs(base) <= nowMs) {
      return {
        ...base,
        status: 'completed',
        actualEndTime: base.endTime,
        reminderSet: false,
        reminderId: undefined,
      };
    }
    return base;
  });
}

export const [FastingProvider, useFasting] = createContextHook(() => {
  const [history, setHistory] = useState<FastingRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [foregroundTick, setForegroundTick] = useState(0);
  const [calculatorDraft, setCalculatorDraftState] = useState<CalculatorDraft | null>(null);

  // The ref is the source of truth for commits so rapid taps see the latest state synchronously.
  const historyRef = useRef<FastingRecord[]>([]);
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const draftNonceRef = useRef(0);

  const commitHistory = useCallback((next: FastingRecord[]) => {
    historyRef.current = next;
    setHistory(next);
    writeQueueRef.current = writeQueueRef.current
      .then(() => AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next)))
      .catch((error) => console.error('Error saving history', error));
  }, []);

  const patchRecord = useCallback(
    (id: string, patch: Partial<FastingRecord>): FastingRecord | null => {
      let updated: FastingRecord | null = null;
      const next = historyRef.current.map((record) => {
        if (record.id !== id) return record;
        updated = { ...record, ...patch };
        return updated;
      });
      if (updated) commitHistory(next);
      return updated;
    },
    [commitHistory],
  );

  // Load stored data once, run the V1 -> V2 migration, then persist.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [storedHistory, storedSettings, migrated] = await Promise.all([
        readJson(HISTORY_KEY),
        readJson(SETTINGS_KEY),
        AsyncStorage.getItem(V2_MIGRATION_KEY).catch(() => null),
      ]);
      if (cancelled) return;

      let loaded: FastingRecord[] = Array.isArray(storedHistory)
        ? (storedHistory.filter(isValidRecord) as FastingRecord[])
        : [];
      loaded = loaded.map((r) => ({ ...r, fastingFrom: r.fastingFrom?.length ? r.fastingFrom : ['Food'] }));

      if (!migrated) {
        loaded = migrateFromV1(loaded, Date.now());
      }

      historyRef.current = loaded;
      setHistory(loaded);
      if (!migrated) {
        writeQueueRef.current = writeQueueRef.current
          .then(() => AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(loaded)))
          .then(() => AsyncStorage.setItem(V2_MIGRATION_KEY, '1'))
          .catch((error) => console.error('Error migrating history', error));
      }

      if (storedSettings && typeof storedSettings === 'object' && !Array.isArray(storedSettings)) {
        const merged = { ...DEFAULT_SETTINGS, ...(storedSettings as Partial<AppSettings>) };
        settingsRef.current = merged;
        setSettings(merged);
      }
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Re-derive time-based state and reconcile reminders every time the app returns to the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setForegroundTick((t) => t + 1);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (isLoading) return;
    const timer = setTimeout(() => {
      void reconcileReminders(historyRef.current);
    }, RECONCILE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isLoading, foregroundTick]);

  /** Every open session (scheduled, running, or goal reached), soonest planned end first. */
  const openFasts = useMemo(
    () => history.filter(isOpenSession).sort((a, b) => plannedEndMs(a) - plannedEndMs(b)),
    [history],
  );

  /**
   * The started, not-yet-finished fast that ends soonest. The Apple Watch mirrors this one,
   * because it can only show a single fast.
   */
  const activeFast = useMemo(() => {
    const nowMs = Date.now();
    return (
      openFasts.find((record) => getSessionPhase(record, nowMs) === 'active') ??
      openFasts.find((record) => getSessionPhase(record, nowMs) === 'scheduled') ??
      null
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openFasts, foregroundTick]);

  const pastFasts = useMemo(
    () =>
      history
        .filter((record) => !isOpenSession(record))
        .sort((a, b) => getEffectiveEndMs(b) - getEffectiveEndMs(a)),
    [history],
  );

  const createSession = useCallback(
    async (input: SessionInput): Promise<CreateSessionResult> => {
      const startTimeMs = input.startTime.getTime();
      if (
        Number.isNaN(startTimeMs) ||
        !Number.isFinite(input.durationMinutes) ||
        input.durationMinutes <= 0
      ) {
        return { ok: false, reason: 'invalid' };
      }

      // Checked against the ref so rapid taps cannot create two fasts for the same category.
      const conflicts = findCategoryConflicts(input.fastingFrom, historyRef.current);
      if (conflicts.length > 0) {
        return { ok: false, reason: 'category_conflict', conflicts };
      }

      const record: FastingRecord = {
        id: newSessionId(),
        startTime: new Date(startTimeMs).toISOString(),
        durationMinutes: input.durationMinutes,
        endTime: new Date(startTimeMs + input.durationMinutes * MINUTE_MS).toISOString(),
        fastingFrom: input.fastingFrom.length ? input.fastingFrom : ['Food'],
        customFastingTypes: input.customFastingTypes,
        createdAt: new Date().toISOString(),
        status: 'active',
        reminderSet: false,
        reminderPreference: input.reminderPreference,
      };
      commitHistory([record, ...historyRef.current]);

      let reminder: ReminderOutcome | null = null;
      let saved = record;
      if (input.reminderPreference) {
        reminder = await scheduleFastReminder(record, settingsRef.current.reminderSoundEnabled);
        if (reminder.status === 'scheduled') {
          saved =
            patchRecord(record.id, { reminderSet: true, reminderId: reminder.reminderId }) ?? record;
        }
      }
      return { ok: true, record: saved, reminder };
    },
    [commitHistory, patchRecord],
  );

  const updateSession = useCallback(
    async (id: string, input: SessionInput): Promise<UpdateSessionResult> => {
      const existing = historyRef.current.find((r) => r.id === id);
      if (!existing || !isOpenSession(existing)) return { ok: false, reason: 'not_found' };

      const startTimeMs = input.startTime.getTime();
      if (
        Number.isNaN(startTimeMs) ||
        !Number.isFinite(input.durationMinutes) ||
        input.durationMinutes <= 0
      ) {
        return { ok: false, reason: 'invalid' };
      }

      const conflicts = findCategoryConflicts(input.fastingFrom, historyRef.current, id);
      if (conflicts.length > 0) {
        return { ok: false, reason: 'category_conflict', conflicts };
      }

      const updated = patchRecord(id, {
        startTime: new Date(startTimeMs).toISOString(),
        durationMinutes: input.durationMinutes,
        endTime: new Date(startTimeMs + input.durationMinutes * MINUTE_MS).toISOString(),
        fastingFrom: input.fastingFrom.length ? input.fastingFrom : ['Food'],
        customFastingTypes: input.customFastingTypes,
        reminderPreference: input.reminderPreference,
      });
      if (!updated) return { ok: false, reason: 'not_found' };

      let reminder: ReminderOutcome | null = null;
      let saved = updated;
      if (input.reminderPreference) {
        reminder = await scheduleFastReminder(updated, settingsRef.current.reminderSoundEnabled);
        if (reminder.status === 'scheduled') {
          saved = patchRecord(id, { reminderSet: true, reminderId: reminder.reminderId }) ?? updated;
        } else {
          saved = patchRecord(id, { reminderSet: false }) ?? updated;
          await cancelFastReminder(updated);
        }
      } else {
        await cancelFastReminder(updated);
        saved = patchRecord(id, { reminderSet: false, reminderId: undefined }) ?? updated;
      }
      return { ok: true, record: saved, reminder };
    },
    [patchRecord],
  );

  /** Toggles the goal reminder on an open session without touching its time or categories. */
  const setSessionReminder = useCallback(
    async (id: string, enabled: boolean): Promise<ReminderOutcome | null> => {
      const existing = historyRef.current.find((r) => r.id === id);
      if (!existing || !isOpenSession(existing)) return null;

      if (!enabled) {
        patchRecord(id, { reminderPreference: false, reminderSet: false, reminderId: undefined });
        await cancelFastReminder(existing);
        return null;
      }
      patchRecord(id, { reminderPreference: true });
      const outcome = await scheduleFastReminder(existing, settingsRef.current.reminderSoundEnabled);
      if (outcome.status === 'scheduled') {
        patchRecord(id, { reminderSet: true, reminderId: outcome.reminderId });
      } else {
        patchRecord(id, { reminderSet: false });
      }
      return outcome;
    },
    [patchRecord],
  );

  /**
   * Saves the session with the time actually fasted (capped at the goal).
   * Idempotent: only the first call on an open session changes anything.
   */
  const endAndSaveFast = useCallback(
    async (id: string): Promise<FastingRecord | null> => {
      const existing = historyRef.current.find((r) => r.id === id);
      if (!existing || !isOpenSession(existing)) return null;

      const now = Date.now();
      if (now < startMs(existing)) return null;

      const actualEnd = Math.min(now, plannedEndMs(existing));
      const saved = patchRecord(id, {
        status: 'completed',
        actualEndTime: new Date(actualEnd).toISOString(),
        reminderSet: false,
        reminderId: undefined,
      });
      await cancelFastReminder(existing);
      return saved;
    },
    [patchRecord],
  );

  /** Hard delete. Removes the record first, then cancels its pending and delivered reminder. */
  const deleteFast = useCallback(
    async (id: string): Promise<void> => {
      const existing = historyRef.current.find((r) => r.id === id);
      if (!existing) return;
      commitHistory(historyRef.current.filter((r) => r.id !== id));
      await cancelFastReminder(existing);
    },
    [commitHistory],
  );

  /** Removes saved sessions only; an open session is never discarded by clearing history. */
  const clearHistory = useCallback(async (): Promise<void> => {
    const removed = historyRef.current.filter((r) => !isOpenSession(r));
    commitHistory(historyRef.current.filter(isOpenSession));
    await Promise.all(removed.map((r) => cancelFastReminder(r)));
  }, [commitHistory]);

  const updateSettings = useCallback((updates: Partial<AppSettings>) => {
    const next = { ...settingsRef.current, ...updates };
    settingsRef.current = next;
    setSettings(next);
    AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).catch((error) =>
      console.error('Error saving settings', error),
    );
  }, []);

  const openCalculatorDraft = useCallback(
    (draft: Omit<CalculatorDraft, 'nonce'>) => {
      draftNonceRef.current += 1;
      setCalculatorDraftState({ ...draft, nonce: draftNonceRef.current });
    },
    [],
  );

  const clearCalculatorDraft = useCallback(() => setCalculatorDraftState(null), []);

  /** Editing an open session loads its values into the Calculator; nothing is saved until the user commits. */
  const beginEditingFast = useCallback(
    (id: string) => {
      const record = historyRef.current.find((r) => r.id === id);
      if (!record || !isOpenSession(record)) return;
      openCalculatorDraft({
        mode: 'edit',
        sessionId: record.id,
        fastingFrom: record.fastingFrom,
        startTime: record.startTime,
        durationMinutes: record.durationMinutes,
        reminderPreference: record.reminderPreference ?? record.reminderSet,
      });
    },
    [openCalculatorDraft],
  );

  /** Repeat copies categories and planned duration into an unsaved draft that starts now. */
  const beginRepeatingFast = useCallback(
    (id: string) => {
      const record = historyRef.current.find((r) => r.id === id);
      if (!record) return;
      openCalculatorDraft({
        mode: 'new',
        fastingFrom: record.fastingFrom,
        startTime: new Date().toISOString(),
        durationMinutes: record.durationMinutes,
        reminderPreference: record.reminderPreference ?? true,
      });
    },
    [openCalculatorDraft],
  );

  /** Mirror the running fast to App Group + Apple Watch whenever it changes. */
  useEffect(() => {
    void syncActiveFastToNativeWatch(activeFast);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeFast?.id,
    activeFast?.startTime,
    activeFast?.endTime,
    activeFast?.status,
    activeFast?.fastingFrom?.join(','),
    activeFast?.fastingType,
    activeFast?.customFastingType,
  ]);

  /**
   * Polls a pending cancel token written by the watch companion (shared defaults).
   * When it matches the open session, End & Save runs on the phone.
   */
  useEffect(() => {
    const check = async () => {
      const pending = await consumePendingWatchCancelFastId();
      if (!pending) return;
      await endAndSaveFast(pending);
    };

    const interval = setInterval(() => {
      void check();
    }, 800);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    void check();

    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [endAndSaveFast]);

  return {
    history,
    settings,
    openFasts,
    activeFast,
    pastFasts,
    foregroundTick,
    calculatorDraft,
    createSession,
    updateSession,
    setSessionReminder,
    endAndSaveFast,
    deleteFast,
    clearHistory,
    updateSettings,
    beginEditingFast,
    beginRepeatingFast,
    clearCalculatorDraft,
    isLoading,
  };
});
