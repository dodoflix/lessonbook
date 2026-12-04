/**
 * iOS-only native controls (UIKit / SwiftUI). `native.ts` is the same surface as `null`s for Android and web,
 * so those platforms never load these native modules.
 */
import { Host, Picker, Text as SwiftText } from '@expo/ui/swift-ui';
import { pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import SegmentedControlImpl, { type SegmentedControlProps } from '@react-native-segmented-control/segmented-control';
import { SymbolView } from 'expo-symbols';
import type { ComponentType } from 'react';
import type { SFSymbol } from 'sf-symbols-typescript';

// The package's class typings predate React 19's JSX element rules.
const SegmentedControl = SegmentedControlImpl as unknown as ComponentType<SegmentedControlProps>;

/** An SF Symbol. Decorative unless `label` is given (VoiceOver then reads it). */
export function SymbolIcon({ name, size, color, label }: { name: SFSymbol; size: number; color: string; label?: string }) {
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color}
      weight="medium"
      style={{ width: size, height: size }}
      accessible={!!label}
      accessibilityLabel={label}
      accessibilityElementsHidden={!label}
    />
  );
}

/** UISegmentedControl; the selected segment is filled with `tint`. */
export function NativeSegmented({
  labels,
  index,
  onSelect,
  tint,
  textColor,
  activeTextColor,
  dark,
}: {
  labels: string[];
  index: number;
  onSelect: (index: number) => void;
  tint: string;
  textColor: string;
  activeTextColor: string;
  dark: boolean;
}) {
  return (
    <SegmentedControl
      values={labels}
      selectedIndex={index}
      onChange={(e) => onSelect(e.nativeEvent.selectedSegmentIndex)}
      tintColor={tint}
      appearance={dark ? 'dark' : 'light'}
      fontStyle={{ color: textColor, fontSize: 14 }}
      activeFontStyle={{ color: activeTextColor, fontSize: 14, fontWeight: '600' }}
      style={{ height: 36 }}
    />
  );
}

/** SwiftUI menu-style Picker showing the current choice; `value` null shows `placeholder` as an extra first entry. */
export function NativeMenu({
  label,
  options,
  value,
  placeholder,
  tint,
  onChange,
}: {
  label?: string;
  options: { value: string; label: string }[];
  value: string | null;
  placeholder: string;
  tint: string;
  onChange: (value: string) => void;
}) {
  return (
    <Host matchContents seedColor={tint}>
      <Picker label={label} modifiers={[pickerStyle('menu')]} selection={value ?? ''} onSelectionChange={(v: string) => v && onChange(v)}>
        {value === null ? <SwiftText modifiers={[tag('')]}>{placeholder}</SwiftText> : null}
        {options.map((o) => (
          <SwiftText key={o.value} modifiers={[tag(o.value)]}>
            {o.label}
          </SwiftText>
        ))}
      </Picker>
    </Host>
  );
}
