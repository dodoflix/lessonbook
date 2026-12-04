import { pickCelebration } from '../milestones';

jest.mock('@/db/db', () => ({ first: jest.fn() }));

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
});
