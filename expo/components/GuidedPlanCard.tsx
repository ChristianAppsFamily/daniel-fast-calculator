import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/contexts/ThemeContext';
import { getPlanDayNumber, useGuidedPlan } from '@/contexts/GuidedPlanContext';
import { useFasting } from '@/contexts/FastingContext';
import { layout } from '@/constants/layout';
import {
  findOpenDanielFast,
  getPlannedDays,
  localDateKey,
} from '@/utils/fastSession';
import CheckInNoteModal from '@/components/CheckInNoteModal';

interface Props {
  nowMs: number;
}

/** Daniel Fast day tracker on Today. Only shown while a Daniel Fast is open. */
export default function GuidedPlanCard({ nowMs }: Props) {
  const { colors } = useTheme();
  const { openFasts } = useFasting();
  const { isLoaded, notesForSession } = useGuidedPlan();
  const [noteDateKey, setNoteDateKey] = useState<string | null>(null);

  const danielFast = useMemo(() => findOpenDanielFast(openFasts), [openFasts]);

  if (!isLoaded || !danielFast) return null;

  const todayKey = localDateKey(nowMs);
  const startDateKey = localDateKey(Date.parse(danielFast.startTime));
  const lengthDays = getPlannedDays(danielFast);
  const dayNumber = getPlanDayNumber(startDateKey, nowMs);
  const dayShown = Math.min(Math.max(dayNumber, 1), lengthDays);
  const notes = notesForSession(danielFast.id);
  const todayNote = notes[todayKey] ?? '';
  const noteCount = Object.keys(notes).length;
  const progress = Math.min(1, Math.max(0, dayNumber / lengthDays));
  const beforeStart = dayNumber < 1;

  const subtitle = beforeStart
    ? 'Your Daniel Fast has not started yet. Notes unlock on day 1.'
    : todayNote
      ? "Today's note is saved."
      : 'Add a note about how your fast is going today.';
  const actionLabel = todayNote ? "Edit today's note" : "Add today's note";

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        Daily Fasting Notes
      </Text>
      <Text style={[styles.line, { color: colors.primary }]}>
        {beforeStart ? `${lengthDays}-day Daniel Fast` : `Day ${dayShown} of ${lengthDays}`}
      </Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>

      {!beforeStart && (
        <View
          style={[styles.track, { backgroundColor: colors.border }]}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Daniel Fast progress, day ${dayShown} of ${lengthDays}`}
        >
          <View style={[styles.fill, { backgroundColor: colors.primary, width: `${progress * 100}%` }]} />
        </View>
      )}

      {!beforeStart && (
        <Pressable
          onPress={() => setNoteDateKey(todayKey)}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={[styles.buttonText, { color: colors.white }]}>{actionLabel}</Text>
        </Pressable>
      )}

      {noteCount > 0 && (
        <Pressable
          onPress={() => router.push('/notes')}
          accessibilityRole="button"
          accessibilityLabel={`Notes for this Daniel Fast, ${noteCount} saved`}
          style={styles.linkButton}
        >
          <Text style={[styles.linkText, { color: colors.note }]}>
            Notes for this fast ({noteCount})
          </Text>
        </Pressable>
      )}

      <CheckInNoteModal
        sessionId={danielFast.id}
        startDateKey={startDateKey}
        lengthDays={lengthDays}
        dateKey={noteDateKey}
        onClose={() => setNoteDateKey(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: layout.cardRadius,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 10,
  },
  title: { fontSize: 18, fontWeight: '700' },
  line: { fontSize: 15, fontWeight: '700' },
  subtitle: { fontSize: 14, lineHeight: 20 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  button: {
    minHeight: 48,
    borderRadius: layout.controlRadius,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  buttonText: { fontSize: 16, fontWeight: '700' },
  linkButton: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 15, fontWeight: '600' },
});
