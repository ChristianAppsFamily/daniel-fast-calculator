import { Alert, Linking, Platform } from 'react-native';
import { APP_STORE_REVIEW_URL } from '@/constants/legal';

/**
 * Opens the App Store write-review page for Daniel Fast Calculator.
 */
export async function openAppStoreReviewPage(): Promise<boolean> {
  if (Platform.OS === 'web') {
    Alert.alert('Rate us', 'Please visit the App Store to leave a review.');
    return false;
  }

  const url = APP_STORE_REVIEW_URL.trim();
  const canOpen = await Linking.canOpenURL(url);
  if (!canOpen) {
    Alert.alert(
      'Unable to open App Store',
      'Please search for "Daniel Fast Calculator" in the App Store to leave a review.',
    );
    return false;
  }

  await Linking.openURL(url);
  return true;
}
