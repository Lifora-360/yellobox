import { useColorScheme } from 'react-native';

/** Brand colours sampled from the YelloBox bird-emblem boards. */
export const brand = {
  forest: '#0E4439',
  sage: '#899F86',
  cream: '#F8EEE1',
  paper: '#FDF8F3',
  gold: '#EBA42F',
  bark: '#3C322A',
} as const;

export type Palette = {
  bg: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  line: string;
  primary: string;
  onPrimary: string;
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
  bg: brand.paper,
  surface: '#FFFFFF',
  surfaceAlt: brand.cream,
  text: '#2A231D',
  textMuted: '#6E6257',
  line: '#EADFCF',
  primary: brand.forest,
  onPrimary: brand.paper,
  accent: brand.gold,
  accentSoft: '#FBEBCB',
  onAccent: '#2A231D',
  success: '#2E7A55',
  successSoft: '#DDEEE3',
  danger: '#B5452B',
  dangerSoft: '#F8E1D9',
  info: '#3F6B8F',
  infoSoft: '#E2ECF4',
};

export const dark: Palette = {
  bg: '#11140F',
  surface: '#1B201A',
  surfaceAlt: '#232A22',
  text: '#F6EEE2',
  textMuted: '#B5AA9B',
  line: '#313A30',
  primary: '#7FC3A8',
  onPrimary: '#0B2620',
  accent: '#F2B64E',
  accentSoft: '#3A2E15',
  onAccent: '#241B10',
  success: '#7CCB9F',
  successSoft: '#18301F',
  danger: '#FF8C70',
  dangerSoft: '#3A1E16',
  info: '#9EC3E3',
  infoSoft: '#182634',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;
export const type = {
  display: { fontSize: 32, lineHeight: 36, fontWeight: '800' as const, letterSpacing: -0.5 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700' as const },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '700' as const },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' as const },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const },
  small: { fontSize: 13.5, lineHeight: 19, fontWeight: '400' as const },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '700' as const, letterSpacing: 0.8, textTransform: 'uppercase' as const },
  wordmark: { fontSize: 20, lineHeight: 24, fontWeight: '500' as const, letterSpacing: 6 },
};

export function useTheme(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}
