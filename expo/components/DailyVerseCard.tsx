import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BookOpen } from 'lucide-react-native';
import { useTheme } from '@/contexts/ThemeContext';
import { layout } from '@/constants/layout';
import { getDailyVerse } from '@/constants/bibleVerses';
import { localDateKey } from '@/utils/fastSession';

interface Props {
  /** Current time in ms. The verse changes when the local date changes. */
  nowMs: number;
}

/** Today's verse, shown at the top of Today and Calculator. */
export default function DailyVerseCard({ nowMs }: Props) {
  const { colors } = useTheme();
  const dateKey = localDateKey(nowMs);
  // getDailyVerse reads the current date, so key the memo on the local day.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const verse = useMemo(() => getDailyVerse(), [dateKey]);

  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
      accessible
      accessibilityLabel={`Today's verse. ${verse.text} ${verse.reference}`}
    >
      <View style={styles.header}>
        <BookOpen size={20} color={colors.primary} />
        <Text style={[styles.headerText, { color: colors.text }]}>Today&apos;s Verse</Text>
      </View>
      <Text style={[styles.text, { color: colors.text }]}>{verse.text}</Text>
      <Text style={[styles.reference, { color: colors.primary }]}>{verse.reference}</Text>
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerText: { fontSize: 16, fontWeight: '600' },
  text: { fontSize: 15, lineHeight: 22, fontStyle: 'italic' },
  reference: { fontSize: 13, fontWeight: '600' },
});
