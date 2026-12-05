/// <reference lib="webworker" />
import sqlite3InitModule, { type Database } from '@sqlite.org/sqlite-wasm';

import { isContended, type OpenInfo, type Param, type Request, type Result } from './protocol';

const FILE = '/lessonbook.db';
/** The pool's default directory in OPFS. */
const POOL_DIR = '.opfs-sahpool';
let db: Database | null = null;
let pool: { removeVfs(): Promise<unknown> } | null = null;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * opfs-sahpool keeps exclusive access handles, so right after a reload or the Google sign-in redirect the
 * previous page's worker may still hold them for a moment: retry briefly. A pool that stays held is another
 * live instance of the app, not a broken browser: report `busy` (the caller waits) instead of falling back to
 * an empty in-memory database that would show a false "not saved" warning next to the real, saved data.
 */
async function open(): Promise<OpenInfo> {
  const sqlite3 = await sqlite3InitModule();
  const canOpfs = typeof navigator.storage?.getDirectory === 'function';
  let last: unknown;
  for (let attempt = 0; canOpfs && attempt < 8; attempt++) {
    try {
      const sqlitePool = await sqlite3.installOpfsSAHPoolVfs({
        forceReinitIfPreviouslyFailed: true,
        // A failed init (handles still held by the previous page's worker) must never delete the pool: by default the library
        // falls back to removeVfs(), which wipes the OPFS directory and the saved database with it if the old handles went away
        // in between. It also logs console.error on every contended try; the retry loop below warns once per attempt instead.
        preserveOnInitFailure: true,
        verbosity: 0,
      } as Parameters<typeof sqlite3.installOpfsSAHPoolVfs>[0]);
      db = new sqlitePool.OpfsSAHPoolDb(FILE);
      pool = sqlitePool;
      return { memory: false };
    } catch (e) {
      last = e;
      console.warn('opfs-sahpool unavailable', attempt, e);
      await wait(150 * (attempt + 1));
    }
  }
  if (isContended(last)) return { memory: false, busy: true };
  db = new sqlite3.oo1.DB(':memory:');
  return { memory: true };
}

/** Close the database and remove the OPFS pool directory (the saved file with it). Throws, with the files still there, when another page holds them. */
async function erase() {
  db?.close();
  db = null;
  await pool?.removeVfs();
  pool = null;
  // removeVfs only logs a failed removal: check that the directory is really gone.
  if (typeof navigator.storage?.getDirectory === 'function') {
    const gone = await (await navigator.storage.getDirectory()).getDirectoryHandle(POOL_DIR).then(() => false, () => true);
    if (!gone) throw new Error('The database files could not be removed');
  }
}

/** sqlite-wasm rejects an empty bind array for a statement without parameters. */
const bind = (p?: Param[]) => (p?.length ? p : undefined);

function conn(): Database {
  if (!db) throw new Error('Database not opened');
  return db;
}

function handle(r: Request): unknown {
  switch (r.op) {
    case 'exec':
      conn().exec(r.sql);
      return null;
    case 'run': {
      const d = conn();
      d.exec({ sql: r.sql, bind: bind(r.params) });
      return { changes: d.changes() };
    }
    case 'all':
      return conn().selectObjects(r.sql, bind(r.params));
    case 'first':
      return conn().selectObject(r.sql, bind(r.params)) ?? null;
    case 'batch': {
      const d = conn();
      d.transaction(() => {
        for (const s of r.stmts) d.exec({ sql: s.sql, bind: bind(s.params) });
      });
      return null;
    }
    default:
      throw new Error('Unknown op');
  }
}

self.onmessage = async (ev: MessageEvent<Request>) => {
  const r = ev.data;
  let res: Result;
  try {
    res = { id: r.id, ok: true, value: r.op === 'open' ? await open() : r.op === 'erase' ? await erase() : handle(r) };
  } catch (e) {
    res = { id: r.id, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  postMessage(res);
};
