import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { router } from 'expo-router';
import { useFasting } from '@/contexts/FastingContext';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { layout, timerDigits } from '@/constants/layout';
import { useNow } from '@/hooks/useNow';
import { useGuidedPlan } from '@/hooks/useGuidedPlan';
import FastDetailsModal from '@/components/FastDetailsModal';
import GuidedPlanCard from '@/components/GuidedPlanCard';
import {
  formatClock,
  formatClockSpoken,
  formatMinutes,
  getCategoryLabels,
  getCountdownSeconds,
  getElapsedPercent,
  getSessionPhase,
  plannedEndMs,
  startMs,
} from '@/utils/fastSession';
import { formatDateTime } from '@/utils/formatDateTime';
import { formatHours, getLastSevenDayTotals } from '@/utils/weeklyTotals';
import type { SessionPhase } from '@/types/fasting';

function phaseLabel(phase: SessionPhase): string {
  switch (phase) {
    case 'scheduled':
      return 'Scheduled';
    case 'active':
      return 'Active fast';
    case 'goalReached':
      return 'Goal reached';
    default: {
      const exhaustive: never = phase;
      return exhaustive;
    }
  }
}

function countdownCaption(phase: SessionPhase): string {
  switch (phase) {
    case 'scheduled':
      return 'until your fast starts';
    case 'active':
      return 'remaining';
    case 'goalReached':
      return 'Your goal is complete. Save this fast to log it.';
    default: {
      const exhaustive: never = phase;
      return exhaustive;
    }
  }
}

export default function TodayScreen() {
  const { colors } = useTheme();
  const { openFast, history, settings, endAndSaveFast, isLoading } = useFasting();
  const isFocused = useIsFocused();
  const now = useNow(1000, isFocused);
  const plan = useGuidedPlan(now);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const styles = useMemo(() => createStyles(colors), [colors]);
  const use24 = settings.use24HourFormat;

  const weekly = useMemo(() => getLastSevenDayTotals(history, now), [history, now]);
  const weeklyTotal = weekly.reduce((sum, day) => sum + day.hours, 0);
  const weeklyMax = Math.max(1, ...weekly.map((day) => day.hours));

  const handleEndAndSave = useCallback(async () => {
    if (!openFast || saving) return;
    setSaving(true);
    try {
      await endAndSaveFast(openFast.id);
    } finally {
      setSaving(false);
    }
  }, [openFast, saving, endAndSaveFast]);

  const phase = openFast ? getSessionPhase(openFast, now) : null;
  const seconds = openFast ? getCountdownSeconds(openFast, now) : 0;
  const percent = openFast ? getElapsedPercent(openFast, now) : 0;

  const weeklySummary = weekly
    .map((day) => `${day.isToday ? 'Today' : day.label} ${formatHours(day.hours)}`)
    .join(', ');

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isLoading ? null : openFast && phase ? (
          <View style={styles.card}>
            <View style={styles.pill}>
              <Text style={styles.pillText}>{phaseLabel(phase)}</Text>
            </View>
            <Text style={styles.sessionTitle} numberOfLines={2}>
              {getCategoryLabels(openFast).join(', ')} · {formatMinutes(openFast.durationMinutes)}
            </Text>

            <Text
              style={[styles.clock, timerDigits]}
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.3}
              accessibilityRole="timer"
              accessibilityLabel={
                phase === 'goalReached'
                  ? 'Goal reached. Zero time remaining.'
                  : `${formatClockSpoken(seconds)} ${
                      phase === 'scheduled' ? 'until your fast starts' : 'remaining'
                    }`
              }
            >
              {formatClock(seconds)}
            </Text>
            <Text style={styles.caption}>{countdownCaption(phase)}</Text>

            <View
              style={styles.track}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`${Math.round(percent)} percent of your fast elapsed`}
            >
              <View style={[styles.fill, { width: `${percent}%` }]} />
            </View>
            <View style={styles.timesRow}>
              <View style={styles.timeBlock}>
                <Text style={styles.timeLabel}>Start</Text>
                <Text style={styles.timeValue}>{formatDateTime(startMs(openFast), use24)}</Text>
              </View>
              <View style={styles.timeBlock}>
                <Text style={[styles.timeLabel, styles.alignEnd]}>Planned end</Text>
                <Text style={[styles.timeValue, styles.alignEnd]}>
                  {formatDateTime(plannedEndMs(openFast), use24)}
                </Text>
              </View>
            </View>

            {phase !== 'scheduled' && (
              <Pressable
                onPress={() => void handleEndAndSave()}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="End and save fast"
                style={({ pressed }) => [
                  styles.primaryButton,
                  { opacity: saving ? 0.5 : pressed ? 0.85 : 1 },
                ]}
              >
                <Text style={styles.primaryButtonText}>End & Save</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => setDetailsId(openFast.id)}
              accessibilityRole="button"
              accessibilityLabel="Fast details"
              style={({ pressed }) => [styles.ghostButton, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={styles.ghostButtonText}>Fast details</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.sessionTitle}>No fast in progress</Text>
            <Text style={styles.emptyText}>
              Plan your next fast in the Calculator. Choose what you are fasting from, set a start and a goal, and
              start when you are ready.
            </Text>
            <Pressable
              onPress={() => router.navigate('/calculator')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.primaryButton, { opacity: pressed ? 0.85 : 1 }]}
            >
              <Text style={styles.primaryButtonText}>Plan a fast</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.card}>
          <View style={styles.chartHeader}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              Last 7 days
            </Text>
            <Text style={styles.chartTotal}>{formatHours(weeklyTotal)} saved</Text>
          </View>
          <View
            style={styles.chart}
            accessible
            accessibilityLabel={`Saved fasting hours for the last seven days. ${weeklySummary}`}
          >
            {weekly.map((day) => (
              <View key={day.key} style={styles.barColumn}>
                <Text style={styles.barValue} maxFontSizeMultiplier={1.2}>
                  {day.hours > 0 ? formatHours(day.hours) : ''}
                </Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height: `${Math.max(day.hours > 0 ? 6 : 0, (day.hours / weeklyMax) * 100)}%`,
                        opacity: day.isToday ? 1 : 0.75,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.barLabel, day.isToday && styles.barLabelToday]} maxFontSizeMultiplier={1.2}>
                  {day.label}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <GuidedPlanCard plan={plan} />
      </ScrollView>

      <FastDetailsModal recordId={detailsId} onClose={() => setDetailsId(null)} />
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: {
      padding: layout.screenPadding,
      paddingBottom: 32,
      gap: layout.cardGap,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: layout.cardRadius,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: 18,
      gap: 10,
    },
    pill: {
      alignSelf: 'flex-start',
      backgroundColor: colors.primaryLight,
      borderRadius: layout.pillRadius,
      paddingHorizontal: 12,
      paddingVertical: 5,
    },
    pillText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
    sessionTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
    clock: {
      color: colors.primary,
      fontSize: 56,
      textAlign: 'center',
      marginTop: 4,
    },
    caption: { color: colors.textSecondary, fontSize: 14, textAlign: 'center' },
    track: {
      height: 10,
      borderRadius: 5,
      backgroundColor: colors.border,
      overflow: 'hidden',
      marginTop: 6,
    },
    fill: { height: 10, borderRadius: 5, backgroundColor: colors.primary },
    timesRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    timeBlock: { flex: 1 },
    timeLabel: { color: colors.textSecondary, fontSize: 12 },
    timeValue: { color: colors.text, fontSize: 14, fontWeight: '600', marginTop: 2 },
    alignEnd: { textAlign: 'right' },
    primaryButton: {
      minHeight: 52,
      borderRadius: layout.controlRadius,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 6,
    },
    primaryButtonText: { color: colors.white, fontSize: 17, fontWeight: '700' },
    ghostButton: {
      minHeight: 44,
      borderRadius: layout.controlRadius,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ghostButtonText: { color: colors.primary, fontSize: 16, fontWeight: '600' },
    emptyText: { color: colors.textSecondary, fontSize: 15, lineHeight: 22 },
    chartHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
    chartTotal: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
    chart: { flexDirection: 'row', alignItems: 'flex-end', height: 130, gap: 8, marginTop: 6 },
    barColumn: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
    barValue: { color: colors.textSecondary, fontSize: 10, height: 14 },
    barTrack: { width: '100%', flex: 1, justifyContent: 'flex-end' },
    bar: { width: '100%', backgroundColor: colors.primary, borderRadius: 6 },
    barLabel: { color: colors.textMuted, fontSize: 12 },
    barLabelToday: { color: colors.text, fontWeight: '700' },
  });
