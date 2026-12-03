import { driveTarget } from '../drive';
import { SyncError } from '../types';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => jest.restoreAllMocks());

test('lists appDataFolder files, creates then updates own file, refreshes an expired token once', async () => {
  const calls: { url: string; method: string; auth: string }[] = [];
  let expired = true;
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const u = String(url);
    const auth = (init?.headers as Record<string, string>).Authorization;
    calls.push({ url: u, method: init?.method ?? 'GET', auth });
    if (auth === 'Bearer old' && expired) return json({}, 401);
    if (u.includes('uploadType=multipart')) return json({ id: 'new-id' });
    if (u.includes('uploadType=media')) return json({});
    return json({ files: [{ id: 'p1', name: 'lessonbook-peer.json', md5Checksum: 'abc' }] });
  });
  let refreshed = 0;
  const target = driveTarget(async (force) => {
    if (force) {
      refreshed++;
      expired = false;
      return 'new';
    }
    return expired ? 'old' : 'new';
  });

  expect(await target.list()).toEqual([{ name: 'lessonbook-peer.json', version: 'abc' }]);
  expect(refreshed).toBe(1);
  expect(calls[0].url).toContain('spaces=appDataFolder');

  await target.write('lessonbook-me.json', '{}'); // unknown -> multipart create
  await target.write('lessonbook-me.json', '{}'); // now known -> media update
  expect(calls.slice(-2).map((c) => [c.method, c.url.includes('multipart') ? 'create' : 'update'])).toEqual([
    ['POST', 'create'],
    ['PATCH', 'update'],
  ]);
});

test('a refused token asks the teacher to sign in again; no network means offline', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(json({}, 401));
  await expect(driveTarget(async () => 't').list()).rejects.toMatchObject({ code: 'auth' });
  jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
  const err = await driveTarget(async () => 't').list().catch((e) => e);
  expect(err).toBeInstanceOf(SyncError);
  expect(err.code).toBe('offline');
});
