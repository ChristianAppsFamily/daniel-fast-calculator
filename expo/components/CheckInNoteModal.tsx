import { useEffect, useState } from 'react';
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
import { getPlanDayNumber, useGuidedPlan } from '@/contexts/GuidedPlanContext';
import { layout } from '@/constants/layout';
import { localDateKey, parseDateKey } from '@/utils/fastSession';

interface Props {
  sessionId: string;
  startDateKey: string;
  lengthDays: number;
  /** Local `YYYY-MM-DD`. The modal is hidden when null. */
  dateKey: string | null;
  onClose: () => void;
}

/** Add, edit or delete the daily note for one day of an open Daniel Fast. */
export default function CheckInNoteModal({
  sessionId,
  startDateKey,
  lengthDays,
  dateKey,
  onClose,
}: Props) {
  const { colors } = useTheme();
  const { notesForSession, saveNote } = useGuidedPlan();
  const notes = notesForSession(sessionId);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (dateKey) setDraft(notes[dateKey] ?? '');
    // Only reset the text when a different day is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateKey, sessionId]);

  if (!dateKey) return null;

  const isFuture = dateKey > localDateKey(Date.now());
  const hasSavedNote = !!notes[dateKey];
  const dayNumber = getPlanDayNumber(startDateKey, parseDateKey(dateKey).getTime());
  const insidePlan = dayNumber >= 1 && dayNumber <= lengthDays;
  const dateLabel = parseDateKey(dateKey).toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const handleSave = () => {
    if (isFuture) return;
    saveNote(sessionId, dateKey, draft);
    onClose();
  };

  const handleDelete = () => {
    Alert.alert('Delete this note?', 'The note for this day will be removed from this device.', [
      { text: 'Keep Note', style: 'cancel' },
      {
        text: 'Delete Note',
        style: 'destructive',
        onPress: () => {
          saveNote(sessionId, dateKey, '');
          onClose();
        },
      },
    ]);
  };

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}
      >
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
                Daily Fasting Notes
              </Text>
              {insidePlan && (
                <Text style={[styles.line, { color: colors.primary }]}>{`Day ${dayNumber} of ${lengthDays}`}</Text>
              )}
              <Text style={[styles.date, { color: colors.textSecondary }]}>{dateLabel}</Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close note"
              style={styles.closeButton}
            >
              <X size={22} color={colors.textSecondary} />
            </Pressable>
          </View>

          {isFuture ? (
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              You can add a note once this day arrives.
            </Text>
          ) : (
            <>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                multiline
                placeholder="How is your fast going today? Add anything you want to remember."
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text },
                ]}
                accessibilityLabel="Fasting note"
                textAlignVertical="top"
              />
              <Text style={[styles.hint, { color: colors.textMuted }]}>Notes are stored only on this device.</Text>
              <Pressable
                onPress={handleSave}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.saveButton,
                  { backgroundColor: colors.note, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Text style={[styles.saveText, { color: colors.white }]}>Save note</Text>
              </Pressable>
              {hasSavedNote && (
                <Pressable
                  onPress={handleDelete}
                  accessibilityRole="button"
                  style={[styles.deleteButton, { borderColor: colors.error, backgroundColor: colors.errorBackground }]}
                >
                  <Text style={[styles.deleteText, { color: colors.error }]}>Delete note</Text>
                </Pressable>
              )}
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: layout.screenPadding,
    paddingBottom: 32,
    gap: 12,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  headerText: { flex: 1, gap: 2 },
  title: { fontSize: 20, fontWeight: '700' },
  date: { fontSize: 14 },
  line: { fontSize: 15, fontWeight: '700' },
  closeButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  input: {
    minHeight: 140,
    borderRadius: layout.controlRadius,
    borderWidth: 1,
    padding: 14,
    fontSize: 16,
  },
  hint: { fontSize: 13 },
  saveButton: {
    minHeight: 50,
    borderRadius: layout.controlRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { fontSize: 16, fontWeight: '700' },
  deleteButton: {
    minHeight: 46,
    borderRadius: layout.controlRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { fontSize: 15, fontWeight: '600' },
});
