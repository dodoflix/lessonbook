// An in-memory SQLite with the real migrations behind db.ts's contract, for tests that need real rows.
// In a test file (vi.mock is hoisted above static imports, so its factory must import dynamically):
//   vi.mock('<path>/db', async () => (await import('<path>/__tests__/memoryDb')).dbMock);
//   import { resetDb } from '<path>/__tests__/memoryDb';   // same module instance as the one the mock uses
import { DatabaseSync } from 'node:sqlite';

import { COLUMNS, MIGRATIONS, type TableName } from '../schema';

type P = string | number | null;
type Row = Record<string, P> & { id?: string };

let sql = new DatabaseSync(':memory:');
let n = 0;

/** A fresh, empty database (every module that imported the mock keeps working). */
export function resetDb() {
  sql = new DatabaseSync(':memory:');
  for (const m of MIGRATIONS) sql.exec(m);
}
resetDb();

const all = async (q: string, p: P[] = []) => sql.prepare(q).all(...p) as never[];
const stamp = () => `${1_796_000_000_000 + ++n}.0000.test`; // HLC-shaped, so snapshots of this database parse
const listeners = new Set<() => void>();
const meta = new Map<string, string>();

export const dbMock = {
  query: all,
  first: async (q: string, p: P[] = []) => (await all(q, p))[0] ?? null,
  run: async (q: string, p: P[] = []) => ({ changes: Number(sql.prepare(q).run(...p).changes) }),
  useFirst: () => undefined,
  useQuery: () => undefined,
  subscribe: (fn: () => void) => (listeners.add(fn), () => listeners.delete(fn)),
  notify: () => listeners.forEach((fn) => fn()),
  getDeviceId: () => 'test-device',
  getMeta: async (k: string) => meta.get(k) ?? null,
  setMeta: async (k: string, v: string | null) => void (v === null ? meta.delete(k) : meta.set(k, v)),
  newId: () => `uuid-${++n}`,
  transaction: async (fn: () => Promise<void>) => fn(),
  remove: async (table: string, id: string) => void sql.prepare(`UPDATE ${table} SET deleted = 1, updated_at = ? WHERE id = ?`).run(stamp(), id),
  save: async (table: TableName, row: Row) => {
    const id = row.id ?? `uuid-${++n}`;
    const cols = (COLUMNS[table] as readonly string[]).filter((c) => row[c] !== undefined);
    const values = cols.map((c) => row[c]);
    if (row.id) {
      const set = [...cols, 'updated_at', 'deleted'].map((c) => `${c} = ?`).join(', ');
      if (sql.prepare(`UPDATE ${table} SET ${set} WHERE id = ?`).run(...values, stamp(), 0, id).changes) return id;
    }
    const names = ['id', ...cols, 'updated_at', 'deleted'];
    sql.prepare(`INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`).run(id, ...values, stamp(), 0);
    return id;
  },
};
