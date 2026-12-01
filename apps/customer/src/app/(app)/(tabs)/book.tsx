import {
  Line,
  SERVICES,
  bookOrder,
  bookableDays,
  dayLabel,
  estimateKg,
  fetchClosures,
  fetchServiceAreas,
  fetchServices,
  fetchSettings,
  inr,
  priceOrder,
  useAuth,
  useQuery,
  type ServiceCode,
  type Slot,
} from '@yellobox/core';
import { Button, Card, Chips, Counter, Field, Notice, Screen, Text, space } from '@yellobox/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

const SERVICE_KEYS = Object.keys(SERVICES) as ServiceCode[];

export default function Book() {
  const params = useLocalSearchParams<{ service?: ServiceCode }>();
  const { profile, refreshProfile } = useAuth();
  const closures = useQuery(fetchClosures, []);
  const services = useQuery(fetchServices, []);
  const areas = useQuery(fetchServiceAreas, []);
  const settings = useQuery(() => fetchSettings(profile?.station_id ?? ''), [profile?.station_id]);

  const [service, setService] = useState<ServiceCode>(params.service && SERVICES[params.service] ? params.service : 'everyday');
  const [items, setItems] = useState<Record<string, number>>({});
  const days = useMemo(() => bookableDays(closures.data ?? []), [closures.data]);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot>('morning');
  const [crates, setCrates] = useState(1);
  const [fragile, setFragile] = useState<'no' | 'yes'>('no');
  const [fragileNote, setFragileNote] = useState('');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (params.service && SERVICES[params.service]) setService(params.service);
  }, [params.service]);
  useEffect(() => {
    if (!day && days.length) setDay(days.find((d) => !d.closed)?.day ?? null);
  }, [days, day]);

  const kg = estimateKg(service, items);
  const count = Object.values(items).reduce((a, b) => a + b, 0);
  const rate = services.data?.find((s) => s.code === service)?.rate_per_kg;
  const bill = rate != null && settings.data ? priceOrder({ service, kg, ratePerKg: Number(rate), settings: settings.data }) : null;

  async function submit() {
    setError(null);
    if (!day) return setError('Choose a pickup day.');
    if (!count) return setError('Add at least one item so we know what to bring.');
    if (!address.trim()) return setError('Add the pickup address.');
    setBusy(true);
    const res = await bookOrder({
      service,
      date: day,
      slot,
      address,
      items: Object.entries(items).filter(([, q]) => q > 0).map(([name, qty]) => ({ name, qty })),
      crates,
      fragile: fragile === 'yes',
      fragileNote: fragile === 'yes' ? fragileNote : undefined,
      estKg: kg,
    });
    setBusy(false);
    if (!res.ok || !res.order) return setError(res.message);
    refreshProfile();
    setItems({});
    router.replace({ pathname: '/order/[id]', params: { id: res.order.id } });
  }

  return (
    <Screen>
      <Text variant="title">Book a pickup</Text>

      <Card>
        <Text variant="label" muted>What needs washing</Text>
        <Chips options={SERVICE_KEYS.map((k) => ({ key: k, label: SERVICES[k].name }))} value={service} onChange={(k) => { setService(k); setItems({}); }} />
        <Text variant="small" muted>{SERVICES[service].blurb}</Text>
        <View>
          {SERVICES[service].items.map(([name]) => (
            <Counter key={name} label={name} value={items[name] ?? 0} onChange={(n) => setItems((x) => ({ ...x, [name]: n }))} />
          ))}
        </View>
      </Card>

      <Card>
        <Text variant="label" muted>When</Text>
        <Chips
          options={days.map((d) => ({ key: d.day, label: d.closed ? `${dayLabel(d.day)} (closed)` : dayLabel(d.day), disabled: !!d.closed }))}
          value={day}
          onChange={setDay}
        />
        <Chips
          options={[
            { key: 'morning' as Slot, label: settings.data?.morning_slot ?? 'Morning' },
            { key: 'evening' as Slot, label: settings.data?.evening_slot ?? 'Evening' },
          ]}
          value={slot}
          onChange={setSlot}
        />
        {settings.data ? (
          <Text variant="small" muted>{`Back to you ${settings.data.turnaround_min_hours} to ${settings.data.turnaround_max_hours} hours after pickup.`}</Text>
        ) : null}
      </Card>

      <Card>
        <Text variant="label" muted>Crates and care</Text>
        <Counter label="Crates" value={crates} min={1} max={4} onChange={setCrates} />
        <Text>Anything fragile or precious?</Text>
        <Chips options={[{ key: 'no' as const, label: 'No' }, { key: 'yes' as const, label: 'Yes' }]} value={fragile} onChange={setFragile} />
        {fragile === 'yes' ? <Field label="Tell us what to take care with" value={fragileNote} onChangeText={setFragileNote} placeholder="Glass lid, old brass lamp" /> : null}
      </Card>

      <Card>
        <Field label="Pickup address" value={address} onChangeText={setAddress} multiline placeholder="House, street, area" />
        {areas.data?.length ? (
          <Text variant="small" muted>{`We pick up in ${areas.data.map((a) => a.name).join(', ')}.`}</Text>
        ) : null}
      </Card>

      <Card flat>
        <Text variant="heading">Estimate</Text>
        <Line label="Items" value={String(count)} />
        <Line label="About" value={`${kg.toFixed(1)} kg`} />
        {bill ? <Line label="Without a plan" value={inr(bill.total)} /> : null}
        <Text variant="small" muted>
          {SERVICES[service].inPlan
            ? 'Plan holders pay nothing for this up to their daily kg. The partner weighs the crate at your door.'
            : 'Charged by weight. The partner weighs the crate at your door.'}
        </Text>
      </Card>

      {error ? <Notice tone="danger" text={error} /> : null}
      <Button title="Book pickup" icon="checkmark" loading={busy} onPress={submit} />
      <View style={{ height: space.lg }} />
    </Screen>
  );
}
