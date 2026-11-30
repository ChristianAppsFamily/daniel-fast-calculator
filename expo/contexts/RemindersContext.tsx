import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFasting } from '@/contexts/FastingContext';
import {
  CUSTOM_REMINDERS_KEY,
  CustomReminder,
  MAX_CUSTOM_REMINDERS,
  MAX_REMINDER_MESSAGE_LENGTH,
  cancelCustomReminder,
  ensureNotificationPermission,
  isOnceReminderPast,
  isValidReminder,
  reconcileCustomReminders,
  scheduleCustomReminder,
} from '@/utils/customReminders';

const RECONCILE_DELAY_MS = 2500;

export type ReminderDraft = Omit<CustomReminder, 'id' | 'enabled'> & { enabled?: boolean };

export type SaveReminderResult =
  | { ok: true; reminder: CustomReminder; permissionDenied: boolean }
  | { ok: false; reason: 'limit' | 'invalid' | 'past' | 'not_found' };

export const [RemindersProvider, useReminders] = createContextHook(() => {
  const { settings } = useFasting();
  const [reminders, setReminders] = useState<CustomReminder[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [foregroundTick, setForegroundTick] = useState(0);
  const remindersRef = useRef<CustomReminder[]>([]);
  const soundRef = useRef(settings.reminderSoundEnabled);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    soundRef.current = settings.reminderSoundEnabled;
  }, [settings.reminderSoundEnabled]);

  const persist = useCallback((next: CustomReminder[]) => {
    remindersRef.current = next;
    setReminders(next);
    writeQueueRef.current = writeQueueRef.current
      .then(() => AsyncStorage.setItem(CUSTOM_REMINDERS_KEY, JSON.stringify(next)))
      .catch((error) => console.error('Error saving reminders', error));
  }, []);

  // Load once, then reconcile the system schedule with what is saved.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loaded: CustomReminder[] = [];
      try {
        const raw = await AsyncStorage.getItem(CUSTOM_REMINDERS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) loaded = parsed.filter(isValidReminder).slice(0, MAX_CUSTOM_REMINDERS);
      } catch {
        loaded = [];
      }
      if (cancelled) return;
      remindersRef.current = loaded;
      setReminders(loaded);
      setIsLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setForegroundTick((t) => t + 1);
    });
    return () => sub.remove();
  }, []);

  // Delayed so it never competes with launch work. Reconcile never prompts for permission.
  useEffect(() => {
    if (!isLoaded) return;
    const timer = setTimeout(() => {
      void (async () => {
        const hasPermission = await ensureNotificationPermission(false);
        const next = await reconcileCustomReminders(
          remindersRef.current,
          soundRef.current,
          Date.now(),
          hasPermission,
        );
        const changed = next.some((r, i) => r.enabled !== remindersRef.current[i]?.enabled);
        if (changed) persist(next);
      })();
    }, RECONCILE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isLoaded, foregroundTick, persist]);

  const addReminder = useCallback(
    async (draft: ReminderDraft): Promise<SaveReminderResult> => {
      if (remindersRef.current.length >= MAX_CUSTOM_REMINDERS) return { ok: false, reason: 'limit' };
      const message = draft.message.trim().slice(0, MAX_REMINDER_MESSAGE_LENGTH);
      if (!message) return { ok: false, reason: 'invalid' };
      if (draft.repeat === 'weekdays' && draft.weekdays.length === 0) return { ok: false, reason: 'invalid' };

      const reminder: CustomReminder = {
        id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
        message,
        repeat: draft.repeat,
        hour: draft.hour,
        minute: draft.minute,
        weekdays: draft.repeat === 'weekdays' ? [...draft.weekdays].sort((a, b) => a - b) : [],
        onceAt: draft.repeat === 'once' ? draft.onceAt : null,
        enabled: draft.enabled ?? true,
      };
      if (isOnceReminderPast(reminder, Date.now())) return { ok: false, reason: 'past' };

      const allowed = reminder.enabled ? await ensureNotificationPermission(true) : true;
      const saved = { ...reminder, enabled: reminder.enabled && allowed };
      persist([saved, ...remindersRef.current]);
      if (saved.enabled) await scheduleCustomReminder(saved, soundRef.current);
      return { ok: true, reminder: saved, permissionDenied: reminder.enabled && !allowed };
    },
    [persist],
  );

  const updateReminder = useCallback(
    async (id: string, draft: ReminderDraft): Promise<SaveReminderResult> => {
      const existing = remindersRef.current.find((r) => r.id === id);
      if (!existing) return { ok: false, reason: 'not_found' };
      const message = draft.message.trim().slice(0, MAX_REMINDER_MESSAGE_LENGTH);
      if (!message) return { ok: false, reason: 'invalid' };
      if (draft.repeat === 'weekdays' && draft.weekdays.length === 0) return { ok: false, reason: 'invalid' };

      const updated: CustomReminder = {
        ...existing,
        message,
        repeat: draft.repeat,
        hour: draft.hour,
        minute: draft.minute,
        weekdays: draft.repeat === 'weekdays' ? [...draft.weekdays].sort((a, b) => a - b) : [],
        onceAt: draft.repeat === 'once' ? draft.onceAt : null,
        enabled: draft.enabled ?? existing.enabled,
      };
      if (updated.enabled && isOnceReminderPast(updated, Date.now())) return { ok: false, reason: 'past' };

      const allowed = updated.enabled ? await ensureNotificationPermission(true) : true;
      const saved = { ...updated, enabled: updated.enabled && allowed };
      persist(remindersRef.current.map((r) => (r.id === id ? saved : r)));
      await cancelCustomReminder(existing);
      if (saved.enabled) await scheduleCustomReminder(saved, soundRef.current);
      return { ok: true, reminder: saved, permissionDenied: updated.enabled && !allowed };
    },
    [persist],
  );

  /** Switches a reminder on or off. Turning on asks for permission if it has not been decided yet. */
  const setReminderEnabled = useCallback(
    async (id: string, enabled: boolean): Promise<{ ok: boolean; permissionDenied: boolean }> => {
      const existing = remindersRef.current.find((r) => r.id === id);
      if (!existing) return { ok: false, permissionDenied: false };
      if (enabled && isOnceReminderPast(existing, Date.now())) return { ok: false, permissionDenied: false };

      const allowed = enabled ? await ensureNotificationPermission(true) : true;
      const saved = { ...existing, enabled: enabled && allowed };
      persist(remindersRef.current.map((r) => (r.id === id ? saved : r)));
      if (saved.enabled) {
        await scheduleCustomReminder(saved, soundRef.current);
      } else {
        await cancelCustomReminder(existing);
      }
      return { ok: true, permissionDenied: enabled && !allowed };
    },
    [persist],
  );

  const deleteReminder = useCallback(
    async (id: string): Promise<void> => {
      const existing = remindersRef.current.find((r) => r.id === id);
      if (!existing) return;
      persist(remindersRef.current.filter((r) => r.id !== id));
      await cancelCustomReminder(existing);
    },
    [persist],
  );

  const enabledCount = useMemo(() => reminders.filter((r) => r.enabled).length, [reminders]);

  return {
    isLoaded,
    reminders,
    enabledCount,
    addReminder,
    updateReminder,
    setReminderEnabled,
    deleteReminder,
  };
});
