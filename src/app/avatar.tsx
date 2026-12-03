import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { save, useFirst } from '@/db/db';
import { setSetting } from '@/db/settings';
import type { Student } from '@/db/schema';
import { AvatarCreator } from '@/features/avatar/AvatarCreator';
import { type AvatarSpec, resolveAvatar, serializeAvatar } from '@/features/avatar/spec';
import { useT } from '@/i18n';
import { Sheet } from '@/ui/kit';

const close = () => router.back();

/** Character editor sheet: `?studentId=` or `?teacher=1`. */
export default function AvatarRoute() {
  const { studentId, teacher } = useLocalSearchParams<{ studentId?: string; teacher?: string }>();
  const student = useFirst<Student>('SELECT * FROM students WHERE id = ? AND deleted = 0', [studentId ?? '']);
  const setting = useFirst<{ value: string }>("SELECT value FROM settings WHERE id = 'teacherAvatar' AND deleted = 0");
  if (student === undefined || setting === undefined) return <Sheet title="…" onClose={close}>{null}</Sheet>;
  if (teacher) return <Body seed="teacher" json={setting ? JSON.parse(setting.value) : null} onSave={(s) => setSetting('teacherAvatar', serializeAvatar(s))} />;
  if (!student) return <Sheet title="…" onClose={close}>{null}</Sheet>;
  return <Body seed={student.id} name={student.name} json={student.avatar} onSave={(s) => save('students', { id: student.id, avatar: serializeAvatar(s) })} />;
}

function Body({ seed, name, json, onSave }: { seed: string; name?: string; json: string | null; onSave: (s: AvatarSpec) => Promise<unknown> }) {
  const t = useT();
  const [spec, setSpec] = useState(() => resolveAvatar(json, seed));
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      title={name ? t('avatar.title', { name }) : t('avatar.titleTeacher')}
      onClose={close}
      primary={{
        label: t('common.actions.save'),
        loading: busy,
        onPress: async () => {
          setBusy(true);
          await onSave(spec);
          close();
        },
      }}>
      <AvatarCreator value={spec} onChange={setSpec} />
    </Sheet>
  );
}
