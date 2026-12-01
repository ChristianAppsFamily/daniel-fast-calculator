import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, AppState, FlatList, InteractionManager, Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Plus, Trash2 } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { useFasting } from '@/contexts/FastingContext';
import { useReminders } from '@/contexts/RemindersContext';
import { layout } from '@/constants/layout';
import ReminderEditorModal from '@/components/ReminderEditorModal';
import {
  CustomReminder,
  MAX_CUSTOM_REMINDERS,
  NotificationPermissionStatus,
  ensureNotificationPermission,
  getNotificationPermissionStatus,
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
  const [permission, setPermission] = useState<NotificationPermissionStatus | null>(null);

  const openSettings = () => void Linking.openSettings();

  // On open, show the system permission pop-up if the user has not decided yet.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const task = InteractionManager.runAfterInteractions(() => {
        void (async () => {
          try {
            let status = await getNotificationPermissionStatus();
            if (cancelled) return;
            if (status === 'undetermined') {
              await ensureNotificationPermission(true);
              status = await getNotificationPermissionStatus();
            }
            if (!cancelled) setPermission(status);
          } catch (error) {
            console.warn('[Reminders] permission check failed', error);
          }
        })();
      });
      return () => {
        cancelled = true;
        task.cancel();
      };
    }, []),
  );

  // Coming back from iOS Settings should clear the banner without reopening the screen.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void getNotificationPermissionStatus()
        .then(setPermission)
        .catch(() => {});
    });
    return () => sub.remove();
  }, []);

  const showPermissionAlert = () => {
    Alert.alert(
      'Notifications are off',
      'Turn on notifications for Daniel Fast in Settings to create reminders.',
      [
        { text: 'Not Now', style: 'cancel' },
        { text: 'Open Settings', onPress: openSettings },
      ],
    );
  };

  const openNew = () => {
    if (permission === 'denied') {
      showPermissionAlert();
      return;
    }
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
          <View style={styles.headerBlock}>
            {permission === 'denied' && (
              <View style={styles.banner} accessibilityRole="alert">
                <Text style={styles.bannerTitle}>Notifications are off</Text>
                <Text style={styles.bannerText}>
                  {"Reminders can't alert you until you allow notifications for Daniel Fast."}
                </Text>
                <Pressable
                  onPress={openSettings}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.bannerButton, { opacity: pressed ? 0.85 : 1 }]}
                >
                  <Text style={styles.bannerButtonText}>Open Settings</Text>
                </Pressable>
              </View>
            )}
            <Text style={styles.intro}>
              Set reminders to start a fast, pray, or check in. Up to {MAX_CUSTOM_REMINDERS} reminders.
            </Text>
          </View>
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
    headerBlock: { gap: 12 },
    banner: {
      backgroundColor: colors.surface,
      borderRadius: layout.cardRadius,
      borderWidth: 1,
      borderColor: colors.error,
      padding: 16,
      gap: 8,
    },
    bannerTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    bannerText: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
    bannerButton: {
      minHeight: 44,
      borderRadius: layout.controlRadius,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 4,
    },
    bannerButtonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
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
