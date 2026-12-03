import { merge, normalizeTables } from '../merge';
import { buildSnapshot, parseSnapshot } from '../snapshot';
import type { Row, Tables } from '../types';

const stamp = (ms: number, dev = 'aaaaaaaa') => `${String(ms).padStart(13, '0')}.0000.${dev}`;
const student = (id: string, name: string, ms: number, deleted: 0 | 1 = 0, dev = 'aaaaaaaa'): Row => ({
  id, updated_at: stamp(ms, dev), deleted, name, subject: '', color: 0, rate_cents: null, guardian_name: '',
  guardian_contact: '', contact: '', notes: '', archived: 0, created_at: '',
});
const T = (...students: Row[]): Tables => ({ students });
const byId = (t: Tables) => Object.fromEntries((t.students ?? []).map((r) => [r.id, r]));

test('newer wins in both directions', () => {
  const a = T(student('1', 'old', 1000));
  const b = T(student('1', 'new', 2000, 0, 'bbbbbbbb'));
  expect(byId(merge(a, b).merged)['1'].name).toBe('new');
  expect(merge(a, b).count).toBe(1);
  expect(byId(merge(b, a).merged)['1'].name).toBe('new');
  expect(merge(b, a).count).toBe(0);
});

test('missing rows are added, tombstones propagate', () => {
  const live = T(student('1', 'x', 1000), student('2', 'y', 1000));
  const gone = T(student('1', 'x', 3000, 1));
  const r = merge(live, gone);
  expect(byId(r.merged)['1'].deleted).toBe(1);
  expect(byId(r.merged)['2'].deleted).toBe(0);
  expect(merge(T(), live).changes.students).toHaveLength(2);
  expect(r.maxStamp).toBe(stamp(3000));
});

test('idempotent and commutative', () => {
  const a = T(student('1', 'a1', 1000), student('2', 'a2', 5000), student('3', 'a3', 1000));
  const b = T(student('1', 'b1', 2000, 0, 'bbbbbbbb'), student('2', 'b2', 4000, 0, 'bbbbbbbb'), student('4', 'b4', 1000, 0, 'bbbbbbbb'));
  const ab = merge(a, b).merged;
  expect(byId(merge(b, a).merged)).toEqual(byId(ab));
  const again = merge(ab, b);
  expect(again.count).toBe(0);
  expect(byId(again.merged)).toEqual(byId(ab));
});

test('normalize drops junk and unknown columns, keeps absent ones absent', () => {
  const t = normalizeTables({
    students: [
      { ...student('1', 'ok', 1000), future_column: 'x' },
      { id: '2', updated_at: 'garbage', deleted: 0, name: 'bad stamp' },
      { id: '3', updated_at: stamp(1), deleted: 7 },
      { id: '4', updated_at: stamp(1), deleted: 0, name: { nested: 1 } },
      null,
    ],
    not_a_table: [{ id: 'x' }],
  });
  expect(Object.keys(t)).toEqual(['students']);
  expect(t.students!.map((r) => r.id)).toEqual(['1', '4']);
  expect('future_column' in t.students![0]).toBe(false);
  expect('name' in t.students![1]).toBe(false);
});

test('snapshot round-trips and rejects foreign or partial files', () => {
  const snap = buildSnapshot(T(student('1', 'x', 1000)), 'dev', 'Laptop', '2026-01-01T00:00:00.000Z');
  expect(parseSnapshot(JSON.stringify(snap)).tables.students).toHaveLength(1);
  expect(() => parseSnapshot('{"format":"other"}')).toThrow();
  expect(() => parseSnapshot(JSON.stringify(snap).slice(0, 40))).toThrow();
});
