import type { ReactNode } from 'react';

import { Fill } from './Stack';
import { Text } from './Text';

/** A labelled figure: small muted label, the `value` node (a `Money`, a `Text`), an optional muted line under it. Put several in a `Row`; they share its width. */
export function Stat({ label, value, sub, lines = 1 }: { label: string; value: ReactNode; sub?: string; /** Clamp the label and sub line to this many lines. */ lines?: number }) {
  return (
    <Fill gap="2xs">
      <Text variant="small" tone="muted" lines={lines}>
        {label}
      </Text>
      {value}
      {sub ? (
        <Text variant="small" tone="muted" lines={lines}>
          {sub}
        </Text>
      ) : null}
    </Fill>
  );
}
