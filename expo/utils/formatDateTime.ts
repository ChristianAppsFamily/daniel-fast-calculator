export function formatTimeOfDay(ms: number, use24Hour: boolean): string {
  return new Date(ms).toLocaleTimeString([], {
    hour: use24Hour ? '2-digit' : 'numeric',
    minute: '2-digit',
    hour12: !use24Hour,
  });
}

export function formatDayLabel(ms: number): string {
  return new Date(ms).toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/** Full instant, for example "Sat, Nov 29 at 7:30 PM". Both start and end use this in details. */
export function formatDateTime(ms: number, use24Hour: boolean): string {
  return `${formatDayLabel(ms)} at ${formatTimeOfDay(ms, use24Hour)}`;
}
