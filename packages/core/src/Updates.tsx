import { Button, Empty, Group, IconButton, LoadError, Screen, Skeleton, Text, space, useTheme } from '@yellobox/ui';
import { router, type Href } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, View } from 'react-native';

import { useAuth } from './auth';
import { refreshAll, useQuery } from './data';
import { ago, fetchNotifications, markAllRead, useNotificationsLive } from './extras';
import { goBack } from './nav';

function useUpdates() {
  const notes = useQuery(fetchNotifications, []);
  const refresh = useCallback(() => { notes.refresh(); }, [notes.refresh]);
  useNotificationsLive(refresh);
  return notes;
}

/** The bell at the top of the first page, with how many updates are unread. */
export function UpdatesBell() {
  const notes = useUpdates();
  const unread = (notes.data ?? []).filter((n) => !n.read_at).length;
  return <IconButton icon={unread ? 'notifications' : 'notifications-outline'} label="Updates" badge={unread} onPress={() => router.push('/updates' as Href)} />;
}

/** The signed-in person's updates, newest first. Tap one to open its order. */
export function UpdatesScreen({ orderPath }: { orderPath: '/order/[id]' | '/job/[id]' }) {
  const t = useTheme();
  const { profile } = useAuth();
  const notes = useUpdates();
  const list = notes.data ?? [];
  const unread = list.some((n) => !n.read_at);
  return (
    <Screen title="Updates" onBack={() => goBack()} onRefresh={refreshAll}>
      {unread && profile ? (
        <Button title="Mark all as read" kind="secondary" small onPress={async () => { await markAllRead(profile.id); notes.refresh(); }} />
      ) : null}
      {notes.error ? <LoadError text={notes.error} onRetry={notes.refresh} /> : null}
      {notes.loading && !notes.data ? <Skeleton /> : null}
      {!notes.loading && !notes.error && !list.length ? <Empty title="No updates yet" body="You hear about each step of an order here." /> : null}
      <Group>
        {list.map((n) => (
          <Pressable
            key={n.id}
            accessibilityRole={n.order_id ? 'button' : undefined}
            disabled={!n.order_id}
            onPress={() => router.push({ pathname: orderPath, params: { id: n.order_id } } as unknown as Href)}
            style={{ flexDirection: 'row', gap: space.md, padding: space.lg }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, marginTop: 7, backgroundColor: n.read_at ? 'transparent' : t.accent }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant={n.read_at ? 'body' : 'strong'}>{n.body}</Text>
              <Text variant="small" muted>{ago(n.created_at)}</Text>
            </View>
          </Pressable>
        ))}
      </Group>
    </Screen>
  );
}
