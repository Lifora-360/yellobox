import { Pressable, StyleSheet, Text as RNText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './components';
import { buzz } from './haptics';
import { font, radius, useTheme } from './theme';

export type TabItem = { name: string; title: string; icon: IconName; iconOn: IconName; main?: boolean };

/** What the bar needs from expo-router's tab navigator. */
type BarProps = {
  state: { index: number; routes: { key: string; name: string }[] };
  emitter?: unknown;
  navigateToTab?: (key: string) => void;
};

/**
 * The bottom bar for all three apps. The open tab has a solid icon and full-strength words.
 * `main` gives one tab the crate-yellow block: the thing people open the app to do.
 */
export function TabBar({ state, navigateToTab, items }: BarProps & { items: TabItem[] }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: t.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 8), paddingHorizontal: 6 }}>
      {state.routes.map((r, i) => {
        const item = items.find((x) => x.name === r.name);
        if (!item) return null;
        const on = state.index === i;
        const color = item.main ? t.onAccent : on ? t.text : t.textMuted;
        return (
          <Pressable
            key={r.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={item.title}
            onPress={() => {
              if (!on) buzz.tick();
              navigateToTab?.(r.key);
            }}
            style={{ flex: 1, alignItems: 'center', gap: 3, minHeight: 50, justifyContent: 'center' }}>
            <View style={{ width: 52, height: 30, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: item.main ? t.accent : 'transparent' }}>
              <Icon name={on ? item.iconOn : item.icon} size={item.main ? 24 : 23} color={color} />
            </View>
            <RNText maxFontSizeMultiplier={1.2} style={{ fontFamily: on ? font.bold : font.medium, fontSize: 13.5, lineHeight: 17, color: on ? t.text : t.textMuted }}>{item.title}</RNText>
          </Pressable>
        );
      })}
    </View>
  );
}
