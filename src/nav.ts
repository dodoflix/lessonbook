import type { createBrowserRouter, NavigateOptions, To } from 'react-router';

import { appPath } from '@/sync/webPath';

type Router = ReturnType<typeof createBrowserRouter>;

/**
 * Imperative navigation for code outside React (notification handlers, sync callbacks) and a modal
 * helper for code inside it. Modal "sheet" routes render over the page they were opened from
 * (`state.background`): open them with `openModal`, close with `closeModal`.
 */
let router: Router | null = null;

/** A sheet open the router has not committed yet. Cleared on commit; the state check in `openModal` takes over from there. */
let pending: { to: string; at: number } | null = null;

export const setRouter = (r: Router) => {
  router = r;
  r.subscribe((s) => {
    if (pending && isSameTarget({ pathname: appPath(s.location.pathname), search: s.location.search }, pending.to)) pending = null;
  });
};

export function navigate(to: To, opts?: NavigateOptions) {
  if (router) void router.navigate(to, opts);
  else location.assign(String(to));
}

/** Sheet routes: render as a dialog over the page they were opened from. */
export const MODAL_PATHS = ['/log', '/session', '/payment', '/student-form', '/group-form', '/avatar', '/report', '/export'] as const;
export const isModalPath = (pathname: string) => MODAL_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** True when `to` (a path with optional query) is the page the router is on or already heading to. */
export function isSameTarget(current: { pathname: string; search: string }, to: string): boolean {
  const u = new URL(to, 'http://x');
  return u.pathname === current.pathname && u.search === current.search;
}

/** Open a sheet route over the current page (a sheet opened from a sheet keeps the original page behind). A push to where we already are (or are heading) is ignored: a double tap must not stack two history entries. */
export function openModal(to: string) {
  // The router may not have committed the first tap's navigation yet when a second one arrives (slow device, lazy route): the same target within a double tap is one open.
  const now = performance.now();
  if (pending && pending.to === to && now - pending.at < 400) return;
  pending = { to, at: now };
  // router.state.location carries the basename ("/lessonbook/…" on Pages); <Routes location> and useLocation() do not.
  const loc = router && { ...router.state.location, pathname: appPath(router.state.location.pathname) };
  const heading = router && (router.state.navigation.location ?? router.state.location);
  if (heading && isSameTarget({ pathname: appPath(heading.pathname), search: heading.search }, to)) return;
  // A sheet loaded directly has no page behind it; Today stands in so the new sheet isn't dropped.
  const background = loc?.state?.background ?? (loc && isModalPath(loc.pathname) ? { pathname: '/', search: '', hash: '' } : loc);
  navigate(to, { state: { background } });
}

/** Close the sheet: back to the page underneath, or Today when the sheet was opened by a direct load. */
export function closeModal() {
  if (router?.state.location.state?.background) void router.navigate(-1);
  else navigate('/', { replace: true });
}
