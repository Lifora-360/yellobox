/** The YelloBox loader: vessels drop into the crate, the lid closes, and it starts again. */
import { BlurView } from 'expo-blur';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';

import { Vessel, type VesselKind } from './art';
import { Text } from './text';
import { brand, radius, space, useGlass } from './theme';

const DROPS: { kind: VesselKind; left: number; size: number; at: number; tilt: number }[] = [
  { kind: 'plate', left: 9, size: 36, at: 0, tilt: -8 },
  { kind: 'tumbler', left: 39, size: 32, at: 0.12, tilt: 4 },
  { kind: 'cup', left: 62, size: 32, at: 0.24, tilt: 8 },
];

function Drop({ p, d }: { p: SharedValue<number>; d: (typeof DROPS)[number] }) {
  const a = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [d.at, d.at + 0.05, 0.62, 0.66], [0, 1, 1, 0], 'clamp'),
    transform: [
      // Falls in, bounces once, waits for the others, then settles down into the crate.
      { translateY: interpolate(p.value, [d.at, d.at + 0.12, d.at + 0.16, d.at + 0.2, 0.54, 0.64], [-34, 3, -4, 0, 0, 26], 'clamp') },
      { rotate: `${d.tilt}deg` },
    ],
  }));
  return <Animated.View style={[{ position: 'absolute', left: d.left, top: 40 - d.size, width: d.size, height: d.size }, a]}><Vessel kind={d.kind} size={d.size} /></Animated.View>;
}

/** The moving drawing on its own. With reduced motion on, it is a still, full crate. */
export function CrateLoader({ size = 104 }: { size?: number }) {
  const still = useReducedMotion();
  const p = useSharedValue(still ? 0.5 : 0);
  useEffect(() => {
    if (!still) p.value = withRepeat(withTiming(1, { duration: 2300, easing: Easing.linear }), -1, false);
  }, [still, p]);
  const lid = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0.6, 0.65, 0.92, 1], [0, 1, 1, 0], 'clamp'),
    transform: [{ translateY: interpolate(p.value, [0.6, 0.7, 0.92, 1], [-20, 0, 0, -12], 'clamp') }],
  }));
  const crate = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(p.value, [0.7, 0.75, 0.81, 0.86], [0, -5, 1, 0], 'clamp') }] }));
  return (
    <View style={{ width: size, height: size * 0.88 }} accessible={false}>
      <Animated.View style={[{ width: 104, height: 92, transformOrigin: 'top left' }, size !== 104 && { transform: [{ scale: size / 104 }] }]}>
        <Animated.View style={[StyleSheet.absoluteFill, crate]}>
          {DROPS.map((d) => <Drop key={d.kind} p={p} d={d} />)}
          <Animated.View style={[styles.lid, lid]} />
          <View style={styles.rim} />
          <View style={styles.body}><View style={styles.handle} /></View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/** In a page, where the content will appear. Waits a moment first, so quick loads don't flash. */
export function Loading({ label = 'Loading' }: { label?: string }) {
  const show = useAfter(250);
  return (
    <View style={styles.inPage} accessibilityLabel={label} accessibilityLiveRegion="polite">
      {show ? <Glass label={label} /> : null}
    </View>
  );
}

/** Over the whole page while something is being saved or sent. Nothing under it can be tapped. */
export function LoadingWindow({ label }: { label: string }) {
  const g = useGlass();
  const show = useAfter(200);
  return (
    <View style={[StyleSheet.absoluteFill, styles.over, show && { backgroundColor: g.scrim }]} accessibilityViewIsModal accessibilityLiveRegion="polite">
      {show ? <Glass label={label} /> : null}
    </View>
  );
}

function useAfter(ms: number) {
  const [yes, setYes] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setYes(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return yes;
}

function Glass({ label }: { label: string }) {
  const g = useGlass();
  return (
    <View style={{ borderRadius: radius.xl, boxShadow: g.shadow }}>
      <BlurView intensity={g.blur} tint={g.tint} style={styles.window}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.xl, borderWidth: 1, backgroundColor: g.solid, borderColor: g.edge, borderTopColor: g.shine }]} />
        <CrateLoader />
        <Text variant="label">{label}</Text>
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  inPage: { minHeight: 300, alignItems: 'center', justifyContent: 'center' },
  over: { alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  window: { minWidth: 164, alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.lg, borderRadius: radius.xl, overflow: 'hidden' },
  lid: { position: 'absolute', left: 8, right: 8, top: 31, height: 8, borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: brand.crateDeep },
  rim: { position: 'absolute', left: 0, right: 0, top: 38, height: 11, borderRadius: 4.5, backgroundColor: brand.crateRim, zIndex: 2 },
  body: { position: 'absolute', left: 4, right: 4, top: 47, height: 43, borderBottomLeftRadius: 13, borderBottomRightRadius: 13, backgroundColor: brand.crate, alignItems: 'center', paddingTop: 9 },
  handle: { width: 34, height: 7, borderRadius: 3.5, backgroundColor: brand.crateDeep },
});
