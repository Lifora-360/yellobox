import { OrderCard, STAFF_LABEL, fetchStationOrders, useAuth, useOrdersLive, useQuery, type Stage, refreshAll } from '@yellobox/core';
import { Button, Empty, Notice, Screen, Text, space, useTheme } from '@yellobox/ui';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';

const FILTERS: { key: string; label: string; stages: Stage[] }[] = [
  { key: 'all', label: 'Open', stages: ['requested', 'pickup_assigned', 'collected', 'at_station', 'cleaning', 'cleaned', 'out_for_delivery'] },
  { key: 'new', label: 'New', stages: ['requested'] },
  { key: 'pickup', label: 'Pickup', stages: ['pickup_assigned', 'collected'] },
  { key: 'station', label: 'In station', stages: ['at_station', 'cleaning', 'cleaned'] },
  { key: 'out', label: 'Out', stages: ['out_for_delivery'] },
];

export default function Orders() {
  const t = useTheme();
  const { profile } = useAuth();
  const [filter, setFilter] = useState('all');
  const orders = useQuery(fetchStationOrders, []);
  useOrdersLive(orders.refresh);
  const all = orders.data ?? [];
  const f = FILTERS.find((x) => x.key === filter)!;
  const list = all.filter((o) => f.stages.includes(o.stage));
  const flagged = all.filter((o) => o.flag);
  const open = (id: string) => router.push({ pathname: '/order/[id]', params: { id } });

  return (
    <Screen onRefresh={refreshAll}>
      <View>
        <Text variant="title">Orders</Text>
        <Text variant="small" muted>{`Signed in as ${profile?.staff_level ? STAFF_LABEL[profile.staff_level] : 'staff'}`}</Text>
      </View>
      {profile && !profile.phone ? (
        <View style={{ gap: space.sm }}>
          <Notice text="Add your mobile number so customers can call you about orders you receive." />
          <Button title="Add my number" kind="secondary" small onPress={() => router.push('/more')} />
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {FILTERS.map((x) => {
          const on = x.key === filter;
          const n = all.filter((o) => x.stages.includes(o.stage)).length;
          return (
            <Pressable
              key={x.key}
              onPress={() => setFilter(x.key)}
              style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5, borderColor: on ? t.primary : t.line, backgroundColor: on ? t.primary : t.surface }}>
              <Text variant="strong" color={on ? t.onPrimary : t.text} style={{ fontSize: 14 }}>{`${x.label}  ${n}`}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {flagged.map((o) => (
        <Pressable key={o.id} accessibilityRole="button" onPress={() => open(o.id)} style={{ backgroundColor: t.dangerSoft, borderRadius: 14, padding: 12 }}>
          <Text variant="strong" color={t.danger}>{`${o.code}: ${o.flag}`}</Text>
        </Pressable>
      ))}
      {orders.error ? <Text muted>{orders.error}</Text> : null}
      {!orders.loading && !list.length ? <Empty icon="checkmark-done-outline" title="Nothing here" body={`No orders at “${f.label}”.`} /> : null}
      {list.map((o) => (
        <OrderCard key={o.id} order={o} audience="team" who={o.walk_in ? 'Walk-in' : o.stage === 'requested' ? 'Needs a partner' : undefined} onPress={() => open(o.id)} />
      ))}
    </Screen>
  );
}
