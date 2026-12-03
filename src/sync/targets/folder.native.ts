import { Directory, File } from 'expo-file-system';
import { Platform } from 'react-native';

import { FolderBookmark } from '../../../modules/folder-bookmark';
import { type FolderRef, isSyncFileName, type RemoteFile, SyncError, type SyncTarget } from '../types';

const SUBFOLDER = 'Lessonbook';

export const folderSupported = true;

/** Native OS folder picker. `null` when the teacher cancels. */
export async function pickFolder(): Promise<FolderRef | null> {
  if (Platform.OS === 'ios' && FolderBookmark) return FolderBookmark.pickFolder();
  try {
    const dir = await Directory.pickDirectoryAsync(); // Android: SAF, takes a persistable permission
    return { name: dir.name, uri: dir.uri };
  } catch {
    return null; // the picker rejects on cancel
  }
}

/** Open the remembered folder. `ref` is returned updated when iOS refreshed a stale bookmark. */
export async function openFolder(ref: FolderRef): Promise<{ target: SyncTarget; ref: FolderRef }> {
  try {
    return Platform.OS === 'ios' && FolderBookmark && ref.bookmark ? await openIos(ref) : openAndroid(ref);
  } catch (e) {
    if (e instanceof SyncError) throw e;
    throw new SyncError('folderGone', String(e));
  }
}

/** Android keeps its permission; iOS may have lost the bookmark: either way the fix is picking again. */
export const reconnectFolder = (_ref: FolderRef) => pickFolder();

async function openIos(ref: FolderRef) {
  const fb = FolderBookmark!;
  const r = await fb.resolveBookmark(ref.bookmark!);
  const dir = await fb.ensureSubfolder(r.uri, SUBFOLDER);
  const target: SyncTarget = {
    list: async () => (await fb.listFiles(dir)).filter((f) => isSyncFileName(f.name)),
    read: (name) => fb.readText(dir, name),
    write: (name, text) => fb.writeText(dir, name, text),
  };
  return { target, ref: r.stale ? { ...ref, uri: r.uri, bookmark: r.bookmark } : ref };
}

function openAndroid(ref: FolderRef) {
  const root = new Directory(ref.uri!);
  if (!root.exists) throw new SyncError('folderGone');
  const find = (name: string) => root.list().find((e): e is Directory => e instanceof Directory && e.name === name);
  const sub = find(SUBFOLDER) ?? root.createDirectory(SUBFOLDER);
  const files = () => sub.list().filter((e): e is File => e instanceof File);
  const target: SyncTarget = {
    async list(): Promise<RemoteFile[]> {
      return files()
        .filter((f) => isSyncFileName(f.name))
        .map((f) => ({ name: f.name, version: `${f.modificationTime ?? 0}:${f.size}` }));
    },
    read: (name) => files().find((f) => f.name === name)!.text(),
    async write(name, text) {
      const file = files().find((f) => f.name === name) ?? sub.createFile(name, 'application/json');
      await file.write(text);
    },
  };
  return { target, ref };
}
