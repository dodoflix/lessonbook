import { canCycle, faceLimit, figureBox, phase, rowAt, showsBadge } from '../groupFaces';

const ids = (n: number) => Array.from({ length: n }, (_, i) => i);
const visible = (n: number, size: number, step: number) => rowAt(ids(n), size, step).items.filter((i) => i.slot >= 0).map((i) => i.member);

describe('rowAt', () => {
  it('shows everyone, static, when they fit', () => {
    expect(rowAt(ids(3), 72, 5)).toMatchObject({ count: 3, hidden: 0, cycling: false });
    expect(visible(3, 72, 5)).toEqual([0, 1, 2]);
    expect(visible(2, 24, 9)).toEqual([0, 1]);
  });
  it('advances the whole window one member per step, wrapping around the list', () => {
    expect(visible(5, 72, 0)).toEqual([0, 1, 2]);
    expect(visible(5, 72, 1)).toEqual([1, 2, 3]);
    expect(visible(5, 72, 3)).toEqual([3, 4, 0]);
    expect(visible(5, 72, 5)).toEqual([0, 1, 2]);
  });
  it('lets every member pass through every slot over a lap', () => {
    for (const n of [4, 5, 6, 9]) {
      const seen = [new Set<number>(), new Set<number>(), new Set<number>()];
      for (let step = 0; step < n; step++) visible(n, 72, step).forEach((m, slot) => seen[slot].add(m));
      for (const s of seen) expect(s.size).toBe(n);
    }
  });
  it('keeps a figure\'s key across steps so it can slide, and holds the one that left in slot -1', () => {
    const at = (step: number) => rowAt(ids(6), 72, step).items;
    expect(at(0).some((i) => i.slot < 0)).toBe(false);
    const [a, b] = [at(2), at(3)];
    expect(a.find((i) => i.slot === 1)!.key).toBe(b.find((i) => i.slot === 0)!.key);
    expect(b.find((i) => i.slot === -1)!.member).toBe(a.find((i) => i.slot === 0)!.member);
    expect(b.map((i) => i.key)).toEqual([2, 3, 4, 5]);
  });
  it('a 4th member re-entering is a new key, not the one still leaving', () => {
    const [left, back] = [rowAt(ids(4), 72, 4).items.find((i) => i.slot === -1)!, rowAt(ids(4), 72, 5).items.find((i) => i.slot === 2)!];
    expect(back.member).toBe(left.member);
    expect(back.key).not.toBe(left.key);
  });
  it('counts members outside the row', () => {
    expect(rowAt(ids(6), 72, 0).hidden).toBe(3);
    expect(rowAt(ids(4), 72, 3).hidden).toBe(1);
  });
  it('small sizes show two static figures', () => {
    expect(faceLimit(28)).toBe(2);
    expect(rowAt(ids(6), 28, 7)).toMatchObject({ count: 2, hidden: 4, cycling: false });
    expect(visible(6, 28, 7)).toEqual([0, 1]);
    expect(canCycle(28, 6)).toBe(false);
    expect(canCycle(40, 3)).toBe(false);
    expect(canCycle(40, 4)).toBe(true);
  });
  it('badge only at large sizes', () => {
    expect(showsBadge(48)).toBe(false);
    expect(showsBadge(72)).toBe(true);
  });
});

describe('phase', () => {
  it('is stable per group, within 2.5-3.5s, and differs between groups', () => {
    const a = phase('group-a');
    expect(phase('group-a')).toEqual(a);
    expect(a.period).toBeGreaterThanOrEqual(2500);
    expect(a.period).toBeLessThan(3500);
    expect(new Set(['a', 'b', 'c', 'd', 'e'].map((s) => phase(s).delay)).size).toBeGreaterThan(1);
  });
});

describe('figureBox', () => {
  const boxes = (n: number) => ids(n).map((i) => figureBox(n, i, 100));
  it('keeps every visible figure inside the footprint (shoulders), bottom-aligned', () => {
    for (const n of [1, 2, 3])
      for (const b of boxes(n)) {
        expect(b.left + b.width * 0.2).toBeGreaterThanOrEqual(0); // shoulders: the middle 60% of the figure
        expect(b.left + b.width * 0.8).toBeLessThanOrEqual(100);
        expect(b.top + b.width).toBeGreaterThanOrEqual(100);
      }
  });
  it('lets neighbours overlap at the shoulders but never the heads', () => {
    for (const n of [2, 3]) {
      const row = boxes(n);
      for (let i = 1; i < row.length; i++) {
        const [l, r] = [row[i - 1], row[i]];
        expect(l.left + l.width * 0.7).toBeLessThan(r.left + r.width * 0.3); // heads (middle 40%) stay apart
        expect(l.left + l.width * 0.8).toBeGreaterThan(r.left + r.width * 0.2); // shoulders (middle 60%) touch
      }
    }
  });
  it('parks leaving and entering figures outside the visible row', () => {
    expect(figureBox(3, -1, 100).left + figureBox(3, -1, 100).width * 0.8).toBeLessThanOrEqual(0 + 10);
    expect(figureBox(3, 3, 100).left + figureBox(3, 3, 100).width * 0.2).toBeGreaterThanOrEqual(100 - 10);
  });
});
