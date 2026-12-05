import { isContended } from '../protocol';

// A busy pool is another live window, not a broken browser: the app waits instead of showing "not saved" next to saved data.
test('only a held access handle counts as contention', () => {
  expect(isContended(new DOMException('Failed to execute createSyncAccessHandle', 'NoModificationAllowedError'))).toBe(true);
  expect(isContended(new Error('Access Handles cannot be created if there is another open Access Handle'))).toBe(true);
  expect(isContended(new DOMException('The operation failed for an unknown transient reason', 'UnknownError'))).toBe(false); // WebKit private mode: memory
  expect(isContended(undefined)).toBe(false);
});
