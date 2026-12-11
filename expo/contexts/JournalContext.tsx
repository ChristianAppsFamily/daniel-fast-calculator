import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const JOURNAL_KEY = '@journal_v1';

export interface JournalEntry {
  id: string;
  createdAt: string;
  updatedAt: string;
  text: string;
}

function parseEntries(raw: string | null): JournalEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is JournalEntry => {
      if (!item || typeof item !== 'object') return false;
      const e = item as Partial<JournalEntry>;
      return (
        typeof e.id === 'string' &&
        typeof e.createdAt === 'string' &&
        typeof e.updatedAt === 'string' &&
        typeof e.text === 'string' &&
        e.text.trim().length > 0
      );
    });
  } catch {
    return [];
  }
}

function makeId(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export const [JournalProvider, useJournal] = createContextHook(() => {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const entriesRef = useRef<JournalEntry[]>([]);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(JOURNAL_KEY)
      .then((raw) => {
        if (cancelled) return;
        const loaded = parseEntries(raw).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
        entriesRef.current = loaded;
        setEntries(loaded);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback((next: JournalEntry[]) => {
    entriesRef.current = next;
    setEntries(next);
    writeQueueRef.current = writeQueueRef.current
      .then(() => AsyncStorage.setItem(JOURNAL_KEY, JSON.stringify(next)))
      .catch((error) => console.error('Error saving journal', error));
  }, []);

  const addEntry = useCallback(
    (text: string): JournalEntry | null => {
      const trimmed = text.trim();
      if (!trimmed) return null;
      const now = new Date().toISOString();
      const entry: JournalEntry = { id: makeId(), createdAt: now, updatedAt: now, text: trimmed };
      persist([entry, ...entriesRef.current]);
      return entry;
    },
    [persist],
  );

  const updateEntry = useCallback(
    (id: string, text: string): boolean => {
      const trimmed = text.trim();
      if (!trimmed) return false;
      const next = entriesRef.current.map((entry) =>
        entry.id === id ? { ...entry, text: trimmed, updatedAt: new Date().toISOString() } : entry,
      );
      persist(next.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)));
      return true;
    },
    [persist],
  );

  const deleteEntry = useCallback(
    (id: string) => {
      persist(entriesRef.current.filter((entry) => entry.id !== id));
    },
    [persist],
  );

  const sorted = useMemo(
    () => [...entries].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
    [entries],
  );

  return {
    isLoaded,
    entries: sorted,
    addEntry,
    updateEntry,
    deleteEntry,
  };
});
