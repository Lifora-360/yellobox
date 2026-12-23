import { GlassTabs, type TabItem } from '@yellobox/ui';
import { Tabs } from 'expo-router';

const ITEMS: TabItem[] = [
  { name: 'index', title: 'Jobs', icon: 'bicycle-outline', iconOn: 'bicycle' },
  { name: 'scan', title: 'Scan', icon: 'qr-code-outline', iconOn: 'qr-code', main: true },
  { name: 'me', title: 'Me', icon: 'person-outline', iconOn: 'person' },
];

export default function PartnerTabs() {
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
