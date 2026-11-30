import { Alert, AppState, InteractionManager, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { openAppStoreReviewPage } from '@/utils/appStoreReview';

const VISIT_COUNT_KEY = '@app_session_visit_count';
const HAS_RATED_KEY = '@app_has_rated';
const NOTIFICATIONS_PROMPTED_KEY = '@daily_notifications_prompted';

const RATE_PROMPT_FIRST_VISIT = 3;
const RATE_PROMPT_INTERVAL = 3;
const NOTIFICATION_PROMPT_VISIT = 2;

/** Wait until UI + native bridge are stable before any Alert / notification APIs. */
const ENGAGEMENT_START_DELAY_MS = 3500;

let engagementQueued = false;

function deferEngagementUi(task: () => void): void {
  InteractionManager.runAfterInteractions(() => {
    setTimeout(() => {
      if (AppState.currentState === 'active') {
        task();
      }
    }, ENGAGEMENT_START_DELAY_MS);
  });
}

async function incrementVisitCount(): Promise<number> {
  const raw = await AsyncStorage.getItem(VISIT_COUNT_KEY);
  const count = (parseInt(raw || '0', 10) || 0) + 1;
  await AsyncStorage.setItem(VISIT_COUNT_KEY, String(count));
  return count;
}

async function hasUserRated(): Promise<boolean> {
  return (await AsyncStorage.getItem(HAS_RATED_KEY)) === 'true';
}

export async function markUserRated(): Promise<void> {
  await AsyncStorage.setItem(HAS_RATED_KEY, 'true');
}

function shouldShowRatePrompt(visitCount: number): boolean {
  return visitCount >= RATE_PROMPT_FIRST_VISIT && visitCount % RATE_PROMPT_INTERVAL === 0;
}

function promptForAppRating(): void {
  deferEngagementUi(() => {
    void (async () => {
      if (await hasUserRated()) return;

      Alert.alert(
        'Enjoying Daniel Fast Calculator?',
        'Your review helps other believers discover this app. Would you mind rating us on the App Store?',
        [
          { text: 'Not Now', style: 'cancel' },
          {
            text: 'Rate App',
            onPress: () => {
              void (async () => {
                await openAppStoreReviewPage();
                await markUserRated();
              })();
            },
          },
        ],
      );
    })();
  });
}

async function promptForDailyNotifications(): Promise<void> {
  const Notifications = await import('expo-notifications');
  const alreadyPrompted = (await AsyncStorage.getItem(NOTIFICATIONS_PROMPTED_KEY)) === 'true';
  const { status: existing } = await Notifications.getPermissionsAsync();

  if (existing === 'granted' || existing === 'denied' || alreadyPrompted) {
    if (existing === 'denied') {
      await AsyncStorage.setItem(NOTIFICATIONS_PROMPTED_KEY, 'true');
    }
    return;
  }

  await AsyncStorage.setItem(NOTIFICATIONS_PROMPTED_KEY, 'true');

  Alert.alert(
    'Daily encouragement',
    'Get a gentle daily reminder to stay on track with your fast. You can change this anytime in iOS Settings.',
    [
      { text: 'Not Now', style: 'cancel' },
      {
        text: 'Enable Notifications',
        onPress: () => {
          void Notifications.requestPermissionsAsync();
        },
      },
    ],
  );
}

function runDeferredEngagement(visitCount: number): void {
  deferEngagementUi(() => {
    void (async () => {
      try {
        if (visitCount === NOTIFICATION_PROMPT_VISIT) {
          await promptForDailyNotifications();
        } else if (shouldShowRatePrompt(visitCount)) {
          promptForAppRating();
        }
      } catch (e) {
        console.error('[Engagement] deferred prompts failed', e);
      }
    })();
  });
}

/**
 * Lightweight launch hook: only AsyncStorage + queue UI prompts (no native calls on critical path).
 */
export async function runAppEngagementOnLaunch(): Promise<void> {
  if (Platform.OS === 'web' || engagementQueued) return;
  engagementQueued = true;

  try {
    const visitCount = await incrementVisitCount();
    runDeferredEngagement(visitCount);
  } catch (e) {
    console.error('[Engagement] runAppEngagementOnLaunch', e);
    engagementQueued = false;
  }
}
