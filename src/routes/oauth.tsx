import { useEffect, useState } from 'react';
import { Navigate } from 'react-router';

import { useOnboarded } from '@/features/onboarding/state';
import { takeReturnPath } from '@/sync/google';
import { completeGoogleWebSignIn } from '@/sync/manager';
import { Loading } from '@/ui/kit';

/**
 * Where Google sends the browser back to (`/oauth#access_token=…`). Stores the token, starts the first
 * sync, then returns to where sign-in started. Reachable both before and after onboarding, so it only
 * redirects to a route the current state allows.
 */
export function OAuthReturn() {
  const onboarded = useOnboarded();
  const [back, setBack] = useState<string | null>(null);
  useEffect(() => {
    const to = takeReturnPath();
    void completeGoogleWebSignIn().finally(() => setBack(to));
  }, []);
  if (back === null) return <Loading />;
  return <Navigate to={!onboarded ? '/onboarding' : back === '/onboarding' ? '/' : back} replace />;
}
