import { OrderCard, fetchMyOrders, useOrdersLive, useQuery, refreshAll } from '@yellobox/core';
import { Empty, Screen, Text, space } from '@yellobox/ui';
import { router } from 'expo-router';
import { View } from 'react-native';

export default function Track() {
  const orders = useQuery(fetchMyOrders, []);
  useOrdersLive(orders.refresh);
  const all = orders.data ?? [];
  const active = all.filter((o) => o.stage !== 'delivered' && o.stage !== 'cancelled');
  const done = all.filter((o) => o.stage === 'delivered' || o.stage === 'cancelled');
  const open = (id: string) => router.push({ pathname: '/order/[id]', params: { id } });

  return (
    <Screen onRefresh={refreshAll}>
      <Text variant="title">Your orders</Text>
      {orders.error ? <Text muted>{orders.error}</Text> : null}
      {!orders.loading && !all.length ? (
        <Empty icon="cube-outline" title="No orders yet" body="Book your first pickup and you can follow it here, step by step." />
      ) : null}
      {active.length ? (
        <View style={{ gap: space.sm }}>
          <Text variant="label" muted>In progress</Text>
          {active.map((o) => <OrderCard key={o.id} order={o} audience="customer" onPress={() => open(o.id)} />)}
        </View>
      ) : null}
      {done.length ? (
        <View style={{ gap: space.sm }}>
          <Text variant="label" muted>Delivered</Text>
          {done.map((o) => <OrderCard key={o.id} order={o} audience="customer" onPress={() => open(o.id)} />)}
        </View>
      ) : null}
    </Screen>
  );
}
