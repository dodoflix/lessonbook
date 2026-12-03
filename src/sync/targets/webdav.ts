import { Platform } from 'react-native';

import { type RemoteFile, SyncError, type SyncTarget } from '../types';

export interface WebDavConfig {
  url: string;
  user: string;
  password: string;
}

const utf8Base64 = (s: string) => {
  let bin = '';
  for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
  return btoa(bin);
};

const tag = (name: string, xml: string) => xml.match(new RegExp(`<(?:\\w+:)?${name}[^>]*>([^<]*)<`, 'i'))?.[1]?.trim();

/** Pull file entries out of a PROPFIND multistatus. Regex, not a DOM parser: one flat shape, and native has no DOMParser. */
export function parsePropfind(xml: string): RemoteFile[] {
  const out: RemoteFile[] = [];
  for (const block of xml.match(/<(?:\w+:)?response[\s>][\s\S]*?<\/(?:\w+:)?response>/gi) ?? []) {
    const href = tag('href', block);
    if (!href || href.endsWith('/')) continue;
    const name = decodeURIComponent(href.split('/').pop()!);
    out.push({ name, version: tag('getetag', block) ?? tag('getlastmodified', block) ?? '' });
  }
  return out;
}

export function webdavTarget({ url, user, password }: WebDavConfig): SyncTarget {
  const base = `${url.replace(/\/+$/, '')}/Lessonbook/`;
  const auth = { Authorization: `Basic ${utf8Base64(`${user}:${password}`)}` };

  async function call(path: string, init: RequestInit & { headers?: Record<string, string> }) {
    let res: Response;
    try {
      res = await fetch(base + path, { ...init, headers: { ...auth, ...init.headers } });
    } catch {
      // A browser reports CORS refusals exactly like being offline.
      throw new SyncError(Platform.OS === 'web' ? 'cors' : 'offline');
    }
    if (res.status === 401 || res.status === 403) throw new SyncError('auth');
    return res;
  }

  let folderReady = false;
  async function ensureFolder() {
    if (folderReady) return;
    const res = await call('', { method: 'MKCOL' });
    // 405 = already exists. Some servers answer 409/301 for an existing collection; PROPFIND below is the real test.
    if (!res.ok && res.status !== 405 && res.status !== 301 && res.status !== 409) throw new SyncError('server', `MKCOL ${res.status}`);
    folderReady = true;
  }

  return {
    async list() {
      await ensureFolder();
      const res = await call('', { method: 'PROPFIND', headers: { Depth: '1', 'Content-Type': 'application/xml' } });
      if (res.status === 404) throw new SyncError('server', 'folder missing');
      if (res.status !== 207) throw new SyncError('server', `PROPFIND ${res.status}`);
      return parsePropfind(await res.text());
    },
    async read(name) {
      const res = await call(encodeURIComponent(name), { method: 'GET' });
      if (!res.ok) throw new SyncError('server', `GET ${res.status}`);
      return res.text();
    },
    async write(name, text) {
      const res = await call(encodeURIComponent(name), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: text });
      if (!res.ok) throw new SyncError('server', `PUT ${res.status}`);
    },
  };
}
