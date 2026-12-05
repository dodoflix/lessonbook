import { describe, expect, it } from 'vitest';

import { backoffMs, hashPin, RELOCK_AFTER_MS, relockDue, verifyPin } from '../pin';

describe('PIN hash', () => {
  it('accepts the PIN it was made from and rejects others', async () => {
    const rec = await hashPin('4821', 1000);
    expect(await verifyPin('4821', rec)).toBe(true);
    expect(await verifyPin('4822', rec)).toBe(false);
    expect(await verifyPin('482', rec)).toBe(false);
  });

  it('never stores the PIN and salts every PIN differently', async () => {
    const a = await hashPin('4821', 1000);
    const b = await hashPin('4821', 1000);
    expect(JSON.stringify(a)).not.toContain('4821');
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
    expect(await verifyPin('4821', b)).toBe(true);
  });
});

describe('backoffMs', () => {
  it('is free for 4 failures, then doubles from 30 s up to an hour', () => {
    expect([0, 1, 4].map(backoffMs)).toEqual([0, 0, 0]);
    expect([5, 6, 7, 8].map(backoffMs)).toEqual([30_000, 60_000, 120_000, 240_000]);
    expect(backoffMs(50)).toBe(3_600_000);
  });
});

describe('relockDue', () => {
  it('locks again once the page was hidden for 5 minutes', () => {
    expect(relockDue(null, 1e9)).toBe(false);
    expect(relockDue(1000, 1000 + RELOCK_AFTER_MS - 1)).toBe(false);
    expect(relockDue(1000, 1000 + RELOCK_AFTER_MS)).toBe(true);
  });
});
