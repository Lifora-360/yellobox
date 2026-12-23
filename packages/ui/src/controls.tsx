/** Things you choose with. The add button and the slider follow Kokonut UI's ideas, rebuilt for phones. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, PanResponder, Pressable, ScrollView, Text as RNText, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { Vessel, vesselFor, type VesselKind } from './art';
import { Icon, type IconName } from './components';
import { buzz } from './haptics';
import { Text } from './text';
import { font, radius, space, useTheme } from './theme';

/** Two to four choices of similar length, with a thumb that slides to the chosen one. */
export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const t = useTheme();
  const still = useReducedMotion();
  const [w, setW] = useState(0);
  const i = Math.max(0, options.findIndex((o) => o.key === value));
  const seg = w / options.length;
  const x = useSharedValue(0);
  useEffect(() => {
    x.value = still ? i * seg : withSpring(i * seg, { damping: 22, stiffness: 240 });
  }, [i, seg, still, x]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={{ backgroundColor: t.surfaceAlt, borderRadius: radius.md, padding: 4 }}>
      <View style={{ flexDirection: 'row' }} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
        {w ? <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, width: seg, borderRadius: radius.sm, backgroundColor: t.primary }, a]} /> : null}
        {options.map((o) => {
          const on = o.key === value;
          return (
            <Pressable
              key={o.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => { buzz.tick(); onChange(o.key); }}
              style={{ flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
              <RNText numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: on ? t.onPrimary : t.text }}>{o.label}</RNText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Choices of different lengths. Wraps, or scrolls sideways with `scroll`. */
export function Chips<K extends string>({
  options,
  value,
  onChange,
  scroll,
}: {
  options: { key: K; label: string; count?: number; disabled?: boolean }[];
  value: K | null;
  onChange: (k: K) => void;
  scroll?: boolean;
}) {
  const t = useTheme();
  const chips = options.map((o) => {
    const on = o.key === value;
    return (
      <Pressable
        key={o.key}
        disabled={o.disabled}
        accessibilityRole="button"
        accessibilityLabel={o.count != null ? `${o.label} ${o.count}` : o.label}
        accessibilityState={{ selected: on, disabled: o.disabled }}
        onPress={() => { buzz.tick(); onChange(o.key); }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          gap: 7,
          alignItems: 'center',
          minHeight: 44,
          paddingHorizontal: 15,
          borderRadius: radius.md,
          backgroundColor: on ? t.primary : t.surface,
          borderWidth: 1.5,
          borderColor: on ? t.primary : t.line,
          opacity: o.disabled ? 0.4 : pressed ? 0.8 : 1,
        })}>
        <Text variant="strong" color={on ? t.onPrimary : t.text} style={{ fontSize: 16 }}>{o.label}</Text>
        {o.count != null ? <Text variant="small" color={on ? t.onPrimary : t.textMuted}>{String(o.count)}</Text> : null}
      </Pressable>
    );
  });
  if (scroll) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.lg }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg }}>
        {chips}
      </ScrollView>
    );
  }
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>{chips}</View>;
}

/** A large choice with a line of explanation. One of a few is selected. */
export function Choice({ title, body, right, on, onPress, children }: { title: string; body?: string; right?: string; on: boolean; onPress: () => void; children?: ReactNode }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={() => { buzz.tick(); onPress(); }}
      style={{ backgroundColor: t.surface, borderRadius: radius.lg, padding: space.lg, gap: space.sm, borderWidth: 2.5, borderColor: on ? t.primary : t.surface }}>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
        <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: on ? 7 : 2, borderColor: on ? t.primary : t.textMuted }} />
        <View style={{ flex: 1 }}>
          <Text variant="heading">{title}</Text>
          {body ? <Text variant="small" muted>{body}</Text> : null}
        </View>
        {right ? <Text variant="heading">{right}</Text> : null}
      </View>
      {children}
    </Pressable>
  );
}

/**
 * How many of something. Shows one Add button until the first is added, then opens into
 * minus, count and plus.
 */
export function Counter({
  label,
  value,
  onChange,
  min = 0,
  max = 99,
  vessel,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  /** Draws the item beside its name. `true` picks the drawing from the name. */
  vessel?: boolean | VesselKind;
}) {
  const t = useTheme();
  const open = value > 0 || min > 0;
  const still = useReducedMotion();
  const w = useSharedValue(open ? 124 : 76);
  useEffect(() => {
    w.value = still ? (open ? 124 : 76) : withSpring(open ? 124 : 76, { damping: 20, stiffness: 260 });
  }, [open, still, w]);
  const a = useAnimatedStyle(() => ({ width: w.value }));
  const set = (n: number) => { buzz.tick(); onChange(n); };
  const btn = (icon: IconName, next: number, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${icon === 'remove' ? 'Fewer' : 'More'} ${label}`}
      disabled={disabled}
      onPress={() => set(next)}
      style={({ pressed }) => ({ width: 42, height: 44, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : pressed ? 0.6 : 1 })}>
      <Icon name={icon} size={20} color={t.onPrimary} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: space.lg, paddingVertical: 10 }}>
      {vessel ? <Vessel kind={vessel === true ? vesselFor(label) : vessel} size={42} /> : null}
      <Text variant="strong" style={{ flex: 1 }}>{label}</Text>
      <Animated.View style={[{ height: 44, borderRadius: radius.md, overflow: 'hidden', backgroundColor: open ? t.primary : t.surfaceAlt }, a]}>
        {open ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: 124 }}>
            {btn('remove', value - 1, value <= min)}
            <Text variant="heading" color={t.onPrimary} style={{ minWidth: 24, textAlign: 'center' }}>{String(value)}</Text>
            {btn('add', value + 1, value >= max)}
          </View>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={`More ${label}`} onPress={() => set(1)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="strong">Add</Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

/** On or off, with words beside it. */
export function Toggle({ label, body, value, onChange }: { label: string; body?: string; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  const still = useReducedMotion();
  const x = useSharedValue(value ? 22 : 0);
  useEffect(() => {
    x.value = still ? (value ? 22 : 0) : withSpring(value ? 22 : 0, { damping: 20, stiffness: 300 });
  }, [value, still, x]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => { buzz.tick(); onChange(!value); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 }}>
      <View style={{ flex: 1 }}>
        <Text variant="strong">{label}</Text>
        {body ? <Text variant="small" muted>{body}</Text> : null}
      </View>
      <View style={{ width: 54, height: 32, borderRadius: 16, padding: 3, backgroundColor: value ? t.primary : t.line }}>
        <Animated.View style={[{ width: 26, height: 26, borderRadius: 13, backgroundColor: value ? t.onPrimary : t.surface }, a]} />
      </View>
    </Pressable>
  );
}

/**
 * Slide to the end to do something that tells the customer or can't be undone.
 * A tap does nothing, so a wet thumb can't move an order on. Screen readers get a plain button.
 */
export function SlideToConfirm({ title, onConfirm, loading, icon = 'arrow-forward' }: { title: string; onConfirm: () => void; loading?: boolean; icon?: IconName }) {
  const t = useTheme();
  const THUMB = 52;
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  const end = Math.max(0, w - THUMB - 8);
  const live = useRef({ end, onConfirm, loading });
  live.current = { end, onConfirm, loading };
  useEffect(() => {
    if (!loading) x.value = withTiming(0, { duration: 250 });
  }, [loading, x]);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !live.current.loading,
      onMoveShouldSetPanResponder: () => !live.current.loading,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => {
        x.value = Math.min(live.current.end, Math.max(0, g.dx));
      },
      onPanResponderRelease: (_e, g) => {
        const { end: e, onConfirm: go } = live.current;
        if (e > 0 && (g.dx > e * 0.85 || (g.vx > 0.9 && g.dx > e * 0.4))) {
          x.value = withTiming(e, { duration: 120 });
          buzz.success();
          go();
        } else x.value = withSpring(0, { damping: 18, stiffness: 200 });
      },
      onPanResponderTerminate: () => {
        x.value = withSpring(0);
      },
    }),
  ).current;
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const fill = useAnimatedStyle(() => ({ width: x.value + THUMB + 8 }));
  const words = useAnimatedStyle(() => ({ opacity: end ? 1 - x.value / end : 1 }));
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint="Slide to the right to confirm"
      accessibilityState={{ busy: loading }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => !loading && onConfirm()}
      onAccessibilityTap={() => !loading && onConfirm()}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      {...pan.panHandlers}
      style={{ height: 60, borderRadius: radius.lg, backgroundColor: t.accentSoft, justifyContent: 'center', overflow: 'hidden' }}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radius.lg, backgroundColor: t.accent }, fill]} />
      <Animated.View style={[{ paddingLeft: THUMB + 16, paddingRight: 16, alignItems: 'center' }, words]}>
        <RNText maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ fontFamily: font.bold, fontSize: 18, lineHeight: 24, color: t.text }}>{title}</RNText>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: 4, width: THUMB, height: THUMB, borderRadius: radius.md + 2, backgroundColor: '#0B3B33', alignItems: 'center', justifyContent: 'center' }, thumb]}>
        {loading ? <ActivityIndicator color="#FFFFFF" /> : <Icon name={icon} size={22} color="#FFFFFF" />}
      </Animated.View>
    </View>
  );
}
