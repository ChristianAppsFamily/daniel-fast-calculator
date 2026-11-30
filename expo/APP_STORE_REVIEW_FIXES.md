# Daniel Fast Calculator - App Store Review Fixes

## Version 1.0.3 (Build 3)

---

## ISSUE 1 — Guideline 2.1(b): In-App Purchases

### IAP Product ID Used in Code
```
com.christianappempire.danielfast.removeads
```

### Action Required in App Store Connect
1. Go to **App Store Connect → Your App → Features → In-App Purchases**
2. Create a new **Non-Consumable** product with ID: `com.christianappempire.danielfast.removeads`
3. Set the reference name: "Remove Ads"
4. Set the display name: "Remove Ads"
5. Set the description: "Remove all advertisements from the app"
6. Set the price tier (e.g., $4.99 USD)
7. **CRITICAL**: Add an **App Review Screenshot** showing the purchase flow
   - Screenshot must show the paywall screen where the user taps to purchase
   - The Settings screen in this app shows: "Remove Ads - $4.99 one-time purchase"
8. Click **Submit for Review** on the IAP product
9. The IAP must be in **Ready to Submit** or **Approved** state before the app can be approved

### Code Location
- `contexts/PurchaseContext.tsx` - Line 7: `REMOVE_ADS_PRODUCT_ID`
- `app/(tabs)/settings.tsx` - Shows the purchase UI

---

## ISSUE 2 — Guideline 2.5.4: Background Audio Mode Removed

### Changes Made
Removed `audio` from `UIBackgroundModes` in `ios/DanielFastCalculator/Info.plist`:

```xml
<!-- BEFORE (incorrect) -->
<key>UIBackgroundModes</key>
<array>
  <string>audio</string>
</array>

<!-- AFTER (fixed) -->
<key>UIBackgroundModes</key>
<array>
</array>
```

The app does NOT have background audio functionality. This was declared by mistake.

---

## ISSUE 3 — Guideline 5.1.2(i): App Tracking Transparency (CRITICAL FIX)

### What Was Fixed

#### 1. Added NSUserTrackingUsageDescription to Info.plist
```xml
<key>NSUserTrackingUsageDescription</key>
<string>This identifier is used to deliver personalized ads and measure advertising performance.</string>
```

#### 2. Added expo-tracking-transparency plugin to app.json
```json
[
  "expo-tracking-transparency",
  {
    "userTrackingPermission": "This identifier is used to deliver personalized ads and measure advertising performance."
  }
]
```

#### 3. Added react-native-google-mobile-ads plugin to app.json
```json
[
  "react-native-google-mobile-ads",
  {
    "androidAppId": "ca-app-pub-3002325591150738~9683450640",
    "iosAppId": "ca-app-pub-3002325591150738~9683450640"
  }
]
```

#### 4. ATT → AdMob Initialization Sequence (CRITICAL)

The `initializeAds()` function in `components/AdManager.tsx` implements the correct sequence:

```typescript
export const initializeAds = async (): Promise<void> => {
  try {
    // ... check if ads removed ...

    let personalizedOk = false;

    // STEP 1: Request ATT permission FIRST (iOS only)
    if (Platform.OS === 'ios') {
      console.log('[Ads] Requesting ATT permission...');
      const { status } = await requestTrackingPermissionsAsync();
      console.log('[Ads] ATT permission status:', status);
      globalAdStatus.attStatus = status;
      personalizedOk = status === 'granted';
    }

    // STEP 2: Configure test devices (optional)
    const testDeviceIdentifiers = buildTestDeviceIdentifiers();
    if (testDeviceIdentifiers.length > 0) {
      await mobileAds().setRequestConfiguration({ testDeviceIdentifiers });
    }

    // STEP 3: Initialize AdMob ONLY AFTER ATT response
    console.log('[Ads] Initializing mobile ads...');
    await mobileAds().initialize();
    console.log('[Ads] Mobile ads initialized successfully');

    // STEP 4: Set personalized vs non-personalized based on ATT status
    interstitialNpaOnly = useProductionAdUnits ? !personalizedOk : false;
    bannerRequestNpaOnly = interstitialNpaOnly;

    loadInterstitialAd(interstitialNpaOnly);
  } catch (error) {
    console.error('[Ads] Error initializing ads:', error);
  } finally {
    signalMobileAdsReady();
  }
};
```

#### 5. App Entry Point Calls initializeAds()

In `app/_layout.tsx`:
```typescript
useEffect(() => {
  void SplashScreen.hideAsync().catch(() => {});
  
  // Initialize ads: ATT prompt fires first, then AdMob initializes
  initializeAds()
    .then(() => {
      console.log('[App] Ads initialized successfully');
    })
    .catch((error) => {
      console.error('[App] Failed to initialize ads:', error);
    });
}, []);
```

### Required npm Packages
```bash
npm install expo-tracking-transparency react-native-google-mobile-ads
```

These should already be in package.json. If not, install them before building.

### ATT Prompt Behavior
- On **first launch** (fresh install), the ATT permission prompt appears automatically
- The prompt shows BEFORE any AdMob initialization
- If user taps **"Allow"** → AdMob initializes with personalized ads
- If user taps **"Ask App Not to Track"** → AdMob still initializes but serves non-personalized ads
- The prompt is system-managed and appears on iOS 14.5+ and iPadOS 14.5+

---

## App Store Connect Review Notes

Paste this exact text into **App Store Connect → Your App → App Information → Review Notes**:

```
ATT IMPLEMENTATION:
The app uses Google Mobile Ads (AdMob) for advertising. We have implemented App Tracking Transparency (ATT) as required by Guideline 5.1.2(i).

- NSUserTrackingUsageDescription is set in Info.plist: "This identifier is used to deliver personalized ads and measure advertising performance."
- The ATT permission prompt appears automatically on first launch, immediately after the splash screen, before any AdMob SDK initialization.
- AdMob is initialized ONLY after the ATT permission response is received.
- If the user denies tracking, AdMob still initializes but serves non-personalized ads (requestNonPersonalizedAdsOnly = true).
- The ATT prompt is visible on iOS 26.4.2 and iPadOS 26.4.2.

IAP IMPLEMENTATION:
- One non-consumable IAP product: "Remove Ads" (ID: com.christianappempire.danielfast.removeads)
- The purchase flow is accessible from Settings → Premium → Remove Ads
- App Review screenshot for the IAP paywall has been uploaded in App Store Connect

BACKGROUND AUDIO:
- The "audio" UIBackgroundModes entry has been removed. The app does not have background audio functionality.
```

---

## Manual Steps Required in App Store Connect Before Resubmitting

### 1. In-App Purchase Setup
- [ ] Go to **Features → In-App Purchases**
- [ ] Create non-consumable product: `com.christianappempire.danielfast.removeads`
- [ ] Set price tier (e.g., $4.99)
- [ ] Upload **App Review Screenshot** showing the purchase screen
- [ ] Click **Submit for Review** on the IAP product

### 2. App Privacy (Data Collection)
- [ ] Go to **App Privacy**
- [ ] Answer **YES** to "Do you or your third-party partners collect data from this app?"
- [ ] Select these data types:
  - **Device ID** (for advertising)
  - **Advertising Data** (for ad performance)
- [ ] For each, select purposes:
  - Third-Party Advertising
  - Analytics
- [ ] Declare **Tracking** is used for advertising

### 3. App Tracking Transparency
- [ ] In **App Privacy**, confirm tracking is declared
- [ ] The ATT prompt text is: "This identifier is used to deliver personalized ads and measure advertising performance."

### 4. Build Upload
- [ ] Build the app with version 1.0.3 (build 3)
- [ ] Upload to App Store Connect via Xcode or EAS
- [ ] Select the new build in the submission form

### 5. Review Information
- [ ] Paste the Review Notes text (above) into the Review Notes field
- [ ] Provide demo account if required (not needed for this app)
- [ ] Submit for review

---

## Files Modified

1. `app.json` - Added plugins for expo-tracking-transparency and react-native-google-mobile-ads, added NSUserTrackingUsageDescription
2. `ios/DanielFastCalculator/Info.plist` - Added NSUserTrackingUsageDescription, GADApplicationIdentifier, removed audio from UIBackgroundModes
3. `app/_layout.tsx` - Added initializeAds() call on app launch
4. `app/(tabs)/index.tsx` - Added BannerAdComponent import and footer banner
5. `app/(tabs)/calendar.tsx` - Added BannerAdComponent import and footer banner
6. `app/(tabs)/history.tsx` - Added BannerAdComponent import, interstitial ad triggers, and footer banner
7. `app/(tabs)/settings.tsx` - Added BannerAdComponent import and footer banner

---

## Testing Checklist Before Submission

- [ ] Fresh install on iOS device/simulator
- [ ] Verify ATT prompt appears automatically on first launch
- [ ] Verify AdMob banner loads after ATT response
- [ ] Verify IAP product loads in Settings → Premium
- [ ] Verify "Remove Ads" purchase button is visible
- [ ] Verify no background audio capability is declared
- [ ] Test on iOS 26.4.2 or later

---

## If Proverbs31Way Also Uses AdMob

If your other app (Proverbs31Way) also uses AdMob, the **same ATT fix applies**:
1. Add `expo-tracking-transparency` plugin
2. Add `NSUserTrackingUsageDescription` to Info.plist
3. Request ATT permission BEFORE initializing AdMob
4. Initialize AdMob only after ATT response
5. Update App Privacy to declare tracking

The initialization sequence in AdManager.tsx can be reused.
