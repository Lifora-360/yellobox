import { SERVICES, ServicePicker, estimateKg, fetchSettings, inr, parseKg, round1, stationWalkIn, toE164, useAuth, useQuery, vesselsFor, type ServiceCode, type Speed } from '@yellobox/core';
import { Button, Card, Choice, Counter, Crate, Field, Group, Screen, Section, Text, Toggle, brand, buzz, space, useTheme } from '@yellobox/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

/**
 * Check in a customer who brings vessels to the counter. After this the order opens at
 * "Check in with the customer": photos and damage, then washing, then seal and hand back.
 */
export default function WalkIn() {
  const t = useTheme();
  const { profile } = useAuth();
  const settings = useQuery(() => fetchSettings(profile?.station_id ?? ''), [profile?.station_id]);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [service, setService] = useState<ServiceCode>('everyday');
  const [items, setItems] = useState<Record<string, number>>({});
  const [weight, setWeight] = useState('');
  const [crates, setCrates] = useState(1);
  const [fragile, setFragile] = useState(false);
  const [fragileNote, setFragileNote] = useState('');
  const [speed, setSpeed] = useState<Speed>('regular');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = settings.data;
  const counted = Object.entries(items).filter(([, q]) => q > 0).map(([n, qty]) => ({ name: n, qty }));
  const count = counted.reduce((a, b) => a + b.qty, 0);
  const weighed = parseKg(weight);
  const kg = weighed || estimateKg(service, items);

  const fail = (text: string) => {
    buzz.error();
    setError(text);
  };

  async function checkIn() {
    setError(null);
    const e164 = toE164(phone);
    if (!e164) return fail('Enter the customer’s 10-digit mobile number.');
    if (!count) return fail('Count at least one item with the customer.');
    if (!weighed) return fail('Weigh the crate and enter the weight. The bill is made from it.');
    setBusy(true);
    const r = await stationWalkIn({
      phone: e164,
      name: name.trim(),
      service,
      items: counted,
      weightKg: weighed,
      crates,
      fragile,
      fragileNote: fragile ? fragileNote : undefined,
      speed,
    });
    setBusy(false);
    if (!r.ok || !r.order) return fail(r.message);
    buzz.success();
    setPhone('');
    setName('');
    setItems({});
    setWeight('');
    setCrates(1);
    setFragile(false);
    setFragileNote('');
    setSpeed('regular');
    router.push({ pathname: '/order/[id]', params: { id: r.order.id } });
  }

  const footer = (
    <Crate square size={46} vessels={count ? vesselsFor(service, counted) : []} bodyStyle={{ marginHorizontal: 0, paddingTop: 10, paddingBottom: 12, gap: space.sm }} style={{ backgroundColor: t.bg }}>
      {error ? <Text variant="strong" color="#8A1F0B">{error}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Text variant="heading" color={brand.ink}>{count ? `${count} item${count === 1 ? '' : 's'}` : 'Nothing counted yet'}</Text>
          <Text variant="small" color={brand.ink}>{count ? `${weighed ? '' : 'About '}${round1(kg)} kg` : 'Count with the customer'}</Text>
        </View>
        <Button title="Check in" kind="ink" loading={busy} onPress={checkIn} />
      </View>
    </Crate>
  );

  return (
    <Screen title="Walk-in counter" subtitle="For a customer who brings their vessels to the station." busy={busy && 'Checking in'} crateFooter footer={footer}>
      <Card>
        <Field label="Mobile number" keyboardType="number-pad" maxLength={16} value={phone} onChangeText={(v) => { setPhone(v); setError(null); }} placeholder="Type 10 digits" hint="New numbers are added as customers." />
        <Field label="Name" value={name} onChangeText={setName} />
      </Card>

      <Section title="What did they bring?">
        <ServicePicker value={service} onChange={(k) => { setService(k); setItems({}); }} />
        <Group>
          {SERVICES[service].items.map(([n]) => (
            <Counter key={service + n} label={n} vessel value={items[n] ?? 0} onChange={(v) => { setError(null); setItems((x) => ({ ...x, [n]: v })); }} />
          ))}
        </Group>
        <Group>
          <Counter label="Crates" value={crates} min={1} max={4} onChange={setCrates} />
          <View style={{ paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.md }}>
            <Toggle label="Something fragile or precious" value={fragile} onChange={setFragile} />
            {fragile ? <Field label="What to take care with" value={fragileNote} onChangeText={setFragileNote} placeholder="Glass lid, old brass lamp" /> : null}
          </View>
          <View style={{ padding: space.lg }}>
            <Field label="Weight on the scale" unit="kg" keyboardType="decimal-pad" value={weight} onChangeText={(v) => { setWeight(v); setError(null); }} placeholder={`About ${estimateKg(service, items).toFixed(1)}`} />
          </View>
        </Group>
      </Section>

      <Section title="Ready by">
        <Choice title="Regular" body={`In ${s?.turnaround_min_hours ?? 2} to ${s?.turnaround_max_hours ?? 3} hours`} right="Free" on={speed === 'regular'} onPress={() => setSpeed('regular')} />
        <Choice title="Express" body={`Within ${s?.express_minutes ?? 60} minutes`} right={`+ ${inr(s?.express_fee ?? 20)}`} on={speed === 'express'} onPress={() => setSpeed('express')} />
      </Section>
    </Screen>
  );
}
