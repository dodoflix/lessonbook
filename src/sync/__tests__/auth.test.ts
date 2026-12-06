import { expiryOutcome, isFresh, isRefusal, parseSilent, parseTokens, type RenewContext, shouldRenew } from '../auth';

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
  expect(expiryOutcome(null)).toBe('pending');
  expect(shouldRenew(ctx({ trigger: 'resume', awayMs: 0 }))).toBe(false);
});

test('loop guard: one attempt per 10 minutes, a refusal waits an hour', () => {
  expect(shouldRenew(ctx({ silent: { at: NOW - 9 * MIN, failed: false } }))).toBe(false); // the redirect is out / just came back
  expect(shouldRenew(ctx({ silent: { at: NOW - 10 * MIN, failed: false } }))).toBe(true);
    expect(shouldRenew(ctx({ trigger: 'manual', silent: { at: NOW - 1000, failed: false } }))).toBe(true); // the teacher asked
  expect(shouldRenew(ctx({ trigger: 'manual', silent: { at: NOW - 1000, failed: true } }))).toBe(false); // refused: "Sign in again" instead
  expect(shouldRenew(ctx({ trigger: 'manual', tokens: expiresIn(HOUR) }))).toBe(false);
});

test('every launch tries, whatever the platform: only a refusal within the hour, offline, or an attempt within 10 minutes holds it back', () => {
  expect(shouldRenew(ctx({ silent: { at: NOW - 61 * MIN, failed: true } }))).toBe(true); // the Google session may be back
  expect(shouldRenew(ctx({ silent: { at: NOW - 59 * MIN, failed: true } }))).toBe(false);
  expect(shouldRenew(ctx({ online: false }))).toBe(false); // pending, tried again at the next launch, never counted as a refusal
  expect(expiryOutcome({ at: 1, failed: true })).toBe('sign-in');
  expect(expiryOutcome({ at: 1, failed: false })).toBe('pending');
});

test('only the codes that mean "the teacher must act" are refusals; a hiccup on Google\'s side is not', () => {
  for (const code of ['login_required', 'interaction_required', 'consent_required', 'account_selection_required']) expect(isRefusal(code)).toBe(true);
  for (const code of ['temporarily_unavailable', 'server_error', 'invalid_request', '', null]) expect(isRefusal(code)).toBe(false);
});

test('stored auth state that is corrupt counts as absent', () => {
  expect(parseTokens('{"access":"a","expiresAt":5}')).toEqual({ access: 'a', expiresAt: 5 });
  for (const bad of [null, '', 'null', '{', '{"access":1,"expiresAt":"x"}']) expect(parseTokens(bad)).toBeNull();
  expect(parseSilent('{"at":7}')).toEqual({ at: 7, failed: false });
  expect(parseSilent('[1')).toBeNull();
});
