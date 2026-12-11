import { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Repeat2, Trash2 } from 'lucide-react-native';
import { useFasting } from '@/contexts/FastingContext';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { layout } from '@/constants/layout';
import FastDetailsModal from '@/components/FastDetailsModal';
import { onFastingTabFocused, onStartNewFastFromFastingScreen } from '@/components/AdManager';
import {
  formatMinutes,
  getActualMinutes,
  getCategoryLabels,
  getDanielDayProgress,
  getEffectiveEndMs,
  startMs,
} from '@/utils/fastSession';
import { formatDateTime } from '@/utils/formatDateTime';
import type { FastingRecord } from '@/types/fasting';

export default function HistoryScreen() {
  const { colors } = useTheme();
  const { openFasts, pastFasts, settings, clearHistory, beginRepeatingFast, isLoading } = useFasting();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const use24 = settings.use24HourFormat;

  useFocusEffect(
    useCallback(() => {
      void onFastingTabFocused();
    }, []),
  );

  const handleRepeat = useCallback(
    (record: FastingRecord) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      beginRepeatingFast(record.id);
      void onStartNewFastFromFastingScreen();
      router.navigate('/calculator');
    },
    [beginRepeatingFast],
  );

  const handleClear = useCallback(() => {
    Alert.alert(
      'Clear saved fasts?',
      'This permanently removes every saved fast from this device. Fasts in progress are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear All', style: 'destructive', onPress: () => void clearHistory() },
      ],
    );
  }, [clearHistory]);

  const renderItem = useCallback(
    ({ item }: { item: FastingRecord }) => {
      const cancelled = item.status === 'cancelled';
      const actual = getActualMinutes(item);
      const goalMet = !cancelled && actual >= item.durationMinutes;
      return (
        <View style={styles.item}>
          <Pressable
            onPress={() => setDetailsId(item.id)}
            accessibilityRole="button"
            accessibilityLabel={`Details for ${getCategoryLabels(item).join(', ')} fast`}
            style={({ pressed }) => [styles.itemMain, { opacity: pressed ? 0.8 : 1 }]}
          >
            <View style={styles.itemHeader}>
              <Text style={styles.itemTitle} numberOfLines={1}>
                {getCategoryLabels(item).join(', ')}
              </Text>
              <View style={[styles.badge, cancelled && styles.badgeMuted]}>
                <Text style={[styles.badgeText, cancelled && styles.badgeTextMuted]}>
                  {cancelled ? 'Cancelled' : goalMet ? 'Goal met' : 'Saved early'}
                </Text>
              </View>
            </View>
            <Text style={styles.duration}>
              {cancelled ? `Planned ${formatMinutes(item.durationMinutes)}` : formatMinutes(actual)}
              {!cancelled && actual !== item.durationMinutes ? (
                <Text style={styles.goalText}>{`  of ${formatMinutes(item.durationMinutes)} goal`}</Text>
              ) : null}
            </Text>
            {(() => {
              const progress = getDanielDayProgress(item);
              if (!progress || cancelled) return null;
              return (
                <Text style={styles.danielDays}>
                  {`Completed ${progress.x} of ${progress.y} days`}
                </Text>
              );
            })()}
            <Text style={styles.time}>
              {formatDateTime(startMs(item), use24)} {'\u2192'} {formatDateTime(getEffectiveEndMs(item), use24)}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleRepeat(item)}
            accessibilityRole="button"
            accessibilityLabel="Repeat this fast"
            style={({ pressed }) => [styles.repeatButton, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Repeat2 size={18} color={colors.primary} />
            <Text style={styles.repeatText}>Repeat</Text>
          </Pressable>
        </View>
      );
    },
    [styles, colors.primary, use24, handleRepeat],
  );

  const header = (
    <View style={styles.headerWrap}>
      {openFasts.length > 0 && (
        <Pressable
          onPress={() => router.navigate('/')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.openCard, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={styles.openTitle}>
            {openFasts.length === 1 ? 'A fast is in progress' : `${openFasts.length} fasts in progress`}
          </Text>
          <Text style={styles.openText}>
            They appear here after you End & Save them. Tap to view them on Today.
          </Text>
        </Pressable>
      )}
      {pastFasts.length > 0 && (
        <View style={styles.summaryRow}>
          <Text style={styles.summaryText}>
            {pastFasts.length} saved {pastFasts.length === 1 ? 'fast' : 'fasts'}
          </Text>
          <Pressable
            onPress={handleClear}
            accessibilityRole="button"
            accessibilityLabel="Clear saved fasts"
            style={styles.clearButton}
          >
            <Trash2 size={16} color={colors.error} />
            <Text style={styles.clearText}>Clear all</Text>
          </Pressable>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={pastFasts}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          isLoading ? null : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No saved fasts yet</Text>
              <Text style={styles.emptyText}>
                When you End & Save a fast it is logged here with the time you actually fasted.
              </Text>
              <Pressable
                onPress={() => router.navigate('/calculator')}
                accessibilityRole="button"
                style={({ pressed }) => [styles.startButton, { opacity: pressed ? 0.85 : 1 }]}
              >
                <Text style={styles.startButtonText}>Plan a fast</Text>
              </Pressable>
            </View>
          )
        }
      />
      <FastDetailsModal recordId={detailsId} onClose={() => setDetailsId(null)} />
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    list: { padding: layout.screenPadding, paddingBottom: 32, gap: 12 },
    headerWrap: { gap: 12, marginBottom: 4 },
    openCard: {
      backgroundColor: colors.primaryLight,
      borderRadius: layout.cardRadius,
      padding: 16,
      gap: 4,
    },
    openTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    openText: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
    summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    summaryText: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
    clearButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
    clearText: { color: colors.error, fontSize: 14, fontWeight: '600' },
    item: {
      backgroundColor: colors.surface,
      borderRadius: layout.cardRadius,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    itemMain: { padding: 16, gap: 6 },
    itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    itemTitle: { color: colors.text, fontSize: 16, fontWeight: '700', flex: 1 },
    badge: {
      backgroundColor: colors.primaryLight,
      borderRadius: layout.pillRadius,
      paddingHorizontal: 10,
      paddingVertical: 3,
    },
    badgeMuted: { backgroundColor: colors.border },
    badgeText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
    badgeTextMuted: { color: colors.textSecondary },
    duration: { color: colors.text, fontSize: 24, fontWeight: '800' },
    goalText: { color: colors.textSecondary, fontSize: 14, fontWeight: '500' },
    danielDays: { color: colors.primary, fontSize: 15, fontWeight: '700' },
    time: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
    repeatButton: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    repeatText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
    emptyCard: {
      backgroundColor: colors.surface,
      borderRadius: layout.cardRadius,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: 20,
      gap: 10,
    },
    emptyTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
    emptyText: { color: colors.textSecondary, fontSize: 15, lineHeight: 22 },
    startButton: {
      minHeight: 48,
      borderRadius: layout.controlRadius,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    startButtonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  });
