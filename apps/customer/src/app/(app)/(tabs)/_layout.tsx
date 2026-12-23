import { GlassTabs, type TabItem } from '@yellobox/ui';
import { Tabs } from 'expo-router';

const ITEMS: TabItem[] = [
  { name: 'index', title: 'Home', icon: 'home-outline', iconOn: 'home' },
  { name: 'track', title: 'Orders', icon: 'cube-outline', iconOn: 'cube' },
  { name: 'book', title: 'Book', icon: 'add', iconOn: 'add', main: true },
  { name: 'plan', title: 'Plan', icon: 'calendar-outline', iconOn: 'calendar' },
  { name: 'me', title: 'Me', icon: 'person-outline', iconOn: 'person' },
];

export default function CustomerTabs() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={() => null}
      screenLayout={({ children, route, navigation }) => (
        <GlassTabs items={ITEMS} current={route.name} navigation={navigation}>{children}</GlassTabs>
      )}>
      {ITEMS.map((i) => <Tabs.Screen key={i.name} name={i.name} options={{ title: i.title }} />)}
    </Tabs>
  );
}
