import { AlertsOffNotice, OrderList, OrderTags, SERVICES, UpdatesBell, directionsLink, fetchPartnerJobs, inSentence, pickupWhen, refreshAll, useAuth, useOrdersLive, useQuery, vesselsFor, type Order } from '@yellobox/core';
import { Button, Crate, Empty, LoadError, Notice, Scene, Screen, Section, Loading, Text, brand, space } from '@yellobox/ui';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

const open = (o: Order) => router.push({ pathname: '/job/[id]', params: { id: o.id } });
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
const when = (o: Order) => `${o.pickup_date} ${o.pickup_time ?? (o.slot === 'morning' ? '07:00' : '17:00')}`;

/** True when the phone refuses to share the location, which leaves the customer's map empty. */
function useLocationBlocked() {
  const [blocked, setBlocked] = useState(false);
  useFocusEffect(
    useCallback(() => {
      Location.getForegroundPermissionsAsync().then((p) => setBlocked(!p.granted && !p.canAskAgain), () => {});
    }, []),
  );
  return blocked;
}

export default function Jobs() {
  const { profile } = useAuth();
  const jobs = useQuery(() => fetchPartnerJobs(profile!.id), [profile?.id]);
  useOrdersLive(jobs.refresh);
  const blocked = useLocationBlocked();
  const list = [...(jobs.data ?? [])].sort((a, b) => when(a).localeCompare(when(b)));
  const pickups = list.filter((o) => o.stage === 'pickup_assigned');
  const toStation = list.filter((o) => o.stage === 'collected');
  const drops = list.filter((o) => o.stage === 'out_for_delivery');
  // Clean crates are already on the bike, so they go first; then the earliest pickup.
  const next = drops[0] ?? pickups[0];
  const others = (l: Order[]) => l.filter((o) => o.id !== next?.id);
  const tally = [
    pickups.length ? many(pickups.length, 'pickup', 'pickups') : null,
    drops.length ? many(drops.length, 'delivery', 'deliveries') : null,
    toStation.length ? `${many(toStation.length, 'crate', 'crates')} for the station` : null,
  ].filter(Boolean).join(', ');

  const section = (title: string, orders: Order[]) =>
    orders.length ? (
      <Section title={title}>
        <OrderList orders={orders} audience="team" who={(o) => o.address} onOpen={open} />
      </Section>
    ) : null;

  return (
    <Screen title={`Hi ${profile?.full_name?.split(' ')[0] ?? 'there'}`} subtitle={tally || undefined} right={<UpdatesBell />} onRefresh={refreshAll}>
      <AlertsOffNotice text="Alerts are off, so you won’t hear about new jobs." />
      {blocked ? (
        <Notice tone="accent" text="Location is off, so customers can’t see you coming.">
          <Button title="Open phone settings" kind="secondary" small onPress={() => Linking.openSettings()} />
        </Notice>
      ) : null}
      {jobs.error ? <LoadError text={jobs.error} onRetry={jobs.refresh} /> : null}
      {jobs.loading && !jobs.data ? <Loading /> : null}
      {!jobs.loading && !jobs.error && !list.length ? (
        <Empty art={<Scene kind="scooter" size={170} />} title="No jobs right now" body="New pickups and deliveries show here as soon as the station gives them to you." />
      ) : null}

      {next ? (
        <Crate vessels={next.stage === 'pickup_assigned' ? vesselsFor(next.service) : []} sealed={next.stage !== 'pickup_assigned'} seal={next.delivery_seal}>
          <Pressable accessibilityRole="button" accessibilityHint="Opens the job" onPress={() => open(next)} style={{ gap: 4 }}>
            <Text variant="strong" color={brand.ink}>{next.stage === 'pickup_assigned' ? `Next: pick up ${inSentence(pickupWhen(next))}` : 'Next: deliver'}</Text>
            <Text variant="title" color={brand.ink}>{next.address}</Text>
            <Text color={brand.ink}>{`${next.code}, ${SERVICES[next.service].name}`}</Text>
            <OrderTags order={next} team />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button title="Directions" icon="navigate" kind="secondary" onCrate style={{ flex: 1, paddingHorizontal: space.sm }} onPress={() => Linking.openURL(directionsLink(next.address))} />
            <Button title="Open job" kind="ink" style={{ flex: 1, paddingHorizontal: space.sm }} onPress={() => open(next)} />
          </View>
        </Crate>
      ) : null}

      {section('Take to the station', toStation)}
      {section('Deliveries', others(drops))}
      {section('Pickups', others(pickups))}
    </Screen>
  );
}
