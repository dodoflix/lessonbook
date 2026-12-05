/** Messages between db.ts (main thread) and db.worker.ts. Implementation detail of the DB layer. */
export type Param = string | number | null;

export type Request = { id: number } & (
  | { op: 'open' }
  /** Close the database and delete its files (the OPFS pool). The worker is unusable afterwards. */
  | { op: 'erase' }
  | { op: 'exec'; sql: string }
  | { op: 'run'; sql: string; params: Param[] }
  | { op: 'all'; sql: string; params: Param[] }
  | { op: 'first'; sql: string; params: Param[] }
  /** Statements applied atomically (BEGIN … COMMIT, ROLLBACK on error). */
  | { op: 'batch'; stmts: { sql: string; params?: Param[] }[] }
);

export type Result =
  | { id: number; ok: true; value: unknown }
  | { id: number; ok: false; error: string };

/** `value` of a successful `open`. */
export interface OpenInfo {
  /** true when OPFS was unavailable and the database lives in memory only. */
  memory: boolean;
  /** true when another page or window still holds the OPFS files: no database was opened, retry later. Never "memory". */
  busy?: boolean;
}

/** The error of an opfs-sahpool open that failed because another page or window holds the exclusive access handles. */
export const isContended = (e: unknown) => e instanceof Error && (e.name === 'NoModificationAllowedError' || /access handle/i.test(e.message));
