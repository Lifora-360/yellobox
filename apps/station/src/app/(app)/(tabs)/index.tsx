import { AlertsOffNotice, OrderList, STAFF_LABEL, UpdatesBell, fetchPartners, fetchStationOrders, pickupLate, refreshAll, useAuth, useOrdersLive, useQuery, type Order, type Stage } from '@yellobox/core';
import { Button, Chips, Empty, LoadError, Notice, Screen, SearchField, Section, Loading } from '@yellobox/ui';
import { router } from 'expo-router';
import { useState } from 'react';

/** The board, in the order work moves through the station. */
const LANES: { key: string; label: string; title: string; stages: Stage[] }[] = [
  { key: 'new', label: 'New', title: 'Needs a partner', stages: ['requested'] },
  { key: 'pickup', label: 'Pickup', title: 'Being picked up', stages: ['pickup_assigned', 'collected'] },
  { key: 'station', label: 'In station', title: 'At the station', stages: ['at_station', 'cleaning', 'cleaned'] },
  { key: 'out', label: 'Out', title: 'Out for delivery', stages: ['out_for_delivery'] },
];

const open = (o: Order) => router.push({ pathname: '/order/[id]', params: { id: o.id } });
const due = (o: Order) => `${o.pickup_date} ${o.pickup_time ?? (o.slot === 'morning' ? '07:00' : '17:00')}`;
/** Late pickups, then express, then the earliest pickup time. */
const byUrgency = (a: Order, b: Order) =>
  Number(pickupLate(b)) - Number(pickupLate(a)) || Number(b.speed === 'express') - Number(a.speed === 'express') || due(a).localeCompare(due(b));

export default function Orders() {
  const { profile } = useAuth();
  const [lane, setLane] = useState('all');
  const [search, setSearch] = useState('');
  const orders = useQuery(fetchStationOrders, []);
  const partners = useQuery(fetchPartners, []);
  useOrdersLive(orders.refresh);
  const all = orders.data ?? [];
  const term = search.trim().toLowerCase();
  const found = term ? all.filter((o) => o.code.toLowerCase().includes(term) || o.address.toLowerCase().includes(term)) : all;
  const flagged = found.filter((o) => o.flag);
  const lanes = LANES.filter((l) => lane === 'all' || lane === l.key)
    .map((l) => ({ ...l, orders: found.filter((o) => !o.flag && l.stages.includes(o.stage)).sort(byUrgency) }))
    .filter((l) => l.orders.length);

  const partner = (id: string | null) => partners.data?.find((p) => p.id === id)?.full_name;
  const who = (o: Order) => {
    if (o.walk_in) return undefined;
    const name = partner(o.stage === 'pickup_assigned' || o.stage === 'collected' ? o.pickup_partner_id : o.delivery_partner_id);
    if (o.stage === 'requested' || !name) return o.address;
    return `${o.address}\n${name}`;
  };

  return (
    <Screen title="Orders" subtitle={`Signed in as ${profile?.staff_level ? STAFF_LABEL[profile.staff_level] : 'staff'}`} right={<UpdatesBell />} onRefresh={refreshAll}>
      <AlertsOffNotice text="Alerts are off, so you won’t hear about new bookings." />
      {profile && !profile.phone ? (
        <Notice tone="accent" text="Add your mobile number so customers can call you about orders you receive.">
          <Button title="Add my number" kind="secondary" small onPress={() => router.push('/more')} />
        </Notice>
      ) : null}
      <SearchField value={search} onChangeText={setSearch} placeholder="Order number or address" />
      <Chips
        scroll
        options={[
          { key: 'all', label: 'All open', count: all.length },
          ...LANES.map((l) => ({ key: l.key, label: l.label, count: all.filter((o) => l.stages.includes(o.stage)).length })),
        ]}
        value={lane}
        onChange={setLane}
      />
      {orders.error ? <LoadError text={orders.error} onRetry={orders.refresh} /> : null}
      {orders.loading && !orders.data ? <Loading /> : null}
      {flagged.length ? (
        <Section title="Look at these first">
          <OrderList orders={flagged} audience="team" who={who} onOpen={open} />
        </Section>
      ) : null}
      {lanes.map((l) => (
        <Section key={l.key} title={l.title}>
          <OrderList orders={l.orders} audience="team" who={who} onOpen={open} />
        </Section>
      ))}
      {!orders.loading && !orders.error && !lanes.length && !flagged.length ? (
        <Empty title={term ? 'No order matches' : 'Nothing here'} body={term ? 'Check the number, or search by street.' : lane === 'all' ? 'New bookings show up here by themselves.' : 'No orders at this step right now.'} />
      ) : null}
    </Screen>
  );
}
