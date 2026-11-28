import { OrderCard, fetchPartnerJobs, useAuth, useOrdersLive, useQuery } from '@yellobox/core';
import { Card, Empty, Screen, Text, space } from '@yellobox/ui';
import { View } from 'react-native';

export default function Jobs() {
  const { profile } = useAuth();
  const jobs = useQuery(() => fetchPartnerJobs(profile!.id), [profile?.id]);
  useOrdersLive(jobs.refresh);
  const list = jobs.data ?? [];
  const pickups = list.filter((o) => o.stage === 'pickup_assigned');
  const drops = list.filter((o) => o.stage === 'out_for_delivery');

  return (
    <Screen>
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
      {pickups.length ? <Text variant="label" muted>Pickups</Text> : null}
      {pickups.map((o) => <OrderCard key={o.id} order={o} audience="team" who={o.address} />)}
      {drops.length ? <Text variant="label" muted>Deliveries</Text> : null}
      {drops.map((o) => <OrderCard key={o.id} order={o} audience="team" who={o.address} />)}
      <Card flat>
        <Text variant="heading">Coming in phase 2</Text>
        <Text muted>Open a job to count items, record damage with the camera, weigh, and scan the seal. Live location turns on while a job is active (phase 4).</Text>
      </Card>
    </Screen>
  );
}
