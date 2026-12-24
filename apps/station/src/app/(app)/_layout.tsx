import { usePhoneAlerts } from '@yellobox/core';
import { useTheme } from '@yellobox/ui';
import { Stack } from 'expo-router';

/** Tabs underneath, detail pages (an order, a job, the team) open on top with a back gesture. */
export default function AppStack() {
  const t = useTheme();
  usePhoneAlerts({ ask: true, orderPath: '/order/[id]' });
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }} />;
}
