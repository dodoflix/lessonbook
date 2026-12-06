// Mocked Google: the OAuth consent redirect, userinfo, revoke and a fake Drive appDataFolder.
// One FakeGoogle can be installed into several browser contexts: each context is a "device" of the same account.
import { createHash } from 'node:crypto';

import type { BrowserContext, Route } from '@playwright/test';

export interface DriveFile {
  id: string;
  name: string;
  content: string;
  modifiedTime: string;
}

export type Fault = 'scope' | 'auth' | 'rate' | 'server' | 'offline';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization,content-type',
  'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
};

export class FakeGoogle {
  readonly files = new Map<string, DriveFile>();
  email: string | null = 'teacher@example.com';
  /** Every request that reached Drive: "METHOD path". */
  readonly log: string[] = [];
  /** Authorization headers seen by Drive, to assert the token is sent. */
  readonly tokens = new Set<string>();
  /** While set, every Drive call fails the way Google does. */
  fault: Fault | null = null;
  /** Number of consent redirects served (one per "Connect Google" tap). */
  consents = 0;
  /** Number of silent (`prompt=none`) renewals served. */
  silents = 0;
  /** While set, silent renewals fail like an ended Google session (`login_required`, or the given error code). */
  refuseSilent: boolean | string = false;
  private seq = 0;
  private clock = 0;

  /** Seed a snapshot file as another device would have written it. */
  put(name: string, content: string): DriveFile {
    const existing = [...this.files.values()].find((f) => f.name === name);
    const f: DriveFile = existing ?? { id: `file-${++this.seq}`, name, content, modifiedTime: '' };
    f.content = content;
    f.modifiedTime = new Date(Date.UTC(2026, 11, 4, 7, 0, 0) + ++this.clock * 1000).toISOString();
    this.files.set(f.id, f);
    return f;
  }

  byName = (prefix: string) => [...this.files.values()].filter((f) => f.name.startsWith(prefix));

  /** Parsed snapshot content of every device file. */
  snapshots = () => [...this.files.values()].map((f) => ({ name: f.name, snap: JSON.parse(f.content) as { deviceId: string; tables: Record<string, Record<string, unknown>[]> } }));

  async install(context: BrowserContext) {
    await context.route('https://accounts.google.com/**', (route) => {
      const url = new URL(route.request().url());
      const silent = url.searchParams.get('prompt') === 'none';
      if (silent) this.silents++;
      else this.consents++;
      const redirect = url.searchParams.get('redirect_uri') ?? '';
      const state = url.searchParams.get('state') ?? '';
      const frag =
        silent && this.refuseSilent
          ? new URLSearchParams({ error: typeof this.refuseSilent === 'string' ? this.refuseSilent : 'login_required', state })
          : new URLSearchParams({ access_token: `fake-token-${this.consents + this.silents}`, token_type: 'Bearer', expires_in: '3600', scope: url.searchParams.get('scope') ?? '', state });
      // Not a 302: Playwright's WebKit cannot fulfill redirects. A page that bounces straight back behaves the same.
      return route.fulfill({ contentType: 'text/html', body: `<!doctype html><script>location.replace(${JSON.stringify(`${redirect}#${frag}`)})</script>` });
    });
    await context.route('https://openidconnect.googleapis.com/**', (route) => this.reply(route, () => ({ json: { email: this.email, sub: '1' } })));
    await context.route('https://oauth2.googleapis.com/**', (route) => this.reply(route, () => ({ body: '{}' })));
    await context.route('https://www.googleapis.com/drive/v3/files**', (route) => this.reply(route, (r) => this.drive(r)));
    await context.route('https://www.googleapis.com/upload/drive/v3/files**', (route) => this.reply(route, (r) => this.upload(r)));
  }

  private async reply(route: Route, handler: (route: Route) => { json?: unknown; body?: string; status?: number } | Promise<{ json?: unknown; body?: string; status?: number }>) {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    if (url.hostname.endsWith('googleapis.com') && url.pathname.includes('drive')) {
      this.log.push(`${req.method()} ${url.pathname}`);
      const auth = req.headers()['authorization'];
      if (auth) this.tokens.add(auth);
      const faulted = this.faultResponse();
      if (faulted === 'abort') return route.abort('internetdisconnected');
      if (faulted) return route.fulfill({ ...faulted, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }
    const out = await handler(route);
    return route.fulfill({
      status: out.status ?? 200,
      headers: { ...CORS, 'Content-Type': out.json !== undefined ? 'application/json' : 'text/plain' },
      body: out.json !== undefined ? JSON.stringify(out.json) : (out.body ?? ''),
    });
  }

  private faultResponse(): { status: number; body: string } | 'abort' | null {
    switch (this.fault) {
      case 'scope':
        return { status: 403, body: JSON.stringify({ error: { code: 403, message: 'Request had insufficient authentication scopes.', errors: [{ reason: 'insufficientPermissions' }] } }) };
      case 'auth':
        return { status: 401, body: JSON.stringify({ error: { code: 401, message: 'Invalid Credentials' } }) };
      case 'rate':
        return { status: 403, body: JSON.stringify({ error: { code: 403, errors: [{ reason: 'userRateLimitExceeded' }] } }) };
      case 'server':
        return { status: 500, body: '{}' };
      case 'offline':
        return 'abort';
      default:
        return null;
    }
  }

  private drive(route: Route) {
    const url = new URL(route.request().url());
    const id = url.pathname.split('/').pop()!;
    if (route.request().method() === 'DELETE') return this.files.delete(id) ? { status: 204 } : { status: 404, json: { error: { code: 404 } } };
    if (id !== 'files') {
      const f = this.files.get(id);
      return f ? { body: f.content } : { status: 404, json: { error: { code: 404 } } };
    }
    return {
      json: {
        files: [...this.files.values()].filter((f) => f.name.startsWith('lessonbook-')).map((f) => ({ id: f.id, name: f.name, md5Checksum: createHash('md5').update(f.content).digest('hex'), modifiedTime: f.modifiedTime })),
      },
    };
  }

  private upload(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const body = req.postData() ?? '';
    if (req.method() === 'PATCH') {
      const f = this.files.get(url.pathname.split('/').pop()!);
      if (!f) return { status: 404, json: { error: { code: 404 } } };
      this.put(f.name, body);
      return { json: { id: f.id } };
    }
    const boundary = /boundary=(.+)$/.exec(req.headers()['content-type'] ?? '')?.[1] ?? '';
    const [, meta, content] = body.split(`--${boundary}`);
    const name = JSON.parse(meta.slice(meta.indexOf('\r\n\r\n') + 4)).name as string;
    const text = content.slice(content.indexOf('\r\n\r\n') + 4).replace(/\r\n$/, '');
    return { json: { id: this.put(name, text).id } };
  }
}
