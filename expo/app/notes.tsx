import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { getPlanDayNumber, useGuidedPlan } from '@/contexts/GuidedPlanContext';
import { useFasting } from '@/contexts/FastingContext';
import { layout } from '@/constants/layout';
import {
  findOpenDanielFast,
  getPlannedDays,
  localDateKey,
  parseDateKey,
} from '@/utils/fastSession';
import CheckInNoteModal from '@/components/CheckInNoteModal';

export default function NotesScreen() {
  const { colors } = useTheme();
  const { openFasts } = useFasting();
  const { notesListForSession, isLoaded } = useGuidedPlan();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [editKey, setEditKey] = useState<string | null>(null);

  const danielFast = useMemo(() => findOpenDanielFast(openFasts), [openFasts]);
  const startDateKey = danielFast ? localDateKey(Date.parse(danielFast.startTime)) : null;
  const lengthDays = danielFast ? getPlannedDays(danielFast) : 0;
  const notesList = notesListForSession(danielFast?.id);

  if (isLoaded && !danielFast) {
    return (
      <View style={styles.container}>
        <View style={[styles.emptyCard, { margin: layout.screenPadding }]}>
          <Text style={styles.emptyTitle}>No Daniel Fast in progress</Text>
          <Text style={styles.emptyText}>
            Daily Fasting Notes appear when you start a Daniel Fast. Free-form writing lives in the Journal tab.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={notesList}
        keyExtractor={(item) => item.dateKey}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          isLoaded ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No notes for this fast yet</Text>
              <Text style={styles.emptyText}>
                Add a daily note from the Daily Fasting Notes card on Today. Notes stay on this device.
              </Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => {
          const day = startDateKey ? getPlanDayNumber(startDateKey, parseDateKey(item.dateKey).getTime()) : 0;
          const insidePlan = day >= 1 && day <= lengthDays;
          const label = parseDateKey(item.dateKey).toLocaleDateString([], {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });
          return (
            <Pressable
              onPress={() => setEditKey(item.dateKey)}
              accessibilityRole="button"
              accessibilityLabel={`Fasting note for ${label}. Tap to edit.`}
              style={({ pressed }) => [styles.item, { opacity: pressed ? 0.8 : 1 }]}
            >
              <View style={styles.itemHeader}>
                <Text style={styles.itemDate}>{label}</Text>
                {insidePlan && <Text style={styles.itemDay}>Day {day}</Text>}
              </View>
              <Text style={styles.itemText} numberOfLines={4}>
                {item.text}
              </Text>
            </Pressable>
          );
        }}
      />
      {danielFast && startDateKey ? (
        <CheckInNoteModal
          sessionId={danielFast.id}
          startDateKey={startDateKey}
          lengthDays={lengthDays}
          dateKey={editKey}
          onClose={() => setEditKey(null)}
        />
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    list: { padding: layout.screenPadding, paddingBottom: 40, gap: 12 },
    item: {
      backgroundColor: colors.surface,
      borderRadius: layout.cardRadius,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderLeftWidth: 4,
      borderLeftColor: colors.note,
      padding: 16,
      gap: 6,
    },
    itemHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    itemDate: { color: colors.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
    itemDay: { color: colors.note, fontSize: 13, fontWeight: '700' },
    itemText: { color: colors.textSecondary, fontSize: 15, lineHeight: 21 },
    emptyCard: {
      backgroundColor: colors.surface,
      borderRadius: layout.cardRadius,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: 20,
      gap: 8,
    },
    emptyTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
    emptyText: { color: colors.textSecondary, fontSize: 15, lineHeight: 22 },
  });
