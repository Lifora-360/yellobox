/** The floating glass menu at the bottom of all three apps. */
import { BlurTargetView, BlurView } from 'expo-blur';
import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text as RNText, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './components';
import { buzz } from './haptics';
import { font, radius, useGlass, useTheme } from './theme';

export type TabItem = { name: string; title: string; icon: IconName; iconOn: IconName; main?: boolean };

/** The parts of a tab page's navigation object the menu uses. */
type TabNav = { navigate: (name: string) => void; addListener: (event: 'focus', fn: () => void) => () => void };
type PageRef = RefObject<ComponentRef<typeof View> | null>;

const BAR = 66;
const Space = createContext(0);

/** How much of the bottom of the page the menu floats over. 0 on pages without a menu, and while typing. */
export const useMenuSpace = () => useContext(Space);

function useTyping() {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return typing;
}

/**
 * One tab's page with the menu floating over it. Each page carries its own copy of the menu because
 * Android can only blur a view that sits beside the glass, not one that contains it.
 * Use it as the `screenLayout` of expo-router's Tabs, with `tabBar={() => null}`.
 */
export function GlassTabs({ items, current, navigation, children }: { items: TabItem[]; current: string; navigation: TabNav; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const typing = useTyping();
  const page = useRef<ComponentRef<typeof View>>(null);
  const gap = Math.max(insets.bottom, 10);
  return (
    <View style={{ flex: 1 }}>
      <BlurTargetView ref={page} style={{ flex: 1 }}>
        <Space.Provider value={typing ? 0 : BAR + gap + 8}>{children}</Space.Provider>
      </BlurTargetView>
      {typing ? null : <Bar items={items} current={current} navigation={navigation} page={page} bottom={gap} />}
    </View>
  );
}

// Real blur is slow before Android 12, so older phones get a nearly solid menu instead.
const CAN_BLUR = Platform.OS !== 'android' || Number(Platform.Version) >= 31;

/** The tab the plate slides from when another page opens. */
let lastTab = 0;

/** The sliding plate and the floating dock follow Kokonut UI's Tool Dock, rebuilt for phones. */
function Bar({ items, current, navigation, page, bottom }: { items: TabItem[]; current: string; navigation: TabNav; page: PageRef; bottom: number }) {
  const t = useTheme();
  const g = useGlass();
  // Turned on after the page exists: Android drops the blur settings if it has nothing to blur yet.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const still = useReducedMotion();
  const index = Math.max(0, items.findIndex((i) => i.name === current));
  const [width, setWidth] = useState(0);
  const step = (width - 10) / items.length;
  const at = useSharedValue(lastTab);
  useEffect(() => {
    const slide = () => {
      at.value = still ? index : lastTab;
      if (!still) at.value = withSpring(index, { damping: 24, stiffness: 260 });
      lastTab = index;
    };
    slide();
    return navigation.addListener('focus', slide);
  }, [navigation, index, still, at]);
  const plate = useAnimatedStyle(() => ({ transform: [{ translateX: at.value * step }] }));

  return (
    <View style={[styles.float, { bottom, boxShadow: g.shadow }]}>
      <BlurView
        blurTarget={page}
        blurMethod={ready && CAN_BLUR ? 'dimezisBlurViewSdk31Plus' : 'none'}
        intensity={g.blur}
        tint={g.tint}
        style={styles.glass}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.edge, { backgroundColor: CAN_BLUR ? g.fill : g.solid, borderColor: g.edge, borderTopColor: g.shine }]} />
        <View style={styles.row} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width ? <Animated.View pointerEvents="none" style={[styles.plate, { width: step, backgroundColor: g.on }, plate]} /> : null}
          {items.map((item) => {
            const on = item.name === current;
            const color = item.main ? t.onAccent : on ? t.text : g.quiet;
            return (
              <Pressable
                key={item.name}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={item.title}
                onPress={() => {
                  if (on) return;
                  buzz.tick();
                  navigation.navigate(item.name);
                }}
                style={({ pressed }) => [styles.tab, pressed && { transform: [{ scale: 0.95 }] }]}>
                <View style={[styles.icon, item.main && { backgroundColor: t.accent }]}>
                  <Icon name={on ? item.iconOn : item.icon} size={item.main ? 24 : 23} color={color} />
                </View>
                <RNText numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontFamily: on ? font.bold : font.medium, fontSize: 13.5, lineHeight: 17, color: on ? t.text : g.quiet }}>{item.title}</RNText>
              </Pressable>
            );
          })}
        </View>
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  float: { position: 'absolute', left: 12, right: 12, height: BAR, borderRadius: radius.xl },
  glass: { flex: 1, borderRadius: radius.xl, overflow: 'hidden' },
  edge: { borderRadius: radius.xl, borderWidth: 1 },
  row: { flex: 1, flexDirection: 'row', padding: 5 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1 },
  plate: { position: 'absolute', left: 5, top: 5, bottom: 5, borderRadius: radius.xl - 5 },
  icon: { width: 48, height: 28, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
