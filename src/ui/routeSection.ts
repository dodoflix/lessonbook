import type { SectionKey } from './theme';

/** Android/web wrap every tab screen in a section provider, so there is nothing to derive from the route. */
export const useRouteSection = (): SectionKey | null => null;
