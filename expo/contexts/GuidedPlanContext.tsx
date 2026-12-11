import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { daysBetweenKeys, localDateKey } from '@/utils/fastSession';

/** Session-scoped Daniel Fast daily notes. Old global plan shape is left unread for the UI. */
const DANIEL_NOTES_KEY = '@daniel_fast_notes_v1';

interface StoredNotes {
  /** Notes keyed by fasting session id, then by local `YYYY-MM-DD`. */
  bySession: Record<string, Record<string, string>>;
}

const EMPTY: StoredNotes = { bySession: {} };

function parseNotes(raw: string | null): StoredNotes {
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredNotes>;
    const bySession: Record<string, Record<string, string>> = {};
    if (parsed.bySession && typeof parsed.bySession === 'object') {
      for (const [sessionId, notes] of Object.entries(parsed.bySession)) {
        if (!notes || typeof notes !== 'object') continue;
        const cleaned: Record<string, string> = {};
        for (const [dateKey, text] of Object.entries(notes)) {
          if (typeof text === 'string' && text.trim()) cleaned[dateKey] = text;
        }
        if (Object.keys(cleaned).length > 0) bySession[sessionId] = cleaned;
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

export const [GuidedPlanProvider, useGuidedPlan] = createContextHook(() => {
  const [store, setStore] = useState<StoredNotes>(EMPTY);
  const [isLoaded, setIsLoaded] = useState(false);
  const storeRef = useRef<StoredNotes>(EMPTY);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(DANIEL_NOTES_KEY)
      .then((raw) => {
        if (cancelled) return;
        const loaded = parseNotes(raw);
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

  const persist = useCallback((next: StoredNotes) => {
    storeRef.current = next;
    setStore(next);
    writeQueueRef.current = writeQueueRef.current
      .then(() => AsyncStorage.setItem(DANIEL_NOTES_KEY, JSON.stringify(next)))
      .catch((error) => console.error('Error saving Daniel Fast notes', error));
  }, []);

  const notesForSession = useCallback(
    (sessionId: string | null | undefined): Record<string, string> => {
      if (!sessionId) return {};
      return store.bySession[sessionId] ?? {};
    },
    [store.bySession],
  );

  const notesListForSession = useCallback(
    (sessionId: string | null | undefined): { dateKey: string; text: string }[] => {
      const notes = notesForSession(sessionId);
      return Object.entries(notes)
        .map(([dateKey, text]) => ({ dateKey, text }))
        .sort((a, b) => (a.dateKey < b.dateKey ? 1 : -1));
    },
    [notesForSession],
  );

  /** Saves the note for a local date on a Daniel Fast session; empty text deletes it. */
  const saveNote = useCallback(
    (sessionId: string, dateKey: string, text: string) => {
      if (!sessionId) return;
      const bySession = { ...storeRef.current.bySession };
      const notes = { ...(bySession[sessionId] ?? {}) };
      const trimmed = text.trim();
      if (trimmed) notes[dateKey] = trimmed;
      else delete notes[dateKey];
      if (Object.keys(notes).length === 0) delete bySession[sessionId];
      else bySession[sessionId] = notes;
      persist({ bySession });
    },
    [persist],
  );

  return {
    isLoaded,
    notesForSession,
    notesListForSession,
    saveNote,
  };
});
