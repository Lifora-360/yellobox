import { useColorScheme, type TextStyle } from 'react-native';

/**
 * The YelloBox look: a yellow crate, stainless steel and banyan green.
 * Yellow is the crate and the one main action on a screen. Steel is the page. Green is ink.
 */
export const brand = {
  crate: '#FFC629',
  crateRim: '#F2AC0A',
  crateDeep: '#C98500',
  banyan: '#0B3B33',
  ink: '#0A2923',
  steel: '#EBF0EE',
  sage: '#7FA08E',
} as const;

export type Palette = {
  /** Page */
  bg: string;
  /** Raised sheets: lists, fields */
  surface: string;
  /** Quiet fills: icon tiles, steppers, tracks */
  surfaceAlt: string;
  text: string;
  textMuted: string;
  line: string;
  /** Selected things and strong marks: green in light mode, yellow in dark mode */
  primary: string;
  onPrimary: string;
  /** The main action, always crate yellow */
  accent: string;
  accentSoft: string;
  onAccent: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
};

export const light: Palette = {
  bg: brand.steel,
  surface: '#FFFFFF',
  surfaceAlt: '#E0E8E5',
  text: brand.ink,
  textMuted: '#4F655E',
  line: '#D3DDD9',
  primary: brand.banyan,
  onPrimary: '#FFFFFF',
  accent: brand.crate,
  accentSoft: '#FFEFC0',
  onAccent: brand.ink,
  success: '#176B45',
  successSoft: '#D3EBDD',
  danger: '#AE3218',
  dangerSoft: '#FBDFD7',
  info: '#24587C',
  infoSoft: '#D8E7F1',
};

export const dark: Palette = {
  bg: '#07201B',
  surface: '#0F2F28',
  surfaceAlt: '#1A4238',
  text: '#F1F6F3',
  textMuted: '#A3BBB3',
  line: '#21493F',
  primary: brand.crate,
  onPrimary: brand.ink,
  accent: brand.crate,
  accentSoft: '#4A3E12',
  onAccent: brand.ink,
  success: '#7FD9A8',
  successSoft: '#12432F',
  danger: '#FFA48D',
  dangerSoft: '#4F2318',
  info: '#A5D0EE',
  infoSoft: '#173D52',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** Bigger things get bigger corners: chips and fields, then sheets, then the crate. */
export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

/**
 * Anek Latin (Ek Type, India), in two widths: a wide cut for headlines and prices, the normal cut
 * for everything else. Each weight is its own font file, so never add fontWeight on top.
 */
export const font = {
  regular: 'AnekLatin-Regular',
  medium: 'AnekLatin-Medium',
  bold: 'AnekLatin-Bold',
  display: 'AnekLatin-Display',
} as const;

const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

export const type = {
  hero: { fontFamily: font.display, fontSize: 38, lineHeight: 40, letterSpacing: -0.8 },
  display: { fontFamily: font.display, fontSize: 30, lineHeight: 33, letterSpacing: -0.5 },
  title: { fontFamily: font.display, fontSize: 25, lineHeight: 29, letterSpacing: -0.3 },
  heading: { fontFamily: font.bold, fontSize: 19, lineHeight: 24 },
  body: { fontFamily: font.regular, fontSize: 17, lineHeight: 23 },
  strong: { fontFamily: font.medium, fontSize: 17, lineHeight: 23 },
  small: { fontFamily: font.regular, fontSize: 15, lineHeight: 20 },
  label: { fontFamily: font.medium, fontSize: 15, lineHeight: 20 },
  number: { fontFamily: font.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, ...tabular },
} satisfies Record<string, TextStyle>;

export function useTheme(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

/**
 * Frosted glass, for things that float over the page: the menu and the loading window.
 * The fill is strong enough that the words on it stay readable over a yellow crate.
 */
const glass = {
  light: { tint: 'light', blur: 60, fill: 'rgba(255,255,255,0.62)', solid: 'rgba(255,255,255,0.97)', edge: 'rgba(255,255,255,0.75)', shine: '#FFFFFF', on: 'rgba(11,59,51,0.10)', quiet: '#2F4A43', shadow: '0px 8px 24px rgba(10,41,35,0.18)', scrim: 'rgba(235,240,238,0.55)' },
  dark: { tint: 'dark', blur: 60, fill: 'rgba(22,62,53,0.55)', solid: 'rgba(18,54,46,0.98)', edge: 'rgba(255,255,255,0.12)', shine: 'rgba(255,255,255,0.32)', on: 'rgba(255,255,255,0.13)', quiet: '#D3E0DA', shadow: '0px 10px 28px rgba(0,0,0,0.45)', scrim: 'rgba(4,20,17,0.55)' },
} as const;

export function useGlass() {
  return useColorScheme() === 'dark' ? glass.dark : glass.light;
}
