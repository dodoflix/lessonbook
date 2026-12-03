import { type FolderRef, isSyncFileName, type RemoteFile, SyncError, type SyncTarget } from '../types';

// File System Access API (Chromium). Typed loosely: lib.dom lacks showDirectoryPicker/permissions.
type Handle = any;

const SUBFOLDER = 'Lessonbook';
const MODE = { mode: 'readwrite' };

export const folderSupported = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

// The directory handle is structured-cloneable but not JSON: it lives in IndexedDB.
function idb<T>(run: (store: IDBObjectStore) => IDBRequest<T>, write = false): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('lessonbook-sync', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('handles');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = run(open.result.transaction('handles', write ? 'readwrite' : 'readonly').objectStore('handles'));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    };
  });
}

export async function pickFolder(): Promise<FolderRef | null> {
  try {
    const handle: Handle = await (window as any).showDirectoryPicker(MODE);
    await idb((s) => s.put(handle, 'folder'), true);
    return { name: handle.name };
  } catch (e) {
    if ((e as Error).name === 'AbortError') return null;
    throw e;
  }
}

/** One-tap re-grant after a browser restart (needs a user gesture). */
export async function reconnectFolder(ref: FolderRef): Promise<FolderRef | null> {
  const handle: Handle = await idb((s) => s.get('folder'));
  if (!handle) return pickFolder();
  return (await handle.requestPermission(MODE)) === 'granted' ? ref : null;
}

export async function openFolder(ref: FolderRef): Promise<{ target: SyncTarget; ref: FolderRef }> {
  const handle: Handle = await idb((s) => s.get('folder'));
  if (!handle) throw new SyncError('folderGone');
  if ((await handle.queryPermission(MODE)) !== 'granted') throw new SyncError('auth');
  const wrap = <T,>(p: Promise<T>) =>
    p.catch((e) => {
      throw new SyncError((e as Error).name === 'NotFoundError' ? 'folderGone' : 'server', String(e));
    });
  const sub = () => wrap<Handle>(handle.getDirectoryHandle(SUBFOLDER, { create: true }));
  const target: SyncTarget = {
    async list() {
      const out: RemoteFile[] = [];
      for await (const [name, h] of (await sub()).entries()) {
        if (h.kind !== 'file' || !isSyncFileName(name)) continue;
        const f: File = await h.getFile();
        out.push({ name, version: `${f.lastModified}:${f.size}` });
      }
      return out;
    },
    async read(name) {
      return (await (await (await sub()).getFileHandle(name)).getFile()).text();
    },
    async write(name, text) {
      const w = await (await (await sub()).getFileHandle(name, { create: true })).createWritable(); // swapped in atomically on close
      await w.write(text);
      await w.close();
    },
  };
  return { target, ref };
}
