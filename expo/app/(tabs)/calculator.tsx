import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Alert,
  InputAccessoryView,
  Keyboard,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Plus, X } from 'lucide-react-native';
import { useFasting, SessionInput } from '@/contexts/FastingContext';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { layout } from '@/constants/layout';
import { useNow } from '@/hooks/useNow';
import { playStartSound } from '@/utils/sounds';
import { formatDateTime } from '@/utils/formatDateTime';
import { MINUTE_MS, formatMinutes } from '@/utils/fastSession';
import { ReminderOutcome } from '@/utils/fastReminders';
import { FAST_PRESETS, FASTING_TYPES, FastingType } from '@/types/fasting';

const INPUT_ACCESSORY_ID = 'durationInputAccessory';
const MINUTE_PRESETS = [0, 15, 30, 45];
const START_TOLERANCE_MS = 60 * 1000;

function splitFastingFrom(fastingFrom: string[]): { standard: FastingType[]; custom: string[] } {
  const standard = fastingFrom.filter((t) => !t.startsWith('Other: ')) as FastingType[];
  const custom = fastingFrom.filter((t) => t.startsWith('Other: ')).map((t) => t.replace(/^Other:\s*/, ''));
  if (custom.length > 0 && !standard.includes('Other')) standard.push('Other');
  return { standard: standard.length ? standard : ['Food'], custom };
}

export default function CalculatorScreen() {
  const { colors } = useTheme();
  const {
    settings,
    openFast,
    calculatorDraft,
    clearCalculatorDraft,
    createSession,
    updateSession,
    beginEditingFast,
  } = useFasting();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const now = useNow(15000);
  const use24 = settings.use24HourFormat;

  // `null` means "starts now", resolved at the moment of commit so it never goes stale.
  const [customStart, setCustomStart] = useState<Date | null>(null);
  const [hours, setHours] = useState('16');
  const [minutes, setMinutes] = useState('0');
  const [selectedTypes, setSelectedTypes] = useState<FastingType[]>(['Food']);
  const [customTypes, setCustomTypes] = useState<string[]>([]);
  const [customTypeInput, setCustomTypeInput] = useState('');
  const [reminderPreference, setReminderPreference] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const commitLock = useRef(false);

  const [showPicker, setShowPicker] = useState(false);
  const [showAndroidTime, setShowAndroidTime] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());

  // Apply drafts handed over from Today, Calendar or History. Nothing is saved until the user commits.
  useEffect(() => {
    if (!calculatorDraft) return;
    const { standard, custom } = splitFastingFrom(calculatorDraft.fastingFrom);
    setSelectedTypes(standard);
    setCustomTypes(custom);
    setHours(Math.floor(calculatorDraft.durationMinutes / 60).toString());
    setMinutes((calculatorDraft.durationMinutes % 60).toString());
    setReminderPreference(calculatorDraft.reminderPreference);
    if (calculatorDraft.mode === 'edit') {
      setEditingId(calculatorDraft.sessionId ?? null);
      setCustomStart(new Date(calculatorDraft.startTime));
    } else {
      setEditingId(null);
      setCustomStart(null);
    }
    clearCalculatorDraft();
  }, [calculatorDraft, clearCalculatorDraft]);

  // If the session being edited was ended or deleted elsewhere, drop back to a new-fast form.
  useEffect(() => {
    if (editingId && openFast?.id !== editingId) {
      setEditingId(null);
      setCustomStart(null);
    }
  }, [editingId, openFast?.id]);

  const durationMinutes = (parseInt(hours, 10) || 0) * 60 + (parseInt(minutes, 10) || 0);
  const effectiveStart = customStart ?? new Date(now);
  const effectiveEnd = new Date(effectiveStart.getTime() + durationMinutes * MINUTE_MS);
  const startsInFuture = effectiveStart.getTime() > now + START_TOLERANCE_MS;
  const blockedByOpenFast = !!openFast && !editingId;

  const fastingFrom = useMemo(
    () =>
      selectedTypes.includes('Other')
        ? [...selectedTypes.filter((t) => t !== 'Other'), ...customTypes.map((c) => `Other: ${c}`)]
        : [...selectedTypes],
    [selectedTypes, customTypes],
  );

  const selectPreset = useCallback((presetHours: number, presetMinutes: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setHours(presetHours.toString());
    setMinutes(presetMinutes.toString());
  }, []);

  const toggleType = useCallback((type: FastingType) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedTypes((prev) => (prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]));
  }, []);

  const addCustomType = useCallback(() => {
    const trimmed = customTypeInput.trim();
    if (!trimmed) return;
    setCustomTypes((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
    setCustomTypeInput('');
  }, [customTypeInput]);

  const adjustStart = useCallback(
    (deltaMinutes: number) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const base = customStart ?? new Date();
      setCustomStart(new Date(base.getTime() + deltaMinutes * MINUTE_MS));
    },
    [customStart],
  );

  const openPicker = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTempDate(customStart ?? new Date());
    setShowPicker(true);
  }, [customStart]);

  const handleIosChange = useCallback((_event: unknown, date?: Date) => {
    if (date) setTempDate(date);
  }, []);

  const confirmIosPicker = useCallback(() => {
    setCustomStart(tempDate);
    setShowPicker(false);
  }, [tempDate]);

  const handleAndroidDate = useCallback((event: DateTimePickerEvent, date?: Date) => {
    setShowPicker(false);
    if (event.type === 'set' && date) {
      setTempDate(date);
      setShowAndroidTime(true);
    }
  }, []);

  const handleAndroidTime = useCallback((event: DateTimePickerEvent, date?: Date) => {
    setShowAndroidTime(false);
    if (event.type === 'set' && date) setCustomStart(date);
  }, []);

  const resetForm = useCallback(() => {
    setEditingId(null);
    setCustomStart(null);
  }, []);

  const reportReminder = useCallback((outcome: ReminderOutcome | null) => {
    if (outcome?.status === 'denied') {
      Alert.alert(
        'Notifications are off',
        'Your fast was saved without a reminder. Turn on notifications for Daniel Fast in Settings to be reminded when your goal is reached.',
        [
          { text: 'Not Now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        ],
      );
    }
  }, []);

  const handleCommit = useCallback(async () => {
    if (commitLock.current) return;
    if (durationMinutes <= 0) {
      Alert.alert('Invalid Duration', 'Please enter a valid fasting duration.');
      return;
    }
    if (fastingFrom.length === 0) {
      Alert.alert('Missing Type', 'Please select at least one thing to fast from.');
      return;
    }
    if (selectedTypes.includes('Other') && customTypes.length === 0) {
      Alert.alert('Missing Custom Type', 'Please add at least one custom fasting type.');
      return;
    }

    commitLock.current = true;
    setCommitting(true);
    try {
      const input: SessionInput = {
        startTime: customStart ?? new Date(),
        durationMinutes,
        fastingFrom,
        customFastingTypes: selectedTypes.includes('Other') ? customTypes : undefined,
        reminderPreference,
      };

      if (editingId) {
        const result = await updateSession(editingId, input);
        if (!result.ok) {
          Alert.alert('Could not save changes', 'This fast is no longer open.');
          resetForm();
          return;
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        reportReminder(result.reminder);
      } else {
        const result = await createSession(input);
        if (!result.ok) {
          Alert.alert(
            result.reason === 'open_session_exists' ? 'You already have a fast' : 'Invalid fast',
            result.reason === 'open_session_exists'
              ? 'Edit your current fast or End & Save it before starting another.'
              : 'Please check the start time and duration.',
          );
          return;
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        playStartSound();
        reportReminder(result.reminder);
      }
      resetForm();
      router.navigate('/');
    } finally {
      commitLock.current = false;
      setCommitting(false);
    }
  }, [
    durationMinutes,
    fastingFrom,
    selectedTypes,
    customTypes,
    customStart,
    reminderPreference,
    editingId,
    updateSession,
    createSession,
    reportReminder,
    resetForm,
  ]);

  const commitLabel = editingId ? 'Save changes' : startsInFuture ? 'Schedule fast' : 'Start fast';
  const commitDisabled = committing || blockedByOpenFast || durationMinutes <= 0;

  return (
    <View style={styles.container}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {editingId && (
            <View style={styles.editBanner}>
              <Text style={styles.editBannerText}>Editing your current fast</Text>
              <Pressable
                onPress={resetForm}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Stop editing"
              >
                <Text style={styles.editBannerAction}>Stop editing</Text>
              </Pressable>
            </View>
          )}

          {blockedByOpenFast && (
            <View style={styles.notice}>
              <Text style={styles.noticeTitle}>You have a fast in progress</Text>
              <Text style={styles.noticeText}>
                Only one fast can be open at a time. Edit it here, or End & Save it on Today first.
              </Text>
              <Pressable
                onPress={() => openFast && beginEditingFast(openFast.id)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.noticeButton, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={styles.noticeButtonText}>Edit current fast</Text>
              </Pressable>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.cardTitle} accessibilityRole="header">
              Fasting from
            </Text>
            <View style={styles.chipRow}>
              {FASTING_TYPES.map((type) => {
                const selected = selectedTypes.includes(type);
                return (
                  <Pressable
                    key={type}
                    onPress={() => toggleType(type)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{type}</Text>
                  </Pressable>
                );
              })}
            </View>
            {selectedTypes.includes('Other') && (
              <View style={styles.customBlock}>
                <View style={styles.customInputRow}>
                  <TextInput
                    style={styles.customInput}
                    value={customTypeInput}
                    onChangeText={setCustomTypeInput}
                    placeholder="Something else you are fasting from"
                    placeholderTextColor={colors.textMuted}
                    returnKeyType="done"
                    onSubmitEditing={addCustomType}
                    accessibilityLabel="Custom fasting type"
                  />
                  <Pressable
                    onPress={addCustomType}
                    accessibilityRole="button"
                    accessibilityLabel="Add custom type"
                    style={styles.addButton}
                  >
                    <Plus size={20} color={colors.white} />
                  </Pressable>
                </View>
                <View style={styles.chipRow}>
                  {customTypes.map((custom) => (
                    <Pressable
                      key={custom}
                      onPress={() => setCustomTypes((prev) => prev.filter((c) => c !== custom))}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${custom}`}
                      style={[styles.chip, styles.chipSelected, styles.customChip]}
                    >
                      <Text style={[styles.chipText, styles.chipTextSelected]}>{custom}</Text>
                      <X size={14} color={colors.white} />
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle} accessibilityRole="header">
              Start
            </Text>
            <Pressable
              onPress={openPicker}
              accessibilityRole="button"
              accessibilityLabel={`Start time ${formatDateTime(effectiveStart.getTime(), use24)}. Tap to change.`}
              style={styles.timeButton}
            >
              <Text style={styles.timeButtonText}>
                {customStart ? formatDateTime(customStart.getTime(), use24) : 'Now'}
              </Text>
              <Text style={styles.timeButtonHint}>Change</Text>
            </Pressable>
            <View style={styles.chipRow}>
              {[
                { label: '-1h', delta: -60 },
                { label: '-30m', delta: -30 },
                { label: '+30m', delta: 30 },
                { label: '+1h', delta: 60 },
              ].map((adjust) => (
                <Pressable
                  key={adjust.label}
                  onPress={() => adjustStart(adjust.delta)}
                  accessibilityRole="button"
                  accessibilityLabel={`Move start ${adjust.label}`}
                  style={styles.chip}
                >
                  <Text style={styles.chipText}>{adjust.label}</Text>
                </Pressable>
              ))}
              <Pressable
                onPress={() => setCustomStart(null)}
                accessibilityRole="button"
                accessibilityLabel="Start now"
                style={[styles.chip, !customStart && styles.chipSelected]}
              >
                <Text style={[styles.chipText, !customStart && styles.chipTextSelected]}>Now</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle} accessibilityRole="header">
              Goal
            </Text>
            <View style={styles.chipRow}>
              {FAST_PRESETS.map((preset) => {
                const selected = durationMinutes === preset.hours * 60 + preset.minutes;
                return (
                  <Pressable
                    key={preset.label}
                    onPress={() => selectPreset(preset.hours, preset.minutes)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{preset.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.durationRow}>
              <View style={styles.durationField}>
                <TextInput
                  style={styles.durationInput}
                  value={hours}
                  onChangeText={(text) => setHours(text.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  maxLength={3}
                  inputAccessoryViewID={Platform.OS === 'ios' ? INPUT_ACCESSORY_ID : undefined}
                  accessibilityLabel="Hours"
                />
                <Text style={styles.durationUnit}>hours</Text>
              </View>
              <View style={styles.durationField}>
                <TextInput
                  style={styles.durationInput}
                  value={minutes}
                  onChangeText={(text) => {
                    const digits = text.replace(/[^0-9]/g, '');
                    setMinutes(digits ? Math.min(parseInt(digits, 10), 59).toString() : '');
                  }}
                  keyboardType="number-pad"
                  maxLength={2}
                  inputAccessoryViewID={Platform.OS === 'ios' ? INPUT_ACCESSORY_ID : undefined}
                  accessibilityLabel="Minutes"
                />
                <Text style={styles.durationUnit}>minutes</Text>
              </View>
            </View>
            <View style={styles.chipRow}>
              {MINUTE_PRESETS.map((m) => {
                const selected = (parseInt(minutes, 10) || 0) === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setMinutes(m.toString());
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${m} minutes`}
                    accessibilityState={{ selected }}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>:{String(m).padStart(2, '0')}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text style={styles.cardTitle}>Goal reminder</Text>
                <Text style={styles.hint}>Get a notification when your goal is reached.</Text>
              </View>
              <Switch
                value={reminderPreference}
                onValueChange={setReminderPreference}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.white}
                accessibilityLabel="Goal reminder"
              />
            </View>
          </View>

          <View style={[styles.card, styles.previewCard]} accessibilityLiveRegion="polite">
            <Text style={styles.previewLabel}>Preview</Text>
            {durationMinutes > 0 ? (
              <>
                <Text style={styles.previewEnd}>Ends {formatDateTime(effectiveEnd.getTime(), use24)}</Text>
                <Text style={styles.hint}>
                  {formatMinutes(durationMinutes)}
                  {startsInFuture ? ` · starts ${formatDateTime(effectiveStart.getTime(), use24)}` : ' · starts now'}
                </Text>
              </>
            ) : (
              <Text style={styles.hint}>Enter a duration to preview your end time.</Text>
            )}
          </View>

          <Pressable
            onPress={() => void handleCommit()}
            disabled={commitDisabled}
            accessibilityRole="button"
            accessibilityState={{ disabled: commitDisabled }}
            style={({ pressed }) => [
              styles.commitButton,
              { opacity: commitDisabled ? 0.45 : pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={styles.commitButtonText}>{commitLabel}</Text>
          </Pressable>
        </ScrollView>
      </TouchableWithoutFeedback>

      {Platform.OS === 'ios' && (
        <InputAccessoryView nativeID={INPUT_ACCESSORY_ID}>
          <View style={styles.inputAccessory}>
            <Pressable onPress={Keyboard.dismiss} style={styles.doneButton} accessibilityRole="button">
              <Text style={styles.doneButtonText}>Done</Text>
            </Pressable>
          </View>
        </InputAccessoryView>
      )}

      {Platform.OS === 'ios' && (
        <Modal transparent animationType="slide" visible={showPicker} onRequestClose={() => setShowPicker(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.pickerContainer}>
              <View style={styles.pickerHeader}>
                <Pressable onPress={() => setShowPicker(false)} hitSlop={10} accessibilityRole="button">
                  <Text style={styles.pickerCancelText}>Cancel</Text>
                </Pressable>
                <Text style={styles.pickerTitle}>Start date & time</Text>
                <Pressable onPress={confirmIosPicker} hitSlop={10} accessibilityRole="button">
                  <Text style={styles.pickerDoneText}>Done</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={tempDate}
                mode="datetime"
                display="spinner"
                onChange={handleIosChange}
                textColor={colors.text}
                style={styles.picker}
              />
            </View>
          </View>
        </Modal>
      )}

      {Platform.OS === 'android' && showPicker && (
        <DateTimePicker value={tempDate} mode="date" display="default" onChange={handleAndroidDate} />
      )}
      {Platform.OS === 'android' && showAndroidTime && (
        <DateTimePicker value={tempDate} mode="time" display="default" onChange={handleAndroidTime} />
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: layout.screenPadding, paddingBottom: 40, gap: layout.cardGap },
    card: {
      backgroundColor: colors.surface,
      borderRadius: layout.cardRadius,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: 16,
      gap: 12,
    },
    cardTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
    hint: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: layout.pillRadius,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 6,
    },
    chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { color: colors.text, fontSize: 15, fontWeight: '600' },
    chipTextSelected: { color: colors.white },
    customChip: { paddingHorizontal: 12 },
    customBlock: { gap: 10 },
    customInputRow: { flexDirection: 'row', gap: 8 },
    customInput: {
      flex: 1,
      minHeight: 44,
      borderRadius: layout.controlRadius,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.inputBackground,
      color: colors.text,
      paddingHorizontal: 12,
      fontSize: 16,
    },
    addButton: {
      width: 44,
      height: 44,
      borderRadius: layout.controlRadius,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    timeButton: {
      minHeight: 52,
      borderRadius: layout.controlRadius,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      paddingHorizontal: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    timeButtonText: { color: colors.text, fontSize: 17, fontWeight: '600', flexShrink: 1 },
    timeButtonHint: { color: colors.primary, fontSize: 15, fontWeight: '600' },
    durationRow: { flexDirection: 'row', gap: 12 },
    durationField: { flex: 1, alignItems: 'center', gap: 4 },
    durationInput: {
      width: '100%',
      minHeight: 56,
      borderRadius: layout.controlRadius,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.inputBackground,
      color: colors.text,
      fontSize: 28,
      fontWeight: '700',
      textAlign: 'center',
    },
    durationUnit: { color: colors.textSecondary, fontSize: 13 },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    switchText: { flex: 1, gap: 2 },
    previewCard: { borderColor: colors.primary, borderWidth: 1, backgroundColor: colors.primaryLight, gap: 6 },
    previewLabel: { color: colors.primary, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
    previewEnd: { color: colors.text, fontSize: 18, fontWeight: '700' },
    commitButton: {
      minHeight: 56,
      borderRadius: layout.controlRadius,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    commitButtonText: { color: colors.white, fontSize: 18, fontWeight: '700' },
    editBanner: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      backgroundColor: colors.primaryLight,
      borderRadius: layout.controlRadius,
      paddingHorizontal: 14,
      minHeight: 44,
    },
    editBannerText: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
    editBannerAction: { color: colors.primary, fontSize: 15, fontWeight: '700' },
    notice: {
      backgroundColor: colors.surface,
      borderRadius: layout.cardRadius,
      borderWidth: 1,
      borderColor: colors.primary,
      padding: 16,
      gap: 6,
    },
    noticeTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    noticeText: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
    noticeButton: { minHeight: 44, justifyContent: 'center' },
    noticeButtonText: { color: colors.primary, fontSize: 16, fontWeight: '700' },
    inputAccessory: {
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      alignItems: 'flex-end',
      paddingHorizontal: 16,
    },
    doneButton: { minHeight: 44, justifyContent: 'center' },
    doneButtonText: { color: colors.primary, fontSize: 17, fontWeight: '600' },
    modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.modalOverlay },
    pickerContainer: {
      backgroundColor: colors.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingBottom: 32,
    },
    pickerHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    pickerTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },
    pickerCancelText: { color: colors.textSecondary, fontSize: 17 },
    pickerDoneText: { color: colors.primary, fontSize: 17, fontWeight: '600' },
    picker: { height: 216 },
  });
