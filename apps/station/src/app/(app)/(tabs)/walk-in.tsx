import { SERVICES, estimateKg, fetchSettings, stationWalkIn, toE164, useAuth, useQuery, type ServiceCode, type Speed } from '@yellobox/core';
import { Button, Card, Chips, Counter, Field, Notice, Screen, Text, space } from '@yellobox/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

const SERVICE_KEYS = Object.keys(SERVICES) as ServiceCode[];

/**
 * Check in a customer who brings utensils to the counter. After this the order opens at
 * "Check in with the customer": photos and damage, then washing, then seal and hand back.
 */
export default function WalkIn() {
  const { profile } = useAuth();
  const settings = useQuery(() => fetchSettings(profile?.station_id ?? ''), [profile?.station_id]);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [service, setService] = useState<ServiceCode>('everyday');
  const [items, setItems] = useState<Record<string, number>>({});
  const [weight, setWeight] = useState('');
  const [crates, setCrates] = useState(1);
  const [fragile, setFragile] = useState<'no' | 'yes'>('no');
  const [fragileNote, setFragileNote] = useState('');
  const [speed, setSpeed] = useState<Speed>('regular');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fee = settings.data?.express_fee ?? 20;

  async function checkIn() {
    setError(null);
    const e164 = toE164(phone);
    if (!e164) return setError('Enter the customer’s 10-digit mobile number.');
    const count = Object.values(items).reduce((a, b) => a + b, 0);
    if (!count) return setError('Count at least one item with the customer.');
    setBusy(true);
    const r = await stationWalkIn({
      phone: e164,
      name: name.trim(),
      service,
      items: Object.entries(items).filter(([, q]) => q > 0).map(([n, qty]) => ({ name: n, qty })),
      weightKg: Number(weight) || estimateKg(service, items) || undefined,
      crates,
      fragile: fragile === 'yes',
      fragileNote: fragile === 'yes' ? fragileNote : undefined,
      speed,
    });
    setBusy(false);
    if (!r.ok || !r.order) return setError(r.message);
    setPhone('');
    setName('');
    setItems({});
    setWeight('');
    router.push({ pathname: '/order/[id]', params: { id: r.order.id } });
  }

  return (
    <Screen>
      <Text variant="title">Walk-in counter</Text>
      <Text muted>For a customer who brings utensils to the station. Next you photograph the items and note any damage with them.</Text>

      <Card>
        <Text variant="label" muted>Customer</Text>
        <Field label="Mobile number" keyboardType="number-pad" maxLength={14} value={phone} onChangeText={setPhone} placeholder="Type 10 digits" hint="New numbers are added as customers." />
        <Field label="Name" value={name} onChangeText={setName} />
      </Card>

      <Card>
        <Text variant="label" muted>What they brought</Text>
        <Chips options={SERVICE_KEYS.map((k) => ({ key: k, label: SERVICES[k].name }))} value={service} onChange={(k) => { setService(k); setItems({}); }} />
        <View>
          {SERVICES[service].items.map(([n]) => (
            <Counter key={n} label={n} value={items[n] ?? 0} onChange={(v) => setItems((x) => ({ ...x, [n]: v }))} />
          ))}
        </View>
        <Field label="Weight on the scale (kg)" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} placeholder={`About ${estimateKg(service, items).toFixed(1)}`} />
        <Counter label="Crates" value={crates} min={1} max={4} onChange={setCrates} />
        <Text>Anything fragile or precious?</Text>
        <Chips options={[{ key: 'no' as const, label: 'No' }, { key: 'yes' as const, label: 'Yes' }]} value={fragile} onChange={setFragile} />
        {fragile === 'yes' ? <Field label="What to take care with" value={fragileNote} onChangeText={setFragileNote} /> : null}
      </Card>

      <Card>
        <Text variant="label" muted>Ready by</Text>
        <Chips<Speed>
          options={[
            { key: 'regular', label: `Regular, ${settings.data?.turnaround_min_hours ?? 2} to ${settings.data?.turnaround_max_hours ?? 3} hours` },
            { key: 'express', label: `Express +₹${fee}, within the hour` },
          ]}
          value={speed}
          onChange={setSpeed}
        />
      </Card>

      {error ? <Notice tone="danger" text={error} /> : null}
      <Button title="Check in" icon="checkmark" loading={busy} onPress={checkIn} />
      <View style={{ height: space.lg }} />
    </Screen>
  );
}
