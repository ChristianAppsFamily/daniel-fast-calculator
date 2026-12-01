import * as Notifications from 'expo-notifications';
import { formatDayLabel, formatTimeOfDay } from '@/utils/formatDateTime';

export type ReminderRepeat = 'daily' | 'weekdays' | 'once';

export interface CustomReminder {
  id: string;
  message: string;
  repeat: ReminderRepeat;
  /** 0 to 23, local time. Used by daily and weekdays. */
  hour: number;
  minute: number;
  /** iOS weekday numbers: 1 is Sunday through 7 is Saturday. Used by weekdays. */
  weekdays: number[];
  /** ISO instant for a one-time reminder. Used by once. */
  onceAt: string | null;
  enabled: boolean;
}

export const CUSTOM_REMINDERS_KEY = '@custom_reminders_v1';
export const MAX_CUSTOM_REMINDERS = 10;
export const MAX_REMINDER_MESSAGE_LENGTH = 100;
export const CUSTOM_REMINDER_PREFIX = 'custom-reminder-';

export const REMINDER_MESSAGE_PRESETS = [
  'Time to start your fast',
  'Time to pray',
  'Time for your daily check-in',
  "Don't forget your fast",
];

/** Short weekday names indexed by iOS weekday number (index 1 is Sunday). */
export const WEEKDAY_SHORT = ['', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Single letters for the weekday toggles, Sunday first. */
export const WEEKDAY_LETTERS = [
  { weekday: 1, label: 'S' },
  { weekday: 2, label: 'M' },
  { weekday: 3, label: 'T' },
  { weekday: 4, label: 'W' },
  { weekday: 5, label: 'T' },
  { weekday: 6, label: 'F' },
  { weekday: 7, label: 'S' },
];

export interface PlannedTrigger {
  identifier: string;
  trigger: Notifications.NotificationTriggerInput;
}

/** Every system request this reminder owns. Pure, so it can be checked without the device. */
export function plannedTriggers(reminder: CustomReminder): PlannedTrigger[] {
  const base = `${CUSTOM_REMINDER_PREFIX}${reminder.id}`;
  switch (reminder.repeat) {
    case 'daily':
      return [
        {
          identifier: base,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: reminder.hour,
            minute: reminder.minute,
          },
        },
      ];
    case 'weekdays':
      return reminder.weekdays.map((weekday) => ({
        identifier: `${base}-${weekday}`,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday,
          hour: reminder.hour,
          minute: reminder.minute,
        },
      }));
    case 'once': {
      if (!reminder.onceAt) return [];
      return [
        {
          identifier: base,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(reminder.onceAt),
          },
        },
      ];
    }
    default: {
      const exhaustive: never = reminder.repeat;
      return exhaustive;
    }
  }
}

/** Every identifier a reminder could have registered, including past weekday slots. */
export function ownedIdentifiers(reminder: Pick<CustomReminder, 'id'>): string[] {
  const base = `${CUSTOM_REMINDER_PREFIX}${reminder.id}`;
  return [base, ...WEEKDAY_LETTERS.map((d) => `${base}-${d.weekday}`)];
}

export function isOnceReminderPast(reminder: CustomReminder, nowMs: number): boolean {
  return reminder.repeat === 'once' && !!reminder.onceAt && Date.parse(reminder.onceAt) <= nowMs;
}

export function formatHourMinute(hour: number, minute: number, use24Hour: boolean): string {
  const d = new Date(2000, 0, 1, hour, minute);
  return formatTimeOfDay(d.getTime(), use24Hour);
}

/** Short human summary such as "Every day at 7:00 AM" or "Mon, Wed, Fri at 6:30 AM". */
export function summarizeReminder(reminder: CustomReminder, use24Hour: boolean): string {
  const time = formatHourMinute(reminder.hour, reminder.minute, use24Hour);
  switch (reminder.repeat) {
    case 'daily':
      return `Every day at ${time}`;
    case 'weekdays': {
      const days = [...reminder.weekdays].sort((a, b) => a - b).map((w) => WEEKDAY_SHORT[w]);
      return days.length ? `${days.join(', ')} at ${time}` : 'No days selected';
    }
    case 'once': {
      if (!reminder.onceAt) return 'Not scheduled';
      const ms = Date.parse(reminder.onceAt);
      return `${formatDayLabel(ms)} at ${formatTimeOfDay(ms, use24Hour)}`;
    }
    default: {
      const exhaustive: never = reminder.repeat;
      return exhaustive;
    }
  }
}

export function isValidReminder(value: unknown): value is CustomReminder {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<CustomReminder>;
  return (
    typeof r.id === 'string' &&
    typeof r.message === 'string' &&
    (r.repeat === 'daily' || r.repeat === 'weekdays' || r.repeat === 'once') &&
    typeof r.hour === 'number' &&
    typeof r.minute === 'number' &&
    Array.isArray(r.weekdays) &&
    typeof r.enabled === 'boolean'
  );
}

export type NotificationPermissionStatus = 'granted' | 'denied' | 'undetermined';

export async function getNotificationPermissionStatus(): Promise<NotificationPermissionStatus> {
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return 'granted';
  if (current.status === 'denied') return 'denied';
  return 'undetermined';
}

/** Asks only when the system has not decided yet. Never prompts from a background reconcile. */
export async function ensureNotificationPermission(allowPrompt: boolean): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return true;
  if (!allowPrompt) return false;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.status === 'granted';
}

/** Removes every pending and delivered request owned by this reminder. Never throws. */
export async function cancelCustomReminder(reminder: Pick<CustomReminder, 'id'>): Promise<void> {
  for (const identifier of ownedIdentifiers(reminder)) {
    try {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    } catch {
      // Not scheduled, which is fine.
    }
    try {
      await Notifications.dismissNotificationAsync(identifier);
    } catch {
      // Not delivered, which is fine.
    }
  }
}

/** Replaces this reminder's requests with the current plan. Assumes permission is already granted. */
export async function scheduleCustomReminder(reminder: CustomReminder, soundEnabled: boolean): Promise<void> {
  await cancelCustomReminder(reminder);
  if (!reminder.enabled) return;
  for (const planned of plannedTriggers(reminder)) {
    await Notifications.scheduleNotificationAsync({
      identifier: planned.identifier,
      content: {
        title: 'Daniel Fast',
        body: reminder.message,
        sound: soundEnabled ? 'default' : undefined,
        data: { reminderId: reminder.id },
      },
      trigger: planned.trigger,
    });
  }
}

/**
 * Brings the system schedule in line with saved reminders: schedules enabled ones, clears
 * requests for disabled or deleted ones, and switches off one-time reminders that have passed.
 * Only touches identifiers with the custom-reminder prefix.
 */
export async function reconcileCustomReminders(
  reminders: CustomReminder[],
  soundEnabled: boolean,
  nowMs: number,
  hasPermission: boolean,
): Promise<CustomReminder[]> {
  const keep = new Set(reminders.map((r) => `${CUSTOM_REMINDER_PREFIX}${r.id}`));
  const next = reminders.map((r) =>
    isOnceReminderPast(r, nowMs) && r.enabled ? { ...r, enabled: false } : r,
  );

  try {
    const pending = await Notifications.getAllScheduledNotificationsAsync();
    for (const request of pending) {
      const identifier = request.identifier;
      if (!identifier.startsWith(CUSTOM_REMINDER_PREFIX)) continue;
      const owner = identifier.replace(/-\d$/, '');
      if (!keep.has(owner) && !keep.has(identifier)) {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      }
    }

    for (const reminder of next) {
      if (reminder.enabled && hasPermission) {
        await scheduleCustomReminder(reminder, soundEnabled);
      } else {
        await cancelCustomReminder(reminder);
      }
    }
  } catch (error) {
    console.warn('[Reminders] reconcile failed', error);
  }
  return next;
}
