import { useTheme } from '@yellobox/ui';
import { Stack } from 'expo-router';

import { useShareLocation } from '../../shareLocation';

/** Tabs underneath, detail pages (an order, a job, the team) open on top with a back gesture. */
export default function AppStack() {
  const t = useTheme();
  useShareLocation();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }} />;
}
