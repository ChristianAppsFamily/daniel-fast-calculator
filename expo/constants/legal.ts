/**
 * Public privacy policy URL for in-app "Privacy Policy" (GitHub Pages or custom host).
 * Override at build time: EXPO_PUBLIC_PRIVACY_POLICY_URL
 */
export const PRIVACY_POLICY_URL =
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ??
  'https://christianappsfamily.github.io/daniel-fast-calculator/privacy.html';

/** App Store write-review page for Settings → Rate This App */
export const APP_STORE_REVIEW_URL =
  process.env.EXPO_PUBLIC_IOS_APP_STORE_REVIEW_URL ??
  'https://apps.apple.com/us/app/daniel-fast-calculator/id6762534882?action=write-review';

export const IOS_APP_STORE_ID = '6762534882';
