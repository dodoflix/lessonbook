import { expiryOutcome, isFresh, isIosStandalone, parseSilent, parseTokens, type RenewContext, shouldRenew } from '../auth';

const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = 100 * HOUR;

const ctx = (over: Partial<RenewContext> = {}): RenewContext => ({
  trigger: 'boot',
  now: NOW,
  connected: true,
  online: true,
  tokens: { access: 'a', expiresAt: NOW - 1 },
  silent: null,
  iosStandalone: false,
  busy: false,
  awayMs: 0,
  ...over,
});
const expiresIn = (ms: number) => ({ access: 'a', expiresAt: NOW + ms });

test('a token is reused until a minute before it expires', () => {
  expect(isFresh(expiresIn(61_000), NOW)).toBe(true);
  expect(isFresh(expiresIn(60_000), NOW)).toBe(false);
  expect(isFresh(null, NOW)).toBe(false);
});

test('boot renews a missing, expired or soon-expiring token, and leaves a healthy one alone', () => {
  expect(shouldRenew(ctx({ tokens: null }))).toBe(true);
  expect(shouldRenew(ctx())).toBe(true);
  expect(shouldRenew(ctx({ tokens: expiresIn(9 * MIN) }))).toBe(true);
  expect(shouldRenew(ctx({ tokens: expiresIn(11 * MIN) }))).toBe(false);
  expect(shouldRenew(ctx({ connected: false }))).toBe(false);
  expect(shouldRenew(ctx({ online: false }))).toBe(false);
});

test('resume renews only after being away 5+ minutes, with a token about to die, and never mid-typing', () => {
  const resume = (over: Partial<RenewContext>) => ctx({ trigger: 'resume', awayMs: 5 * MIN, tokens: expiresIn(14 * MIN), ...over });
  expect(shouldRenew(resume({}))).toBe(true);
  expect(shouldRenew(resume({ tokens: expiresIn(-HOUR) }))).toBe(true);
  expect(shouldRenew(resume({ awayMs: 5 * MIN - 1 }))).toBe(false); // a quick app switch is not a relaunch
  expect(shouldRenew(resume({ tokens: expiresIn(16 * MIN) }))).toBe(false);
  expect(shouldRenew(resume({ busy: true }))).toBe(false); // sheet open or field focused
});

test('mid-use expiry never redirects: only the launch, resume and tap triggers exist, and each is gated', () => {
  // The decision has no "mid-use" trigger: an expired token during use is `pending` until one of the moments above.
  expect(expiryOutcome(null, false)).toBe('pending');
  expect(shouldRenew(ctx({ trigger: 'resume', awayMs: 0 }))).toBe(false);
});

test('loop guard: one attempt per 10 minutes, a refusal waits a day', () => {
  expect(shouldRenew(ctx({ silent: { at: NOW - 9 * MIN, failed: false } }))).toBe(false); // the redirect is out / just came back
  expect(shouldRenew(ctx({ silent: { at: NOW - 10 * MIN, failed: false } }))).toBe(true);
  expect(shouldRenew(ctx({ silent: { at: NOW - 23 * HOUR, failed: true } }))).toBe(false);
  expect(shouldRenew(ctx({ silent: { at: NOW - 24 * HOUR, failed: true } }))).toBe(true);
  expect(shouldRenew(ctx({ trigger: 'manual', silent: { at: NOW - 1000, failed: false } }))).toBe(true); // the teacher asked
  expect(shouldRenew(ctx({ trigger: 'manual', silent: { at: NOW - 1000, failed: true } }))).toBe(false); // refused: "Sign in again" instead
  expect(shouldRenew(ctx({ trigger: 'manual', tokens: expiresIn(HOUR) }))).toBe(false);
});

test('iOS home-screen apps never redirect on their own and fall back to a quiet sign-in', () => {
  expect(isIosStandalone({ standalone: true })).toBe(true);
  expect(isIosStandalone({})).toBe(false);
  for (const trigger of ['boot', 'resume', 'manual'] as const) expect(shouldRenew(ctx({ trigger, iosStandalone: true, awayMs: HOUR }))).toBe(false);
  expect(expiryOutcome(null, true)).toBe('sign-in');
  expect(expiryOutcome({ at: 1, failed: true }, false)).toBe('sign-in');
  expect(expiryOutcome({ at: 1, failed: false }, false)).toBe('pending');
});

test('stored auth state that is corrupt counts as absent', () => {
  expect(parseTokens('{"access":"a","expiresAt":5}')).toEqual({ access: 'a', expiresAt: 5 });
  for (const bad of [null, '', 'null', '{', '{"access":1,"expiresAt":"x"}']) expect(parseTokens(bad)).toBeNull();
  expect(parseSilent('{"at":7}')).toEqual({ at: 7, failed: false });
  expect(parseSilent('[1')).toBeNull();
});
