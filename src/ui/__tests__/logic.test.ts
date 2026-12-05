import { countAt, keyboardInset, shouldCloseSwipe } from '../logic';

describe('shouldCloseSwipe', () => {
  it('closes after a long pull, ignores a short slow one and upward drags', () => {
    expect(shouldCloseSwipe(130, 900, 800)).toBe(true);
    expect(shouldCloseSwipe(60, 900, 800)).toBe(false);
    expect(shouldCloseSwipe(-200, 100, 800)).toBe(false);
  });
  it('closes on a short fast flick but not on a tiny twitch', () => {
    expect(shouldCloseSwipe(50, 60, 800)).toBe(true);
    expect(shouldCloseSwipe(20, 10, 800)).toBe(false);
  });
  it('scales the distance down for short sheets', () => {
    expect(shouldCloseSwipe(70, 900, 200)).toBe(true);
  });
});

describe('keyboardInset', () => {
  it('is what the visual viewport lost, never negative', () => {
    expect(keyboardInset(800, { height: 500, offsetTop: 0 })).toBe(300);
    expect(keyboardInset(800, { height: 500, offsetTop: 40 })).toBe(260);
    expect(keyboardInset(800, { height: 800, offsetTop: 0 })).toBe(0);
    expect(keyboardInset(500, { height: 800, offsetTop: 0 })).toBe(0);
  });
});

describe('countAt', () => {
  it('starts at from, ends exactly at to, and is monotone', () => {
    expect(countAt(0, 12345, 0)).toBe(0);
    expect(countAt(0, 12345, 1)).toBe(12345);
    expect(countAt(5000, 1000, 1)).toBe(1000);
    const mid = countAt(0, 10000, 0.3);
    expect(mid).toBeGreaterThan(5000);
    expect(mid).toBeLessThan(10000);
  });
});
