import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { useOnboarded } from '@/features/onboarding/state';
import { takeReturnPath } from '@/sync/google';
import { completeGoogleWebSignIn } from '@/sync/manager';
import { Loading } from '@/ui/kit';

/**
 * Where Google sends the browser back to (web: `/oauth#access_token=…`). Stores the token, starts the
 * first sync, then returns to where sign-in started. On native the system browser sheet intercepts
 * the redirect; this route only catches a stray deep link. It is the one route that is reachable both
 * before and after onboarding, so it must only redirect to a route the current state allows.
 */
export default function OAuthReturn() {
  const onboarded = useOnboarded();
  const [back, setBack] = useState<string | null>(Platform.OS === 'web' ? null : '/');
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const to = takeReturnPath();
    completeGoogleWebSignIn().finally(() => setBack(to));
  }, []);
  if (back === null) return <Loading />;
  const target = !onboarded ? '/onboarding' : back === '/onboarding' ? '/' : back;
  return <Redirect href={target as '/'} />;
}
