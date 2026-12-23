import { TabBar, type TabItem } from '@yellobox/ui';
import { Tabs } from 'expo-router';

const ITEMS: TabItem[] = [
  { name: 'index', title: 'Orders', icon: 'file-tray-full-outline', iconOn: 'file-tray-full' },
  { name: 'walk-in', title: 'Walk-in', icon: 'add', iconOn: 'add', main: true },
  { name: 'customers', title: 'Customers', icon: 'people-outline', iconOn: 'people' },
  { name: 'more', title: 'More', icon: 'menu-outline', iconOn: 'menu' },
];

export default function StationTabs() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} items={ITEMS} />}>
      {ITEMS.map((i) => <Tabs.Screen key={i.name} name={i.name} options={{ title: i.title }} />)}
    </Tabs>
  );
}
