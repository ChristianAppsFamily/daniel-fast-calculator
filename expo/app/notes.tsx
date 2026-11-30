import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { getPlanDayNumber, useGuidedPlan } from '@/contexts/GuidedPlanContext';
import { layout } from '@/constants/layout';
import { parseDateKey } from '@/utils/fastSession';
import CheckInNoteModal from '@/components/CheckInNoteModal';

export default function NotesScreen() {
  const { colors } = useTheme();
  const { notesList, startDateKey, lengthDays, isLoaded } = useGuidedPlan();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [editKey, setEditKey] = useState<string | null>(null);

  return (
    <View style={styles.container}>
      <FlatList
        data={notesList}
        keyExtractor={(item) => item.dateKey}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          isLoaded ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No check-in notes yet</Text>
              <Text style={styles.emptyText}>
                Add a daily check-in from the plan card on Today, or tap a day on the Calendar. Notes stay on this
                device.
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
              accessibilityLabel={`Check-in note for ${label}. Tap to edit.`}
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
      <CheckInNoteModal dateKey={editKey} onClose={() => setEditKey(null)} />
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
