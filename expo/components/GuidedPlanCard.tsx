import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import ConfettiCannon from 'react-native-confetti-cannon';
import { useTheme } from '@/contexts/ThemeContext';
import {
  dateKeyForPlanDay,
  useGuidedPlan,
} from '@/contexts/GuidedPlanContext';
import { layout } from '@/constants/layout';
import {
  formatFastName,
  formatUnlockRemaining,
  getCategoryLabels,
  getCheckInUnlockMs,
  getElapsedPlanDay,
  getPlannedDays,
  localDateKey,
  startMs,
} from '@/utils/fastSession';
import type { FastingRecord } from '@/types/fasting';

interface Props {
  record: FastingRecord;
  nowMs: number;
}

/** Progress tracker for one open fast session. */
export default function GuidedPlanCard({ record, nowMs }: Props) {
  const { colors } = useTheme();
  const { isLoaded, checkedDaysForSession, checkInDay, uncheckDay } = useGuidedPlan();
  const [confettiKey, setConfettiKey] = useState(0);

  if (!isLoaded) return null;

  const sessionStart = startMs(record);
  const startDateKey = localDateKey(sessionStart);
  const lengthDays = getPlannedDays(record);
  const elapsedDay = getElapsedPlanDay(sessionStart, nowMs, lengthDays);
  const beforeStart = nowMs < sessionStart;
  const dayShown = beforeStart ? 1 : elapsedDay;
  const checked = new Set(checkedDaysForSession(record.id));
  const currentDateKey = dateKeyForPlanDay(startDateKey, dayShown);
  const currentChecked = checked.has(currentDateKey);
  const currentUnlocked = !beforeStart && nowMs >= getCheckInUnlockMs(sessionStart, dayShown);
  const checkedCount = checked.size;
  const title = `${formatFastName(getCategoryLabels(record))} Progress Tracker`;

  const celebrate = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setConfettiKey((value) => value + 1);
  };

  const showLockedAlert = (day: number) => {
    const unlockAt = getCheckInUnlockMs(sessionStart, day);
    const remaining = formatUnlockRemaining(unlockAt - nowMs);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert(
      'Not yet',
      `Day ${day} unlocks in ${remaining}. Check in after 24 hours from the previous day.`,
    );
  };

  const confirmUncheck = (day: number, dateKey: string) => {
    Alert.alert('Remove check-in?', `Day ${day} will be unmarked.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          if (uncheckDay(record.id, dateKey)) {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }
        },
      },
    ]);
  };

  const handleCheckIn = (day: number, dateKey: string) => {
    const ok = checkInDay(record.id, dateKey, {
      startDateKey,
      startMs: sessionStart,
      lengthDays,
      nowMs,
    });
    if (ok) celebrate();
  };

  const handleBoxPress = (day: number, dateKey: string) => {
    if (checked.has(dateKey)) {
      confirmUncheck(day, dateKey);
      return;
    }
    if (beforeStart || nowMs < getCheckInUnlockMs(sessionStart, day)) {
      showLockedAlert(day);
      return;
    }
    handleCheckIn(day, dateKey);
  };

  const handlePrimary = () => {
    if (beforeStart) return;
    if (!currentUnlocked) {
      showLockedAlert(dayShown);
      return;
    }
    if (currentChecked) return;
    handleCheckIn(dayShown, currentDateKey);
  };

  let subtitle: string;
  if (beforeStart) {
    subtitle = 'Your fast has not started yet. Check-in unlocks on day 1.';
  } else if (currentChecked) {
    subtitle = `Day ${dayShown} checked in.`;
  } else if (!currentUnlocked) {
    subtitle = `Day ${dayShown} unlocks in ${formatUnlockRemaining(getCheckInUnlockMs(sessionStart, dayShown) - nowMs)}.`;
  } else {
    subtitle = "Check in to mark today's progress.";
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[styles.line, { color: colors.primary }]}>
        {beforeStart ? `${lengthDays}-day plan` : `Day ${dayShown} of ${lengthDays}`}
      </Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>

      {!beforeStart && (
        <View
          style={styles.grid}
          accessible
          accessibilityLabel={`${checkedCount} of ${lengthDays} days checked in`}
        >
          {Array.from({ length: lengthDays }, (_, index) => {
            const day = index + 1;
            const dateKey = dateKeyForPlanDay(startDateKey, day);
            const isChecked = checked.has(dateKey);
            const isLocked = nowMs < getCheckInUnlockMs(sessionStart, day);

            return (
              <Pressable
                key={dateKey}
                onPress={() => handleBoxPress(day, dateKey)}
                accessibilityRole="button"
                accessibilityState={{ checked: isChecked }}
                accessibilityLabel={
                  isChecked
                    ? `Day ${day} checked in. Tap to remove.`
                    : isLocked
                      ? `Day ${day}, locked`
                      : `Day ${day}, tap to check in`
                }
                style={({ pressed }) => [
                  styles.box,
                  {
                    borderColor: isChecked ? colors.success : colors.border,
                    backgroundColor: isChecked ? colors.success : colors.background,
                    opacity: pressed ? 0.85 : isLocked && !isChecked ? 0.45 : 1,
                  },
                ]}
              >
                {isChecked ? (
                  <Check size={14} color={colors.white} strokeWidth={3} />
                ) : (
                  <Text style={[styles.boxLabel, { color: colors.textMuted }]}>{day}</Text>
                )}
              </Pressable>
            );
          })}
        </View>
      )}

      {!beforeStart && (
        <Pressable
          disabled={currentChecked}
          onPress={handlePrimary}
          accessibilityRole="button"
          accessibilityState={{ disabled: currentChecked }}
          style={({ pressed }) => [
            styles.button,
            {
              backgroundColor: currentChecked ? colors.border : colors.primary,
              opacity: pressed && !currentChecked ? 0.85 : 1,
            },
          ]}
        >
          <Text style={[styles.buttonText, { color: currentChecked ? colors.textSecondary : colors.white }]}>
            {currentChecked
              ? `Day ${dayShown} checked in`
              : currentUnlocked
                ? `Check in for day ${dayShown}`
                : `Day ${dayShown} unlocks soon`}
          </Text>
        </Pressable>
      )}

      {confettiKey > 0 ? (
        <View pointerEvents="none" style={styles.confettiLayer}>
          <ConfettiCannon
            key={confettiKey}
            count={80}
            origin={{ x: -10, y: 0 }}
            fadeOut
            autoStart
            explosionSpeed={350}
            fallSpeed={2500}
            colors={[colors.primary, colors.success, '#FBBF24', colors.white]}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: layout.cardRadius,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 10,
    overflow: 'hidden',
  },
  title: { fontSize: 18, fontWeight: '700' },
  line: { fontSize: 15, fontWeight: '700' },
  subtitle: { fontSize: 14, lineHeight: 20 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  box: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxLabel: { fontSize: 11, fontWeight: '700' },
  button: {
    minHeight: 48,
    borderRadius: layout.controlRadius,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  buttonText: { fontSize: 16, fontWeight: '700' },
  confettiLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
  },
});
