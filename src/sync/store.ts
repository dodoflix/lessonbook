import { getDeviceId, getMeta, notify, query, run, setMeta, transaction } from '@/db/db';
import * as clock from '@/db/hlc';
import { COLUMNS, TABLES } from '@/db/schema';

import type { Store } from './engine';
import { normalizeTables } from './merge';
import type { Row, Tables } from './types';

async function readAll(): Promise<Tables> {
  const raw: Record<string, Row[]> = {};
  for (const t of TABLES) raw[t] = await query<Row>(`SELECT * FROM ${t} ORDER BY id`);
  return normalizeTables(raw);
}

/** Raw upsert of rows that won the merge; the SQL guard keeps newer local edits made meanwhile. */
async function apply(changes: Tables, maxStamp: string | null): Promise<void> {
  await transaction(async () => {
    for (const t of TABLES) {
      for (const row of changes[t] ?? []) {
        const cols = (COLUMNS[t] as readonly string[]).filter((c) => c in row);
        const all = ['id', ...cols, 'updated_at', 'deleted'];
        const sets = [...cols, 'updated_at', 'deleted'].map((c) => `${c} = excluded.${c}`).join(', ');
        await run(
          `INSERT INTO ${t} (${all.join(', ')}) VALUES (${all.map(() => '?').join(', ')})
           ON CONFLICT(id) DO UPDATE SET ${sets} WHERE excluded.updated_at > ${t}.updated_at`,
          all.map((c) => row[c]),
        );
      }
    }
    if (maxStamp) clock.receive(maxStamp);
    notify(); // raw writes bypass save(); inside the transaction this becomes the single notification
  });
}

/** The real database as a sync Store. */
export function dbStore(): Store {
  return {
    deviceId: getDeviceId(),
    deviceName: navigator.platform || 'web',
    readAll,
    apply,
    getMeta,
    setMeta,
  };
}
