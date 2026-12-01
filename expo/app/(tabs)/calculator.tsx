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
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Info, Plus, X } from 'lucide-react-native';
import { useFasting, SessionInput } from '@/contexts/FastingContext';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { layout } from '@/constants/layout';
import { useNow } from '@/hooks/useNow';
import FastConflictModal from '@/components/FastConflictModal';
import DanielFastInfoModal from '@/components/DanielFastInfoModal';
import { playStartSound } from '@/utils/sounds';
import { formatDateTime } from '@/utils/formatDateTime';
import { CategoryConflict, MINUTE_MS, formatFastName, formatMinutes } from '@/utils/fastSession';
import { ReminderOutcome } from '@/utils/fastReminders';
import { FAST_PRESETS, FASTING_TYPES, FastingType } from '@/types/fasting';
import { DANIEL_FAST_LABEL, DAY_LENGTH_PRESETS } from '@/constants/danielFastInfo';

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
    openFasts,
    calculatorDraft,
    clearCalculatorDraft,
    createSession,
    updateSession,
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
  const scrollRef = useRef<ScrollView>(null);
  const [conflicts, setConflicts] = useState<CategoryConflict[] | null>(null);
  const pendingRef = useRef<{ input: SessionInput; editId: string | null; startNow: boolean } | null>(null);
  const [showDanielInfo, setShowDanielInfo] = useState(false);

  const [showPicker, setShowPicker] = useState(false);
  const [showAndroidTime, setShowAndroidTime] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());

  // Always show the top of the form when this tab gains focus, including the first visit.
  useFocusEffect(
    useCallback(() => {
      const frame = requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ x: 0, y: 0, animated: false });
      });
      return () => {
        cancelAnimationFrame(frame);
        Keyboard.dismiss();
      };
    }, []),
  );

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
    if (editingId && !openFasts.some((record) => record.id === editingId)) {
      setEditingId(null);
      setCustomStart(null);
    }
  }, [editingId, openFasts]);

  const durationMinutes = (parseInt(hours, 10) || 0) * 60 + (parseInt(minutes, 10) || 0);
  const effectiveStart = customStart ?? new Date(now);
  const effectiveEnd = new Date(effectiveStart.getTime() + durationMinutes * MINUTE_MS);
  const startsInFuture = effectiveStart.getTime() > now + START_TOLERANCE_MS;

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

  /**
   * Saves the fast. If another open fast uses one of the same categories, the conflict popup opens
   * and this runs again automatically once the user has ended or deleted the conflicting fast.
   */
  const executeCommit = useCallback(
    async (input: SessionInput, editId: string | null, startNow: boolean) => {
      if (commitLock.current) return;
      commitLock.current = true;
      setCommitting(true);
      try {
        if (editId) {
          const result = await updateSession(editId, input);
          if (!result.ok) {
            if (result.reason === 'category_conflict') {
              pendingRef.current = { input, editId, startNow };
              setConflicts(result.conflicts);
              return;
            }
            Alert.alert('Could not save changes', 'This fast is no longer open.');
            resetForm();
            return;
          }
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          reportReminder(result.reminder);
        } else {
          const result = await createSession(input);
          if (!result.ok) {
            if (result.reason === 'category_conflict') {
              pendingRef.current = { input, editId, startNow };
              setConflicts(result.conflicts);
              return;
            }
            Alert.alert('Invalid fast', 'Please check the start time and duration.');
            return;
          }
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          playStartSound();
          reportReminder(result.reminder);
        }
        pendingRef.current = null;
        resetForm();
        router.navigate('/');
      } finally {
        commitLock.current = false;
        setCommitting(false);
      }
    },
    [updateSession, createSession, reportReminder, resetForm],
  );

  const handleCommit = useCallback(() => {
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

    // Nothing is saved until the user confirms. Cancel leaves the form exactly as it was.
    const previewStart = customStart ?? new Date();
    const previewEnd = new Date(previewStart.getTime() + durationMinutes * MINUTE_MS);
    const startsLater = customStart !== null && customStart.getTime() > Date.now() + START_TOLERANCE_MS;
    const action = editingId ? 'Save changes' : startsLater ? 'Schedule fast' : 'Start fast';
    const summary = [
      `${formatFastName(fastingFrom)} for ${formatMinutes(durationMinutes)}`,
      startsLater ? `Starts ${formatDateTime(previewStart.getTime(), use24)}` : 'Starts now',
      `Ends ${formatDateTime(previewEnd.getTime(), use24)}`,
    ].join('\n');

    Alert.alert(`${action}?`, summary, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: action,
        onPress: () => {
          // Resolve "now" at the moment of confirming, not when the popup opened.
          const input: SessionInput = {
            startTime: customStart ?? new Date(),
            durationMinutes,
            fastingFrom,
            customFastingTypes: selectedTypes.includes('Other') ? customTypes : undefined,
            reminderPreference,
          };
          void executeCommit(input, editingId, customStart === null);
        },
      },
    ]);
  }, [
    durationMinutes,
    fastingFrom,
    selectedTypes,
    customTypes,
    customStart,
    reminderPreference,
    editingId,
    executeCommit,
    use24,
  ]);

  const handleConflictResolved = useCallback(() => {
    const pending = pendingRef.current;
    setConflicts(null);
    if (!pending) return;
    // "Start now" means now, not the moment the popup opened.
    const input = pending.startNow ? { ...pending.input, startTime: new Date() } : pending.input;
    void executeCommit(input, pending.editId, pending.startNow);
  }, [executeCommit]);

  const handleConflictCancel = useCallback(() => {
    pendingRef.current = null;
    setConflicts(null);
  }, []);

  const selectDanielFast = useCallback(() => {
    setSelectedTypes((prev) => (prev.includes(DANIEL_FAST_LABEL) ? prev : [...prev, DANIEL_FAST_LABEL]));
    setShowDanielInfo(false);
  }, []);

  const commitLabel = editingId ? 'Save changes' : startsInFuture ? 'Schedule fast' : 'Start fast';
  const commitDisabled = committing || durationMinutes <= 0;

  return (
    <View style={styles.container}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <ScrollView
          ref={scrollRef}
          contentOffset={{ x: 0, y: 0 }}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {editingId && (
            <View style={styles.editBanner}>
              <Text style={styles.editBannerText}>Editing a fast in progress</Text>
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

          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.cardTitle} accessibilityRole="header">
                Fasting from
              </Text>
              <Pressable
                onPress={() => setShowDanielInfo(true)}
                accessibilityRole="button"
                accessibilityLabel="What is the Daniel Fast?"
                hitSlop={6}
                style={styles.infoButton}
              >
                <Info size={18} color={colors.primary} />
                <Text style={styles.infoButtonText}>What is the Daniel Fast?</Text>
              </Pressable>
            </View>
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
            {selectedTypes.includes(DANIEL_FAST_LABEL) && (
              <View style={styles.daniel}>
                <Text style={styles.hint}>Daniel Fast length</Text>
                <View style={styles.chipRow}>
                  {DAY_LENGTH_PRESETS.map((days) => {
                    const selected = durationMinutes === days * 24 * 60;
                    return (
                      <Pressable
                        key={days}
                        onPress={() => selectPreset(days * 24, 0)}
                        accessibilityRole="button"
                        accessibilityLabel={`${days} days`}
                        accessibilityState={{ selected }}
                        style={[styles.chip, selected && styles.chipSelected]}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{days} days</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
            <View style={styles.durationRow}>
              <View style={styles.durationField}>
                <TextInput
                  style={styles.durationInput}
                  value={hours}
                  onChangeText={(text) => setHours(text.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  maxLength={4}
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

      <FastConflictModal conflicts={conflicts} onResolved={handleConflictResolved} onCancel={handleConflictCancel} />
      <DanielFastInfoModal
        visible={showDanielInfo}
        onClose={() => setShowDanielInfo(false)}
        onSelect={selectDanielFast}
        alreadySelected={selectedTypes.includes(DANIEL_FAST_LABEL)}
      />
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
    cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
    infoButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
    infoButtonText: { color: colors.primary, fontSize: 14, fontWeight: '600' },
    daniel: { gap: 8 },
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
