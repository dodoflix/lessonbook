import { useEffect, useState } from 'react';

const sig = (rows: { key: string }[]) => rows.map((r) => r.key).join('|');

/**
 * Rows that drop out of `rows` and satisfy `gone` (e.g. an account that just paid up) are returned for a moment
 * with their old position, so the list can show a check and collapse them instead of cutting them.
 */
export function useLeaving<T extends { key: string }>(rows: T[], gone: (key: string) => boolean, ms = 1100) {
  const [prev, setPrev] = useState(rows);
  const [leaving, setLeaving] = useState<{ row: T; at: number }[]>([]);
  if (sig(prev) !== sig(rows)) {
    setPrev(rows);
    const out = prev.flatMap((row, at) => (!rows.some((r) => r.key === row.key) && gone(row.key) ? [{ row, at }] : []));
    if (out.length) setLeaving((l) => [...l.filter((x) => !out.some((o) => o.row.key === x.row.key)), ...out]);
  }
  useEffect(() => {
    if (!leaving.length) return;
    const id = setTimeout(() => setLeaving([]), ms);
    return () => clearTimeout(id);
  }, [leaving, ms]);
  const view = rows.map((row) => ({ row, leaving: false }));
  for (const l of [...leaving].sort((a, b) => a.at - b.at)) view.splice(Math.min(l.at, view.length), 0, { row: l.row, leaving: true });
  return view;
}
