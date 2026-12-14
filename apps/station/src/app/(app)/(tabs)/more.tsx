import { STAFF_LABEL, prettyPhone, setMyPhone, toE164, useAuth, type StaffLevel } from '@yellobox/core';
import { Button, Card, Field, Row, Screen, Text, useTheme, type IconName } from '@yellobox/ui';
import { router, type Href } from 'expo-router';
import { useState } from 'react';

/** Each item lists the staff levels that may open it. The database enforces the same rules. */
const ITEMS: { icon: IconName; title: string; body: string; levels: StaffLevel[]; href?: Href }[] = [
  { icon: 'card-outline', title: 'Sell a plan', body: 'Start a customer’s plan after cash or UPI at the counter', levels: ['owner', 'manager', 'counter'], href: '/sell-plan' },
  { icon: 'navigate-outline', title: 'Partners on the road', body: 'Where partners with a job are right now', levels: ['owner', 'manager', 'counter'], href: '/partners-live' },
  { icon: 'calendar-outline', title: 'Holidays', body: 'Days the station is closed for bookings', levels: ['owner', 'manager'], href: '/holidays' },
  { icon: 'bicycle-outline', title: 'Partners', body: 'Add and manage pickup and delivery partners', levels: ['owner', 'manager'], href: { pathname: '/team', params: { group: 'partners' } } },
  { icon: 'person-outline', title: 'Station masters', body: 'Staff who receive, wash and pack, and whom customers can call', levels: ['owner', 'manager'], href: { pathname: '/team', params: { group: 'station' } } },
  { icon: 'shield-checkmark-outline', title: 'Owners and admins', body: 'People who control the station', levels: ['owner', 'manager'], href: { pathname: '/team', params: { group: 'admins' } } },
  { icon: 'map-outline', title: 'Service area', body: 'Areas and pincodes the station serves', levels: ['owner'], href: '/area' },
  { icon: 'pricetags-outline', title: 'Prices, plans and GST', body: 'Per kg rates, plan prices, GST on or off', levels: ['owner'], href: '/prices' },
  { icon: 'bar-chart-outline', title: 'Reports', body: 'Money in, customer plans, partner work and complaints', levels: ['owner', 'manager'], href: '/reports' },
];

export default function More() {
  const t = useTheme();
  const { profile, refreshProfile, signOut } = useAuth();
  const level = profile?.staff_level ?? 'counter';
  const mine = ITEMS.filter((i) => i.levels.includes(level));
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState(profile?.phone ? prettyPhone(profile.phone) : '');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    const e164 = toE164(phone);
    if (!e164) return setMsg({ ok: false, text: 'Enter a 10-digit Indian mobile number.' });
    setSaving(true);
    const r = await setMyPhone(e164);
    setSaving(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) {
      setEditing(false);
      refreshProfile();
    }
  }

  return (
    <Screen>
      <Text variant="title">More</Text>
      <Card>
        <Text variant="heading">{profile?.full_name ?? 'Staff'}</Text>
        <Text muted>{[profile?.email, profile?.phone ? prettyPhone(profile.phone) : null, STAFF_LABEL[level]].filter(Boolean).join(' · ')}</Text>
        {editing || !profile?.phone ? (
          <>
            <Field
              label="Your mobile number"
              keyboardType="number-pad"
              maxLength={14}
              value={phone}
              onChangeText={setPhone}
              placeholder="Type 10 digits"
              hint="Customers see this number while you are the station master for their order."
            />
            <Button title="Save number" small loading={saving} onPress={save} />
          </>
        ) : (
          <Button title="Change mobile number" kind="secondary" small onPress={() => setEditing(true)} />
        )}
        {msg ? <Text variant="small" color={msg.ok ? t.success : t.danger}>{msg.text}</Text> : null}
      </Card>
      {mine.length ? mine.map((i) => <Row key={i.title} icon={i.icon} title={i.title} subtitle={i.body} onPress={i.href ? () => router.push(i.href!) : undefined} />) : (
        <Text muted>Nothing here for your level.</Text>
      )}
      <Button title="Sign out" kind="secondary" icon="log-out-outline" onPress={signOut} />
    </Screen>
  );
}
