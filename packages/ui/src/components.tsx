import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useCallback, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radius, space, type as typeScale, useTheme } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
  const t = useTheme();
  return <Ionicons name={name} size={size} color={color ?? t.text} />;
}

type Variant = keyof typeof typeScale;
export function Text({
  variant = 'body',
  muted,
  color,
  style,
  children,
  numberOfLines,
}: {
  variant?: Variant;
  muted?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  numberOfLines?: number;
}) {
  const t = useTheme();
  return (
    <RNText
      numberOfLines={numberOfLines}
      style={[typeScale[variant], { color: color ?? (muted ? t.textMuted : t.text) }, style]}>
      {children}
    </RNText>
  );
}

export function Screen({
  children,
  scroll = true,
  style,
  onRefresh,
}: {
  children: ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Adds pull-to-refresh and a refresh button in the top right corner. */
  onRefresh?: () => unknown;
}) {
  const t = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const inner = [{ padding: space.lg, gap: space.lg }, style];
  const refresh = useCallback(async () => {
    if (!onRefresh) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }, [onRefresh]);
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: t.bg }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={inner}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[t.primary]} tintColor={t.primary} /> : undefined}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
      {onRefresh ? <RefreshButton refreshing={refreshing} onPress={refresh} /> : null}
    </SafeAreaView>
  );
}

/** Round refresh button, top right. Shows a spinner while refreshing. */
export function RefreshButton({ refreshing, onPress }: { refreshing: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <SafeAreaView edges={['top']} pointerEvents="box-none" style={{ position: 'absolute', top: 0, right: 0 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Refresh"
        disabled={refreshing}
        onPress={onPress}
        hitSlop={8}
        style={({ pressed }) => [
          styles.refresh,
          { backgroundColor: t.surface, borderColor: t.line, opacity: pressed ? 0.7 : 1 },
        ]}>
        {refreshing ? <ActivityIndicator size="small" color={t.primary} /> : <Ionicons name="refresh" size={20} color={t.primary} />}
      </Pressable>
    </SafeAreaView>
  );
}

export function Card({ children, style, flat }: { children: ReactNode; style?: StyleProp<ViewStyle>; flat?: boolean }) {
  const t = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: flat ? 'transparent' : t.surface,
          borderRadius: radius.md,
          padding: space.lg,
          gap: space.md,
          borderWidth: flat ? 1.5 : 0,
          borderColor: t.line,
        },
        !flat && styles.shadow,
        style,
      ]}>
      {children}
    </View>
  );
}

type ButtonKind = 'primary' | 'accent' | 'secondary' | 'danger';
export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  loading,
  disabled,
  small,
}: {
  title: string;
  onPress?: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
}) {
  const t = useTheme();
  const bg = { primary: t.primary, accent: t.accent, secondary: 'transparent', danger: 'transparent' }[kind];
  const fg = { primary: t.onPrimary, accent: t.onAccent, secondary: t.text, danger: t.danger }[kind];
  const border = kind === 'secondary' ? t.line : kind === 'danger' ? t.dangerSoft : bg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 16 : 20} color={fg} /> : null}
          <RNText style={[typeScale.strong, { color: fg }, small && { fontSize: 14 }]}>{title}</RNText>
        </>
      )}
    </Pressable>
  );
}

export function Field({ label, hint, error, ...input }: TextInputProps & { label: string; hint?: string; error?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text variant="strong" style={{ fontSize: 14 }}>
        {label}
      </Text>
      <TextInput
        placeholderTextColor={t.textMuted}
        {...input}
        style={[
          styles.input,
          { borderColor: error ? t.danger : t.line, backgroundColor: t.surface, color: t.text },
          input.style,
        ]}
      />
      {error ? (
        <Text variant="small" color={t.danger}>
          {error}
        </Text>
      ) : hint ? (
        <Text variant="small" muted>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export type Tone = 'neutral' | 'accent' | 'success' | 'info' | 'danger';
export function Pill({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const t = useTheme();
  const map: Record<Tone, [string, string]> = {
    neutral: [t.surfaceAlt, t.textMuted],
    accent: [t.accentSoft, t.text],
    success: [t.successSoft, t.success],
    info: [t.infoSoft, t.info],
    danger: [t.dangerSoft, t.danger],
  };
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <RNText style={{ color: fg, fontSize: 12.5, fontWeight: '700' }}>{label}</RNText>
    </View>
  );
}

export function Row({
  icon,
  title,
  subtitle,
  right,
  onPress,
  tone = 'accent',
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  tone?: Tone;
}) {
  const t = useTheme();
  const tile = { neutral: t.surfaceAlt, accent: t.accentSoft, success: t.successSoft, info: t.infoSoft, danger: t.dangerSoft }[tone];
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: t.surface, opacity: pressed ? 0.85 : 1 }, styles.shadow]}>
      {icon ? (
        <View style={[styles.tile, { backgroundColor: tile }]}>
          <Ionicons name={icon} size={22} color={t.text} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="strong" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" muted numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={20} color={t.textMuted} /> : null)}
    </Pressable>
  );
}

export function Empty({ icon = 'leaf-outline', title, body }: { icon?: IconName; title: string; body?: string }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl }}>
      <Ionicons name={icon} size={36} color={t.textMuted} />
      <Text variant="heading">{title}</Text>
      {body ? (
        <Text muted style={{ textAlign: 'center', maxWidth: 280 }}>
          {body}
        </Text>
      ) : null}
    </View>
  );
}

const emblemCream = require('../assets/emblem-cream.png');
const emblemGreen = require('../assets/emblem-green.png');

/** The bird emblem. Placeholder raster cropped from the brand board until the SVG arrives. */
export function Emblem({ size = 64, onDark }: { size?: number; onDark?: boolean }) {
  return (
    <Image
      source={onDark ? emblemGreen : emblemCream}
      style={{ width: size, height: size, borderRadius: size * 0.22 }}
      contentFit="cover"
      accessibilityLabel="YelloBox"
    />
  );
}

export function Wordmark({ color }: { color?: string }) {
  const t = useTheme();
  return <Text variant="wordmark" color={color ?? t.primary}>YELLO BOX</Text>;
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: '#3C322A',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  button: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  refresh: { margin: space.md, width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  buttonSmall: { minHeight: 40, borderRadius: radius.sm, paddingHorizontal: space.md, alignSelf: 'flex-start' },
  input: { borderWidth: 1.5, borderRadius: radius.sm + 4, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16 },
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: 14, borderRadius: radius.md },
  tile: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

/** A row of choices; one is selected. */
export function Chips<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string; disabled?: boolean }[];
  value: K | null;
  onChange: (k: K) => void;
}) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            disabled={o.disabled}
            accessibilityRole="button"
            accessibilityState={{ selected: on, disabled: o.disabled }}
            onPress={() => onChange(o.key)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 9,
              borderRadius: radius.pill,
              borderWidth: 1.5,
              borderColor: on ? t.primary : t.line,
              backgroundColor: on ? t.primary : t.surface,
              opacity: o.disabled ? 0.4 : 1,
            }}>
            <Text variant="strong" color={on ? t.onPrimary : t.text} style={{ fontSize: 14 }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Minus / count / plus. */
export function Counter({ label, value, onChange, min = 0, max = 99 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  const t = useTheme();
  const btn = (icon: IconName, next: number, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${icon === 'remove' ? 'Fewer' : 'More'} ${label}`}
      disabled={disabled}
      onPress={() => onChange(next)}
      style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceAlt, opacity: disabled ? 0.4 : 1 }}>
      <Icon name={icon} size={18} color={t.text} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 6 }}>
      <Text style={{ flex: 1 }}>{label}</Text>
      {btn('remove', value - 1, value <= min)}
      <Text variant="strong" style={{ minWidth: 22, textAlign: 'center' }}>{String(value)}</Text>
      {btn('add', value + 1, value >= max)}
    </View>
  );
}

/** A coloured message strip for results and warnings. */
export function Notice({ tone = 'info', text }: { tone?: 'info' | 'success' | 'danger'; text: string }) {
  const t = useTheme();
  const bg = tone === 'success' ? t.successSoft : tone === 'danger' ? t.dangerSoft : t.infoSoft;
  const fg = tone === 'success' ? t.success : tone === 'danger' ? t.danger : t.info;
  const icon: IconName = tone === 'success' ? 'checkmark-circle' : tone === 'danger' ? 'alert-circle' : 'information-circle';
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', backgroundColor: bg, borderRadius: radius.md, padding: 12 }}>
      <Icon name={icon} size={20} color={fg} />
      <Text color={fg} style={{ flex: 1 }}>{text}</Text>
    </View>
  );
}
