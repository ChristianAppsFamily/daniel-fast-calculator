import { useMemo, useState, useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useFasting } from '@/contexts/FastingContext';
import { getPlanDayNumber, useGuidedPlan } from '@/contexts/GuidedPlanContext';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { layout } from '@/constants/layout';
import FastDetailsModal from '@/components/FastDetailsModal';
import CheckInNoteModal from '@/components/CheckInNoteModal';
import {
  formatMinutes,
  getActualMinutes,
  getCategoryLabels,
  getEffectiveEndMs,
  getOverlappedLocalDateKeys,
  isOpenSession,
  localDateKey,
  parseDateKey,
  plannedEndMs,
  startMs,
} from '@/utils/fastSession';
import { formatDateTime } from '@/utils/formatDateTime';
import type { FastingRecord } from '@/types/fasting';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function monthTitle(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString([], { month: 'long', year: 'numeric' });
}

export default function CalendarScreen() {
  const { colors } = useTheme();
  const { history, settings } = useFasting();
  const { notes, startDateKey, lengthDays } = useGuidedPlan();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const use24 = settings.use24HourFormat;

  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selectedKey, setSelectedKey] = useState(localDateKey(today.getTime()));
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [noteDateKey, setNoteDateKey] = useState<string | null>(null);

  // Every local day a fast touches is marked, including overnight and month-spanning fasts.
  const fastsByDay = useMemo(() => {
    const map = new Map<string, FastingRecord[]>();
    for (const record of history) {
      const keys = getOverlappedLocalDateKeys(startMs(record), getEffectiveEndMs(record));
      for (const key of keys) {
        const list = map.get(key);
        if (list) list.push(record);
        else map.set(key, [record]);
      }
    }
    return map;
  }, [history]);

  const cells = useMemo(() => {
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const list: (number | null)[] = Array(firstWeekday).fill(null);
    for (let d = 1; d <= daysInMonth; d++) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [year, month]);

  const goToMonth = useCallback((delta: number) => {
    const next = new Date(year, month + delta, 1);
    setYear(next.getFullYear());
    setMonth(next.getMonth());
  }, [year, month]);

  const todayKey = localDateKey(Date.now());
  const selectedFasts = (fastsByDay.get(selectedKey) ?? [])
    .slice()
    .sort((a, b) => startMs(a) - startMs(b));
  const selectedNote = notes[selectedKey] ?? '';
  const selectedIsFuture = selectedKey > todayKey;
  const selectedDayNumber = startDateKey
    ? getPlanDayNumber(startDateKey, parseDateKey(selectedKey).getTime())
    : 0;
  const selectedPlanDay =
    selectedDayNumber >= 1 && selectedDayNumber <= lengthDays ? selectedDayNumber : 0;
  const selectedLabel = new Date(`${selectedKey}T12:00:00`).toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <View style={styles.monthHeader}>
            <Pressable
              onPress={() => goToMonth(-1)}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              style={styles.navButton}
            >
              <ChevronLeft size={24} color={colors.primary} />
            </Pressable>
            <Text style={styles.monthTitle} accessibilityRole="header">
              {monthTitle(year, month)}
            </Text>
            <Pressable
              onPress={() => goToMonth(1)}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              style={styles.navButton}
            >
              <ChevronRight size={24} color={colors.primary} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((label, index) => (
              <Text key={`${label}-${index}`} style={styles.weekday}>
                {label}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((day, index) => {
              if (day === null) return <View key={`empty-${index}`} style={styles.cell} />;
              const key = localDateKey(new Date(year, month, day).getTime());
              const dayFasts = fastsByDay.get(key) ?? [];
              const hasOpen = dayFasts.some(isOpenSession);
              const marked = dayFasts.length > 0;
              const hasNote = !!notes[key];
              const selected = key === selectedKey;
              const isToday = key === todayKey;
              return (
                <Pressable
                  key={key}
                  onPress={() => setSelectedKey(key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${new Date(year, month, day).toLocaleDateString([], {
                    month: 'long',
                    day: 'numeric',
                  })}${marked ? `, ${dayFasts.length} ${dayFasts.length === 1 ? 'fast' : 'fasts'}` : ''}${
                    hasNote ? ', check-in note' : ''
                  }`}
                  style={styles.cell}
                >
                  <View
                    style={[
                      styles.dayCircle,
                      selected && styles.dayCircleSelected,
                      !selected && isToday && styles.dayCircleToday,
                    ]}
                  >
                    <Text style={[styles.dayText, selected && styles.dayTextSelected]}>{day}</Text>
                  </View>
                  <View style={styles.dotRow}>
                    <View
                      style={[
                        styles.dot,
                        marked && { backgroundColor: hasOpen ? colors.success : colors.primary },
                      ]}
                    />
                    <View style={[styles.dot, hasNote && { backgroundColor: colors.note }]} />
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.legend}>
            <View style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: colors.success }]} />
              <Text style={styles.legendText}>Open fast</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: colors.primary }]} />
              <Text style={styles.legendText}>Saved fast</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: colors.note }]} />
              <Text style={styles.legendText}>Check-in note</Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.dayHeading} accessibilityRole="header">
            {selectedLabel}
          </Text>
          <View style={styles.noteBox}>
            <View style={styles.noteHeader}>
              <Text style={styles.noteTitle}>
                Check-in{selectedPlanDay ? ` · Day ${selectedPlanDay} of ${lengthDays}` : ''}
              </Text>
              {!selectedIsFuture && (
                <Pressable
                  onPress={() => setNoteDateKey(selectedKey)}
                  accessibilityRole="button"
                  accessibilityLabel={selectedNote ? 'Edit check-in note' : 'Add check-in note'}
                  style={styles.noteAction}
                >
                  <Text style={styles.noteActionText}>{selectedNote ? 'Edit' : 'Add note'}</Text>
                </Pressable>
              )}
            </View>
            <Text style={selectedNote ? styles.noteText : styles.empty}>
              {selectedNote || (selectedIsFuture ? 'Notes can be added once this day arrives.' : 'No note for this day.')}
            </Text>
          </View>
          {selectedFasts.length === 0 ? (
            <Text style={styles.empty}>No fasts on this day.</Text>
          ) : (
            selectedFasts.map((record) => {
              const open = isOpenSession(record);
              return (
                <Pressable
                  key={record.id}
                  onPress={() => setDetailsId(record.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Open details for ${getCategoryLabels(record).join(', ')} fast`}
                  style={({ pressed }) => [styles.fastItem, { opacity: pressed ? 0.8 : 1 }]}
                >
                  <View style={styles.fastItemHeader}>
                    <Text style={styles.fastItemTitle} numberOfLines={1}>
                      {getCategoryLabels(record).join(', ')}
                    </Text>
                    <Text style={[styles.fastItemStatus, open && { color: colors.success }]}>
                      {open
                        ? 'Open'
                        : record.status === 'cancelled'
                          ? 'Cancelled'
                          : formatMinutes(getActualMinutes(record))}
                    </Text>
                  </View>
                  <Text style={styles.fastItemTime}>Start: {formatDateTime(startMs(record), use24)}</Text>
                  <Text style={styles.fastItemTime}>
                    {open || record.status === 'cancelled' ? 'Planned end' : 'End'}:{' '}
                    {formatDateTime(open || record.status === 'cancelled' ? plannedEndMs(record) : getEffectiveEndMs(record), use24)}
                  </Text>
                </Pressable>
              );
            })
          )}
        </View>
      </ScrollView>

      <FastDetailsModal recordId={detailsId} onClose={() => setDetailsId(null)} />
      <CheckInNoteModal dateKey={noteDateKey} onClose={() => setNoteDateKey(null)} />
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: layout.screenPadding, paddingBottom: 32, gap: layout.cardGap },
    card: {
      backgroundColor: colors.surface,
      borderRadius: layout.cardRadius,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: 16,
      gap: 10,
    },
    monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    monthTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
    navButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    weekRow: { flexDirection: 'row' },
    weekday: { flex: 1, textAlign: 'center', color: colors.textMuted, fontSize: 13, fontWeight: '600' },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 3, minHeight: 48 },
    dayCircle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
    dayCircleSelected: { backgroundColor: colors.primary },
    dayCircleToday: { borderWidth: 1.5, borderColor: colors.primary },
    dayText: { color: colors.text, fontSize: 15, fontWeight: '500' },
    dayTextSelected: { color: colors.white, fontWeight: '700' },
    dotRow: { flexDirection: 'row', gap: 3 },
    dot: { width: 6, height: 6, borderRadius: 3, marginTop: 2, backgroundColor: 'transparent' },
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, justifyContent: 'center' },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    legendText: { color: colors.textSecondary, fontSize: 12 },
    dayHeading: { color: colors.text, fontSize: 17, fontWeight: '700' },
    empty: { color: colors.textSecondary, fontSize: 15 },
    noteBox: {
      backgroundColor: colors.background,
      borderRadius: layout.controlRadius,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderLeftWidth: 4,
      borderLeftColor: colors.note,
      padding: 14,
      gap: 6,
    },
    noteHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
    noteTitle: { color: colors.note, fontSize: 14, fontWeight: '700', flexShrink: 1 },
    noteAction: { minHeight: 44, justifyContent: 'center' },
    noteActionText: { color: colors.note, fontSize: 15, fontWeight: '700' },
    noteText: { color: colors.text, fontSize: 15, lineHeight: 21 },
    fastItem: {
      backgroundColor: colors.background,
      borderRadius: layout.controlRadius,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: 14,
      gap: 4,
    },
    fastItemHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    fastItemTitle: { color: colors.text, fontSize: 16, fontWeight: '700', flex: 1 },
    fastItemStatus: { color: colors.primary, fontSize: 14, fontWeight: '700' },
    fastItemTime: { color: colors.textSecondary, fontSize: 14 },
  });
