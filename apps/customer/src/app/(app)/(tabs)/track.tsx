import { OrderList, fetchMyOrders, refreshAll, useOrdersLive, useQuery, type Order } from '@yellobox/core';
import { Button, Empty, LoadError, Scene, Screen, Section, Loading } from '@yellobox/ui';
import { router } from 'expo-router';

export default function Track() {
  const orders = useQuery(fetchMyOrders, []);
  useOrdersLive(orders.refresh);
  const all = orders.data ?? [];
  const active = all.filter((o) => o.stage !== 'delivered' && o.stage !== 'cancelled');
  const past = all.filter((o) => o.stage === 'delivered' || o.stage === 'cancelled');
  const open = (o: Order) => router.push({ pathname: '/order/[id]', params: { id: o.id } });

  return (
    <Screen title="Your orders" onRefresh={refreshAll}>
      {orders.error ? <LoadError text={orders.error} onRetry={orders.refresh} /> : null}
      {orders.loading && !orders.data ? <Loading /> : null}
      {!orders.loading && !orders.error && !all.length ? (
        <Empty art={<Scene kind="door" size={150} />} title="No orders yet" body="Book a pickup and follow it here, step by step." action={<Button title="Book a pickup" onPress={() => router.push('/book')} />} />
      ) : null}
      {active.length ? <Section title="On the move"><OrderList orders={active} audience="customer" onOpen={open} /></Section> : null}
      {past.length ? <Section title="Past orders"><OrderList orders={past} audience="customer" onOpen={open} /></Section> : null}
    </Screen>
  );
}
