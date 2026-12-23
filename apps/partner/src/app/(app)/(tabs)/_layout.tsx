import { TabBar, type TabItem } from '@yellobox/ui';
import { Tabs } from 'expo-router';

const ITEMS: TabItem[] = [
  { name: 'index', title: 'Jobs', icon: 'bicycle-outline', iconOn: 'bicycle' },
  { name: 'scan', title: 'Scan', icon: 'qr-code-outline', iconOn: 'qr-code', main: true },
  { name: 'me', title: 'Me', icon: 'person-outline', iconOn: 'person' },
];

export default function PartnerTabs() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} items={ITEMS} />}>
      {ITEMS.map((i) => <Tabs.Screen key={i.name} name={i.name} options={{ title: i.title }} />)}
    </Tabs>
  );
}
