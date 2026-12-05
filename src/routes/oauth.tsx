import { useEffect, useState } from 'react';
import { Navigate } from 'react-router';

import { useOnboarded } from '@/features/onboarding/state';
import { takeReturn } from '@/sync/google';
import { completeGoogleWebSignIn } from '@/sync/manager';
import { Loading } from '@/ui/kit';

/**
 * Where Google sends the browser back to (`/oauth#access_token=…`). Stores the token, starts the first
 * sync, then returns to where sign-in started. Reachable both before and after onboarding, so it only
 * redirects to a route the current state allows.
 */
export function OAuthReturn() {
  const onboarded = useOnboarded();
  const [back, setBack] = useState<{ to: string; state: unknown } | null>(null);
  useEffect(() => {
    const to = takeReturn();
    void completeGoogleWebSignIn().finally(() => setBack(to));
  }, []);
  if (back === null) return <Loading />;
  return <Navigate to={!onboarded ? '/onboarding' : back.to === '/onboarding' ? '/' : back.to} state={back.state} replace />;
}
