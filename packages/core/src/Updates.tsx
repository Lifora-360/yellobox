import { Button, Card, Text, space, useTheme } from '@yellobox/ui';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { useAuth } from './auth';
import { useQuery } from './data';
import { ago, fetchNotifications, markAllRead, useNotificationsLive } from './extras';

/** The signed-in person's in-app notifications, newest first, with unread ones marked. */
export function UpdatesCard({ limit = 8 }: { limit?: number }) {
  const t = useTheme();
  const { profile } = useAuth();
  const notes = useQuery(fetchNotifications, []);
  const [all, setAll] = useState(false);
  const refresh = useCallback(() => notes.refresh(), [notes.refresh]);
  useNotificationsLive(refresh);

  const list = notes.data ?? [];
  const unread = list.filter((n) => !n.read_at).length;
  const shown = all ? list : list.slice(0, limit);

  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text variant="heading">{unread ? `Updates (${unread} new)` : 'Updates'}</Text>
        {unread && profile ? (
          <Button title="Mark read" kind="secondary" small onPress={async () => { await markAllRead(profile.id); notes.refresh(); }} />
        ) : null}
      </View>
      {!notes.loading && !list.length ? <Text muted>Nothing yet. Order updates appear here.</Text> : null}
      {shown.map((n) => (
        <View key={n.id} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, backgroundColor: n.read_at ? 'transparent' : t.primary }} />
          <View style={{ flex: 1 }}>
            <Text>{n.body}</Text>
            <Text variant="small" muted>{ago(n.created_at)}</Text>
          </View>
        </View>
      ))}
      {list.length > limit && !all ? <Button title="Show all" kind="secondary" small onPress={() => setAll(true)} /> : null}
    </Card>
  );
}
