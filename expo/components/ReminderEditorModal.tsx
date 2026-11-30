import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { X } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { useFasting } from '@/contexts/FastingContext';
import { ReminderDraft, useReminders } from '@/contexts/RemindersContext';
import { layout } from '@/constants/layout';
import {
  CustomReminder,
  MAX_REMINDER_MESSAGE_LENGTH,
  REMINDER_MESSAGE_PRESETS,
  WEEKDAY_LETTERS,
  ReminderRepeat,
  formatHourMinute,
} from '@/utils/customReminders';
import { formatDateTime } from '@/utils/formatDateTime';

interface Props {
  /** Reminder to edit, or null to add a new one. Hidden when `open` is false. */
  open: boolean;
  editing: CustomReminder | null;
  onClose: () => void;
}

const REPEAT_OPTIONS: { value: ReminderRepeat; label: string }[] = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'once', label: 'Just once' },
];

function defaultOnceDate(): Date {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setSeconds(0, 0);
  return d;
}

/** Add or edit a reminder: message, repeat, days and time. Saving is blocked until the form is valid. */
export default function ReminderEditorModal({ open, editing, onClose }: Props) {
  const { colors } = useTheme();
  const { settings } = useFasting();
  const { addReminder, updateReminder } = useReminders();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const use24 = settings.use24HourFormat;

  const [message, setMessage] = useState('');
  const [repeat, setRepeat] = useState<ReminderRepeat>('daily');
  const [weekdays, setWeekdays] = useState<number[]>([2, 3, 4, 5, 6]);
  const [time, setTime] = useState<Date>(() => {
    const d = new Date();
    d.setHours(7, 0, 0, 0);
    return d;
  });
  const [onceAt, setOnceAt] = useState<Date>(defaultOnceDate);
  const [saving, setSaving] = useState(false);
  const [pickerFor, setPickerFor] = useState<'time' | 'once' | null>(null);
  const [androidStage, setAndroidStage] = useState<'date' | 'time' | null>(null);
  const [tempDate, setTempDate] = useState<Date>(new Date());

  // Reset the form whenever the sheet opens for a different reminder.
  useEffect(() => {
    if (!open) return;
    if (editing) {
      setMessage(editing.message);
      setRepeat(editing.repeat);
      setWeekdays(editing.weekdays.length ? editing.weekdays : [2, 3, 4, 5, 6]);
      const t = new Date();
      t.setHours(editing.hour, editing.minute, 0, 0);
      setTime(t);
      setOnceAt(editing.onceAt ? new Date(editing.onceAt) : defaultOnceDate());
    } else {
      setMessage('');
      setRepeat('daily');
      setWeekdays([2, 3, 4, 5, 6]);
      const t = new Date();
      t.setHours(7, 0, 0, 0);
      setTime(t);
      setOnceAt(defaultOnceDate());
    }
    setPickerFor(null);
    setAndroidStage(null);
  }, [open, editing]);

  const toggleWeekday = (weekday: number) => {
    setWeekdays((prev) => (prev.includes(weekday) ? prev.filter((w) => w !== weekday) : [...prev, weekday]));
  };

  const openPicker = (target: 'time' | 'once') => {
    setPickerFor(target);
    setTempDate(target === 'time' ? time : onceAt);
    if (Platform.OS === 'android') {
      setAndroidStage(target === 'once' ? 'date' : 'time');
    }
  };

  const onAndroidChange = (event: DateTimePickerEvent, date?: Date) => {
    if (event.type !== 'set' || !date) {
      setPickerFor(null);
      setAndroidStage(null);
      return;
    }
    if (pickerFor === 'once' && androidStage === 'date') {
      const merged = new Date(onceAt);
      merged.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
      setTempDate(merged);
      setAndroidStage('time');
      return;
    }
    if (pickerFor === 'once') {
      const merged = new Date(tempDate);
      merged.setHours(date.getHours(), date.getMinutes(), 0, 0);
      setOnceAt(merged);
    } else {
      setTime(date);
    }
    setPickerFor(null);
    setAndroidStage(null);
  };

  const confirmIosPicker = () => {
    if (pickerFor === 'once') setOnceAt(tempDate);
    else setTime(tempDate);
    setPickerFor(null);
  };

  const handleSave = async () => {
    if (saving) return;
    const trimmed = message.trim();
    if (!trimmed) {
      Alert.alert('Add a message', 'Choose a preset or type what the reminder should say.');
      return;
    }
    if (repeat === 'weekdays' && weekdays.length === 0) {
      Alert.alert('Pick a day', 'Choose at least one weekday.');
      return;
    }
    if (repeat === 'once' && onceAt.getTime() <= Date.now()) {
      Alert.alert('Pick a time in the future', 'A one-time reminder needs a date and time that has not passed yet.');
      return;
    }

    const draft: ReminderDraft = {
      message: trimmed,
      repeat,
      hour: time.getHours(),
      minute: time.getMinutes(),
      weekdays,
      onceAt: repeat === 'once' ? onceAt.toISOString() : null,
    };

    setSaving(true);
    try {
      const result = editing ? await updateReminder(editing.id, draft) : await addReminder(draft);
      if (!result.ok) {
        const messages: Record<string, [string, string]> = {
          limit: ['Reminder limit reached', 'You can have up to 10 reminders. Delete one to add another.'],
          invalid: ['Check your reminder', 'Please add a message and at least one day.'],
          past: ['Pick a time in the future', 'That time has already passed.'],
          not_found: ['Reminder not found', 'It may have been deleted.'],
        };
        const [title, body] = messages[result.reason] ?? ['Could not save', 'Please try again.'];
        Alert.alert(title, body);
        return;
      }
      if (result.permissionDenied) {
        Alert.alert(
          'Notifications are off',
          'Your reminder was saved but will not alert you. Turn on notifications for Daniel Fast in Settings.',
          [
            { text: 'Not Now', style: 'cancel' },
            { text: 'Open Settings', onPress: () => void Linking.openSettings() },
          ],
        );
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const timeLabel = formatHourMinute(time.getHours(), time.getMinutes(), use24);
  const onceLabel = formatDateTime(onceAt.getTime(), use24);
  const activePreset = REMINDER_MESSAGE_PRESETS.includes(message.trim()) ? message.trim() : null;

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}
      >
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
              {editing ? 'Edit reminder' : 'New reminder'}
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={styles.closeButton}
            >
              <X size={22} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            <Text style={styles.label}>Message</Text>
            <View style={styles.chipRow}>
              {REMINDER_MESSAGE_PRESETS.map((preset) => {
                const selected = activePreset === preset;
                return (
                  <Pressable
                    key={preset}
                    onPress={() => setMessage(preset)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{preset}</Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={message}
              onChangeText={(text) => setMessage(text.slice(0, MAX_REMINDER_MESSAGE_LENGTH))}
              placeholder="Or write your own"
              placeholderTextColor={colors.textMuted}
              maxLength={MAX_REMINDER_MESSAGE_LENGTH}
              returnKeyType="done"
              style={styles.input}
              accessibilityLabel="Reminder message"
            />

            <Text style={styles.label}>Repeat</Text>
            <View style={styles.chipRow}>
              {REPEAT_OPTIONS.map((option) => {
                const selected = repeat === option.value;
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => setRepeat(option.value)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {repeat === 'weekdays' && (
              <View style={styles.dayRow}>
                {WEEKDAY_LETTERS.map((day) => {
                  const selected = weekdays.includes(day.weekday);
                  return (
                    <Pressable
                      key={day.weekday}
                      onPress={() => toggleWeekday(day.weekday)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day.weekday - 1]}
                      style={[styles.dayChip, selected && styles.chipSelected]}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{day.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {repeat === 'once' ? (
              <>
                <Text style={styles.label}>Date and time</Text>
                <Pressable
                  onPress={() => openPicker('once')}
                  accessibilityRole="button"
                  accessibilityLabel={`Date and time ${onceLabel}. Tap to change.`}
                  style={styles.pickerButton}
                >
                  <Text style={styles.pickerButtonText}>{onceLabel}</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.label}>Time</Text>
                <Pressable
                  onPress={() => openPicker('time')}
                  accessibilityRole="button"
                  accessibilityLabel={`Time ${timeLabel}. Tap to change.`}
                  style={styles.pickerButton}
                >
                  <Text style={styles.pickerButtonText}>{timeLabel}</Text>
                </Pressable>
              </>
            )}

            <Pressable
              onPress={() => void handleSave()}
              disabled={saving}
              accessibilityRole="button"
              style={({ pressed }) => [styles.saveButton, { opacity: saving ? 0.5 : pressed ? 0.85 : 1 }]}
            >
              <Text style={styles.saveText}>{editing ? 'Save reminder' : 'Add reminder'}</Text>
            </Pressable>
          </ScrollView>
        </View>

        {Platform.OS === 'ios' && pickerFor !== null && (
          <Modal transparent animationType="slide" visible onRequestClose={() => setPickerFor(null)}>
            <TouchableWithoutFeedback onPress={() => setPickerFor(null)}>
              <View style={[styles.pickerOverlay, { backgroundColor: colors.modalOverlay }]}>
                <TouchableWithoutFeedback>
                  <View style={[styles.pickerSheet, { backgroundColor: colors.background }]}>
                    <View style={styles.pickerHeader}>
                      <Pressable onPress={() => setPickerFor(null)} hitSlop={10} accessibilityRole="button">
                        <Text style={styles.pickerCancel}>Cancel</Text>
                      </Pressable>
                      <Text style={styles.pickerTitle}>{pickerFor === 'once' ? 'Date & time' : 'Time'}</Text>
                      <Pressable onPress={confirmIosPicker} hitSlop={10} accessibilityRole="button">
                        <Text style={styles.pickerDone}>Done</Text>
                      </Pressable>
                    </View>
                    <DateTimePicker
                      value={tempDate}
                      mode={pickerFor === 'once' ? 'datetime' : 'time'}
                      display="spinner"
                      onChange={(_e: unknown, date?: Date) => {
                        if (date) setTempDate(date);
                      }}
                      textColor={colors.text}
                      style={styles.picker}
                    />
                  </View>
                </TouchableWithoutFeedback>
              </View>
            </TouchableWithoutFeedback>
          </Modal>
        )}

        {Platform.OS === 'android' && pickerFor !== null && androidStage !== null && (
          <DateTimePicker
            value={tempDate}
            mode={androidStage}
            display="default"
            onChange={onAndroidChange}
          />
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    sheet: {
      maxHeight: '92%',
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingBottom: 24,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: layout.screenPadding,
      paddingTop: 18,
      paddingBottom: 8,
    },
    title: { fontSize: 20, fontWeight: '700' },
    closeButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    body: { paddingHorizontal: layout.screenPadding, paddingBottom: 16, gap: 10 },
    label: { color: colors.textSecondary, fontSize: 13, fontWeight: '700', marginTop: 8 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: layout.pillRadius,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { color: colors.text, fontSize: 14, fontWeight: '600' },
    chipTextSelected: { color: colors.white },
    dayRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
    dayChip: {
      flex: 1,
      minHeight: 44,
      borderRadius: layout.pillRadius,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    input: {
      minHeight: 48,
      borderRadius: layout.controlRadius,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.inputBackground,
      color: colors.text,
      paddingHorizontal: 14,
      fontSize: 16,
    },
    pickerButton: {
      minHeight: 52,
      borderRadius: layout.controlRadius,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      justifyContent: 'center',
      paddingHorizontal: 14,
    },
    pickerButtonText: { color: colors.text, fontSize: 17, fontWeight: '600' },
    saveButton: {
      minHeight: 52,
      borderRadius: layout.controlRadius,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 12,
    },
    saveText: { color: colors.white, fontSize: 17, fontWeight: '700' },
    pickerOverlay: { flex: 1, justifyContent: 'flex-end' },
    pickerSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 32 },
    pickerHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    pickerTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },
    pickerCancel: { color: colors.textSecondary, fontSize: 17 },
    pickerDone: { color: colors.primary, fontSize: 17, fontWeight: '600' },
    picker: { height: 216 },
  });

