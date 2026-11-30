import { useMemo, useState } from 'react';
import { Alert, FlatList, Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Plus, Trash2 } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { useFasting } from '@/contexts/FastingContext';
import { useReminders } from '@/contexts/RemindersContext';
import { layout } from '@/constants/layout';
import ReminderEditorModal from '@/components/ReminderEditorModal';
import {
  CustomReminder,
  MAX_CUSTOM_REMINDERS,
  isOnceReminderPast,
  summarizeReminder,
} from '@/utils/customReminders';

export default function RemindersScreen() {
  const { colors } = useTheme();
  const { settings } = useFasting();
  const { reminders, isLoaded, setReminderEnabled, deleteReminder } = useReminders();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const use24 = settings.use24HourFormat;
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CustomReminder | null>(null);
  const atLimit = reminders.length >= MAX_CUSTOM_REMINDERS;

  const openNew = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const openEdit = (reminder: CustomReminder) => {
    setEditing(reminder);
    setEditorOpen(true);
  };

  const toggle = async (reminder: CustomReminder, value: boolean) => {
    const result = await setReminderEnabled(reminder.id, value);
    if (!result.ok && value) {
      Alert.alert('That time has passed', 'Edit this reminder to pick a time in the future.');
      return;
    }
    if (result.permissionDenied) {
      Alert.alert(
        'Notifications are off',
        'Turn on notifications for Daniel Fast in Settings to receive reminders.',
        [
          { text: 'Not Now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        ],
      );
    }
  };

  const confirmDelete = (reminder: CustomReminder) => {
    Alert.alert('Delete this reminder?', `"${reminder.message}" will no longer alert you.`, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteReminder(reminder.id) },
    ]);
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={reminders}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <Text style={styles.intro}>
            Set reminders to start a fast, pray, or check in. Up to {MAX_CUSTOM_REMINDERS} reminders.
          </Text>
        }
        ListEmptyComponent={
          isLoaded ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No reminders yet</Text>
              <Text style={styles.emptyText}>
                Add a daily reminder, reminders on certain weekdays, or a single reminder for one day.
              </Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => {
          const passed = isOnceReminderPast(item, Date.now());
          const summary = summarizeReminder(item, use24);
          return (
            <View style={styles.row}>
              <Pressable
                onPress={() => openEdit(item)}
                accessibilityRole="button"
                accessibilityLabel={`${item.message}, ${summary}. Tap to edit.`}
                style={styles.rowMain}
              >
                <Text style={styles.rowMessage} numberOfLines={2}>
                  {item.message}
                </Text>
                <Text style={styles.rowSummary}>
                  {passed ? 'Completed. ' : ''}
                  {summary}
                </Text>
              </Pressable>
              <Switch
                value={item.enabled}
                onValueChange={(value) => void toggle(item, value)}
                disabled={passed && !item.enabled}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.white}
                accessibilityLabel={`Turn ${item.message} reminder ${item.enabled ? 'off' : 'on'}`}
              />
              <Pressable
                onPress={() => confirmDelete(item)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Delete reminder ${item.message}`}
                style={styles.deleteButton}
              >
                <Trash2 size={18} color={colors.error} />
              </Pressable>
            </View>
          );
        }}
        ListFooterComponent={
          <Pressable
            onPress={openNew}
            disabled={atLimit}
            accessibilityRole="button"
            accessibilityState={{ disabled: atLimit }}
            style={({ pressed }) => [styles.addButton, { opacity: atLimit ? 0.45 : pressed ? 0.85 : 1 }]}
          >
            <Plus size={18} color={colors.white} />
            <Text style={styles.addText}>{atLimit ? 'Reminder limit reached' : 'Add reminder'}</Text>
          </Pressable>
        }
      />
      <ReminderEditorModal open={editorOpen} editing={editing} onClose={() => setEditorOpen(false)} />
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    list: { padding: layout.screenPadding, paddingBottom: 40, gap: 12 },
    intro: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surface,
      borderRadius: layout.cardRadius,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: 14,
    },
    rowMain: { flex: 1, gap: 4, minHeight: 44, justifyContent: 'center' },
    rowMessage: { color: colors.text, fontSize: 16, fontWeight: '700' },
    rowSummary: { color: colors.textSecondary, fontSize: 14 },
    deleteButton: { minWidth: 36, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    emptyCard: {
      backgroundColor: colors.surface,
      borderRadius: layout.cardRadius,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: 20,
      gap: 8,
    },
    emptyTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
    emptyText: { color: colors.textSecondary, fontSize: 15, lineHeight: 22 },
    addButton: {
      minHeight: 50,
      borderRadius: layout.controlRadius,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginTop: 4,
    },
    addText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  });
