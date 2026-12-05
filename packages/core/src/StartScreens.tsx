import { Button, Emblem, Text, Wordmark, space, useTheme } from '@yellobox/ui';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { BUILD } from './build';

/** Shown while the app checks who is signed in, so the phone never sits on a blank screen. */
export function StartingScreen() {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center', gap: space.lg }}>
      <Emblem size={88} />
      <Wordmark />
      <ActivityIndicator color={t.primary} />
      {BUILD ? <Text variant="small" muted>{`Build ${BUILD}`}</Text> : null}
    </View>
  );
}

/**
 * Shown instead of a blank screen if a page crashes while drawing.
 * Each app's root layout exports this as expo-router's ErrorBoundary.
 */
export function CrashScreen({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const t = useTheme();
  console.error('[app] screen crashed', error);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.lg }}>
      <View style={{ alignItems: 'center' }}>
        <Emblem size={72} />
      </View>
      <Text variant="title">Something went wrong</Text>
      <Text muted>Please try again. If it keeps happening, send a screenshot of this page to the YelloBox team.</Text>
      <Text variant="small" muted>{String(error?.message ?? error)}</Text>
      {BUILD ? <Text variant="small" muted>{`Build ${BUILD}`}</Text> : null}
      <Button title="Try again" onPress={() => void retry()} />
    </ScrollView>
  );
}
