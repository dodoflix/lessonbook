import { SyncError } from '../types';

vi.mock('@/db/db', () => ({ getMeta: async () => null, setMeta: async () => {}, subscribe: () => () => {} }));
vi.mock('../store', () => ({ dbStore: () => ({}) }));
vi.mock('../drive', () => ({ driveTarget: () => ({}) }));
const syncRound = vi.fn();
vi.mock('../engine', () => ({ syncRound: (...a: unknown[]) => syncRound(...a) }));
vi.mock('../google', () => ({
  authHealth: async () => 'ok',
  getAccessToken: async () => 'tok',
  getAccount: async () => null,
  initialUrlHash: '',
  finishWebSignIn: async () => 'failed',
  renewIfDue: async () => false,
  signIn: vi.fn(async () => {
    setSyncStatus({ redirecting: true });
  }),
  signOut: async () => {},
}));

vi.stubGlobal('window', { location: { pathname: '/settings' } });

const { connectGoogle, syncNow } = await import('../manager');
const { getSyncStatus, setSyncStatus } = await import('../status');
const { signIn } = await import('../google');

beforeEach(() => {
  syncRound.mockReset();
  setSyncStatus({ connected: true, state: 'idle', error: null, needsSignIn: false, pending: false, redirecting: false });
});

test('connecting reports success the moment the page is leaving, with a calm redirecting state and no error', async () => {
  expect(await connectGoogle()).toBe(true); // the caller must not read "page is leaving" as a failure
  expect(getSyncStatus()).toMatchObject({ redirecting: true, error: null, needsSignIn: false });
});

test('a connect that cannot start rejects and leaves nothing "redirecting"', async () => {
  vi.mocked(signIn).mockRejectedValueOnce(new SyncError('auth', 'no client id'));
  await expect(connectGoogle()).rejects.toThrow('no client id');
  expect(getSyncStatus().redirecting).toBe(false);
});

test('a request cut off by the page leaving for Google is not reported as an error', async () => {
  syncRound.mockImplementation(async () => {
    setSyncStatus({ redirecting: true }); // the redirect starts while the round is in flight
    throw new SyncError('offline'); // the aborted fetch
  });
  await syncNow();
  expect(getSyncStatus()).toMatchObject({ error: null, state: 'syncing', redirecting: true });
  await syncNow(); // and nothing new starts while leaving
  expect(syncRound).toHaveBeenCalledTimes(1);
});

test('the same failure on a normal page is reported', async () => {
  syncRound.mockRejectedValue(new SyncError('offline'));
  await syncNow();
  expect(getSyncStatus()).toMatchObject({ state: 'offline', error: 'offline' });
});
