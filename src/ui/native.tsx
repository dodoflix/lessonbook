import type * as ios from './native.ios';

/** Android and web: no iOS native controls; callers fall back to the cross-platform ones. */
export const SymbolIcon: typeof ios.SymbolIcon | null = null;
export const NativeSegmented: typeof ios.NativeSegmented | null = null;
export const NativeMenu: typeof ios.NativeMenu | null = null;
