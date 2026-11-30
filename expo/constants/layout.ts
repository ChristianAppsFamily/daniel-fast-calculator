import type { TextStyle } from 'react-native';

/**
 * V2 layout tokens. Colors always come from ThemeContext so the existing palette is preserved.
 */
export const layout = {
  screenPadding: 20,
  cardRadius: 18,
  controlRadius: 14,
  pillRadius: 999,
  cardGap: 16,
} as const;

/** Tabular digits keep the countdown from jittering as numbers change. */
export const timerDigits: TextStyle = {
  fontVariant: ['tabular-nums'],
  fontWeight: '800',
  letterSpacing: 1,
};
