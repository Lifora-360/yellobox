/** Drawings: the bird emblem, the vessels, and the crate that holds them. All vector, no image files. */
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { EMBLEM } from './emblemPaths';
import { Text } from './text';
import { brand, radius, useTheme } from './theme';

// ---------------------------------------------------------------- emblem

export type EmblemTone = 'auto' | 'onYellow' | 'onGreen';

/** The bird emblem. Transparent: put it on any brand colour with the matching tone. */
export function Emblem({ size = 64, tone = 'auto' }: { size?: number; tone?: EmblemTone }) {
  const t = useTheme();
  const isDark = t.bg !== brand.steel;
  const use = tone === 'auto' ? (isDark ? 'onGreen' : 'light') : tone;
  const c = {
    light: { bird: brand.banyan, arc: brand.sage, gold: brand.crateRim },
    onGreen: { bird: '#FFFFFF', arc: '#FFFFFF', gold: brand.crate },
    onYellow: { bird: brand.banyan, arc: brand.banyan, gold: '#FFFFFF' },
  }[use];
  return (
    <Svg width={size} height={(size * EMBLEM.height) / EMBLEM.width} viewBox={`0 0 ${EMBLEM.width} ${EMBLEM.height}`} accessibilityLabel="YelloBox">
      <Path d={EMBLEM.bird} fill={c.bird} />
      <Path d={EMBLEM.arc} fill={c.arc} />
      <Path d={EMBLEM.gold} fill={c.gold} />
    </Svg>
  );
}

export function Wordmark({ color, size = 24 }: { color?: string; size?: number }) {
  const t = useTheme();
  return (
    <Text variant="title" color={color ?? t.text} style={{ fontSize: size, lineHeight: size * 1.2 }}>
      YelloBox
    </Text>
  );
}

// ---------------------------------------------------------------- vessels

export type VesselKind = 'plate' | 'bowl' | 'tumbler' | 'spoon' | 'tiffin' | 'cup' | 'kadai' | 'cooker' | 'pot' | 'tawa' | 'lamp' | 'bell';

/** Which drawing stands for each item the apps can count. */
const VESSEL_OF: Record<string, VesselKind> = {
  'Thattu (plate)': 'plate',
  'Kinnam (bowl)': 'bowl',
  Tumbler: 'tumbler',
  'Spoon set': 'spoon',
  'Tiffin carrier': 'tiffin',
  Cup: 'cup',
  Kadai: 'kadai',
  'Pressure cooker': 'cooker',
  'Kuzhambu chatti': 'pot',
  'Dosa kal': 'tawa',
  'Idli pot': 'pot',
  Tawa: 'tawa',
  'Vilakku (lamp)': 'lamp',
  Kalasam: 'pot',
  'Pooja plate': 'plate',
  Bell: 'bell',
  Panchapatram: 'tumbler',
  'Silver plate': 'plate',
  'Silver tumbler': 'tumbler',
  'Silver bowl': 'bowl',
  'Silver lamp': 'lamp',
};
export const vesselFor = (item: string): VesselKind => VESSEL_OF[item] ?? 'bowl';

export type Metal = 'steel' | 'brass' | 'iron';
const METAL: Record<Metal, { base: string; shine: string; shade: string; edge: string }> = {
  steel: { base: '#C4D0CC', shine: '#F4F8F6', shade: '#97A9A3', edge: '#6F847D' },
  brass: { base: '#E3A93C', shine: '#FBDD96', shade: '#B97E17', edge: '#8F5E0C' },
  iron: { base: '#52635E', shine: '#8FA19B', shade: '#34433F', edge: '#22302C' },
};

/** Every vessel sits on the bottom edge of a 100 x 100 box, so a row of them stands on one line. */
export function Vessel({ kind, size = 64, metal }: { kind: VesselKind; size?: number; metal?: Metal }) {
  const m = METAL[metal ?? (kind === 'lamp' || kind === 'bell' ? 'brass' : kind === 'kadai' || kind === 'tawa' ? 'iron' : 'steel')];
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {DRAW[kind](m)}
    </Svg>
  );
}

type M = (typeof METAL)[Metal];
const DRAW: Record<VesselKind, (m: M) => ReactNode> = {
  // A thattu standing on its edge, seen face on.
  plate: (m) => (
    <G>
      <Circle cx={50} cy={54} r={46} fill={m.shade} />
      <Circle cx={50} cy={53} r={44} fill={m.base} />
      <Circle cx={50} cy={53} r={33} fill={m.shade} />
      <Circle cx={50} cy={54.5} r={32} fill={m.base} />
      <Path d="M17 44A35 35 0 0 1 44 19.5L46 25A29.5 29.5 0 0 0 23 46Z" fill={m.shine} />
      <Path d="M80 72A35 35 0 0 1 66 85L63.5 80A29 29 0 0 0 75 69Z" fill={m.shine} opacity={0.7} />
    </G>
  ),
  bowl: (m) => (
    <G>
      <Path d="M8 50H92C92 78 76 94 62 96H38C24 94 8 78 8 50Z" fill={m.base} />
      <Path d="M70 50H92C92 78 76 94 62 96H52C66 90 72 72 70 50Z" fill={m.shade} />
      <Path d="M18 56H27C28 70 34 82 42 88C28 84 19 72 18 56Z" fill={m.shine} />
      <Rect x={4} y={44} width={92} height={9} rx={4.5} fill={m.shine} />
      <Rect x={4} y={49} width={92} height={4} rx={2} fill={m.shade} opacity={0.6} />
    </G>
  ),
  tumbler: (m) => (
    <G>
      <Path d="M24 16H76L70 94Q69 97 66 97H34Q31 97 30 94Z" fill={m.base} />
      <Path d="M58 16H76L70 94Q69 97 66 97H56Z" fill={m.shade} />
      <Path d="M32 22H41L43 91H38Z" fill={m.shine} />
      <Rect x={20} y={10} width={60} height={9} rx={4.5} fill={m.shine} />
      <Rect x={20} y={15} width={60} height={4} rx={2} fill={m.shade} opacity={0.6} />
    </G>
  ),
  spoon: (m) => (
    <G>
      <Rect x={28} y={44} width={7} height={54} rx={3.5} fill={m.shade} />
      <Ellipse cx={31.5} cy={27} rx={14} ry={21} fill={m.base} />
      <Path d="M23 22Q25 11 33 10Q27 17 27 31Z" fill={m.shine} />
      <Rect x={65} y={44} width={7} height={54} rx={3.5} fill={m.shade} />
      <Path d="M55 6h5v22h4V6h5v22h4V6h5v26q0 14-11.5 16Q55 46 55 32Z" fill={m.base} />
    </G>
  ),
  tiffin: (m) => (
    <G>
      <Path d="M22 20V92M78 20V92M22 21Q22 6 50 6Q78 6 78 21" stroke={m.edge} strokeWidth={5} fill="none" strokeLinecap="round" />
      {[26, 49, 72].map((y) => (
        <G key={y}>
          <Rect x={18} y={y} width={64} height={24} rx={5} fill={m.base} />
          <Rect x={60} y={y} width={22} height={24} rx={5} fill={m.shade} />
          <Rect x={26} y={y + 6} width={7} height={14} rx={3} fill={m.shine} />
          <Rect x={16} y={y - 1} width={68} height={5} rx={2.5} fill={m.shine} />
        </G>
      ))}
    </G>
  ),
  cup: (m) => (
    <G>
      <Path d="M70 54h8q14 0 14 12t-14 14h-10" stroke={m.shade} strokeWidth={6} fill="none" />
      <Path d="M14 44H74V76Q74 96 56 96H32Q14 96 14 76Z" fill={m.base} />
      <Path d="M56 44H74V76Q74 96 56 96H48Q58 92 56 76Z" fill={m.shade} />
      <Rect x={22} y={52} width={8} height={30} rx={4} fill={m.shine} />
      <Rect x={10} y={40} width={68} height={8} rx={4} fill={m.shine} />
    </G>
  ),
  kadai: (m) => (
    <G>
      <Path d="M10 58Q-2 56 2 46Q6 40 16 48M90 58Q102 56 98 46Q94 40 84 48" stroke={m.edge} strokeWidth={6} fill="none" strokeLinecap="round" />
      <Path d="M8 52H92Q88 96 50 97Q12 96 8 52Z" fill={m.base} />
      <Path d="M66 52H92Q88 96 50 97Q68 84 66 52Z" fill={m.shade} />
      <Path d="M20 60H30Q33 78 44 87Q24 82 20 60Z" fill={m.shine} opacity={0.7} />
      <Rect x={5} y={47} width={90} height={8} rx={4} fill={m.shine} />
    </G>
  ),
  cooker: (m) => (
    <G>
      <Rect x={74} y={34} width={26} height={9} rx={4} fill="#22302C" />
      <Rect x={12} y={42} width={64} height={55} rx={8} fill={m.base} />
      <Path d="M56 42H68Q76 42 76 50V89Q76 97 68 97H56Z" fill={m.shade} />
      <Rect x={20} y={52} width={8} height={34} rx={4} fill={m.shine} />
      <Path d="M12 40Q14 24 44 24Q74 24 76 40Z" fill={m.shine} />
      <Rect x={8} y={37} width={72} height={8} rx={4} fill={m.edge} />
      <Rect x={39} y={12} width={10} height={14} rx={3} fill={m.edge} />
    </G>
  ),
  pot: (m) => (
    <G>
      <Path d="M22 36H78Q94 52 90 72Q84 97 50 97Q16 97 10 72Q6 52 22 36Z" fill={m.base} />
      <Path d="M62 36H78Q94 52 90 72Q84 97 50 97Q74 88 74 64Q74 48 62 36Z" fill={m.shade} />
      <Path d="M26 46Q16 58 20 74Q22 80 27 84Q24 62 34 46Z" fill={m.shine} />
      <Rect x={15} y={27} width={70} height={10} rx={5} fill={m.shine} />
      <Rect x={15} y={33} width={70} height={4} rx={2} fill={m.shade} opacity={0.6} />
    </G>
  ),
  tawa: (m) => (
    <G>
      <Path d="M50 14L50 -4" stroke={m.edge} strokeWidth={9} strokeLinecap="round" />
      <Circle cx={50} cy={57} r={41} fill={m.shade} />
      <Circle cx={50} cy={55} r={39} fill={m.base} />
      <Circle cx={50} cy={56} r={30} fill={m.shade} opacity={0.5} />
      <Path d="M19 48A32 32 0 0 1 42 25L44 30A27 27 0 0 0 24 50Z" fill={m.shine} opacity={0.8} />
    </G>
  ),
  lamp: (m) => (
    <G>
      <Path d="M50 2Q60 14 50 24Q40 14 50 2Z" fill="#FF8A1F" />
      <Path d="M50 10Q54 16 50 22Q46 16 50 10Z" fill="#FFE59A" />
      <Path d="M20 28H80Q74 42 54 43H46Q26 42 20 28Z" fill={m.base} />
      <Path d="M58 28H80Q74 42 54 43Q58 38 58 28Z" fill={m.shade} />
      <Rect x={46} y={42} width={8} height={40} fill={m.base} />
      <Ellipse cx={50} cy={52} rx={9} ry={5} fill={m.shine} />
      <Ellipse cx={50} cy={68} rx={10} ry={5} fill={m.shade} />
      <Path d="M24 97Q28 82 46 80H54Q72 82 76 97Z" fill={m.base} />
      <Path d="M56 80Q72 82 76 97H60Q62 86 56 80Z" fill={m.shade} />
    </G>
  ),
  bell: (m) => (
    <G>
      <Rect x={46} y={6} width={8} height={36} rx={4} fill={m.shade} />
      <Ellipse cx={50} cy={16} rx={9} ry={6} fill={m.base} />
      <Path d="M50 36Q72 38 74 66Q75 80 86 88H14Q25 80 26 66Q28 38 50 36Z" fill={m.base} />
      <Path d="M54 36Q72 38 74 66Q75 80 86 88H62Q64 56 54 36Z" fill={m.shade} />
      <Path d="M36 50Q32 58 32 72L38 80Q38 60 42 46Z" fill={m.shine} />
      <Rect x={12} y={84} width={76} height={6} rx={3} fill={m.shine} />
      <Circle cx={50} cy={94} r={5} fill={m.edge} />
    </G>
  ),
};

/** The four-point star from the emblem: used only for "clean". */
export function Star({ size = 16, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 0Q13.5 10.5 24 12Q13.5 13.5 12 24Q10.5 13.5 0 12Q10.5 10.5 12 0Z" fill={color} />
    </Svg>
  );
}

/** Lets its child fall into place once, when it first appears. */
function DropIn({ delay, children, style }: { delay: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const y = useSharedValue(still ? 0 : -110);
  const o = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    y.value = withDelay(delay, withSpring(0, { damping: 13, stiffness: 150, mass: 0.8 }));
    o.value = withDelay(delay, withTiming(1, { duration: 120, easing: Easing.linear }));
  }, [delay, still, y, o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateY: y.value }] }));
  return <Animated.View style={[a, style]}>{children}</Animated.View>;
}

// ---------------------------------------------------------------- the crate

export type InCrate = { id: string; kind: VesselKind; metal?: Metal };

const TILT = [-7, 5, -3, 8, -5, 3, -8, 6];

/**
 * The yellow crate, front on. The body is a normal container, so whatever a screen has to say
 * most is written on the crate itself. Vessels stand in it, behind the rim.
 *   sealed  lid on, with the seal tag
 *   clean   vessels shine
 */
export function Crate({
  vessels = [],
  sealed,
  seal,
  clean,
  children,
  size = 74,
  style,
  bodyStyle,
  square,
}: {
  vessels?: InCrate[];
  sealed?: boolean;
  seal?: string | null;
  clean?: boolean;
  children?: ReactNode;
  size?: number;
  style?: StyleProp<ViewStyle>;
  bodyStyle?: StyleProp<ViewStyle>;
  /** No rounded bottom: for a crate that runs off the bottom of the screen. */
  square?: boolean;
}) {
  const shown = vessels.slice(0, 7);
  // Spread across the crate, and overlap just enough that the last one still stands inside it.
  const [width, setWidth] = useState(0);
  const inside = (width || 330) - size * 0.5;
  const overlap = shown.length > 1 ? Math.min(2, (inside - size) / (shown.length - 1) - size) : 0;
  return (
    <View style={style} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {sealed ? (
        <View style={styles.lid} />
      ) : shown.length ? (
        <View style={[styles.vessels, { height: size * 0.86 }]} pointerEvents="none" accessible={false}>
          {shown.map((v, i) => (
            <DropIn key={v.id} delay={i * 70} style={{ marginLeft: i ? overlap : 0, marginBottom: -size * 0.16 }}>
              <View style={{ transform: [{ rotate: `${TILT[i % TILT.length]}deg` }] }}>
                <Vessel kind={v.kind} metal={v.metal} size={size} />
              </View>
            </DropIn>
          ))}
          {clean ? (
            <>
              <View style={{ position: 'absolute', left: '16%', top: 0 }}><Star size={18} color={brand.crateRim} /></View>
              <View style={{ position: 'absolute', right: '14%', top: 10 }}><Star size={24} color={brand.crateRim} /></View>
            </>
          ) : null}
        </View>
      ) : null}
      <View style={styles.rim} />
      <View style={[styles.body, square && { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }, bodyStyle]}>
        <View style={styles.ribs} pointerEvents="none">
          <View style={styles.rib} />
          <View style={styles.rib} />
        </View>
        {sealed && seal ? (
          <View style={styles.tag}>
            <Text variant="small" color={brand.ink}>{`Seal ${seal}`}</Text>
          </View>
        ) : (
          <View style={styles.handle} />
        )}
        {children}
      </View>
    </View>
  );
}

/** Carries a crate at the bottom of the page on down behind the glass menu. */
export function CrateBase({ height }: { height: number }) {
  return height ? (
    <View style={{ height, flexDirection: 'row', justifyContent: 'space-between', backgroundColor: brand.crate }}>
      <View style={styles.rib} />
      <View style={styles.rib} />
    </View>
  ) : null;
}

const styles = StyleSheet.create({
  vessels: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' },
  lid: { height: 14, marginHorizontal: 14, borderTopLeftRadius: 10, borderTopRightRadius: 10, backgroundColor: brand.crateDeep },
  rim: { height: 18, borderRadius: 7, backgroundColor: brand.crateRim, zIndex: 2 },
  body: {
    marginHorizontal: 6,
    marginTop: -2,
    backgroundColor: brand.crate,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 20,
    gap: 12,
    overflow: 'hidden',
  },
  ribs: { ...StyleSheet.absoluteFill, flexDirection: 'row', justifyContent: 'space-between' } as ViewStyle,
  rib: { width: 8, backgroundColor: '#FFD04B' },
  handle: { alignSelf: 'center', width: 84, height: 14, borderRadius: 7, backgroundColor: brand.crateDeep, marginBottom: 2 },
  tag: { alignSelf: 'center', backgroundColor: '#FFFFFF', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 4, marginTop: -8, marginBottom: 2 },
});
