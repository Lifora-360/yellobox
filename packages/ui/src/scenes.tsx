/** Small scenes for cards and empty pages. All sit on the bottom edge of a 160 x 120 box. */
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { brand, useTheme } from './theme';

export type SceneKind = 'scooter' | 'wash' | 'calendar' | 'map' | 'door';

const STEEL = { base: '#C4D0CC', shine: '#F4F8F6', shade: '#97A9A3', edge: '#6F847D' };

/** A yellow crate, small. x and y are its top left corner; it is 46 wide and 34 tall. */
const MiniCrate = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <G transform={`translate(${x} ${y}) scale(${k})`}>
    <Rect x={4} y={0} width={38} height={5} rx={2.5} fill={brand.crateDeep} />
    <Path d="M2 8H44V27Q44 34 37 34H9Q2 34 2 27Z" fill={brand.crate} />
    <Rect x={0} y={4} width={46} height={7} rx={3} fill={brand.crateRim} />
    <Rect x={15} y={16} width={16} height={4} rx={2} fill={brand.crateDeep} />
  </G>
);

export function Scene({ kind, size = 120 }: { kind: SceneKind; size?: number }) {
  const t = useTheme();
  const isDark = t.bg !== brand.steel;
  // Greens that show on both the light sheet and the dark one.
  const c = { green: isDark ? '#3F8A76' : '#1B5C4F', deep: isDark ? '#2A6656' : brand.banyan, ground: t.surfaceAlt, paper: isDark ? '#E6EEEA' : '#FFFFFF', rule: '#C4D0CC', dark: isDark ? '#05130F' : '#22302C' };
  return (
    <Svg width={size} height={size * 0.75} viewBox="0 0 160 120" accessible={false}>
      {DRAW[kind](c)}
    </Svg>
  );
}

type C = { green: string; deep: string; ground: string; paper: string; rule: string; dark: string };
const Wheel = ({ x, c }: { x: number; c: C }) => (
  <G>
    <Circle cx={x} cy={101} r={16} fill={c.dark} />
    <Circle cx={x} cy={101} r={9} fill={STEEL.base} />
    <Circle cx={x} cy={101} r={3.5} fill={STEEL.edge} />
  </G>
);

const DRAW: Record<SceneKind, (c: C) => ReactNode> = {
  // The partner's scooter, heading right, with a crate on the back.
  scooter: (c) => (
    <G>
      <Rect x={6} y={114} width={148} height={6} rx={3} fill={c.ground} />
      <Path d="M4 62H22M0 76H16M6 90H18" stroke={c.ground} strokeWidth={5} strokeLinecap="round" />
      <Wheel x={48} c={c} />
      <Wheel x={128} c={c} />
      <Path d="M112 34L128 101" stroke={STEEL.edge} strokeWidth={6} strokeLinecap="round" />
      <Path d="M28 92Q28 68 50 66H76Q82 66 84 72L88 90H102L108 48Q109 42 115 42Q121 42 121 49L116 92Q114 102 104 102H72Q70 84 50 84Q34 84 30 96Z" fill={c.green} />
      <Path d="M72 102Q71 90 62 86Q74 82 88 90H102L103 84H114L116 92Q114 102 104 102Z" fill={c.deep} />
      <Path d="M112 88Q116 78 130 80Q144 82 147 94L140 93Q134 84 124 86Z" fill={c.green} />
      <Rect x={38} y={59} width={50} height={9} rx={4.5} fill={c.dark} />
      <Path d="M112 34L99 29" stroke={c.dark} strokeWidth={6} strokeLinecap="round" />
      <Circle cx={118} cy={45} r={6} fill="#FFE59A" />
      <MiniCrate x={30} y={15} k={1.28} />
    </G>
  ),
  // A steel basin at the station with vessels in the foam.
  wash: (c) => (
    <G>
      <Rect x={10} y={114} width={140} height={6} rx={3} fill={c.ground} />
      <Path d="M118 72V30Q118 12 101 12Q86 12 86 28V32" stroke={STEEL.edge} strokeWidth={9} fill="none" strokeLinecap="round" />
      <Rect x={110} y={44} width={22} height={7} rx={3.5} fill={STEEL.shade} />
      <Path d="M86 40Q92 49 86 53Q80 49 86 40Z" fill="#7DBBE0" />
      <G rotation={-10} origin="50,50">
        <Circle cx={48} cy={54} r={25} fill={STEEL.shade} />
        <Circle cx={48} cy={53} r={23.5} fill={STEEL.base} />
        <Circle cx={48} cy={53} r={17} fill={STEEL.shade} />
        <Circle cx={48} cy={54} r={16} fill={STEEL.base} />
        <Path d="M31 48A18 18 0 0 1 45 35L46 39A14 14 0 0 0 35 49Z" fill={STEEL.shine} />
      </G>
      <Path d="M18 70H142V102Q142 114 130 114H30Q18 114 18 102Z" fill={c.green} />
      <Path d="M112 70H142V102Q142 114 130 114H100Q112 108 112 94Z" fill={c.deep} />
      <Rect x={10} y={66} width={140} height={10} rx={5} fill={STEEL.shine} />
      {[[26, 62, 8], [40, 58, 10], [57, 61, 9], [72, 57, 11], [89, 61, 9], [104, 59, 9], [118, 62, 7]].map(([x, y, r]) => <Circle key={x} cx={x} cy={y} r={r} fill="#DDEFF8" />)}
      {[[38, 55, 3], [70, 53, 3.5], [102, 56, 2.5]].map(([x, y, r]) => <Circle key={x} cx={x} cy={y} r={r} fill="#FFFFFF" />)}
      <Circle cx={20} cy={38} r={5} fill="#BFDFF0" />
      <Circle cx={66} cy={18} r={4} fill="#BFDFF0" />
      <Circle cx={142} cy={28} r={5} fill="#BFDFF0" />
    </G>
  ),
  // A month with washed days ticked, and a crate in front.
  calendar: (c) => (
    <G>
      <Rect x={14} y={114} width={136} height={6} rx={3} fill={c.ground} />
      <Rect x={26} y={18} width={92} height={96} rx={12} fill={c.paper} stroke={c.rule} strokeWidth={2} />
      <Path d="M26 42V30Q26 18 38 18H106Q118 18 118 30V42Z" fill={c.green} />
      <Rect x={44} y={8} width={8} height={20} rx={4} fill={STEEL.edge} />
      <Rect x={92} y={8} width={8} height={20} rx={4} fill={STEEL.edge} />
      {[0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((q) => {
        const done = r * 4 + q < 6;
        const x = 36 + q * 19;
        const y = 51 + r * 19;
        return (
          <G key={`${r}${q}`}>
            <Rect x={x} y={y} width={14} height={14} rx={4} fill={done ? brand.crate : '#DCE5E1'} />
            {done ? <Path d={`M${x + 3.5} ${y + 7.2}l2.6 2.7 4.6 -5.2`} stroke={brand.ink} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
          </G>
        );
      }))}
      <MiniCrate x={88} y={68} k={1.35} />
    </G>
  ),
  // A folded street map with a pin.
  map: (c) => (
    <G>
      <Rect x={14} y={114} width={132} height={6} rx={3} fill={c.ground} />
      <Path d="M20 48L58 36V104L20 114Z" fill={STEEL.shine} />
      <Path d="M58 36L100 48V114L58 104Z" fill={STEEL.base} />
      <Path d="M100 48L140 36V104L100 114Z" fill={STEEL.shine} />
      <Path d="M20 90Q46 70 58 78T100 86T140 62" stroke={brand.crate} strokeWidth={7} fill="none" />
      <Path d="M36 43V110M118 43V109" stroke={STEEL.shade} strokeWidth={3} />
      <Ellipse cx={82} cy={86} rx={12} ry={4} fill={STEEL.shade} />
      <Path d="M82 84Q56 54 56 34A26 26 0 0 1 108 34Q108 54 82 84Z" fill={c.green} />
      <Path d="M88 9A26 26 0 0 1 108 34Q108 54 82 84Q96 56 96 34Q96 18 88 9Z" fill={c.deep} />
      <Circle cx={82} cy={34} r={11} fill={brand.crate} />
    </G>
  ),
  // A front door with the crate back on the step.
  door: (c) => (
    <G>
      <Rect x={10} y={112} width={140} height={8} rx={4} fill={c.ground} />
      <Rect x={34} y={6} width={66} height={106} rx={6} fill={STEEL.shade} />
      <Rect x={41} y={13} width={52} height={99} rx={3} fill={c.green} />
      <Path d="M80 13H90Q93 13 93 16V112H80Z" fill={c.deep} />
      <Rect x={49} y={22} width={25} height={30} rx={3} fill={c.deep} />
      <Rect x={49} y={60} width={25} height={40} rx={3} fill={c.deep} />
      <Circle cx={86} cy={64} r={4} fill={brand.crate} />
      <Path d="M41 13Q67 34 93 13" stroke="#FFA531" strokeWidth={5} fill="none" strokeDasharray="1 7" strokeLinecap="round" />
      <MiniCrate x={84} y={66} k={1.36} />
      <Path d="M138 40Q139 49 148 50Q139 51 138 60Q137 51 128 50Q137 49 138 40Z" fill={brand.crateRim} />
    </G>
  ),
};

/**
 * A small crate that fills with water, for "how much of today is used". Full means the limit is reached; past it, the water turns orange.
 * The moving surface follows Kokonut UI's Liquid Gauge, rebuilt for phones.
 */
export function WaterCrate({ value, over, size = 52 }: { value: number; over?: boolean; size?: number }) {
  const t = useTheme();
  const still = useReducedMotion();
  const h = size - 9;
  const to = Math.min(1, Math.max(0, value)) * (h - 5);
  const level = useSharedValue(still ? to : 0);
  const drift = useSharedValue(0);
  useEffect(() => {
    level.value = still ? to : withSpring(to, { damping: 11, stiffness: 70 });
  }, [to, still, level]);
  useEffect(() => {
    if (!still) drift.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.linear }), -1, false);
  }, [still, drift]);
  const near = useAnimatedStyle(() => ({ transform: [{ translateX: -drift.value * size }, { translateY: h - level.value }] }));
  const far = useAnimatedStyle(() => ({ transform: [{ translateX: (drift.value - 1) * size }, { translateY: h - level.value - 2 }] }));
  const [water, pale] = over ? ['#EE7B3A', '#FFC59A'] : ['#5FAEDB', '#A9D6EE'];
  // Two full waves side by side, so sliding by one wave loops without a jump.
  const wave = `M0 4Q${size / 4} -2 ${size / 2} 4T${size} 4T${size * 1.5} 4T${size * 2} 4V${h + 20}H0Z`;
  const layer = (fill: string) => <Svg width={size * 2} height={h + 20}><Path d={wave} fill={fill} /></Svg>;
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <View style={{ position: 'absolute', left: 3, right: 3, top: 7, height: h, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, overflow: 'hidden', backgroundColor: t.surfaceAlt }}>
        {to > 0 ? (
          <>
            <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, far]}>{layer(pale)}</Animated.View>
            <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, near]}>{layer(water)}</Animated.View>
          </>
        ) : null}
      </View>
      <View style={{ height: 9, borderRadius: 4, backgroundColor: brand.crateRim }} />
    </View>
  );
}
