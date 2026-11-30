import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';
import { useTheme } from '@/contexts/ThemeContext';
import { layout } from '@/constants/layout';
import { GUIDED_PLAN_LENGTH_DAYS, GuidedPlanState } from '@/hooks/useGuidedPlan';

interface Props {
  plan: GuidedPlanState;
}

/** 21-day plan entry on Today. Daily notes live only on this device. */
export default function GuidedPlanCard({ plan }: Props) {
  const { colors } = useTheme();
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [draft, setDraft] = useState('');

  if (!plan.isLoaded) return null;

  const openCheckIn = () => {
    setDraft(plan.todayNote);
    setCheckInOpen(true);
  };

  const saveCheckIn = () => {
    plan.saveTodayNote(draft);
    setCheckInOpen(false);
  };

  const confirmRestart = () => {
    Alert.alert('Restart the 21-day plan?', 'Day 1 will be today. Your saved notes stay on this device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restart', onPress: plan.restart },
    ]);
  };

  const dayShown = Math.min(Math.max(plan.dayNumber, 1), GUIDED_PLAN_LENGTH_DAYS);
  const progress = plan.started ? Math.min(1, plan.dayNumber / GUIDED_PLAN_LENGTH_DAYS) : 0;

  let title = '21-day Daniel Fast';
  let subtitle = 'Track a day-by-day plan with a private note each day.';
  let actionLabel = 'Begin plan';
  let onAction = plan.start;

  if (plan.started && !plan.finished) {
    title = `Day ${dayShown} of ${GUIDED_PLAN_LENGTH_DAYS}`;
    subtitle = plan.todayNote ? 'Today\u2019s check-in is saved.' : 'Add a note about how today is going.';
    actionLabel = plan.todayNote ? 'Edit check-in' : 'Daily check-in';
    onAction = openCheckIn;
  } else if (plan.finished) {
    title = '21 days complete';
    subtitle = 'You finished the plan. Start again whenever you are ready.';
    actionLabel = 'Restart plan';
    onAction = confirmRestart;
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>

      {plan.started && (
        <View
          style={[styles.track, { backgroundColor: colors.border }]}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Plan progress, day ${dayShown} of ${GUIDED_PLAN_LENGTH_DAYS}`}
        >
          <View style={[styles.fill, { backgroundColor: colors.primary, width: `${progress * 100}%` }]} />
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

      <Modal visible={checkInOpen} animationType="slide" transparent onRequestClose={() => setCheckInOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}
        >
          <View style={[styles.sheet, { backgroundColor: colors.background }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]} accessibilityRole="header">
                Day {dayShown} check-in
              </Text>
              <Pressable
                onPress={() => setCheckInOpen(false)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close check-in"
                style={styles.closeButton}
              >
                <X size={22} color={colors.textSecondary} />
              </Pressable>
            </View>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              multiline
              placeholder="How is today going? Add anything you want to remember."
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text },
              ]}
              accessibilityLabel="Daily note"
              textAlignVertical="top"
            />
            <Text style={[styles.privacy, { color: colors.textMuted }]}>Notes are stored only on this device.</Text>
            <Pressable
              onPress={saveCheckIn}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={[styles.buttonText, { color: colors.white }]}>Save check-in</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: layout.screenPadding,
    paddingBottom: 32,
    gap: 12,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: 20, fontWeight: '700' },
  closeButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  input: {
    minHeight: 140,
    borderRadius: layout.controlRadius,
    borderWidth: 1,
    padding: 14,
    fontSize: 16,
  },
  privacy: { fontSize: 12 },
});
