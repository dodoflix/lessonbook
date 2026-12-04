import type { createBrowserRouter, NavigateOptions, To } from 'react-router';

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

/** Open a sheet route over the current page (a sheet opened from a sheet keeps the original page behind). */
export function openModal(to: string) {
  const loc = router?.state.location;
  navigate(to, { state: { background: loc?.state?.background ?? loc } });
}

/** Close the sheet: back to the page underneath, or Today when the sheet was opened by a direct load. */
export function closeModal() {
  if (router?.state.location.state?.background) void router.navigate(-1);
  else navigate('/', { replace: true });
}
