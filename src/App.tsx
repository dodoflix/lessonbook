import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';

import { useOnboarded } from '@/features/onboarding/state';
import { WipedHost } from '@/features/erase/Wiped';
import { PinHost } from '@/features/privacy/PinSheet';
import { ReconnectPrompt } from '@/sync/ReconnectPrompt';
import { ReminderHost } from '@/features/reminders';
import { Onboarding } from '@/routes/onboarding';
import { OAuthReturn } from '@/routes/oauth';
import { isModalPath } from '@/nav';
import { modalRoutes, pageRoutes } from '@/routes';
import { sectionOf, Shell } from '@/shell/Shell';
import { useBoot } from '@/shell/boot';
import { DbErrorScreen, LoadingScreen, OtherTabScreen } from '@/shell/Gate';
import { CelebrationHost, ConfirmHost, PrintHost } from '@/ui/kit';
import { UpdateToast } from '@/pwa/UpdateToast';

// Component showcase: development builds only.
const Kit = import.meta.env.DEV ? lazy(() => import('@/ui/showcase/Showcase')) : null;

/**
 * Background-location pattern: a sheet route (`/log`, …) renders as a dialog over the page it was opened
 * from (`location.state.background`); a direct load renders it over Today.
 */
function Workspace() {
  const location = useLocation();
  const modal = isModalPath(location.pathname);
  const background = location.state?.background as typeof location | undefined;
  const pageLocation = background ?? (modal ? { ...location, pathname: '/', search: '', hash: '', key: 'bg' } : location);
  return (
    <Shell section={sectionOf(pageLocation.pathname)}>
      <Routes location={pageLocation}>
        {pageRoutes}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {/* Keyed per history entry: a sheet reopened at the same URL is a fresh dialog, never a reused one that already closed. */}
      {modal ? <Routes key={location.key}>{modalRoutes}</Routes> : null}
      <ReminderHost />
    </Shell>
  );
}

function Pages() {
  const { pathname } = useLocation();
  const onboarded = useOnboarded();
  if (pathname === '/oauth') return <OAuthReturn />; // reachable before and after onboarding
  if (Kit && pathname === '/__kit') return <Suspense><Kit /></Suspense>;
  if (!onboarded) return pathname === '/onboarding' ? <Onboarding /> : <Navigate to="/onboarding" replace />;
  if (pathname === '/onboarding') return <Navigate to="/" replace />;
  return <Workspace />;
}

export function App() {
  const gate = useBoot();
  return (
    <>
      {gate === 'ready' ? <Pages /> : gate === 'locked' ? <OtherTabScreen /> : gate === 'error' ? <DbErrorScreen /> : <LoadingScreen />}
      <CelebrationHost />
      <ConfirmHost />
      {gate === 'ready' ? <ReconnectPrompt /> : null}
      <PinHost />
      <PrintHost />
      {gate === 'ready' ? <WipedHost /> : null}
      <UpdateToast />
    </>
  );
}
