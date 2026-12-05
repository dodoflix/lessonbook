import { pickCelebration } from '../milestones';

vi.mock('@/db/db', () => ({ first: vi.fn() }));

describe('pickCelebration', () => {
  it('celebrates plain lessons with the name', () => {
    expect(pickCelebration('Ada', 7, false)).toEqual({ kind: 'lesson', name: 'Ada' });
  });
  it('marks round totals as milestones', () => {
    expect(pickCelebration('Ada', 50, false)).toEqual({ kind: 'milestone', count: 50 });
  });
  it('syllabus completion wins over a milestone', () => {
    expect(pickCelebration('Ada', 100, true)).toEqual({ kind: 'syllabus', name: 'Ada' });
  });
  it('a block of lessons that jumps over a round total still earns it, once', () => {
    expect(pickCelebration('Ada', 11, false, 3)).toEqual({ kind: 'milestone', count: 10 }); // 8 → 11 passes 10
    expect(pickCelebration('Ada', 10, false, 3)).toEqual({ kind: 'milestone', count: 10 }); // 7 → 10 lands on it
    expect(pickCelebration('Ada', 12, false, 2)).toEqual({ kind: 'lesson', name: 'Ada' }); // 10 → 12 was last time
    expect(pickCelebration('Ada', 9, false, 3)).toEqual({ kind: 'lesson', name: 'Ada' });
  });
});
