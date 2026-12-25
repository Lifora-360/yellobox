/** Page structure and everyday pieces: Screen, sheets, rows, buttons, fields, messages. */
import { Ionicons } from '@expo/vector-icons';
import { Children, Fragment, isValidElement, useCallback, useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type DimensionValue,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CrateBase, Vessel, type VesselKind } from './art';
import { buzz } from './haptics';
import { Text } from './text';
import { LoadingWindow } from './loader';
import { useMenuSpace } from './tabbar';
import { brand, font, radius, space, type as typeScale, useTheme } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
  const t = useTheme();
  // An icon is drawn as a letter of an icon font, so screen readers would try to read it out.
  return <Ionicons name={name} size={size} color={color ?? t.text} accessibilityElementsHidden importantForAccessibility="no" />;
}

/** A round button that is only an icon. Always give it a label for screen readers. */
export function IconButton({ icon, label, onPress, badge, loading, plain }: { icon: IconName; label: string; onPress: () => void; badge?: number; loading?: boolean; plain?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} new` : label}
      disabled={loading}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: plain ? 'transparent' : t.surface, transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
      {loading ? <ActivityIndicator size="small" color={t.text} /> : <Icon name={icon} size={21} />}
      {badge ? (
        <View style={[styles.badge, { backgroundColor: t.accent, borderColor: t.bg }]}>
          <RNText style={{ fontFamily: font.bold, fontSize: 12, lineHeight: 15, color: t.onAccent }}>{badge > 9 ? '9+' : badge}</RNText>
        </View>
      ) : null}
    </Pressable>
  );
}

// ---------------------------------------------------------------- screen

export type Message = { ok: boolean; text: string };

/**
 * Every page. Title and actions sit in the page itself, so nothing floats over the content.
 *   onBack     shows a round back button above the title
 *   onRefresh  pull to refresh, plus a refresh button beside the title
 *   footer     stays at the bottom while the page scrolls: the page's main action goes here
 *   message    slides in from the top wherever the page is scrolled to
 *   busy       what the app is doing right now: shows the loading window and holds taps until it's done
 */
export function Screen({
  children,
  title,
  subtitle,
  header,
  onBack,
  right,
  onRefresh,
  footer,
  crateFooter,
  message,
  onMessageClose,
  busy,
  style,
}: {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  /** Something of your own in the title's place */
  header?: ReactNode;
  onBack?: () => void;
  right?: ReactNode;
  onRefresh?: () => unknown;
  footer?: ReactNode;
  /** The footer is a crate that brings its own background and edges. */
  crateFooter?: boolean;
  message?: Message | null;
  onMessageClose?: () => void;
  busy?: string | false | null;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const menu = useMenuSpace();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => {
    if (!onRefresh) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }, [onRefresh]);

  const actions = right || onRefresh ? (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      {right}
      {onRefresh ? <IconButton icon="refresh" label="Refresh" loading={refreshing} onPress={refresh} /> : null}
    </View>
  ) : null;
  const heading = header ? (
    <View style={{ flex: onBack ? undefined : 1 }}>{header}</View>
  ) : title ? (
    <View style={{ flex: onBack ? undefined : 1, gap: 2 }}>
      <Text variant="display">{title}</Text>
      {subtitle ? <Text muted>{subtitle}</Text> : null}
    </View>
  ) : null;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView
        contentContainerStyle={[{ paddingTop: insets.top + space.md, paddingHorizontal: space.lg, paddingBottom: footer ? space.xxl : (menu || insets.bottom) + space.xxl, gap: space.xl }, style]}
        keyboardShouldPersistTaps="handled"
        // iPhone number pads have no key to close them, so scrolling does it.
        keyboardDismissMode={Platform.OS === 'ios' ? 'on-drag' : 'none'}
        showsVerticalScrollIndicator={false}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[t.onAccent]} progressBackgroundColor={t.accent} tintColor={t.text} progressViewOffset={insets.top} /> : undefined}>
        {onBack ? (
          <View style={{ gap: space.lg }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <IconButton icon="chevron-back" label="Back" onPress={onBack} />
              {actions}
            </View>
            {heading}
          </View>
        ) : heading || actions ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 }}>
            {heading ?? <View style={{ flex: 1 }} />}
            {actions}
          </View>
        ) : null}
        {children}
      </ScrollView>
      {footer && crateFooter ? (
        <>
          {footer}
          <CrateBase height={Math.max(0, menu - 10)} />
        </>
      ) : footer ? (
        <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: menu ? menu + space.xs : Math.max(insets.bottom, space.md), backgroundColor: t.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line, gap: space.sm }}>
          {footer}
        </View>
      ) : null}
      {/* Keeps the phone's clock and icons readable when the page scrolls under them. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: t.bg, opacity: 0.92 }} />
      {/* Below the Back button on pages that have one, so a message never blocks the way out. */}
      {message ? <Toast key={message.text} message={message} top={insets.top + (onBack ? space.md + 44 : 0) + space.sm} onClose={onMessageClose} /> : null}
      {busy ? <LoadingWindow label={busy} /> : null}
    </KeyboardAvoidingView>
  );
}

/** Good news leaves by itself. Problems stay until they are read and tapped away. */
function Toast({ message, top, onClose }: { message: Message; top: number; onClose?: () => void }) {
  const t = useTheme();
  const still = useReducedMotion();
  const y = useSharedValue(still ? 0 : -120);
  useEffect(() => {
    y.value = still ? 0 : withSpring(0, { damping: 18, stiffness: 190 });
    if (message.ok) buzz.success();
    else buzz.error();
    // Android reads the message out through accessibilityLiveRegion, which iPhones don't have.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message.text);
    if (!message.ok || !onClose) return;
    const timer = setTimeout(onClose, 8000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: space.lg, right: space.lg, top }, a]} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Closes this message"
        onPress={onClose}
        style={[styles.toast, { backgroundColor: message.ok ? t.success : t.danger }]}>
        <Icon name={message.ok ? 'checkmark-circle' : 'alert-circle'} color={t.bg} />
        <Text variant="strong" color={t.bg} style={{ flex: 1 }}>{message.text}</Text>
        {onClose ? <Icon name="close" size={18} color={t.bg} /> : null}
      </Pressable>
    </Animated.View>
  );
}

/** A titled part of a page. The title sits on the page, not inside a box. */
export function Section({ title, right, children, note }: { title?: string; right?: ReactNode; children: ReactNode; note?: string }) {
  return (
    <View style={{ gap: space.md }}>
      {title || right ? (
        <View style={{ gap: 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md }}>
            {title ? <Text variant="heading" style={{ flexShrink: 1 }}>{title}</Text> : <View />}
            {right}
          </View>
          {note ? <Text variant="small" muted>{note}</Text> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** A white sheet with padding, for a form or a short text. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.surface, borderRadius: radius.lg, padding: space.lg, gap: space.lg }, style]}>{children}</View>;
}

/** Rows that belong together, on one sheet with a line between them. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const kids = Children.toArray(children).filter(Boolean);
  if (!kids.length) return null;
  return (
    <View style={[{ backgroundColor: t.surface, borderRadius: radius.lg, overflow: 'hidden' }, style]}>
      {kids.map((k, i) => (
        <Fragment key={isValidElement(k) && k.key != null ? k.key : i}>
          {i ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.line, marginLeft: space.lg }} /> : null}
          {k}
        </Fragment>
      ))}
    </View>
  );
}

/** One line in a Group. */
export function Row({
  icon,
  vessel,
  title,
  aside,
  subtitle,
  right,
  below,
  onPress,
}: {
  icon?: IconName;
  vessel?: VesselKind;
  title: string;
  /** Beside the title. The subtitle keeps the full width under both. */
  aside?: ReactNode;
  subtitle?: string;
  right?: ReactNode;
  below?: ReactNode;
  onPress?: () => void;
}) {
  const t = useTheme();
  const inside = (
    <>
      {vessel ? <Vessel kind={vessel} size={40} /> : icon ? <Icon name={icon} size={22} color={t.textMuted} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        {aside ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.sm, rowGap: 2 }}>
            <Text variant="strong">{title}</Text>
            {aside}
          </View>
        ) : (
          <Text variant="strong">{title}</Text>
        )}
        {subtitle ? <Text variant="small" muted>{subtitle}</Text> : null}
        {below}
      </View>
      {right}
      {onPress ? <Icon name="chevron-forward" size={18} color={t.textMuted} /> : null}
    </>
  );
  // Without a tap of its own the row is a plain view, so buttons inside it stay reachable for VoiceOver.
  if (!onPress) return <View style={[styles.row, { backgroundColor: t.surface }]}>{inside}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, { backgroundColor: pressed ? t.surfaceAlt : t.surface }]}>
      {inside}
    </Pressable>
  );
}

/** Label on the left, value on the right. */
export function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.lg }}>
      <Text muted>{label}</Text>
      <Text variant="strong" style={{ flexShrink: 1, textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

/** Lines on a sheet. */
export function Lines({ children }: { children: ReactNode }) {
  return <Card style={{ gap: space.md }}>{children}</Card>;
}

// ---------------------------------------------------------------- buttons

/** primary: the one main action (yellow). ink: the main action when it sits on the yellow crate. */
export type ButtonKind = 'primary' | 'ink' | 'secondary' | 'danger' | 'quiet';
export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  loading,
  disabled,
  small,
  onCrate,
  style,
}: {
  title: string;
  onPress?: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  /** A secondary or quiet button drawn on the crate, which stays yellow in dark mode. */
  onCrate?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const bg = { primary: t.accent, ink: '#0B3B33', secondary: onCrate ? '#FFDD78' : small ? t.surfaceAlt : t.surface, danger: t.dangerSoft, quiet: 'transparent' }[kind];
  const fg = { primary: t.onAccent, ink: '#FFFFFF', secondary: onCrate ? '#0A2923' : t.text, danger: t.danger, quiet: onCrate ? '#0A2923' : t.text }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={() => {
        buzz.press();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: disabled ? (onCrate ? '#F2B820' : t.surfaceAlt) : bg, transform: [{ scale: pressed ? 0.975 : 1 }] },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={small ? 17 : 21} color={disabled && !onCrate ? t.textMuted : fg} /> : null}
          <RNText maxFontSizeMultiplier={1.4} style={[{ fontFamily: font.bold, fontSize: small ? 16 : 18, lineHeight: small ? 21 : 24, textAlign: 'center', flexShrink: 1 }, { color: disabled && !onCrate ? t.textMuted : fg }]}>{title}</RNText>
        </>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------- fields

export function Field({ label, hint, error, unit, ...input }: TextInputProps & { label: string; hint?: string; error?: string; unit?: string }) {
  const t = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label">{label}</Text>
      <View
        style={[
          styles.input,
          { backgroundColor: t.bg, borderColor: error ? t.danger : focus ? t.primary : t.line },
        ]}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={t.textMuted}
          maxFontSizeMultiplier={1.4}
          // iPhone number pads have no key to close them; this adds a Done button above the pad.
          returnKeyType={input.multiline ? undefined : 'done'}
          {...input}
          onFocus={(e) => { setFocus(true); input.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); input.onBlur?.(e); }}
          style={[{ flex: 1, fontFamily: font.medium, fontSize: 18, paddingVertical: 13, color: t.text, outlineWidth: 0 }, input.multiline && { minHeight: 76, textAlignVertical: 'top' }, input.style]}
        />
        {unit ? <Text muted>{unit}</Text> : null}
      </View>
      {error ? <Text variant="small" color={t.danger}>{error}</Text> : hint ? <Text variant="small" muted>{hint}</Text> : null}
    </View>
  );
}

/** Search box without a label above it. */
export function SearchField({ value, onChangeText, placeholder }: { value: string; onChangeText: (s: string) => void; placeholder: string }) {
  const t = useTheme();
  return (
    <View style={[styles.input, { backgroundColor: t.surface, borderColor: t.surface, gap: space.sm }]}>
      <Icon name="search" size={19} color={t.textMuted} />
      <TextInput
        accessibilityLabel="Search"
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={t.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        style={{ flex: 1, fontFamily: font.regular, fontSize: 17, paddingVertical: 12, color: t.text, outlineWidth: 0 }}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChangeText('')}>
          <Icon name="close-circle" size={20} color={t.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- status and messages

export type Tone = 'neutral' | 'accent' | 'success' | 'info' | 'danger';
export function useTone(tone: Tone): [string, string] {
  const t = useTheme();
  return {
    neutral: [t.surfaceAlt, t.textMuted],
    accent: [t.accentSoft, t.text],
    success: [t.successSoft, t.success],
    info: [t.infoSoft, t.info],
    danger: [t.dangerSoft, t.danger],
  }[tone] as [string, string];
}

export function Pill({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const [bg, fg] = useTone(tone);
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon ? <Icon name={icon} size={13} color={fg} /> : null}
      <RNText maxFontSizeMultiplier={1.4} style={{ color: fg, fontFamily: font.medium, fontSize: 14, lineHeight: 18, flexShrink: 1 }}>{label}</RNText>
    </View>
  );
}

/** A message that is part of the page, for warnings that must stay visible. */
export function Notice({ tone = 'info', text, children }: { tone?: 'info' | 'success' | 'danger' | 'accent'; text: string; children?: ReactNode }) {
  const [bg, fg] = useTone(tone);
  const icon: IconName = tone === 'success' ? 'checkmark-circle' : tone === 'danger' ? 'alert-circle' : 'information-circle';
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: bg, borderRadius: radius.md, padding: 14, gap: space.md }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <Icon name={icon} size={21} color={fg} />
        <Text color={fg} style={{ flex: 1 }}>{text}</Text>
      </View>
      {children}
    </View>
  );
}

export function Empty({ vessels = ['plate', 'tumbler'], art, title, body, action }: { vessels?: VesselKind[]; /** A drawing in place of the vessels */ art?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginBottom: space.sm, opacity: 0.9 }}>
        {art ?? vessels.map((v, i) => <View key={v + i} style={{ marginLeft: i ? -10 : 0 }}><Vessel kind={v} size={i % 2 ? 52 : 72} /></View>)}
      </View>
      <Text variant="heading" style={{ textAlign: 'center' }}>{title}</Text>
      {body ? <Text muted style={{ textAlign: 'center', maxWidth: 290 }}>{body}</Text> : null}
      {action ? <View style={{ marginTop: space.sm }}>{action}</View> : null}
    </View>
  );
}

/** What to show when a list could not load. */
export function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <Notice tone="danger" text={text}>
      <Button title="Try again" kind="secondary" small onPress={onRetry} />
    </Notice>
  );
}

/** A bar that fills to show how much is used. */
export function Gauge({ value, color, track, height = 10 }: { value: number; color: string; track: string; height?: number }) {
  const still = useReducedMotion();
  const w = useSharedValue(still ? value : 0);
  useEffect(() => {
    w.value = still ? value : withTiming(value, { duration: 700 });
  }, [value, still, w]);
  const a = useAnimatedStyle(() => ({ width: `${Math.min(1, Math.max(0, w.value)) * 100}%` as DimensionValue }));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: color }, a]} />
    </View>
  );
}

/** A rating out of five, to read. */
export function Rating({ value, size = 20 }: { value: number; size?: number }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${value} out of 5 stars`} style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((n) => <Icon key={n} name={n <= value ? 'star' : 'star-outline'} size={size} color={n <= value ? brand.crateRim : t.textMuted} />)}
    </View>
  );
}

/** Steps along the way, as short bars: done, now, to come. */
export function StepBar({ total, now, color, track }: { total: number; now: number; color: string; track: string }) {
  return (
    <View accessibilityLabel={`Step ${Math.min(now + 1, total)} of ${total}`} style={{ flexDirection: 'row', gap: 5 }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1 }}>
          <Gauge value={i < now ? 1 : i === now ? 0.5 : 0} color={color} track={track} height={6} />
        </View>
      ))}
    </View>
  );
}

/** One numbered step in a job. Turns into a tick when it is done. */
export function Step({ n, title, body, done, last, children }: { n: number; title: string; body?: string; done?: boolean; last?: boolean; children?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 14 }}>
      <View style={{ alignItems: 'center' }}>
        <View accessibilityLabel={done ? `Step ${n}, done` : `Step ${n}`} style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? t.primary : t.surface, borderWidth: 2, borderColor: done ? t.primary : t.line }}>
          {done ? <Icon name="checkmark" size={18} color={t.onPrimary} /> : <Text variant="strong">{String(n)}</Text>}
        </View>
        {last ? null : <View style={{ flex: 1, width: 2, backgroundColor: t.line, minHeight: 16 }} />}
      </View>
      <View style={{ flex: 1, paddingTop: 4, paddingBottom: last ? 0 : space.xl, gap: space.sm }}>
        <View>
          <Text variant="heading">{title}</Text>
          {body ? <Text muted>{body}</Text> : null}
        </View>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.lg, paddingHorizontal: 16, paddingVertical: 14, shadowColor: '#07201B', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  button: { minHeight: 56, borderRadius: radius.md + 2, paddingHorizontal: space.xl, paddingVertical: space.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  buttonSmall: { minHeight: 44, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: space.sm, alignSelf: 'flex-start' },
  input: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: 14 },
  pill: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 7, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: space.lg, paddingVertical: 14, minHeight: 60 },
});

export { typeScale };
