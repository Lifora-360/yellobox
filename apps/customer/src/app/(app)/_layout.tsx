import { Icon, useTheme, type IconName } from '@yellobox/ui';
import { Tabs } from 'expo-router';

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color }: { color: unknown }) => <Icon name={icon} color={String(color)} />,
});

export default function CustomerTabs() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.textMuted,
        tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.line },
      }}>
      <Tabs.Screen name="index" options={tab('Home', 'home-outline')} />
      <Tabs.Screen name="book" options={tab('Book', 'add-circle-outline')} />
      <Tabs.Screen name="track" options={tab('Track', 'cube-outline')} />
      <Tabs.Screen name="plan" options={tab('Plan', 'pricetag-outline')} />
      <Tabs.Screen name="me" options={tab('Me', 'person-outline')} />
      <Tabs.Screen name="order/[id]" options={{ href: null }} />
    </Tabs>
  );
}
