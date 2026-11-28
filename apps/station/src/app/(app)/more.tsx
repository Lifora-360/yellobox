import { prettyPhone, useAuth, type StaffLevel } from '@yellobox/core';
import { Button, Card, Row, Screen, Text, type IconName } from '@yellobox/ui';
import { router, type Href } from 'expo-router';

/** Each item lists the staff levels that may open it. The database enforces the same rules. */
const ITEMS: { icon: IconName; title: string; body: string; levels: StaffLevel[]; href?: Href }[] = [
  { icon: 'calendar-outline', title: 'Holidays', body: 'Sundays, festival closures and offers', levels: ['owner', 'manager'] },
  { icon: 'bicycle-outline', title: 'Partners', body: 'Add and manage pickup and delivery partners', levels: ['owner', 'manager'], href: '/team' },
  { icon: 'people-circle-outline', title: 'Staff', body: 'Add staff and set their access level', levels: ['owner'], href: '/team' },
  { icon: 'map-outline', title: 'Service area', body: 'Areas and pincodes the station serves', levels: ['owner'] },
  { icon: 'pricetags-outline', title: 'Prices, plans and GST', body: 'Per kg rates, plan prices, GST on or off', levels: ['owner'] },
  { icon: 'bar-chart-outline', title: 'Reports', body: 'Orders, kg handled and revenue', levels: ['owner'] },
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
        <Text muted>Counter staff work from Orders, Walk-in and Customers.</Text>
      )}
      <Button title="Sign out" kind="secondary" icon="log-out-outline" onPress={signOut} />
    </Screen>
  );
}
