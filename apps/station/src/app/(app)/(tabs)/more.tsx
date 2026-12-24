import { STAFF_LABEL, prettyPhone, setMyPhone, toE164, useAuth, type StaffLevel } from '@yellobox/core';
import { Button, Card, Field, Group, Row, Screen, Section, type IconName, type Message } from '@yellobox/ui';
import { router, type Href } from 'expo-router';
import { useState } from 'react';

type Item = { icon: IconName; title: string; body: string; levels: StaffLevel[]; href: Href };
const ALL: StaffLevel[] = ['owner', 'manager', 'counter'];
const ADMINS: StaffLevel[] = ['owner', 'manager'];

/** Each item lists the staff levels that may open it. The database enforces the same rules. */
const PARTS: { title: string; items: Item[] }[] = [
  {
    title: 'Today',
    items: [
      { icon: 'receipt-outline', title: 'Unpaid bills', body: 'Orders waiting for cash or UPI', levels: ALL, href: '/unpaid' as Href },
      { icon: 'card-outline', title: 'Sell a plan', body: 'After cash or UPI at the counter', levels: ALL, href: '/sell-plan' },
      { icon: 'navigate-outline', title: 'Partners on the road', body: 'Where each partner is right now', levels: ALL, href: '/partners-live' },
      { icon: 'bar-chart-outline', title: 'Reports', body: 'Money, plans, partner work, complaints', levels: ADMINS, href: '/reports' },
    ],
  },
  {
    title: 'People',
    items: [
      { icon: 'bicycle-outline', title: 'Partners', body: 'Who picks up and delivers', levels: ADMINS, href: { pathname: '/team', params: { group: 'partners' } } },
      { icon: 'water-outline', title: 'Station masters', body: 'Who receives, washes and packs', levels: ADMINS, href: { pathname: '/team', params: { group: 'station' } } },
      { icon: 'key-outline', title: 'Owners and admins', body: 'Who controls the station', levels: ADMINS, href: { pathname: '/team', params: { group: 'admins' } } },
    ],
  },
  {
    title: 'Station',
    items: [
      { icon: 'calendar-outline', title: 'Holidays', body: 'Days closed for bookings', levels: ADMINS, href: '/holidays' },
      { icon: 'map-outline', title: 'Service area', body: 'Areas and pincodes you serve', levels: ['owner'], href: '/area' },
      { icon: 'pricetags-outline', title: 'Prices, plans and GST', body: 'Rates, plan prices, pickup hours', levels: ['owner'], href: '/prices' },
    ],
  },
];

export default function More() {
  const { profile, refreshProfile, signOut } = useAuth();
  const level = profile?.staff_level ?? 'counter';
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState(profile?.phone ? prettyPhone(profile.phone) : '');
  const [msg, setMsg] = useState<Message | null>(null);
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
    <Screen title="More" message={msg} onMessageClose={() => setMsg(null)}>
      {PARTS.map((p) => {
        const mine = p.items.filter((i) => i.levels.includes(level));
        return mine.length ? (
          <Section key={p.title} title={p.title}>
            <Group>
              {mine.map((i) => <Row key={i.title} icon={i.icon} title={i.title} subtitle={i.body} onPress={() => router.push(i.href)} />)}
            </Group>
          </Section>
        ) : null;
      })}
      <Section title="You">
        <Group>
          <Row icon="person-outline" title={profile?.full_name ?? 'Staff'} subtitle={[STAFF_LABEL[level], profile?.email].filter(Boolean).join('\n')} />
          {profile?.phone && !editing ? <Row icon="call-outline" title={prettyPhone(profile.phone)} subtitle="Change mobile number" onPress={() => setEditing(true)} /> : null}
        </Group>
        {editing || !profile?.phone ? (
          <Card>
            <Field label="Your mobile number" keyboardType="number-pad" maxLength={16} value={phone} onChangeText={setPhone} placeholder="Type 10 digits" hint="Customers see this number while you are the station master for their order." />
            <Button title="Save number" loading={saving} onPress={save} />
            {profile?.phone ? <Button title="Cancel" kind="quiet" onPress={() => setEditing(false)} /> : null}
          </Card>
        ) : null}
      </Section>
      <Button title="Sign out" kind="secondary" icon="log-out-outline" onPress={signOut} />
    </Screen>
  );
}
