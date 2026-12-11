import type { FastingRecord, SessionPhase } from '@/types/fasting';

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;

export function startMs(record: FastingRecord): number {
  return Date.parse(record.startTime);
}

export function plannedEndMs(record: FastingRecord): number {
  return Date.parse(record.endTime);
}

/** Open session means saved status is still `active`. */
export function isOpenSession(record: FastingRecord): boolean {
  return record.status === 'active';
}

export function getSessionPhase(record: FastingRecord, nowMs: number): SessionPhase {
  if (nowMs < startMs(record)) return 'scheduled';
  if (nowMs < plannedEndMs(record)) return 'active';
  return 'goalReached';
}

/** Instant the countdown is aiming at: the start while scheduled, otherwise the planned end. */
export function getCountdownTargetMs(record: FastingRecord, nowMs: number): number {
  return getSessionPhase(record, nowMs) === 'scheduled' ? startMs(record) : plannedEndMs(record);
}

/**
 * Seconds shown on the timer. While running this never exceeds the planned duration,
 * and it stays at zero once the goal is reached until the session is saved.
 */
export function getCountdownSeconds(record: FastingRecord, nowMs: number): number {
  const phase = getSessionPhase(record, nowMs);
  const target = getCountdownTargetMs(record, nowMs);
  let remaining = Math.max(0, Math.ceil((target - nowMs) / 1000));
  if (phase === 'active') {
    const planned = Math.max(0, Math.round((plannedEndMs(record) - startMs(record)) / 1000));
    remaining = Math.min(remaining, planned);
  }
  return remaining;
}

/** 0 to 100, elapsed share of the planned duration. */
export function getElapsedPercent(record: FastingRecord, nowMs: number): number {
  const total = plannedEndMs(record) - startMs(record);
  if (total <= 0) return 0;
  const pct = ((nowMs - startMs(record)) / total) * 100;
  return Math.min(100, Math.max(0, pct));
}

/** Instant a saved session is considered over; planned end for everything else. */
export function getEffectiveEndMs(record: FastingRecord): number {
  if (record.status === 'completed' && record.actualEndTime) {
    const actual = Date.parse(record.actualEndTime);
    if (!Number.isNaN(actual)) return actual;
  }
  return plannedEndMs(record);
}

/** Whole minutes actually fasted for a saved session; planned minutes for legacy records. */
export function getActualMinutes(record: FastingRecord): number {
  if (record.status === 'completed' && record.actualEndTime) {
    const minutes = Math.round((getEffectiveEndMs(record) - startMs(record)) / MINUTE_MS);
    return Math.max(0, minutes);
  }
  return record.durationMinutes;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Spoken form for VoiceOver, e.g. "10 hours 3 minutes". */
export function formatClockSpoken(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  parts.push(`${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`);
  return parts.join(' ');
}

export function formatMinutes(minutes: number): string {
  const totalHours = Math.floor(minutes / 60);
  const m = minutes % 60;
  // Long fasts such as a 21-day Daniel Fast read better in days.
  if (totalHours >= 72) {
    const d = Math.floor(totalHours / 24);
    const h = totalHours % 24;
    const parts = [`${d}d`];
    if (h > 0) parts.push(`${h}h`);
    if (m > 0) parts.push(`${m}m`);
    return parts.join(' ');
  }
  if (totalHours === 0) return `${m}m`;
  if (m === 0) return `${totalHours}h`;
  return `${totalHours}h ${m}m`;
}

/** Local calendar day key, `YYYY-MM-DD`. */
export function localDateKey(ms: number): string {
  const d = new Date(ms);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Every local day the interval touches, including overnight and month boundaries.
 * The end instant is exclusive, so an interval ending at exactly midnight does not mark the next day.
 */
export function getOverlappedLocalDateKeys(fromMs: number, toMs: number): string[] {
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return [];
  const lastInstant = Math.max(fromMs, toMs - 1);
  const first = new Date(fromMs);
  const cursor = new Date(first.getFullYear(), first.getMonth(), first.getDate());
  const last = new Date(lastInstant);
  const lastDay = new Date(last.getFullYear(), last.getMonth(), last.getDate()).getTime();
  const keys: string[] = [];
  while (cursor.getTime() <= lastDay && keys.length < 400) {
    keys.push(localDateKey(cursor.getTime()));
    cursor.setDate(cursor.getDate() + 1);
  }
  return keys;
}

/** Local calendar days between two `YYYY-MM-DD` keys, immune to DST shifts. */
export function daysBetweenKeys(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

/** Display labels for a record's categories, with the `Other: ` prefix removed. */
export function getCategoryLabels(record: FastingRecord): string[] {
  if (record.fastingFrom && record.fastingFrom.length > 0) {
    return record.fastingFrom.map((t) => (t.startsWith('Other: ') ? t.replace(/^Other:\s*/, '') : t));
  }
  if (record.fastingType === 'Other' && record.customFastingType) {
    return [record.customFastingType];
  }
  return [record.fastingType ?? 'Food'];
}

export function isValidRecord(value: unknown): value is FastingRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<FastingRecord>;
  return (
    typeof r.id === 'string' &&
    typeof r.startTime === 'string' &&
    typeof r.endTime === 'string' &&
    !Number.isNaN(Date.parse(r.startTime)) &&
    !Number.isNaN(Date.parse(r.endTime))
  );
}

const DANIEL_FAST_NAME = 'Daniel Fast';

/** Natural-language name for a fast: "Daniel Fast", "Food and TV fast", "Daniel Fast and TV". */
export function formatFastName(labels: string[]): string {
  const clean = labels.filter(Boolean);
  if (clean.length === 0) return 'Fast';
  const joined =
    clean.length === 1
      ? clean[0]
      : `${clean.slice(0, -1).join(', ')} and ${clean[clean.length - 1]}`;
  return clean.includes(DANIEL_FAST_NAME) ? joined : `${joined} fast`;
}

/** Lowercased, trimmed category keys used to detect two fasts fasting from the same thing. */
export function getCategoryKeys(record: Pick<FastingRecord, 'fastingFrom' | 'fastingType' | 'customFastingType'>): string[] {
  return getCategoryLabels(record as FastingRecord).map((label) => label.trim().toLowerCase());
}

export interface CategoryConflict {
  record: FastingRecord;
  /** Display names of the categories both fasts share. */
  categories: string[];
}

/**
 * Open fasts that share at least one category with `fastingFrom`.
 * Ignores `excludeId` so a fast being edited does not conflict with itself.
 */
export function findCategoryConflicts(
  fastingFrom: string[],
  openFasts: FastingRecord[],
  excludeId?: string,
): CategoryConflict[] {
  const wanted = new Map<string, string>();
  for (const label of getCategoryLabels({ fastingFrom } as FastingRecord)) {
    wanted.set(label.trim().toLowerCase(), label.trim());
  }
  const conflicts: CategoryConflict[] = [];
  for (const record of openFasts) {
    if (record.id === excludeId || !isOpenSession(record)) continue;
    const shared: string[] = [];
    const seen = new Set<string>();
    for (const label of getCategoryLabels(record)) {
      const key = label.trim().toLowerCase();
      if (wanted.has(key) && !seen.has(key)) {
        seen.add(key);
        shared.push(wanted.get(key) ?? label);
      }
    }
    if (shared.length > 0) conflicts.push({ record, categories: shared });
  }
  return conflicts;
}

/** True when the record includes the Daniel Fast category. */
export function isDanielFast(record: Pick<FastingRecord, 'fastingFrom' | 'fastingType' | 'customFastingType'>): boolean {
  return getCategoryLabels(record as FastingRecord).some(
    (label) => label.trim().toLowerCase() === 'daniel fast',
  );
}

/** Planned length in whole days for a session (ceil of duration). Minimum 1. */
export function getPlannedDays(record: Pick<FastingRecord, 'durationMinutes'>): number {
  return Math.max(1, Math.ceil(record.durationMinutes / (24 * 60)));
}

/**
 * Open Daniel Fast to drive the Today tracker. When more than one is open,
 * prefer the soonest planned end (same idea as Watch sync).
 */
export function findOpenDanielFast(openFasts: FastingRecord[]): FastingRecord | null {
  const candidates = openFasts.filter((r) => isOpenSession(r) && isDanielFast(r));
  if (candidates.length === 0) return null;
  return candidates.reduce((soonest, next) =>
    plannedEndMs(next) < plannedEndMs(soonest) ? next : soonest,
  );
}

/**
 * Days completed vs planned for a saved Daniel Fast.
 * X is calendar days from start through the effective end, capped at Y.
 * Returns null when the record is not a Daniel Fast.
 */
export function getDanielDayProgress(record: FastingRecord): { x: number; y: number } | null {
  if (!isDanielFast(record)) return null;
  const y = getPlannedDays(record);
  const startKey = localDateKey(startMs(record));
  const endKey = localDateKey(getEffectiveEndMs(record));
  const raw = daysBetweenKeys(startKey, endKey) + 1;
  const x = Math.min(y, Math.max(1, raw));
  return { x, y };
}

const DAY_MS = 24 * HOUR_MS;

/** Instant when plan day N (1-based) becomes eligible for check-in. */
export function getCheckInUnlockMs(startMsValue: number, dayNumber: number): number {
  return startMsValue + Math.max(0, dayNumber - 1) * DAY_MS;
}

/**
 * Current plan day from elapsed 24h blocks since start.
 * Returns 0 before start; capped at lengthDays once the last day unlocks.
 */
export function getElapsedPlanDay(startMsValue: number, nowMs: number, lengthDays: number): number {
  if (nowMs < startMsValue) return 0;
  const day = Math.floor((nowMs - startMsValue) / DAY_MS) + 1;
  return Math.min(lengthDays, Math.max(1, day));
}

/** Short remaining-time label for unlock Alerts, e.g. "5h 12m". */
export function formatUnlockRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / MINUTE_MS));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours <= 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}
