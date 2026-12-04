import type { createBrowserRouter, NavigateOptions, To } from 'react-router';

import { appPath } from '@/sync/webPath';

type Router = ReturnType<typeof createBrowserRouter>;

/**
 * Imperative navigation for code outside React (notification handlers, sync callbacks) and a modal
 * helper for code inside it. Modal "sheet" routes render over the page they were opened from
 * (`state.background`): open them with `openModal`, close with `closeModal`.
 */
let router: Router | null = null;

export const setRouter = (r: Router) => {
  router = r;
};

export function navigate(to: To, opts?: NavigateOptions) {
  if (router) void router.navigate(to, opts);
  else location.assign(String(to));
}

/** Sheet routes: render as a dialog over the page they were opened from. */
export const MODAL_PATHS = ['/log', '/session', '/payment', '/student-form', '/group-form', '/avatar', '/report'] as const;
export const isModalPath = (pathname: string) => MODAL_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** Open a sheet route over the current page (a sheet opened from a sheet keeps the original page behind). */
export function openModal(to: string) {
  // router.state.location carries the basename ("/lessonbook/…" on Pages); <Routes location> and useLocation() do not.
  const loc = router && { ...router.state.location, pathname: appPath(router.state.location.pathname) };
  // A sheet loaded directly has no page behind it; Today stands in so the new sheet isn't dropped.
  const background = loc?.state?.background ?? (loc && isModalPath(loc.pathname) ? { pathname: '/', search: '', hash: '' } : loc);
  navigate(to, { state: { background } });
}

/** Close the sheet: back to the page underneath, or Today when the sheet was opened by a direct load. */
export function closeModal() {
  if (router?.state.location.state?.background) void router.navigate(-1);
  else navigate('/', { replace: true });
}
