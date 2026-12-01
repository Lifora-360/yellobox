import { prettyPhone, useAuth, type StaffLevel } from '@yellobox/core';
import { Button, Card, Row, Screen, Text, type IconName } from '@yellobox/ui';
import { router, type Href } from 'expo-router';

/** Each item lists the staff levels that may open it. The database enforces the same rules. */
const ITEMS: { icon: IconName; title: string; body: string; levels: StaffLevel[]; href?: Href }[] = [
  { icon: 'card-outline', title: 'Sell a plan', body: 'Start a customer’s plan after cash or UPI at the counter', levels: ['owner', 'manager', 'counter'], href: '/sell-plan' },
  { icon: 'navigate-outline', title: 'Partners on the road', body: 'Where partners with a job are right now', levels: ['owner', 'manager', 'counter'], href: '/partners-live' },
  { icon: 'calendar-outline', title: 'Holidays', body: 'Days the station is closed for bookings', levels: ['owner', 'manager'], href: '/holidays' },
  { icon: 'bicycle-outline', title: 'Partners', body: 'Add and manage pickup and delivery partners', levels: ['owner', 'manager'], href: '/team' },
  { icon: 'people-circle-outline', title: 'Staff', body: 'Add staff and set their access level', levels: ['owner'], href: '/team' },
  { icon: 'map-outline', title: 'Service area', body: 'Areas and pincodes the station serves', levels: ['owner'], href: '/area' },
  { icon: 'pricetags-outline', title: 'Prices, plans and GST', body: 'Per kg rates, plan prices, GST on or off', levels: ['owner'], href: '/prices' },
  { icon: 'bar-chart-outline', title: 'Reports', body: 'Orders, kg handled and money in', levels: ['owner', 'manager'], href: '/reports' },
];

export default function More() {
  const { profile, signOut } = useAuth();
  const level = profile?.staff_level ?? 'counter';
  const mine = ITEMS.filter((i) => i.levels.includes(level));
  return (
    <Screen>
      <Text variant="title">More</Text>
      <Card>
        <Text variant="heading">{profile?.full_name ?? 'Staff'}</Text>
        <Text muted>{`${prettyPhone(profile?.phone ?? null)} · ${level[0].toUpperCase() + level.slice(1)}`}</Text>
      </Card>
      {mine.length ? mine.map((i) => <Row key={i.title} icon={i.icon} title={i.title} subtitle={i.body} onPress={i.href ? () => router.push(i.href!) : undefined} />) : (
        <Text muted>Nothing here for your level.</Text>
      )}
      <Button title="Sign out" kind="secondary" icon="log-out-outline" onPress={signOut} />
    </Screen>
  );
}
