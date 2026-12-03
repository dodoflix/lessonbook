import { requireOptionalNativeModule } from 'expo-modules-core';

export interface FolderBookmarkModule {
  /** Native folder picker; the bookmark keeps access across app launches. `null` when cancelled. */
  pickFolder(): Promise<{ bookmark: string; uri: string; name: string } | null>;
  /** Re-opens access to a remembered folder. `bookmark` is refreshed when `stale`. */
  resolveBookmark(bookmark: string): Promise<{ uri: string; stale: boolean; bookmark: string }>;
  /** Creates `<uri>/<name>/` if needed and returns its URL. */
  ensureSubfolder(uri: string, name: string): Promise<string>;
  listFiles(uri: string): Promise<{ name: string; version: string }[]>;
  readText(uri: string, name: string): Promise<string>;
  writeText(uri: string, name: string, text: string): Promise<void>;
}

/** Only present in iOS/iPadOS builds; `null` on web and Android (they use expo-file-system / the browser). */
export const FolderBookmark = requireOptionalNativeModule<FolderBookmarkModule>('FolderBookmark');
