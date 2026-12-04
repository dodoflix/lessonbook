import { appPath, webRedirectUri } from '../webPath';

test('redirect URI includes the base path only when one is set', () => {
  expect(webRedirectUri('https://dodoflix.github.io', '/lessonbook')).toBe('https://dodoflix.github.io/lessonbook/oauth');
  expect(webRedirectUri('https://dodoflix.github.io', '/lessonbook/')).toBe('https://dodoflix.github.io/lessonbook/oauth');
  expect(webRedirectUri('http://localhost:8081', undefined)).toBe('http://localhost:8081/oauth');
  expect(webRedirectUri('http://localhost:8081', '')).toBe('http://localhost:8081/oauth');
});

test('app path strips the base path on a segment boundary', () => {
  expect(appPath('/lessonbook/settings', '/lessonbook')).toBe('/settings');
  expect(appPath('/lessonbook', '/lessonbook')).toBe('/');
  expect(appPath('/lessonbook/oauth', '/lessonbook')).toBe('/oauth');
  expect(appPath('/lessonbookshelf', '/lessonbook')).toBe('/lessonbookshelf');
  expect(appPath('/settings', undefined)).toBe('/settings');
});
