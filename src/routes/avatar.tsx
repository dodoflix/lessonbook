import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { save, useFirst } from '@/db/db';
import type { Student } from '@/db/schema';
import { setSetting } from '@/db/settings';
import { AvatarCreator } from '@/features/avatar';
import { type AvatarSpec, resolveAvatar, serializeAvatar } from '@/features/avatar/spec';
import { useT } from '@/i18n';
import { closeModal } from '@/nav';
import { closeSheet, Sheet } from '@/ui/kit';

/** Character editor sheet: `?studentId=` or `?teacher=1`. */
export function Avatar() {
  const [params] = useSearchParams();
  const studentId = params.get('studentId') ?? '';
  const teacher = params.get('teacher');
  const student = useFirst<Student>('SELECT * FROM students WHERE id = ? AND deleted = 0', [studentId]);
  const setting = useFirst<{ value: string }>("SELECT value FROM settings WHERE id = 'teacherAvatar' AND deleted = 0");
  if (student === undefined || setting === undefined) return null; // the sheet appears once, fully formed
  if (teacher) return <Body seed="teacher" json={setting ? JSON.parse(setting.value) : null} onSave={(s) => setSetting('teacherAvatar', serializeAvatar(s))} />;
  if (!student) return <Sheet title="…" onClose={closeModal}>{null}</Sheet>;
  return <Body seed={student.id} name={student.name} identity={student.color} json={student.avatar} onSave={(s) => save('students', { id: student.id, avatar: serializeAvatar(s) })} />;
}

function Body({ seed, name, identity, json, onSave }: { seed: string; name?: string; identity?: number; json: string | null; onSave: (s: AvatarSpec) => Promise<unknown> }) {
  const t = useT();
  const [spec, setSpec] = useState(() => resolveAvatar(json, seed));
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      width={880}
      title={name ? t('avatar.title', { name }) : t('avatar.titleTeacher')}
      onClose={closeModal}
      primary={{
        label: t('common.actions.save'),
        loading: busy,
        onPress: async () => {
          setBusy(true);
          await onSave(spec);
          closeSheet();
        },
      }}>
      <AvatarCreator value={spec} onChange={setSpec} identity={identity} />
    </Sheet>
  );
}
