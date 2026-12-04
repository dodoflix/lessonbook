import type { AttendanceStatus, HomeworkStatus, Lesson } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { openModal } from '@/nav';
import { Capped, ListRow, Section } from '@/ui/kit';

import { effectiveAttendance } from './logic';
import styles from './sections.module.css';
import { Badge } from './ui';

const HW_TONE = { done: 'success', partial: 'warning', missed: 'danger' } as const;

/** Newest-first lesson timeline; tap a lesson to edit it in the logger. */
export function LessonsSection({ lessons }: { lessons: (Lesson & { att?: AttendanceStatus | null })[] }) {
  const t = useT();
  const f = useFormat();

  const hw = (s: HomeworkStatus) => ({ done: t('people.lessons.hwDone'), partial: t('people.lessons.hwPartial'), missed: t('people.lessons.hwMissed') })[s];

  if (!lessons.length) return null;
  return (
    <Section title={t('people.lessons.title')} icon="book-open" tint="students">
      <Capped items={lessons} limit={8}>
        {(rows) =>
          rows.map((l, i) => {
            const att = effectiveAttendance(l);
            const badges = [
              l.status === 'cancelled' && <Badge key="c" label={t('people.lessons.cancelled')} />,
              l.status === 'no_show' && <Badge key="n" label={t('people.lessons.noShow')} tone="danger" />,
              l.status !== 'no_show' && att === 'absent' && <Badge key="a" label={t('people.lessons.absent')} tone="danger" />,
              att === 'late' && <Badge key="l" label={t('people.lessons.late')} tone="warning" />,
              att === 'excused' && <Badge key="e" label={t('people.lessons.excused')} />,
              l.homework_status && <Badge key="h" label={hw(l.homework_status)} tone={HW_TONE[l.homework_status]} />,
            ].filter(Boolean);
            return (
              <ListRow
                key={l.id}
                index={i}
                title={l.topic || t('people.lessons.noTopic')}
                subtitle={`${f.relativeDay(l.date)} · ${f.duration(l.duration_min)}`}
                onClick={() => openModal(`/log?lessonId=${l.id}`)}
                trailing={badges.length ? <span className={styles.badges}>{badges}</span> : undefined}
              />
            );
          })
        }
      </Capped>
    </Section>
  );
}
