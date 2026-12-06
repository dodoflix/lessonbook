export {}; // a module, for the top-level await below

const meta = new Map<string, string>();
vi.mock('@/db/db', () => ({
  getMeta: async (k: string) => meta.get(k) ?? null,
  setMeta: async (k: string, v: string | null) => void (v === null ? meta.delete(k) : meta.set(k, v)),
}));

const assign = vi.fn();
const session = new Map<string, string>();
const env = { online: true, standalone: undefined as boolean | undefined, busy: false, historyState: null as unknown };
const location = { hash: '', origin: 'https://app.test', pathname: '/students', search: '?tab=groups', assign };
vi.stubGlobal('window', { location, history: { get state() { return env.historyState; } } });
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => session.get(k) ?? null,
  setItem: (k: string, v: string) => void session.set(k, v),
  removeItem: (k: string) => void session.delete(k),
});
vi.stubGlobal('navigator', { get onLine() { return env.online; }, get standalone() { return env.standalone; } });
vi.stubGlobal('document', { querySelector: () => (env.busy ? {} : null), activeElement: null });
vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ email: 'teacher@example.com' })));

const google = await import('../google');

const MIN = 60_000;
const tokens = (expiresIn: number) => JSON.stringify({ access: 'tok', expiresAt: Date.now() + expiresIn });
const redirectQuery = () => new URL(assign.mock.calls.at(-1)![0] as string).searchParams;

beforeEach(() => {
  meta.clear();
  session.clear();
  assign.mockClear();
  Object.assign(env, { online: true, standalone: undefined, busy: false, historyState: null });
  meta.set('google_client_id', 'cid');
  meta.set('google_account', 'teacher@example.com');
  meta.set('secret_google_tokens', tokens(-MIN)); // an expired token
});

test('a valid token is reused with no sign-in; an expired one asks for it; a 401 drops it', async () => {
  meta.set('secret_google_tokens', tokens(60 * MIN));
  expect(await google.getAccessToken()).toBe('tok');
  expect(await google.authHealth()).toBe('ok');
  expect(assign).not.toHaveBeenCalled();
  await expect(google.getAccessToken(true)).rejects.toMatchObject({ code: 'auth' }); // Drive said 401
  expect(meta.has('secret_google_tokens')).toBe(false);
  meta.set('secret_google_tokens', tokens(-1000));
  await expect(google.getAccessToken()).rejects.toMatchObject({ code: 'auth' });
  env.online = false;
  await expect(google.getAccessToken()).rejects.toMatchObject({ code: 'offline' }); // no sign-in prompt for a dead network
});

test('launch renews an expired token quietly and returns to the same URL, sheet and all', async () => {
  env.historyState = { usr: { background: { pathname: '/students', search: '?tab=groups' } }, key: 'k' };
  expect(await google.renewIfDue('boot', true, 0, Date.now())).toBe(true);
  const q = redirectQuery();
  expect([q.get('prompt'), q.get('login_hint')]).toEqual(['none', 'teacher@example.com']);
  expect(google.takeReturn()).toEqual({ to: '/students?tab=groups', state: { background: { pathname: '/students', search: '?tab=groups' } } });
  expect(google.takeReturn()).toEqual({ to: '/', state: undefined }); // taken once

  expect(await google.renewIfDue('boot', true, 0, Date.now() + 5 * MIN)).toBe(false); // loop guard: the redirect is out
  expect(assign).toHaveBeenCalledTimes(1);
});

test('mid-use expiry is only "pending": no redirect, no sign-in, until a launch or a long-away resume', async () => {
  expect(await google.authHealth()).toBe('pending');
  expect(await google.renewIfDue('resume', true, 30_000)).toBe(false); // a quick app switch
  env.busy = true;
  expect(await google.renewIfDue('resume', true, 10 * MIN)).toBe(false); // a sheet is open
  expect(assign).not.toHaveBeenCalled();
  env.busy = false;
  expect(await google.renewIfDue('resume', true, 10 * MIN)).toBe(true); // reads as relaunching the app
});

test('Google refusing the silent attempt means "sign in again" (calm, once a day); a sign-in resets it', async () => {
  await google.renewIfDue('boot', true, 0, Date.now());
  const state = session.get('google_oauth_state')!;
  expect(await google.finishWebSignIn(`#error=interaction_required&state=${state}`)).toBe('silent-refused');
  expect(await google.authHealth()).toBe('sign-in');
  expect(await google.renewIfDue('boot', true, 0, Date.now())).toBe(false);
  expect(await google.renewIfDue('manual', true)).toBe(false); // the button now says "Sign in again"

  await google.signIn();
  expect(redirectQuery().has('prompt')).toBe(false);
  const next = session.get('google_oauth_state')!;
  expect(await google.finishWebSignIn(`#access_token=new&expires_in=3600&state=${next}`)).toBe('signed-in');
  expect(meta.has('google_silent')).toBe(false);
  expect(await google.authHealth()).toBe('ok');
  expect(await google.getAccessToken()).toBe('new');
});

test('a silent renewal that Drive still rejects does not redirect again', async () => {
  const t0 = Date.now() - 5 * MIN;
  await google.renewIfDue('boot', true, 0, t0);
  const state = session.get('google_oauth_state')!;
  expect(await google.finishWebSignIn(`#access_token=n&expires_in=3600&state=${state}`)).toBe('signed-in');
  await google.getAccessToken(true).catch(() => {}); // Drive 401 right after the renewal
  expect(await google.renewIfDue('boot', true, 0, Date.now())).toBe(false);
  expect(await google.authHealth()).toBe('pending');
});

test('an installed app (standalone, iOS included) renews at launch exactly like a browser tab', async () => {
  env.standalone = true;
  expect(await google.renewIfDue('boot', true)).toBe(true);
  expect(redirectQuery().get('prompt')).toBe('none');
  expect(await google.authHealth()).toBe('pending'); // not "sign in": nothing refused
});

test('Google refusing for each refusal code means Reconnect; a hiccup is retried at the next launch instead', async () => {
  for (const code of ['login_required', 'interaction_required', 'consent_required']) {
    meta.delete('google_silent');
    await google.renewIfDue('boot', true);
    expect(await google.finishWebSignIn(`#error=${code}&state=${session.get('google_oauth_state')}`)).toBe('silent-refused');
    expect(await google.authHealth()).toBe('sign-in');
  }
  meta.delete('google_silent');
  await google.renewIfDue('boot', true, 0, Date.now() - 11 * MIN);
  expect(await google.finishWebSignIn(`#error=temporarily_unavailable&state=${session.get('google_oauth_state')}`)).toBe('failed');
  expect(await google.authHealth()).toBe('pending');
  expect(await google.renewIfDue('boot', true)).toBe(true); // the next launch simply tries again
});

test('offline at launch: pending, nothing stamped, tried again when back', async () => {
  env.online = false;
  expect(await google.renewIfDue('boot', true)).toBe(false);
  expect(meta.has('google_silent')).toBe(false);
  expect(await google.authHealth()).toBe('pending');
  env.online = true;
  expect(await google.renewIfDue('boot', true)).toBe(true);
});

test('an interactive refusal or a foreign redirect is just a failure, not a silent refusal', async () => {
  await google.signIn();
  const state = session.get('google_oauth_state')!;
  expect(await google.finishWebSignIn(`#error=access_denied&state=${state}`)).toBe('failed');
  expect(meta.has('google_silent')).toBe(false);
  await google.signIn();
  expect(await google.finishWebSignIn('#access_token=x&state=forged')).toBe('failed');
  expect(meta.get('secret_google_tokens')).toContain('tok'); // untouched
});

test('starting a redirect marks the status "redirecting" before the page leaves', async () => {
  const { getSyncStatus, setSyncStatus } = await import('../status');
  setSyncStatus({ redirecting: false });
  let during: boolean | null = null;
  assign.mockImplementationOnce(() => void (during = getSyncStatus().redirecting));
  await google.signIn();
  expect(during).toBe(true);
});
