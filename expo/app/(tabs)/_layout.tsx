import { memo, useEffect, useMemo, useRef } from 'react';
import { InteractionManager, Platform, Pressable, StyleSheet, View } from 'react-native';
import { BottomTabBar, BottomTabBarProps } from '@react-navigation/bottom-tabs';
import * as SplashScreen from 'expo-splash-screen';
import { Tabs, router } from 'expo-router';
import { BookOpen, Calculator, History, Settings, CalendarDays, Sun } from 'lucide-react-native';
import { BannerAdComponent, bootstrapAdsAfterUiReady } from '@/components/AdManager';
import { useTheme } from '@/contexts/ThemeContext';
import { runAppEngagementOnLaunch } from '@/utils/appEngagement';

const IOS_ATT_DELAY_MS = 500;
const ENGAGEMENT_AFTER_ADS_MS = 1200;

const SettingsHeaderButton = memo(function SettingsHeaderButton({ color }: { color: string }) {
  return (
    <Pressable
      onPress={() => router.push('/settings')}
      accessibilityRole="button"
      accessibilityLabel="Settings"
      hitSlop={10}
      style={tabBarStyles.headerButton}
    >
      <Settings size={22} color={color} />
    </Pressable>
  );
});

const TabBarWithBanner = memo(function TabBarWithBanner(props: BottomTabBarProps) {
  return (
    <View style={tabBarStyles.shell}>
      <BannerAdComponent />
      <BottomTabBar {...props} />
    </View>
  );
});

const tabBarStyles = StyleSheet.create({
  shell: {
    width: '100%',
    alignSelf: 'stretch',
    backgroundColor: '#000000',
  },
  headerButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
});

export default function TabLayout() {
  const { colors } = useTheme();
  const startupStarted = useRef(false);
  const headerRight = useMemo(() => {
    function HeaderRight() {
      return <SettingsHeaderButton color={colors.primary} />;
    }
    return HeaderRight;
  }, [colors.primary]);

  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    if (startupStarted.current) return;
    startupStarted.current = true;

    let cancelled = false;
    let engagementTimer: ReturnType<typeof setTimeout> | undefined;
    let attTimer: ReturnType<typeof setTimeout> | undefined;

    const interaction = InteractionManager.runAfterInteractions(() => {
      const delayMs = Platform.OS === 'ios' ? IOS_ATT_DELAY_MS : 0;
      attTimer = setTimeout(() => {
        if (cancelled) return;
        void bootstrapAdsAfterUiReady()
          .catch((error) => console.error('[App] Failed to initialize ads:', error))
          .finally(() => {
            if (cancelled) return;
            engagementTimer = setTimeout(() => {
              if (!cancelled) {
                void runAppEngagementOnLaunch();
              }
            }, ENGAGEMENT_AFTER_ADS_MS);
          });
      }, delayMs);
    });

    return () => {
      cancelled = true;
      interaction.cancel();
      if (attTimer) clearTimeout(attTimer);
      if (engagementTimer) clearTimeout(engagementTimer);
    };
  }, []);

  return (
    <Tabs
      tabBar={(props) => <TabBarWithBanner {...props} />}
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.disabled,
        headerShown: true,
        headerRight,
        freezeOnBlur: true,
        headerStyle: {
          backgroundColor: '#000000',
        },
        headerTitleStyle: {
          fontWeight: '600',
          color: colors.primary,
        },
        tabBarStyle: {
          backgroundColor: '#000000',
          borderTopWidth: 0,
          elevation: 0,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarIcon: ({ color, size }) => <Sun size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="calculator"
        options={{
          title: 'Calculator',
          tabBarIcon: ({ color, size }) => <Calculator size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Calendar',
          tabBarIcon: ({ color, size }) => <CalendarDays size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="journal"
        options={{
          title: 'Journal',
          tabBarIcon: ({ color, size }) => <BookOpen size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
          tabBarIcon: ({ color, size }) => <History size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
