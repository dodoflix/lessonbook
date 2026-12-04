import { useFormat } from '@/domain/format';

import { Text, type TextProps } from './Text';

export function Money({ cents, currency, ...rest }: { cents: number; currency: string } & Omit<TextProps, 'children'>) {
  const f = useFormat();
  return (
    <Text tabular {...rest}>
      {f.money(cents, currency)}
    </Text>
  );
}
