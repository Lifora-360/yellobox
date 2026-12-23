import type { ReactNode } from 'react';
import { Text as RNText, type StyleProp, type TextStyle } from 'react-native';

import { type as typeScale, useTheme } from './theme';

export type Variant = keyof typeof typeScale;

export function Text({
  variant = 'body',
  muted,
  color,
  style,
  children,
  numberOfLines,
  selectable,
}: {
  variant?: Variant;
  muted?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  numberOfLines?: number;
  selectable?: boolean;
}) {
  const t = useTheme();
  const headline = variant === 'hero' || variant === 'display' || variant === 'title' || variant === 'number';
  return (
    <RNText
      numberOfLines={numberOfLines}
      selectable={selectable}
      accessibilityRole={variant === 'title' || variant === 'heading' || variant === 'display' || variant === 'hero' ? 'header' : undefined}
      // Phone text-size settings are respected; headlines stop growing sooner so they still fit.
      maxFontSizeMultiplier={headline ? 1.25 : 1.6}
      style={[typeScale[variant], { color: color ?? (muted ? t.textMuted : t.text) }, style]}>
      {children}
    </RNText>
  );
}
