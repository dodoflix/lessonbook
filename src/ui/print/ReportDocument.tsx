import { Card } from '../Section';
import { Stack } from '../Stack';
import { Text } from '../Text';
import type { ReportModel } from './reportHtml';

/** On-screen preview of a report: the same content `reportHtml` prints. */
export function ReportDocument({ title, meta, sections, signoff }: ReportModel) {
  return (
    <Card>
      <Stack>
        <div>
          <Text as="h3" variant="heading">
            {title}
          </Text>
          {meta ? <Text tone="muted">{meta}</Text> : null}
        </div>
        {sections.map((s) => (
          <Stack key={s.heading} gap="xs">
            <Text variant="bodyStrong">{s.heading}</Text>
            {s.lines.map((l, i) => (
              <Text key={i} breakAnywhere italic={s.note}>
                {s.note ? l : `· ${l}`}
              </Text>
            ))}
          </Stack>
        ))}
        {signoff ? (
          <Text tone="muted" italic>
            {signoff}
          </Text>
        ) : null}
      </Stack>
    </Card>
  );
}
