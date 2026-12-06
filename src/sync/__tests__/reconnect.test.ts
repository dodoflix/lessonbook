import { indicatorOf, type PromptContext, shouldPromptReconnect } from '../reconnect';

const status = { connected: true, state: 'idle' as const, error: null, needsSignIn: false, redirecting: false };

test('the phone header marks only states that need the teacher', () => {
  expect(indicatorOf({ ...status, connected: false })).toBeNull(); // local only
  expect(indicatorOf(status)).toBeNull(); // synced
  expect(indicatorOf({ ...status, state: 'offline', error: 'offline' })).toBeNull();
  expect(indicatorOf({ ...status, state: 'idle', error: null })).toBeNull(); // pending renewal
  expect(indicatorOf({ ...status, state: 'error', error: 'auth', needsSignIn: true })).toBe('reconnect');
  expect(indicatorOf({ ...status, state: 'error', error: 'scope', needsSignIn: true })).toBe('reconnect');
  expect(indicatorOf({ ...status, state: 'idle', error: 'wiped' })).toBe('paused');
  expect(indicatorOf({ ...status, state: 'error', error: 'server' })).toBe('error');
  expect(indicatorOf({ ...status, state: 'error', error: 'auth', needsSignIn: true, redirecting: true })).toBeNull(); // already on the way to Google
});

const ctx = (over: Partial<PromptContext> = {}): PromptContext => ({ connected: true, needsReconnect: true, online: true, busy: false, redirecting: false, promptedThisLaunch: false, ...over });

test('the reconnect prompt: refused renewal asks once per launch, and never gets in the way', () => {
  expect(shouldPromptReconnect(ctx())).toBe(true);
  expect(shouldPromptReconnect(ctx({ online: false }))).toBe(false); // pending, retried at the next launch
  expect(shouldPromptReconnect(ctx({ promptedThisLaunch: true }))).toBe(false); // "Not now"
  expect(shouldPromptReconnect(ctx({ connected: false }))).toBe(false); // disconnected on purpose
  expect(shouldPromptReconnect(ctx({ needsReconnect: false }))).toBe(false);
  expect(shouldPromptReconnect(ctx({ busy: true }))).toBe(false); // onboarding or another sheet
  expect(shouldPromptReconnect(ctx({ redirecting: true }))).toBe(false);
});
