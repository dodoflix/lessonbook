import { query, remove, save, transaction } from '@/db/db';
import { setSetting } from '@/db/settings';
import { parseMoney } from '@/domain/money';
import { randomAvatarJson } from '@/features/avatar';

import type { LocalCounts } from './decide';

/** What the teacher touched; undefined = untouched so saved values (after a reload) show through. */
export interface Draft {
  name?: string;
  avatar?: string;
  unit?: 'hour' | 'lesson';
  rate?: string;
  lessonMin?: number;
  currency?: string;
  payMode?: 'per_account' | 'payday';
  payday?: number;
  pending?: string;
}

export const PAYDAYS = Array.from({ length: 31 }, (_, i) => i + 1); // 31 = last day of month

export const saveYou = (d: Draft) =>
  transaction(async () => {
    const name = d.name?.trim();
    if (name) await setSetting('teacherName', name);
    if (d.avatar) await setSetting('teacherAvatar', d.avatar);
  });

export const saveBilling = (d: Draft, fallback: { unit: 'hour' | 'lesson'; currency: string }) =>
  transaction(async () => {
    const unit = d.unit ?? fallback.unit;
    await setSetting('billingUnit', unit);
    await setSetting('currency', d.currency ?? fallback.currency);
    const cents = d.rate ? parseMoney(d.rate) : null;
    if (cents !== null && cents >= 0) await setSetting('defaultRateCents', cents);
    if (unit === 'lesson' && d.lessonMin && d.lessonMin > 0 && d.lessonMin <= 480) {
      await setSetting('lessonMinutes', d.lessonMin);
    }
  });

export const savePay = (d: Draft, fallback: { mode: 'per_account' | 'payday'; day: number }) =>
  transaction(async () => {
    const mode = d.payMode ?? fallback.mode;
    await setSetting('payMode', mode);
    await setSetting('paydayDay', d.payday ?? fallback.day);
  });

/** Add a student with a random character; the live list below the input shows it at once. */
export async function addStudent(name: string) {
  const n = name.trim();
  if (!n) return;
  const [{ c }] = await query<{ c: number }>('SELECT COUNT(*) AS c FROM students WHERE deleted = 0');
  await save('students', { name: n, avatar: randomAvatarJson(), color: c % 8 });
}

export const removeStudent = (id: string) => remove('students', id);

/** Row counts that can only come from a restore (see decide.ts). */
export async function localCounts(): Promise<LocalCounts> {
  const [r] = await query<LocalCounts>(
    `SELECT (SELECT COUNT(*) FROM students WHERE deleted = 0) AS students,
            (SELECT COUNT(*) FROM groups WHERE deleted = 0) AS groups,
            (SELECT COUNT(*) FROM lessons WHERE deleted = 0) AS lessons,
            (SELECT COUNT(*) FROM settings WHERE deleted = 0) AS settings`,
  );
  return r;
}
