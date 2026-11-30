import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFasting } from '@/contexts/FastingContext';
import { useTheme } from '@/contexts/ThemeContext';
import { layout } from '@/constants/layout';
import {
  CategoryConflict,
  formatFastName,
  getCategoryLabels,
  getSessionPhase,
  isOpenSession,
  plannedEndMs,
} from '@/utils/fastSession';
import { formatDateTime } from '@/utils/formatDateTime';

interface Props {
  /** The conflicts found for the fast the user is trying to start. Hidden when null or empty. */
  conflicts: CategoryConflict[] | null;
  /** Every conflicting fast has been ended or deleted, so the pending fast can continue. */
  onResolved: () => void;
  onCancel: () => void;
}

/**
 * Shown when a new fast shares a category with a fast that is already open.
 * The user can End & Save or Delete each conflicting fast here; once none remain, the
 * caller continues with the fast the user originally asked for.
 */
export default function FastConflictModal({ conflicts, onResolved, onCancel }: Props) {
  const { colors } = useTheme();
  const { history, settings, endAndSaveFast, deleteFast } = useFasting();
  const [busyId, setBusyId] = useState<string | null>(null);
  const resolvedRef = useRef(false);

  const visible = !!conflicts && conflicts.length > 0;
  const use24 = settings.use24HourFormat;

  // Use the live record so a fast ended elsewhere drops out of the list.
  const remaining = useMemo(() => {
    if (!conflicts) return [];
    return conflicts
      .map((conflict) => ({
        categories: conflict.categories,
        record: history.find((r) => r.id === conflict.record.id && isOpenSession(r)) ?? null,
      }))
      .filter((entry): entry is { categories: string[]; record: NonNullable<typeof entry.record> } => !!entry.record);
  }, [conflicts, history]);

  useEffect(() => {
    if (!visible) {
      resolvedRef.current = false;
      return;
    }
    if (remaining.length === 0 && !resolvedRef.current) {
      resolvedRef.current = true;
      onResolved();
    }
  }, [visible, remaining.length, onResolved]);

  const sharedNames = Array.from(new Set(remaining.flatMap((entry) => entry.categories)));
  const sharedText = sharedNames.length > 0 ? sharedNames.join(' and ') : 'this';

  const handleEnd = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await endAndSaveFast(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await deleteFast(id);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal visible={visible && remaining.length > 0} animationType="fade" transparent onRequestClose={onCancel}>
      <View style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}>
        <View style={[styles.card, { backgroundColor: colors.background }]}>
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            You are already fasting from {sharedText}
          </Text>
          <Text style={[styles.message, { color: colors.textSecondary }]}>
            End & Save or delete {remaining.length > 1 ? 'those fasts' : 'that fast'} before starting another{' '}
            {formatFastName(sharedNames)}. Your new fast starts as soon as you choose.
          </Text>

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {remaining.map(({ record, categories }) => {
              const phase = getSessionPhase(record, Date.now());
              const canEnd = phase !== 'scheduled';
              const busy = busyId === record.id;
              return (
                <View
                  key={record.id}
                  style={[styles.fastCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Text style={[styles.fastTitle, { color: colors.text }]}>
                    {formatFastName(getCategoryLabels(record))}
                  </Text>
                  <Text style={[styles.fastMeta, { color: colors.textSecondary }]}>
                    {phase === 'scheduled' ? 'Scheduled' : phase === 'goalReached' ? 'Goal reached' : 'Active'} · Ends{' '}
                    {formatDateTime(plannedEndMs(record), use24)}
                  </Text>
                  <Text style={[styles.fastMeta, { color: colors.textSecondary }]}>
                    Shared: {categories.join(', ')}
                  </Text>
                  {canEnd && (
                    <Pressable
                      onPress={() => void handleEnd(record.id)}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={`End and save the ${formatFastName(getCategoryLabels(record))}`}
                      style={({ pressed }) => [
                        styles.primaryButton,
                        { backgroundColor: colors.primary, opacity: busy ? 0.5 : pressed ? 0.85 : 1 },
                      ]}
                    >
                      <Text style={[styles.primaryText, { color: colors.white }]}>End & Save</Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() => void handleDelete(record.id)}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete the ${formatFastName(getCategoryLabels(record))}`}
                    style={[
                      styles.deleteButton,
                      { borderColor: colors.error, backgroundColor: colors.errorBackground, opacity: busy ? 0.5 : 1 },
                    ]}
                  >
                    <Text style={[styles.deleteText, { color: colors.error }]}>Delete fast</Text>
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>

          <Pressable
            onPress={onCancel}
            accessibilityRole="button"
            accessibilityLabel="Go back without starting a new fast"
            style={styles.backButton}
          >
            <Text style={[styles.backText, { color: colors.textSecondary }]}>Back</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '85%',
    borderRadius: 24,
    padding: 20,
    gap: 10,
  },
  title: { fontSize: 19, fontWeight: '700' },
  message: { fontSize: 15, lineHeight: 22 },
  list: { flexGrow: 0 },
  listContent: { gap: 10, paddingVertical: 4 },
  fastCard: {
    borderRadius: layout.controlRadius,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 6,
  },
  fastTitle: { fontSize: 16, fontWeight: '700' },
  fastMeta: { fontSize: 13, lineHeight: 18 },
  primaryButton: {
    minHeight: 48,
    borderRadius: layout.controlRadius,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryText: { fontSize: 16, fontWeight: '700' },
  deleteButton: {
    minHeight: 46,
    borderRadius: layout.controlRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { fontSize: 15, fontWeight: '600' },
  backButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: 16, fontWeight: '600' },
});
