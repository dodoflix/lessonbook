/** Base path from Vite's `base` (e.g. "/lessonbook" on GitHub Pages), "" at the root. */
const basePath = (base = import.meta.env.BASE_URL) => `/${(base ?? '').replace(/^\/+|\/+$/g, '')}`.replace(/^\/$/, '');

/** Google OAuth redirect URI on web: the /oauth route under the base path. */
export const webRedirectUri = (origin: string, base?: string) => `${origin}${basePath(base)}/oauth`;

/** App route for a browser pathname: the base path removed (the router adds it back when navigating). */
export const appPath = (pathname: string, base?: string) => {
  const b = basePath(base);
  return b && (pathname === b || pathname.startsWith(`${b}/`)) ? pathname.slice(b.length) || '/' : pathname;
};
