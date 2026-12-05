/** Archive / restore / delete of a student or group, with the confirmations: one place for the detail header and the edit sheet. */
import { useT } from '@/i18n';
import { confirm } from '@/ui/kit';

import { archiveGroup, archiveStudent, deleteGroup, deleteStudent, restoreGroup, restoreStudent, useHasHistory } from './data';

type Row = { name: string; archived: 0 | 1 };

/**
 * Each action resolves `true` once done and `false` when the user said no (or delete is not allowed). Delete is only
 * possible while the person or group has no lessons, payments, attendance, scores or syllabus: otherwise archive.
 */
export function useLifecycle(kind: 'student' | 'group', id: string, row: Row | null | undefined) {
  const t = useT();
  const history = useHasHistory(kind === 'student' ? { studentId: id } : { groupId: id });
  const student = kind === 'student';
  const name = row?.name ?? '';
  return {
    archived: !!row?.archived,
    /** Unknown (still loading) counts as not deletable, but is not yet reported as blocked. */
    canDelete: history === false,
    blocked: history === true,
    blockedReason: t('people.lifecycle.hasHistory'),
    async archive() {
      const ok = await confirm({ title: t('people.lifecycle.archiveTitle', { name }), body: t('people.lifecycle.archiveBody'), confirmLabel: t('people.actions.archive') });
      if (ok) await (student ? archiveStudent : archiveGroup)(id);
      return ok;
    },
    async restore() {
      await (student ? restoreStudent : restoreGroup)(id);
      return true;
    },
    async remove() {
      if (history !== false) return false;
      const ok = await confirm({ title: t(student ? 'people.form.deleteStudentWarning' : 'people.form.deleteGroupWarning', { name }), body: t('people.lifecycle.deleteBody'), confirmLabel: t('common.actions.delete'), danger: true });
      if (ok) await (student ? deleteStudent : deleteGroup)(id);
      return ok;
    },
  };
}
