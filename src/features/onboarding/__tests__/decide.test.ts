import { isRestored, syncSettled } from '../decide';

const none = { students: 0, groups: 0, lessons: 0, settings: 0 };

describe('isRestored', () => {
  test('empty database is a fresh account', () => expect(isRestored(none)).toBe(false));
  test.each(['students', 'groups', 'lessons', 'settings'] as const)('any %s row means data was restored', (k) => {
    expect(isRestored({ ...none, [k]: 1 })).toBe(true);
  });
});

describe('syncSettled', () => {
  const base = { connected: true, state: 'idle' as const, lastSyncedAt: '2026-01-01T00:00:00Z' };
  test('idle with a completed round', () => expect(syncSettled(base)).toBe(true));
  test('idle before the first round has finished', () => expect(syncSettled({ ...base, lastSyncedAt: null })).toBe(false));
  test('still syncing', () => expect(syncSettled({ ...base, state: 'syncing' })).toBe(false));
  test.each(['error', 'offline'] as const)('%s counts as settled', (state) => {
    expect(syncSettled({ ...base, state, lastSyncedAt: null })).toBe(true);
  });
  test('not connected is never settled', () => expect(syncSettled({ ...base, connected: false })).toBe(false));
});
