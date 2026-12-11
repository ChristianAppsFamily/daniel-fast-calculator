import { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Plus, Trash2, X } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@/contexts/ThemeContext';
import { JournalEntry, useJournal } from '@/contexts/JournalContext';
import { layout } from '@/constants/layout';
import { getDailyVerse } from '@/constants/bibleVerses';
import { localDateKey } from '@/utils/fastSession';
import { useNow } from '@/hooks/useNow';

const PAGE_BG = '#FFFFFF';
const PAGE_INK = '#111111';
const PAGE_MUTED = '#6B7280';

function formatEntryDate(iso: string): string {
  return new Date(iso).toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function firstLine(text: string): string {
  const line = text.split(/\r?\n/).find((part) => part.trim()) ?? text;
  return line.trim();
}

export default function JournalScreen() {
  const { colors } = useTheme();
  const { entries, isLoaded, addEntry, updateEntry, deleteEntry } = useJournal();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isFocused = useIsFocused();
  const nowMs = useNow(60_000, isFocused);
  const dateKey = localDateKey(nowMs);
  // getDailyVerse reads the current date, so key the memo on the local day.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const verse = useMemo(() => getDailyVerse(), [dateKey]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [draft, setDraft] = useState('');

  const openNew = () => {
    setEditing(null);
    setDraft('');
    setEditorOpen(true);
  };

  const openEdit = (entry: JournalEntry) => {
    setEditing(entry);
    setDraft(entry.text);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setEditing(null);
    setDraft('');
  };

  const handleSave = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      Alert.alert('Empty page', 'Write something before saving.');
      return;
    }
    if (editing) {
      updateEntry(editing.id, trimmed);
    } else {
      addEntry(trimmed);
    }
    closeEditor();
  };

  const confirmDelete = () => {
    if (!editing) return;
    Alert.alert('Delete this entry?', 'This page will be removed from this device.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteEntry(editing.id);
          closeEditor();
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={entries}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.verseIntro} accessible accessibilityLabel={`Today's verse. ${verse.text} ${verse.reference}`}>
            <Text style={styles.verseText}>{verse.text}</Text>
            <Text style={styles.verseRef}>{verse.reference}</Text>
          </View>
        }
        ListEmptyComponent={
          isLoaded ? (
            <View style={styles.emptyPage}>
              <Text style={styles.emptyTitle}>Write To Remember</Text>
              <Text style={styles.emptyText}>Your journey is yours.</Text>
              <Pressable
                onPress={openNew}
                accessibilityRole="button"
                style={({ pressed }) => [styles.primaryButton, { opacity: pressed ? 0.85 : 1 }]}
              >
                <Plus size={18} color={colors.white} />
                <Text style={styles.primaryButtonText}>New entry</Text>
              </Pressable>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => openEdit(item)}
            accessibilityRole="button"
            accessibilityLabel={`Journal entry from ${formatEntryDate(item.updatedAt)}. Tap to open.`}
            style={({ pressed }) => [styles.pageCard, { opacity: pressed ? 0.9 : 1 }]}
          >
            <Text style={styles.pageDate}>{formatEntryDate(item.updatedAt)}</Text>
            <Text style={styles.pagePreview} numberOfLines={3}>
              {firstLine(item.text)}
            </Text>
          </Pressable>
        )}
        ListFooterComponent={
          entries.length > 0 ? (
            <Pressable
              onPress={openNew}
              accessibilityRole="button"
              style={({ pressed }) => [styles.primaryButton, { opacity: pressed ? 0.85 : 1 }]}
            >
              <Plus size={18} color={colors.white} />
              <Text style={styles.primaryButtonText}>New entry</Text>
            </Pressable>
          ) : null
        }
      />

      <Modal visible={editorOpen} animationType="slide" onRequestClose={closeEditor}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.editorShell}
        >
          <View style={styles.editorChrome}>
            <Pressable
              onPress={closeEditor}
              accessibilityRole="button"
              accessibilityLabel="Close journal entry"
              style={styles.iconButton}
            >
              <X size={22} color={colors.textSecondary} />
            </Pressable>
            <Text style={styles.editorTitle}>{editing ? 'Edit entry' : 'New entry'}</Text>
            {editing ? (
              <Pressable
                onPress={confirmDelete}
                accessibilityRole="button"
                accessibilityLabel="Delete journal entry"
                style={styles.iconButton}
              >
                <Trash2 size={20} color={colors.error} />
              </Pressable>
            ) : (
              <View style={styles.iconButton} />
            )}
          </View>
          <View style={styles.paper}>
            <Text style={styles.paperDate}>
              {formatEntryDate(editing?.updatedAt ?? new Date().toISOString())}
            </Text>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              multiline
              autoFocus
              placeholder="Write freely..."
              placeholderTextColor={PAGE_MUTED}
              style={styles.paperInput}
              textAlignVertical="top"
              accessibilityLabel="Journal entry"
            />
          </View>
          <Pressable
            onPress={handleSave}
            accessibilityRole="button"
            style={({ pressed }) => [styles.saveButton, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Text style={styles.saveButtonText}>Save</Text>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    list: { padding: layout.screenPadding, paddingBottom: 40, gap: 14 },
    verseIntro: { gap: 4, marginBottom: 2 },
    verseText: { color: colors.text, fontSize: 15, lineHeight: 22, fontStyle: 'italic' },
    verseRef: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
    pageCard: {
      backgroundColor: PAGE_BG,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: 18,
      gap: 8,
      minHeight: 110,
    },
    pageDate: { color: colors.primary, fontSize: 13, fontWeight: '700' },
    pagePreview: { color: PAGE_INK, fontSize: 16, lineHeight: 24 },
    emptyPage: {
      backgroundColor: PAGE_BG,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: 24,
      gap: 10,
      minHeight: 220,
      justifyContent: 'center',
    },
    emptyTitle: { color: PAGE_INK, fontSize: 20, fontWeight: '700' },
    emptyText: { color: PAGE_MUTED, fontSize: 15, lineHeight: 22, marginBottom: 8 },
    primaryButton: {
      minHeight: 50,
      borderRadius: layout.controlRadius,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginTop: 4,
    },
    primaryButtonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
    editorShell: { flex: 1, backgroundColor: colors.background, padding: layout.screenPadding, gap: 12 },
    editorChrome: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: Platform.OS === 'ios' ? 48 : 12,
    },
    editorTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
    iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    paper: {
      flex: 1,
      backgroundColor: PAGE_BG,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: 20,
      gap: 10,
    },
    paperDate: { color: colors.primary, fontSize: 13, fontWeight: '700' },
    paperInput: {
      flex: 1,
      color: PAGE_INK,
      fontSize: 17,
      lineHeight: 26,
      padding: 0,
    },
    saveButton: {
      minHeight: 52,
      borderRadius: layout.controlRadius,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Platform.OS === 'ios' ? 12 : 4,
    },
    saveButtonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  });
