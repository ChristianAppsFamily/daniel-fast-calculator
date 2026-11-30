export type FastingType = 'Daniel Fast' | 'Food' | 'TV' | 'Sports' | 'Alcohol' | 'Other';

/**
 * `active` is the single open session (scheduled, running, or goal reached but not yet saved).
 * `completed` is a saved session. `cancelled` only exists on records created by V1.
 */
export type FastingStatus = 'active' | 'completed' | 'cancelled';

/** Derived from timestamps on every foreground transition; never stored. */
export type SessionPhase = 'scheduled' | 'active' | 'goalReached';

export interface FastingRecord {
  id: string;
  startTime: string;
  durationMinutes: number;
  /** Planned end: always `startTime + durationMinutes`. */
  endTime: string;
  /** Set only by End & Save. Never later than `endTime`. */
  actualEndTime?: string;
  fastingFrom: string[];
  customFastingTypes?: string[];
  createdAt: string;
  status: FastingStatus;
  /** True only while a reminder is actually scheduled with the system. */
  reminderSet: boolean;
  /** True when the user wants a goal reminder, even if permission was denied. */
  reminderPreference?: boolean;
  reminderId?: string;
  note?: string;
  // Legacy support
  fastingType?: FastingType;
  customFastingType?: string;
}

export const FASTING_TYPES: FastingType[] = ['Daniel Fast', 'Food', 'TV', 'Sports', 'Alcohol', 'Other'];

export interface AppSettings {
  use24HourFormat: boolean;
  reminderSoundEnabled: boolean;
  adsRemoved: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  use24HourFormat: false,
  reminderSoundEnabled: true,
  adsRemoved: false,
};

export const FAST_PRESETS = [
  { label: '12h', hours: 12, minutes: 0 },
  { label: '16h', hours: 16, minutes: 0 },
  { label: '18h', hours: 18, minutes: 0 },
  { label: '24h', hours: 24, minutes: 0 },
  { label: '36h', hours: 36, minutes: 0 },
  { label: '48h', hours: 48, minutes: 0 },
];

/**
 * Hand-off between Today, Calendar, History and the Calculator.
 * `edit` updates the session with `sessionId`; `new` is an unsaved draft.
 */
export interface CalculatorDraft {
  mode: 'new' | 'edit';
  sessionId?: string;
  fastingFrom: string[];
  startTime: string;
  durationMinutes: number;
  reminderPreference: boolean;
  /** Bumped so the Calculator re-applies a draft even when values repeat. */
  nonce: number;
}
