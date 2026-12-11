import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import ConfettiCannon from 'react-native-confetti-cannon';
import { useTheme } from '@/contexts/ThemeContext';
import {
  dateKeyForPlanDay,
  getPlanDayNumber,
  useGuidedPlan,
} from '@/contexts/GuidedPlanContext';
import { useFasting } from '@/contexts/FastingContext';
import { layout } from '@/constants/layout';
import {
  findOpenDanielFast,
  getPlannedDays,
  localDateKey,
} from '@/utils/fastSession';

interface Props {
  nowMs: number;
}

/** Daniel Fast progress tracker on Today. Only shown while a Daniel Fast is open. */
export default function GuidedPlanCard({ nowMs }: Props) {
  const { colors } = useTheme();
  const { openFasts } = useFasting();
  const { isLoaded, checkedDaysForSession, checkInDay } = useGuidedPlan();
  const [confettiKey, setConfettiKey] = useState(0);

  const danielFast = useMemo(() => findOpenDanielFast(openFasts), [openFasts]);

  if (!isLoaded || !danielFast) return null;

  const todayKey = localDateKey(nowMs);
  const startDateKey = localDateKey(Date.parse(danielFast.startTime));
  const lengthDays = getPlannedDays(danielFast);
  const dayNumber = getPlanDayNumber(startDateKey, nowMs);
  const dayShown = Math.min(Math.max(dayNumber, 1), lengthDays);
  const beforeStart = dayNumber < 1;
  const checked = new Set(checkedDaysForSession(danielFast.id));
  const todayChecked = checked.has(todayKey);
  const checkedCount = checked.size;

  const celebrate = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setConfettiKey((value) => value + 1);
  };

  const handleCheckIn = (dateKey: string) => {
    const ok = checkInDay(danielFast.id, dateKey, {
      startDateKey,
      lengthDays,
      todayKey,
    });
    if (ok) celebrate();
  };

  const subtitle = beforeStart
    ? 'Your Daniel Fast has not started yet. Check-in unlocks on day 1.'
    : todayChecked
      ? `Day ${dayShown} checked in.`
      : "Check in to mark today's progress.";

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        Daniel Fasting Progress Tracker
      </Text>
      <Text style={[styles.line, { color: colors.primary }]}>
        {beforeStart ? `${lengthDays}-day Daniel Fast` : `Day ${dayShown} of ${lengthDays}`}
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
            const isFuture = dateKey > todayKey;
            const canTap = !isChecked && !isFuture;

            return (
              <Pressable
                key={dateKey}
                disabled={!canTap}
                onPress={() => handleCheckIn(dateKey)}
                accessibilityRole="button"
                accessibilityState={{ disabled: !canTap, checked: isChecked }}
                accessibilityLabel={
                  isChecked
                    ? `Day ${day} checked in`
                    : isFuture
                      ? `Day ${day}, locked`
                      : `Day ${day}, tap to check in`
                }
                style={({ pressed }) => [
                  styles.box,
                  {
                    borderColor: isChecked ? colors.success : colors.border,
                    backgroundColor: isChecked ? colors.success : colors.background,
                    opacity: pressed && canTap ? 0.85 : isFuture ? 0.45 : 1,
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
          disabled={todayChecked}
          onPress={() => handleCheckIn(todayKey)}
          accessibilityRole="button"
          accessibilityState={{ disabled: todayChecked }}
          style={({ pressed }) => [
            styles.button,
            {
              backgroundColor: todayChecked ? colors.border : colors.primary,
              opacity: pressed && !todayChecked ? 0.85 : 1,
            },
          ]}
        >
          <Text style={[styles.buttonText, { color: todayChecked ? colors.textSecondary : colors.white }]}>
            {todayChecked ? `Day ${dayShown} checked in` : `Check in for day ${dayShown}`}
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
