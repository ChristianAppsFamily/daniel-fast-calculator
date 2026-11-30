import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useTheme } from '@/contexts/ThemeContext';
import { layout } from '@/constants/layout';
import { DANIEL_FAST_INFO } from '@/constants/danielFastInfo';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Turns the Daniel Fast chip on in the Calculator. */
  onSelect: () => void;
  alreadySelected: boolean;
}

/** Explains the Daniel Fast and offers a shortcut to select it. Copy lives in constants/danielFastInfo.ts. */
export default function DanielFastInfoModal({ visible, onClose, onSelect, alreadySelected }: Props) {
  const { colors } = useTheme();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}>
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
              What is the Daniel Fast?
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

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {DANIEL_FAST_INFO.map((section) => (
              <View
                key={section.title}
                style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[styles.sectionTitle, { color: colors.primary }]} accessibilityRole="header">
                  {section.title}
                </Text>
                {section.paragraphs?.map((paragraph) => (
                  <Text key={paragraph} style={[styles.paragraph, { color: colors.text }]}>
                    {paragraph}
                  </Text>
                ))}
                {section.bullets?.map((bullet) => (
                  <View key={bullet} style={styles.bulletRow}>
                    <Text style={[styles.bulletDot, { color: colors.primary }]}>{'\u2022'}</Text>
                    <Text style={[styles.paragraph, styles.bulletText, { color: colors.text }]}>{bullet}</Text>
                  </View>
                ))}
              </View>
            ))}
          </ScrollView>

          <Pressable
            onPress={alreadySelected ? onClose : onSelect}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.selectButton,
              { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[styles.selectText, { color: colors.white }]}>
              {alreadySelected ? 'Daniel Fast is selected' : 'Select Daniel Fast'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '90%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.screenPadding,
    paddingTop: 18,
    paddingBottom: 8,
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: '700', flex: 1 },
  closeButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: layout.screenPadding, paddingBottom: 16, gap: 12 },
  section: {
    borderRadius: layout.cardRadius,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  paragraph: { fontSize: 15, lineHeight: 22 },
  bulletRow: { flexDirection: 'row', gap: 8 },
  bulletDot: { fontSize: 15, lineHeight: 22 },
  bulletText: { flex: 1 },
  selectButton: {
    minHeight: 52,
    marginHorizontal: layout.screenPadding,
    borderRadius: layout.controlRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectText: { fontSize: 17, fontWeight: '700' },
});
