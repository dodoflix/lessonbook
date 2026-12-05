import { isSameTarget } from '../nav';

describe('isSameTarget', () => {
  it('matches the same sheet URL and nothing else', () => {
    const cur = { pathname: '/log', search: '?studentId=1' };
    expect(isSameTarget(cur, '/log?studentId=1')).toBe(true);
    expect(isSameTarget(cur, '/log?studentId=2')).toBe(false);
    expect(isSameTarget(cur, '/log')).toBe(false);
    expect(isSameTarget({ pathname: '/', search: '' }, '/log')).toBe(false);
  });
});
