import { Icon, useTheme, type IconName } from '@yellobox/ui';
import { Tabs } from 'expo-router';

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color }: { color: unknown }) => <Icon name={icon} color={String(color)} />,
});

export default function PartnerTabs() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.textMuted,
        tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.line },
      }}>
      <Tabs.Screen name="index" options={tab('Jobs', 'bicycle-outline')} />
      <Tabs.Screen name="scan" options={tab('Scan', 'qr-code-outline')} />
      <Tabs.Screen name="me" options={tab('Me', 'person-outline')} />
      <Tabs.Screen name="job/[id]" options={{ href: null }} />
    </Tabs>
  );
}
