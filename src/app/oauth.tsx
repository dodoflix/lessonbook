import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { completeGoogleWebSignIn } from '@/sync/manager';
import { Loading } from '@/ui/kit';

/**
 * Where Google sends the browser back to (web: `/oauth#access_token=…`). Stores the token, then returns to Settings.
 * On native the system browser sheet intercepts the redirect; this route only catches a stray deep link.
 */
export default function OAuthReturn() {
  const [done, setDone] = useState(Platform.OS !== 'web');
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    completeGoogleWebSignIn().finally(() => setDone(true));
  }, []);
  return done ? <Redirect href="/settings" /> : <Loading />;
}
