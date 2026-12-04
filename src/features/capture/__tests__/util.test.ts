import { defaultTime } from '../util';

describe('defaultTime', () => {
  it('rounds up to the next boundary', () => {
    expect(defaultTime(5, new Date(2026, 0, 1, 10, 2))).toBe('10:05');
    expect(defaultTime(5, new Date(2026, 0, 1, 10, 5))).toBe('10:05');
  });
  it('wraps past midnight', () => {
    expect(defaultTime(5, new Date(2026, 0, 1, 23, 58))).toBe('00:00');
  });
});
