import '@/global.css';

import { Baloo2_600SemiBold, Baloo2_700Bold } from '@expo-google-fonts/baloo-2';
import { Nunito_500Medium, Nunito_500Medium_Italic, Nunito_700Bold, useFonts } from '@expo-google-fonts/nunito';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { openDb } from '@/db/db';
import { restoreOnboarded, useOnboarded } from '@/features/onboarding/state';
import { ReminderHost } from '@/features/reminders';
import { restoreLanguage, t } from '@/i18n';
import { startSync } from '@/sync/manager';
import { CelebrationHost } from '@/ui/celebrate';
import { Loading, Text } from '@/ui/kit';
import { useTheme } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();

/** Sheet presentation: native form sheet on iOS, centered modal card on web/Android. */
const sheet =
  Platform.OS === 'ios'
    ? { presentation: 'formSheet' as const, sheetGrabberVisible: true, sheetAllowedDetents: [1] }
    : { presentation: 'transparentModal' as const, animation: 'fade' as const };

export default function RootLayout() {
  const { dark, c } = useTheme();
  const [fontsLoaded, fontError] = useFonts({ Baloo2_600SemiBold, Baloo2_700Bold, Nunito_500Medium, Nunito_500Medium_Italic, Nunito_700Bold });
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string>();
  const onboarded = useOnboarded();

  useEffect(() => {
    openDb()
      .then(() => Promise.all([restoreLanguage(), restoreOnboarded()]))
      .then(() => {
        void startSync();
        setDbReady(true);
      }, (e) => setDbError(String(e)));
  }, []);

  const ready = (fontsLoaded || !!fontError) && dbReady;
  useEffect(() => {
    if (ready || dbError) SplashScreen.hideAsync();
  }, [ready, dbError]);

  if (dbError) {
    return (
      <Text style={{ padding: 24 }} color={c.danger}>
        {t('common.errors.dbOpen', { error: dbError })}
      </Text>
    );
  }
  if (!ready) return <Loading />;

  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: c.bg, card: c.surface, text: c.text, border: c.border, primary: c.accent } }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Protected guard={onboarded}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="log" options={sheet} />
          <Stack.Screen name="session" options={sheet} />
          <Stack.Screen name="student-form" options={sheet} />
          <Stack.Screen name="group-form" options={sheet} />
          <Stack.Screen name="payment" options={sheet} />
          <Stack.Screen name="report/[id]" options={{ presentation: 'modal' }} />
        </Stack.Protected>
        <Stack.Protected guard={!onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Screen name="avatar" options={sheet} />
      </Stack>
      <ReminderHost />
      <CelebrationHost />
    </ThemeProvider>
  );
}
