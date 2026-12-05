// @vitest-environment jsdom
import { hintDue, isIos, isMacSafari, snoozeUntil } from '../install';

describe('isIos', () => {
  it('detects iPhone and iPadOS desktop mode, not Macs or Android', () => {
    expect(isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 'iPhone', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0)).toBe(false);
    expect(isIos('Mozilla/5.0 (Linux; Android 14)', 'Linux armv8l', 5)).toBe(false);
  });
});

describe('isMacSafari', () => {
  const safari = (v: number) => `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v}.4 Safari/605.1.15`;
  it('is Safari 17+ on a Mac only', () => {
    expect(isMacSafari(safari(17), 'MacIntel', 0)).toBe(true);
    expect(isMacSafari(safari(16), 'MacIntel', 0)).toBe(false);
    expect(isMacSafari(safari(17), 'MacIntel', 5)).toBe(false); // iPadOS
    expect(isMacSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0 Safari/537.36', 'MacIntel', 0)).toBe(false);
    expect(isMacSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:128.0) Gecko/20100101 Firefox/128.0', 'MacIntel', 0)).toBe(false);
  });
});

describe('hintDue', () => {
  const base = { kind: 'prompt' as const, lessons: 0, visits: 1, snoozedUntil: 0, now: 1_000_000 };
  it('waits for a first lesson or a second visit', () => {
    expect(hintDue(base)).toBe(false);
    expect(hintDue({ ...base, lessons: 1 })).toBe(true);
    expect(hintDue({ ...base, visits: 2 })).toBe(true);
  });
  it('is hidden when nothing can be installed', () => {
    expect(hintDue({ ...base, kind: null, lessons: 3, visits: 5 })).toBe(false);
  });
  it('snoozes for 14 days, then returns', () => {
    const until = snoozeUntil(base.now);
    expect(until - base.now).toBe(14 * 864e5);
    expect(hintDue({ ...base, visits: 3, snoozedUntil: until, now: until - 1 })).toBe(false);
    expect(hintDue({ ...base, visits: 3, snoozedUntil: until, now: until })).toBe(true);
  });
});
