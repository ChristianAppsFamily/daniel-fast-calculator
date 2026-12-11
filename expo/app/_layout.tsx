import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { FastingProvider } from '@/contexts/FastingContext';
import { GuidedPlanProvider } from '@/contexts/GuidedPlanContext';
import { JournalProvider } from '@/contexts/JournalContext';
import { RemindersProvider } from '@/contexts/RemindersContext';
import { ThemeProvider, useTheme } from '@/contexts/ThemeContext';
import { PurchaseProvider } from '@/contexts/PurchaseContext';
import { configureNotificationHandler } from '@/utils/notificationsSetup';

void SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient();

function RootLayoutNav() {
  const { colors } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerBackTitle: 'Back',
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.primary,
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="settings"
        options={{
          title: 'Settings',
          headerTitleStyle: { color: colors.text },
        }}
      />
      <Stack.Screen
        name="reminders"
        options={{
          title: 'Reminders',
          headerTitleStyle: { color: colors.text },
        }}
      />
      <Stack.Screen
        name="notes"
        options={{
          title: 'Notes for this fast',
          headerTitleStyle: { color: colors.text },
        }}
      />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

export default function RootLayout() {
  useEffect(() => {
    configureNotificationHandler();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <PurchaseProvider>
          <FastingProvider>
            <GuidedPlanProvider>
              <JournalProvider>
                <RemindersProvider>
                  <GestureHandlerRootView style={{ flex: 1 }}>
                    <RootLayoutNav />
                  </GestureHandlerRootView>
                </RemindersProvider>
              </JournalProvider>
            </GuidedPlanProvider>
          </FastingProvider>
        </PurchaseProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
