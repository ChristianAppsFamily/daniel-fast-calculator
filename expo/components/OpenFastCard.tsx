import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFasting } from '@/contexts/FastingContext';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { layout, timerDigits } from '@/constants/layout';
import {
  formatClock,
  formatClockSpoken,
  formatFastName,
  formatMinutes,
  getCategoryLabels,
  getCountdownSeconds,
  getElapsedPercent,
  getSessionPhase,
  plannedEndMs,
  startMs,
} from '@/utils/fastSession';
import { formatDateTime } from '@/utils/formatDateTime';
import type { FastingRecord, SessionPhase } from '@/types/fasting';

interface Props {
  record: FastingRecord;
  nowMs: number;
  use24Hour: boolean;
  onOpenDetails: (id: string) => void;
}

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

/** One card per open fast on Today, with its own countdown and End & Save. */
export default function OpenFastCard({ record, nowMs, use24Hour, onOpenDetails }: Props) {
  const { colors } = useTheme();
  const { endAndSaveFast } = useFasting();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [saving, setSaving] = useState(false);

  const phase = getSessionPhase(record, nowMs);
  const seconds = getCountdownSeconds(record, nowMs);
  const percent = getElapsedPercent(record, nowMs);
  const name = formatFastName(getCategoryLabels(record));

  const handleEndAndSave = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      await endAndSaveFast(record.id);
    } finally {
      setSaving(false);
    }
  }, [saving, endAndSaveFast, record.id]);

  return (
    <View style={styles.card}>
      <View style={styles.pill}>
        <Text style={styles.pillText}>{phaseLabel(phase)}</Text>
      </View>
      <Text style={styles.sessionTitle} numberOfLines={2}>
        {getCategoryLabels(record).join(', ')} · {formatMinutes(record.durationMinutes)}
      </Text>

      <Text
        style={[styles.clock, timerDigits]}
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.3}
        accessibilityRole="timer"
        accessibilityLabel={
          phase === 'goalReached'
            ? `${name}. Goal reached. Zero time remaining.`
            : `${name}. ${formatClockSpoken(seconds)} ${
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
        accessibilityLabel={`${name}, ${Math.round(percent)} percent elapsed`}
      >
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
      <View style={styles.timesRow}>
        <View style={styles.timeBlock}>
          <Text style={styles.timeLabel}>Start</Text>
          <Text style={styles.timeValue}>{formatDateTime(startMs(record), use24Hour)}</Text>
        </View>
        <View style={styles.timeBlock}>
          <Text style={[styles.timeLabel, styles.alignEnd]}>Planned end</Text>
          <Text style={[styles.timeValue, styles.alignEnd]}>
            {formatDateTime(plannedEndMs(record), use24Hour)}
          </Text>
        </View>
      </View>

      {phase !== 'scheduled' && (
        <Pressable
          onPress={() => void handleEndAndSave()}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={`End and save ${name}`}
          style={({ pressed }) => [styles.primaryButton, { opacity: saving ? 0.5 : pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.primaryButtonText}>End & Save</Text>
        </Pressable>
      )}
      <Pressable
        onPress={() => onOpenDetails(record.id)}
        accessibilityRole="button"
        accessibilityLabel={`Details for ${name}`}
        style={({ pressed }) => [styles.ghostButton, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Text style={styles.ghostButtonText}>Fast details</Text>
      </Pressable>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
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
    clock: { color: colors.primary, fontSize: 56, textAlign: 'center', marginTop: 4 },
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
  });
