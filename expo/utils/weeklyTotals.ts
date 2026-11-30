import type { FastingRecord } from '@/types/fasting';
import { MINUTE_MS, getEffectiveEndMs, localDateKey, startMs } from '@/utils/fastSession';

export interface DayTotal {
  key: string;
  label: string;
  hours: number;
  isToday: boolean;
}

/**
 * Saved hours for the last seven local days, attributed to the day each saved fast ended.
 * Open sessions are excluded; they count once saved.
 */
export function getLastSevenDayTotals(history: FastingRecord[], nowMs: number): DayTotal[] {
  const today = new Date(nowMs);
  const days: DayTotal[] = [];
  const index = new Map<string, number>();

  for (let offset = 6; offset >= 0; offset--) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const key = localDateKey(day.getTime());
    index.set(key, days.length);
    days.push({
      key,
      label: day.toLocaleDateString([], { weekday: 'narrow' }),
      hours: 0,
      isToday: offset === 0,
    });
  }

  for (const record of history) {
    if (record.status !== 'completed') continue;
    const endMs = getEffectiveEndMs(record);
    const position = index.get(localDateKey(endMs));
    if (position === undefined) continue;
    const minutes = Math.max(0, (endMs - startMs(record)) / MINUTE_MS);
    days[position].hours += minutes / 60;
  }

  return days;
}

export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}h`;
}
