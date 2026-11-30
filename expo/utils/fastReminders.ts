import * as Notifications from 'expo-notifications';
import type { FastingRecord } from '@/types/fasting';
import { formatFastName, getCategoryLabels, isOpenSession } from '@/utils/fastSession';

const STABLE_PREFIX = 'fast-end-';

/** One reminder per session, addressable by a stable identifier. */
export function reminderIdFor(sessionId: string): string {
  return `${STABLE_PREFIX}${sessionId}`;
}

export type ReminderOutcome =
  | { status: 'scheduled'; reminderId: string }
  | { status: 'denied' }
  | { status: 'past' }
  | { status: 'error' };

type ReminderTarget = Pick<FastingRecord, 'id' | 'reminderId'>;

/** Removes the pending request and any delivered banner for this session. Never throws. */
export async function cancelFastReminder(record: ReminderTarget): Promise<void> {
  const ids = new Set<string>([reminderIdFor(record.id)]);
  if (record.reminderId) ids.add(record.reminderId);

  for (const id of ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch (error) {
      console.warn('[Reminders] cancel scheduled failed', id, error);
    }
    try {
      await Notifications.dismissNotificationAsync(id);
    } catch (error) {
      console.warn('[Reminders] dismiss delivered failed', id, error);
    }
  }
}

/**
 * Schedules exactly one reminder at the planned end instant.
 * An absolute date trigger keeps the end instant fixed across time zone and DST changes.
 */
export async function scheduleFastReminder(
  record: Pick<FastingRecord, 'id' | 'reminderId' | 'endTime' | 'fastingFrom' | 'fastingType' | 'customFastingType'>,
  soundEnabled: boolean,
): Promise<ReminderOutcome> {
  const endMs = Date.parse(record.endTime);
  if (Number.isNaN(endMs) || endMs <= Date.now()) {
    return { status: 'past' };
  }

  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') {
      return { status: 'denied' };
    }

    await cancelFastReminder(record);

    const reminderId = reminderIdFor(record.id);
    await Notifications.scheduleNotificationAsync({
      identifier: reminderId,
      content: {
        title: 'Fast Complete',
        body: `Congratulations! Your ${formatFastName(getCategoryLabels(record as FastingRecord))} has ended.`,
        sound: soundEnabled ? 'default' : undefined,
        data: { fastId: record.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(endMs),
      },
    });
    return { status: 'scheduled', reminderId };
  } catch (error) {
    console.error('[Reminders] schedule failed', error);
    return { status: 'error' };
  }
}

/**
 * Cancels pending and delivered reminders that no longer belong to an open session.
 * Safe to call repeatedly; reminders not created by fast sessions are left alone.
 */
export async function reconcileReminders(history: FastingRecord[]): Promise<void> {
  try {
    const openIds = new Set(history.filter(isOpenSession).map((r) => r.id));
    const closedLegacyIds = new Set<string>();
    for (const record of history) {
      if (!isOpenSession(record) && record.reminderId) closedLegacyIds.add(record.reminderId);
    }

    const isOrphan = (identifier: string): boolean => {
      if (identifier.startsWith(STABLE_PREFIX)) {
        return !openIds.has(identifier.slice(STABLE_PREFIX.length));
      }
      return closedLegacyIds.has(identifier);
    };

    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const request of scheduled) {
      if (isOrphan(request.identifier)) {
        await Notifications.cancelScheduledNotificationAsync(request.identifier);
      }
    }

    const presented = await Notifications.getPresentedNotificationsAsync();
    for (const notification of presented) {
      const identifier = notification.request.identifier;
      if (isOrphan(identifier)) {
        await Notifications.dismissNotificationAsync(identifier);
      }
    }
  } catch (error) {
    console.warn('[Reminders] reconcile failed', error);
  }
}
