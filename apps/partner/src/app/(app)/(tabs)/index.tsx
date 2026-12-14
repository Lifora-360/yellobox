import { OrderCard, fetchPartnerJobs, useAuth, useOrdersLive, useQuery, type Order, refreshAll } from '@yellobox/core';
import { Card, Empty, Screen, Text, space } from '@yellobox/ui';
import { router } from 'expo-router';
import { View } from 'react-native';

export default function Jobs() {
  const { profile } = useAuth();
  const jobs = useQuery(() => fetchPartnerJobs(profile!.id), [profile?.id]);
  useOrdersLive(jobs.refresh);
  const list = jobs.data ?? [];
  const pickups = list.filter((o) => o.stage === 'pickup_assigned');
  const toStation = list.filter((o) => o.stage === 'collected');
  const drops = list.filter((o) => o.stage === 'out_for_delivery');
  const open = (o: Order) => router.push({ pathname: '/job/[id]', params: { id: o.id } });

  const section = (title: string, orders: Order[]) =>
    orders.length ? (
      <View style={{ gap: space.sm }}>
        <Text variant="label" muted>{title}</Text>
        {orders.map((o) => <OrderCard key={o.id} order={o} audience="team" who={o.address} onPress={() => open(o)} />)}
      </View>
    ) : null;

  return (
    <Screen onRefresh={refreshAll}>
      <Text variant="title">{`Hi ${profile?.full_name?.split(' ')[0] ?? 'there'}`}</Text>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Card style={{ flex: 1 }}>
          <Text variant="title">{String(pickups.length)}</Text>
          <Text variant="small" muted>Pickups to do</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Text variant="title">{String(drops.length)}</Text>
          <Text variant="small" muted>Deliveries to do</Text>
        </Card>
      </View>
      {jobs.error ? <Text muted>{jobs.error}</Text> : null}
      {!jobs.loading && !list.length ? (
        <Empty icon="bicycle-outline" title="No jobs right now" body="New pickups and deliveries appear here as soon as the station assigns them." />
      ) : null}
      {section('Pickups', pickups)}
      {section('Take to the station', toStation)}
      {section('Deliveries', drops)}
    </Screen>
  );
}
