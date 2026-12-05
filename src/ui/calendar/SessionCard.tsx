import type { ReactNode } from 'react';

import { Button } from '../Button';
import type { IconName } from '../Icon';
import { Reveal } from '../motion';
import { Progress } from '../Misc';
import { Row, Stack } from '../Stack';
import { Card } from '../Section';
import { Text } from '../Text';
import styles from './SessionCard.module.css';

/**
 * One session as a card in its person's colour: a press target (avatar, name, time, detail, badges), an optional progress
 * bar while it runs and an optional action under it. `dimmed` fades it and strikes the name (a cancelled session); `logged`
 * tints the detail line as done. Buttons inside wear the person's colour. `index` staggers the entrance (omit for none).
 */
export function SessionCard({
  id,
  color,
  avatar,
  title,
  when,
  detail,
  logged,
  dimmed,
  badges,
  note,
  progress,
  action,
  description,
  onOpen,
  index,
}: {
  /** Unique per card: names the description element. */
  id: string;
  /** Identity colour index. */
  color: number;
  avatar: ReactNode;
  title: string;
  when: string;
  detail: string;
  logged?: boolean;
  dimmed?: boolean;
  /** Badges in the side column. */
  badges?: ReactNode;
  /** Small text under the badges ("in 25m"). */
  note?: string | null;
  progress?: { ratio: number; label: string };
  action?: { label: string; icon: IconName; kind: 'primary' | 'ghost'; onPress: () => void };
  /** Read after the visible text (which is the press target's name): range, state, overlap note. */
  description: string;
  onOpen: () => void;
  index?: number;
}) {
  return (
    <Reveal index={index}>
      <div className={styles.root} data-dimmed={dimmed ? '' : undefined}>
        <Card as="article" color={color} pad="md" interactive press={false}>
          <Stack gap="sm">
            <span id={`d-${id}`} className="sr-only">
              {description}
            </span>
            <button type="button" className={styles.main} aria-describedby={`d-${id}`} onClick={onOpen}>
              <span aria-hidden>{avatar}</span>
              <span className={styles.info}>
                <Text variant="bodyStrong" lines={1} strike={dimmed}>
                  {title}
                </Text>
                <Text variant="label" tabular tone="identity" lines={1}>
                  {when}
                </Text>
                <Text variant="small" tone={logged ? 'done' : 'muted'} lines={1}>
                  {detail}
                </Text>
              </span>
              <span className={styles.side}>
                {badges}
                {note ? (
                  <Text variant="caption" tone="muted" tabular>
                    {note}
                  </Text>
                ) : null}
              </span>
            </button>
            {progress ? <Progress ratio={progress.ratio} label={progress.label} /> : null}
            {action ? (
              action.kind === 'primary' ? (
                <Button kind="primary" icon={action.icon} label={action.label} onClick={action.onPress} />
              ) : (
                <Row justify="start">
                  <Button kind="ghost" icon={action.icon} label={action.label} onClick={action.onPress} />
                </Row>
              )
            ) : null}
          </Stack>
        </Card>
      </div>
    </Reveal>
  );
}
