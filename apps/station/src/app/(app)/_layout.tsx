import { Icon, useTheme, type IconName } from '@yellobox/ui';
import { Tabs } from 'expo-router';

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color }: { color: unknown }) => <Icon name={icon} color={String(color)} />,
});

export default function StationTabs() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.textMuted,
        tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.line },
      }}>
      <Tabs.Screen name="index" options={tab('Orders', 'list-outline')} />
      <Tabs.Screen name="walk-in" options={tab('Walk-in', 'storefront-outline')} />
      <Tabs.Screen name="customers" options={tab('Customers', 'people-outline')} />
      <Tabs.Screen name="more" options={tab('More', 'ellipsis-horizontal')} />
      <Tabs.Screen name="order/[id]" options={{ href: null }} />
      <Tabs.Screen name="team" options={{ href: null }} />
    </Tabs>
  );
}
