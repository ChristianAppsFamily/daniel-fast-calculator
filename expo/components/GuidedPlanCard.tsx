import { useCallback, useState } from 'react';
import { Alert, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTheme } from '@/contexts/ThemeContext';
import {
  MAX_PLAN_LENGTH_DAYS,
  PLAN_LENGTH_PRESETS,
  clampPlanLength,
  getPlanDayNumber,
  useGuidedPlan,
} from '@/contexts/GuidedPlanContext';
import { layout } from '@/constants/layout';
import { localDateKey } from '@/utils/fastSession';
import CheckInNoteModal from '@/components/CheckInNoteModal';

interface Props {
  nowMs: number;
}

/** Check-in plan on Today. Length is editable, and daily notes live only on this device. */
export default function GuidedPlanCard({ nowMs }: Props) {
  const { colors } = useTheme();
  const { isLoaded, startDateKey, lengthDays, notes, start, restart, setLengthDays } = useGuidedPlan();
  const [noteDateKey, setNoteDateKey] = useState<string | null>(null);
  const [editingLength, setEditingLength] = useState(false);
  const [customDays, setCustomDays] = useState('');

  // Leaving Today (tab switch or pushed screen) always returns the card to its main view.
  useFocusEffect(
    useCallback(() => {
      return () => {
        setEditingLength(false);
        setCustomDays('');
        Keyboard.dismiss();
      };
    }, []),
  );

  if (!isLoaded) return null;

  const todayKey = localDateKey(nowMs);
  const started = startDateKey !== null;
  const dayNumber = getPlanDayNumber(startDateKey, nowMs);
  const finished = started && dayNumber > lengthDays;
  const todayNote = notes[todayKey] ?? '';
  const noteCount = Object.keys(notes).length;
  const dayShown = Math.min(Math.max(dayNumber, 1), lengthDays);
  const progress = started ? Math.min(1, dayNumber / lengthDays) : 0;
  // The length picker only opens when the user taps Change length.
  const showLengthEditor = editingLength;

  const applyLength = (requested: number) => {
    const next = clampPlanLength(requested);
    const apply = () => {
      setLengthDays(next);
      setCustomDays('');
      Keyboard.dismiss();
    };
    if (started && !finished && next < dayNumber) {
      Alert.alert(
        'Shorten the plan?',
        `You are on day ${dayNumber}. A ${next}-day plan will show as complete. Your notes stay on this device.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Shorten Plan', onPress: apply },
        ],
      );
      return;
    }
    apply();
  };

  const applyCustom = () => {
    const value = parseInt(customDays, 10);
    if (!Number.isFinite(value) || value < 1) {
      Alert.alert('Invalid length', `Enter a number of days from 1 to ${MAX_PLAN_LENGTH_DAYS}.`);
      return;
    }
    applyLength(value);
  };

  const confirmRestart = () => {
    Alert.alert('Restart the plan?', 'Day 1 will be today. Your saved notes stay on this device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restart', onPress: restart },
    ]);
  };

  // Notes belong to the whole fasting period, so the copy never names a single fast.
  let heading = 'Daily Fasting Notes';
  let line = `${lengthDays}-day plan`;
  let subtitle = 'Add a note about how your fast is going today.';
  let actionLabel = "Add today's note";
  // The first note starts the plan, so Day 1 is the day it is written.
  let onAction: () => void = () => {
    start();
    setNoteDateKey(todayKey);
  };

  if (started && !finished) {
    line = `Day ${dayShown} of ${lengthDays}`;
    subtitle = todayNote ? "Today's note is saved." : 'Add a note about how your fast is going today.';
    actionLabel = todayNote ? "Edit today's note" : "Add today's note";
    onAction = () => setNoteDateKey(todayKey);
  } else if (finished) {
    heading = `${lengthDays} days complete`;
    line = '';
    subtitle = 'You finished the plan. Start again whenever you are ready.';
    actionLabel = 'Restart plan';
    onAction = confirmRestart;
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        {heading}
      </Text>
      {line ? <Text style={[styles.line, { color: colors.primary }]}>{line}</Text> : null}
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>

      {started && (
        <View
          style={[styles.track, { backgroundColor: colors.border }]}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Plan progress, day ${dayShown} of ${lengthDays}`}
        >
          <View style={[styles.fill, { backgroundColor: colors.primary, width: `${progress * 100}%` }]} />
        </View>
      )}

      {showLengthEditor && (
        <View style={styles.lengthBlock}>
          <Text style={[styles.lengthLabel, { color: colors.textSecondary }]}>Plan length</Text>
          <View style={styles.chipRow}>
            {PLAN_LENGTH_PRESETS.map((days) => {
              const selected = lengthDays === days;
              return (
                <Pressable
                  key={days}
                  onPress={() => applyLength(days)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${days} days`}
                  style={[
                    styles.chip,
                    { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary : colors.background },
                  ]}
                >
                  <Text style={[styles.chipText, { color: selected ? colors.white : colors.text }]}>{days}d</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.customRow}>
            <TextInput
              value={customDays}
              onChangeText={(text) => setCustomDays(text.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              maxLength={3}
              placeholder={`Custom days (1-${MAX_PLAN_LENGTH_DAYS})`}
              placeholderTextColor={colors.textMuted}
              returnKeyType="done"
              onSubmitEditing={applyCustom}
              style={[
                styles.customInput,
                { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text },
              ]}
              accessibilityLabel="Custom plan length in days"
            />
            <Pressable
              onPress={applyCustom}
              accessibilityRole="button"
              style={[styles.applyButton, { borderColor: colors.primary }]}
            >
              <Text style={[styles.applyText, { color: colors.primary }]}>Set</Text>
            </Pressable>
          </View>
        </View>
      )}

      <Pressable
        onPress={onAction}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Text style={[styles.buttonText, { color: colors.white }]}>{actionLabel}</Text>
      </Pressable>

      <View style={styles.linkRow}>
        <Pressable
          onPress={() => setEditingLength((value) => !value)}
          accessibilityRole="button"
          style={styles.linkButton}
        >
          <Text style={[styles.linkText, { color: colors.primary }]}>
            {editingLength ? 'Done' : 'Change length'}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/notes')}
          accessibilityRole="button"
          accessibilityLabel={`All fasting notes, ${noteCount} saved`}
          style={styles.linkButton}
        >
          <Text style={[styles.linkText, { color: colors.note }]}>
            All fasting notes{noteCount > 0 ? ` (${noteCount})` : ''}
          </Text>
        </Pressable>
      </View>

      <CheckInNoteModal dateKey={noteDateKey} onClose={() => setNoteDateKey(null)} />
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
  lengthBlock: { gap: 8 },
  lengthLabel: { fontSize: 13, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: layout.pillRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 15, fontWeight: '600' },
  customRow: { flexDirection: 'row', gap: 8 },
  customInput: {
    flex: 1,
    minHeight: 44,
    borderRadius: layout.controlRadius,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  applyButton: {
    minWidth: 64,
    minHeight: 44,
    borderRadius: layout.controlRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: { fontSize: 15, fontWeight: '700' },
  button: {
    minHeight: 48,
    borderRadius: layout.controlRadius,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  buttonText: { fontSize: 16, fontWeight: '700' },
  linkRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  linkButton: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 15, fontWeight: '600' },
});
