import { type RemoteFile, SyncError, type SyncTarget } from './types';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

/** `getToken(true)` must return a fresh token or throw SyncError('auth'). */
export function driveTarget(getToken: (forceRefresh?: boolean) => Promise<string>): SyncTarget {
  const ids = new Map<string, string>();

  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${await getToken(attempt > 0)}` } });
      } catch (e) {
        if (e instanceof SyncError) throw e;
        throw new SyncError('offline');
      }
      if (res.status === 401 && attempt === 0) continue; // expired: refresh once
      if (res.status === 403) {
        const body = await res.text();
        // Google's consent screen lets people untick the Drive box: then the token lacks the scope.
        if (/insufficient/i.test(body)) throw new SyncError('scope');
        if (/rate_?limit/i.test(body)) throw new SyncError('server', 'rate limited'); // retry later, not a sign-in problem
      }
      if (res.status === 401 || res.status === 403) throw new SyncError('auth');
      if (!res.ok) throw new SyncError('server', `Drive ${res.status}`);
      return res;
    }
  }

  return {
    async list() {
      const out: RemoteFile[] = [];
      let pageToken = '';
      do {
        const q = new URLSearchParams({
          spaces: 'appDataFolder',
          q: "name contains 'lessonbook-' and trashed = false",
          fields: 'nextPageToken, files(id, name, md5Checksum, modifiedTime)',
          pageSize: '1000',
        });
        if (pageToken) q.set('pageToken', pageToken);
        const body = await (await call(`${API}?${q}`)).json();
        for (const f of body.files ?? []) {
          if (!ids.has(f.name)) ids.set(f.name, f.id);
          out.push({ name: f.name, version: f.md5Checksum ?? f.modifiedTime });
        }
        pageToken = body.nextPageToken ?? '';
      } while (pageToken);
      return out;
    },
    async read(name) {
      return (await call(`${API}/${ids.get(name)}?alt=media`)).text();
    },
    async write(name, text) {
      const id = ids.get(name);
      if (id) {
        await call(`${UPLOAD}/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: text });
        return;
      }
      const boundary = 'lessonbook-boundary';
      const body =
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
        JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'application/json' }) +
        `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${boundary}--`;
      const res = await call(`${UPLOAD}?uploadType=multipart&fields=id`, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      });
      ids.set(name, (await res.json()).id);
    },
    async remove(name) {
      const id = ids.get(name);
      if (!id) return;
      await call(`${API}/${id}`, { method: 'DELETE' });
      ids.delete(name);
    },
  };
}
