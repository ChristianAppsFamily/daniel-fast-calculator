import { useCallback, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Bell, BellOff, Pencil, Share2, Trash2, X } from 'lucide-react-native';
import { useFasting } from '@/contexts/FastingContext';
import { useTheme } from '@/contexts/ThemeContext';
import { layout } from '@/constants/layout';
import {
  formatFastName,
  formatMinutes,
  getActualMinutes,
  getCategoryLabels,
  getDanielDayProgress,
  getEffectiveEndMs,
  getSessionPhase,
  isOpenSession,
  plannedEndMs,
  startMs,
} from '@/utils/fastSession';
import { formatDateTime } from '@/utils/formatDateTime';
import type { FastingRecord, SessionPhase } from '@/types/fasting';

interface Props {
  recordId: string | null;
  onClose: () => void;
}

function statusLabel(record: FastingRecord, phase: SessionPhase): string {
  if (record.status === 'completed') return 'Completed';
  if (record.status === 'cancelled') return 'Cancelled';
  switch (phase) {
    case 'scheduled':
      return 'Scheduled';
    case 'active':
      return 'Active';
    case 'goalReached':
      return 'Goal reached';
    default: {
      const exhaustive: never = phase;
      return exhaustive;
    }
  }
}

/**
 * Shared by Today, Calendar and History so every entry point offers the same
 * Edit, End & Save and Delete actions.
 */
export default function FastDetailsModal({ recordId, onClose }: Props) {
  const { colors } = useTheme();
  const {
    history,
    settings,
    endAndSaveFast,
    deleteFast,
    setSessionReminder,
    beginEditingFast,
  } = useFasting();
  const [busy, setBusy] = useState(false);

  const record = recordId ? history.find((r) => r.id === recordId) ?? null : null;
  const use24 = settings.use24HourFormat;

  const handleEdit = useCallback(() => {
    if (!record) return;
    beginEditingFast(record.id);
    onClose();
    router.navigate('/calculator');
  }, [record, beginEditingFast, onClose]);

  const handleEndAndSave = useCallback(async () => {
    if (!record || busy) return;
    setBusy(true);
    try {
      await endAndSaveFast(record.id);
      onClose();
    } finally {
      setBusy(false);
    }
  }, [record, busy, endAndSaveFast, onClose]);

  const handleDelete = useCallback(() => {
    if (!record) return;
    const open = isOpenSession(record);
    Alert.alert(
      'Delete this fast?',
      open
        ? 'This removes the fast and its reminder. It will not be saved to your history.'
        : 'This removes the fast from your history and calendar.',
      [
        { text: 'Keep Fast', style: 'cancel' },
        {
          text: 'Delete Fast',
          style: 'destructive',
          onPress: () => {
            void deleteFast(record.id);
            onClose();
          },
        },
      ],
    );
  }, [record, deleteFast, onClose]);

  const handleReminderToggle = useCallback(
    async (enabled: boolean) => {
      if (!record) return;
      const outcome = await setSessionReminder(record.id, enabled);
      if (outcome?.status === 'denied') {
        Alert.alert(
          'Notifications are off',
          'Turn on notifications for Daniel Fast in Settings to get a reminder when your goal is reached.',
          [
            { text: 'Not Now', style: 'cancel' },
            { text: 'Open Settings', onPress: () => void Linking.openSettings() },
          ],
        );
      }
    },
    [record, setSessionReminder],
  );

  const handleShare = useCallback(async () => {
    if (!record) return;
    const name = formatFastName(getCategoryLabels(record));
    const saved = !isOpenSession(record);
    const duration = formatMinutes(saved ? getActualMinutes(record) : record.durationMinutes);
    try {
      await Share.share({
        message: saved
          ? `I completed a ${name} for ${duration} with Daniel Fast Calculator.`
          : `I'm doing a ${name} for ${duration}. Ends ${formatDateTime(plannedEndMs(record), use24)}.`,
      });
    } catch {
      // User dismissed the share sheet.
    }
  }, [record, use24]);

  const visible = !!record;
  const open = record ? isOpenSession(record) : false;
  const phase = record ? getSessionPhase(record, Date.now()) : 'active';
  const canEndAndSave = open && phase !== 'scheduled';
  const reminderOn = !!record?.reminderSet;
  const reminderWanted = record?.reminderPreference ?? reminderOn;

  const danielProgress = record ? getDanielDayProgress(record) : null;
  const rows: { label: string; value: string }[] = record
    ? [
        { label: 'Status', value: statusLabel(record, phase) },
        { label: 'Fasting from', value: getCategoryLabels(record).join(', ') },
        { label: 'Start', value: formatDateTime(startMs(record), use24) },
        {
          label: open ? 'Planned end' : 'Goal end',
          value: formatDateTime(plannedEndMs(record), use24),
        },
        ...(record.status === 'completed'
          ? [
              { label: 'Ended', value: formatDateTime(getEffectiveEndMs(record), use24) },
              { label: 'Actual duration', value: formatMinutes(getActualMinutes(record)) },
              ...(danielProgress
                ? [
                    {
                      label: 'Days completed',
                      value: `Completed ${danielProgress.x} of ${danielProgress.y} days`,
                    },
                  ]
                : []),
            ]
          : []),
        { label: 'Planned duration', value: formatMinutes(record.durationMinutes) },
      ]
    : [];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}>
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: colors.text }]} accessibilityRole="header">
              Fast details
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close details"
              style={styles.iconButton}
            >
              <X size={22} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.sheetBody}>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {rows.map((row, index) => (
                <View
                  key={row.label}
                  style={[
                    styles.row,
                    index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                  ]}
                >
                  <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>{row.label}</Text>
                  <Text style={[styles.rowValue, { color: colors.text }]}>{row.value}</Text>
                </View>
              ))}
            </View>

            {open && (
              <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.reminderRow}>
                  {reminderOn ? (
                    <Bell size={20} color={colors.primary} />
                  ) : (
                    <BellOff size={20} color={colors.textMuted} />
                  )}
                  <View style={styles.reminderText}>
                    <Text style={[styles.rowValueLeft, { color: colors.text }]}>Goal reminder</Text>
                    <Text style={[styles.reminderHint, { color: colors.textSecondary }]}>
                      {reminderOn
                        ? record
                          ? `Scheduled for ${formatDateTime(plannedEndMs(record), use24)}`
                          : ''
                        : reminderWanted
                          ? 'Not scheduled. Check notification permission.'
                          : 'Off'}
                    </Text>
                  </View>
                  <Switch
                    value={reminderOn || !!reminderWanted}
                    onValueChange={(value) => void handleReminderToggle(value)}
                    trackColor={{ false: colors.border, true: colors.primary }}
                    thumbColor={colors.white}
                    accessibilityLabel="Goal reminder"
                  />
                </View>
              </View>
            )}

            <View style={styles.actions}>
              {canEndAndSave && (
                <Pressable
                  onPress={() => void handleEndAndSave()}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel="End and save fast"
                  style={({ pressed }) => [
                    styles.primaryButton,
                    { backgroundColor: colors.primary, opacity: busy ? 0.5 : pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={[styles.primaryButtonText, { color: colors.white }]}>End & Save</Text>
                </Pressable>
              )}
              {open && (
                <Pressable
                  onPress={handleEdit}
                  accessibilityRole="button"
                  accessibilityLabel="Edit fast"
                  style={[styles.secondaryButton, { borderColor: colors.border, backgroundColor: colors.surface }]}
                >
                  <Pencil size={18} color={colors.text} />
                  <Text style={[styles.secondaryButtonText, { color: colors.text }]}>Edit</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => void handleShare()}
                accessibilityRole="button"
                accessibilityLabel="Share fast"
                style={[styles.secondaryButton, { borderColor: colors.border, backgroundColor: colors.surface }]}
              >
                <Share2 size={18} color={colors.text} />
                <Text style={[styles.secondaryButtonText, { color: colors.text }]}>Share</Text>
              </Pressable>
              <Pressable
                onPress={handleDelete}
                accessibilityRole="button"
                accessibilityLabel="Delete fast"
                style={[styles.secondaryButton, { borderColor: colors.error, backgroundColor: colors.errorBackground }]}
              >
                <Trash2 size={18} color={colors.error} />
                <Text style={[styles.secondaryButtonText, { color: colors.error }]}>Delete Fast</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.screenPadding,
    paddingTop: 18,
    paddingBottom: 8,
  },
  sheetTitle: { fontSize: 20, fontWeight: '700' },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  sheetBody: { paddingHorizontal: layout.screenPadding, paddingBottom: 12, gap: 14 },
  card: {
    borderRadius: layout.cardRadius,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
    paddingVertical: 12,
  },
  rowLabel: { fontSize: 14, flexShrink: 0 },
  rowValue: { fontSize: 15, fontWeight: '600', flex: 1, textAlign: 'right' },
  rowValueLeft: { fontSize: 15, fontWeight: '600' },
  reminderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  reminderText: { flex: 1 },
  reminderHint: { fontSize: 13, marginTop: 2 },
  actions: { gap: 10 },
  primaryButton: {
    minHeight: 52,
    borderRadius: layout.controlRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { fontSize: 17, fontWeight: '700' },
  secondaryButton: {
    minHeight: 48,
    borderRadius: layout.controlRadius,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: { fontSize: 16, fontWeight: '600' },
});
