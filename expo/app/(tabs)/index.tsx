import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { router } from 'expo-router';
import { useFasting } from '@/contexts/FastingContext';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { layout } from '@/constants/layout';
import { useNow } from '@/hooks/useNow';
import FastDetailsModal from '@/components/FastDetailsModal';
import GuidedPlanCard from '@/components/GuidedPlanCard';
import DailyVerseCard from '@/components/DailyVerseCard';
import OpenFastCard from '@/components/OpenFastCard';
import { formatHours, getLastSevenDayTotals } from '@/utils/weeklyTotals';

export default function TodayScreen() {
  const { colors } = useTheme();
  const { openFasts, history, settings, isLoading } = useFasting();
  const isFocused = useIsFocused();
  const now = useNow(1000, isFocused);
  const [detailsId, setDetailsId] = useState<string | null>(null);

  const styles = useMemo(() => createStyles(colors), [colors]);

  const weekly = useMemo(() => getLastSevenDayTotals(history, now), [history, now]);
  const weeklyTotal = weekly.reduce((sum, day) => sum + day.hours, 0);
  const weeklyMax = Math.max(1, ...weekly.map((day) => day.hours));
  const weeklySummary = weekly
    .map((day) => `${day.isToday ? 'Today' : day.label} ${formatHours(day.hours)}`)
    .join(', ');

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <DailyVerseCard nowMs={now} />

        {isLoading ? null : openFasts.length > 0 ? (
          <>
            {openFasts.map((record) => (
              <OpenFastCard
                key={record.id}
                record={record}
                nowMs={now}
                use24Hour={settings.use24HourFormat}
                onOpenDetails={setDetailsId}
              />
            ))}
            <Pressable
              onPress={() => router.navigate('/calculator')}
              accessibilityRole="button"
              accessibilityLabel="Start another fast"
              style={({ pressed }) => [styles.secondaryButton, { opacity: pressed ? 0.8 : 1 }]}
            >
              <Text style={styles.secondaryButtonText}>Start another fast</Text>
            </Pressable>
          </>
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

        {openFasts.map((record) => (
          <GuidedPlanCard key={record.id} record={record} nowMs={now} />
        ))}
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
    sessionTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
    primaryButton: {
      minHeight: 52,
      borderRadius: layout.controlRadius,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 6,
    },
    primaryButtonText: { color: colors.white, fontSize: 17, fontWeight: '700' },
    secondaryButton: {
      minHeight: 50,
      borderRadius: layout.controlRadius,
      borderWidth: 1,
      borderColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryButtonText: { color: colors.primary, fontSize: 16, fontWeight: '700' },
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
