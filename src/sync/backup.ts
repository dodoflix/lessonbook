import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { today } from '@/domain/dates';

import { merge } from './merge';
import { buildSnapshot, parseSnapshot } from './snapshot';
import { dbStore } from './store';
import type { Snapshot } from './types';

/** Everything on this device as one snapshot file (same format sync uses). */
export async function exportBackup(shareTitle: string): Promise<void> {
  const store = dbStore();
  const text = JSON.stringify(buildSnapshot(await store.readAll(), store.deviceId, store.deviceName, new Date().toISOString()));
  const name = `lessonbook-backup-${today()}.json`;
  if (Platform.OS === 'web') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    return;
  }
  const { File, Paths } = await import('expo-file-system');
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: shareTitle });
}

export interface RestorePreview {
  snapshot: Snapshot;
  /** Records that would be added or updated here. */
  count: number;
}

/** Let the teacher pick a backup file and work out what merging it would change. Throws when it is not a backup. */
export async function pickBackup(): Promise<RestorePreview | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (res.canceled) return null;
  const asset = res.assets[0];
  // fetch() of file:// URIs fails on Android; native reads through expo-file-system.
  const text = asset.file ? await asset.file.text() : await new (await import('expo-file-system')).File(asset.uri).text();
  const snapshot = parseSnapshot(text);
  return { snapshot, count: merge(await dbStore().readAll(), snapshot.tables).count };
}

/** Merge the backup in. Never overwrites newer data on this device. Returns the number of records changed. */
export async function restoreBackup({ snapshot }: RestorePreview): Promise<number> {
  const store = dbStore();
  const r = merge(await store.readAll(), snapshot.tables);
  if (r.count) await store.apply(r.changes, r.maxStamp);
  return r.count;
}
