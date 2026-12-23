import { SERVICES, fetchServices, fetchSettings, goBack, supabase, timeLabel, useAuth, useQuery, type Plan, type Settings } from '@yellobox/core';
import { Button, Card, Field, IconButton, Screen, Section, Skeleton, Text, Toggle, space, type Message } from '@yellobox/ui';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

const NUM_KEYS = ['gst_rate', 'extra_kg_rate', 'min_kg', 'turnaround_min_hours', 'turnaround_max_hours', 'express_fee'] as const;
type NumKey = (typeof NUM_KEYS)[number];
const NUM_LABEL: Record<NumKey, string> = {
  gst_rate: 'GST rate',
  extra_kg_rate: 'Extra weight over a plan',
  min_kg: 'Smallest one-off order',
  turnaround_min_hours: 'Back from',
  turnaround_max_hours: 'Back by',
  express_fee: 'Express fee',
};
const num = (s: string) => (s.trim() === '' || isNaN(Number(s)) ? null : Number(s));

/** A time that moves half an hour at a tap, between 5 AM and 11 PM. */
function TimeStep({ label, value, onChange }: { label: string; value: string; onChange: (t: string) => void }) {
  const min = Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  const go = (d: number) => {
    const m = Math.min(23 * 60, Math.max(5 * 60, min + d));
    onChange(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text variant="strong" style={{ flex: 1 }}>{label}</Text>
      <IconButton plain icon="remove" label={`${label} earlier`} onPress={() => go(-30)} />
      <Text variant="heading" style={{ minWidth: 92, textAlign: 'center' }}>{timeLabel(value)}</Text>
      <IconButton plain icon="add" label={`${label} later`} onPress={() => go(30)} />
    </View>
  );
}

/** Per kg rates, plan prices, GST and station rules. Owner only. */
export default function Prices() {
  const { profile } = useAuth();
  const station = profile?.station_id ?? '';
  const services = useQuery(fetchServices, []);
  const plans = useQuery(() => supabase.from('plans').select('*').order('price_inr').returns<Plan[]>(), []);
  const settings = useQuery(() => fetchSettings(station), [station]);
  const [rates, setRates] = useState<Record<string, string>>({});
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [s, setS] = useState<Settings | null>(null);
  const [nums, setNums] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setRates(Object.fromEntries((services.data ?? []).map((x) => [x.code, String(x.rate_per_kg)]))), [services.data]);
  useEffect(() => setPrices(Object.fromEntries((plans.data ?? []).map((p) => [p.code, String(p.price_inr)]))), [plans.data]);
  useEffect(() => {
    setS(settings.data);
    if (settings.data) setNums(Object.fromEntries(NUM_KEYS.map((k) => [k, String(settings.data![k])])));
  }, [settings.data]);

  async function save() {
    if (!s) return;
    setBusy(true);
    const errors: string[] = [];
    for (const x of services.data ?? []) {
      const v = num(rates[x.code] ?? '');
      if (v == null || v < 0) errors.push(`Rate for ${x.name}`);
      else if (v !== Number(x.rate_per_kg)) {
        const { error } = await supabase.from('services').update({ rate_per_kg: v }).eq('station_id', station).eq('code', x.code);
        if (error) errors.push(error.message);
      }
    }
    for (const p of plans.data ?? []) {
      const v = num(prices[p.code] ?? '');
      if (v == null || v < 0) errors.push(`Price for ${p.name}`);
      else if (v !== p.price_inr) {
        const { error } = await supabase.from('plans').update({ price_inr: Math.round(v) }).eq('code', p.code);
        if (error) errors.push(error.message);
      }
    }
    const { station_id: _id, ...rest } = s;
    for (const k of NUM_KEYS) {
      const v = num(nums[k] ?? '');
      if (v == null || v < 0) errors.push(NUM_LABEL[k]);
      else (rest as Record<string, unknown>)[k] = v;
    }
    const { error } = await supabase.from('station_settings').update(rest).eq('station_id', station);
    if (error) errors.push(error.message);
    setBusy(false);
    setMsg(errors.length ? { ok: false, text: `Check these and save again: ${errors.join(', ')}` } : { ok: true, text: 'Saved. New bookings use these prices.' });
    services.refresh();
    plans.refresh();
    settings.refresh();
  }

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((cur) => (cur ? { ...cur, [k]: v } : cur));
  const numField = (k: NumKey, unit: string) => (
    <Field label={NUM_LABEL[k]} unit={unit} keyboardType="decimal-pad" value={nums[k] ?? ''} onChangeText={(v) => setNums((n) => ({ ...n, [k]: v }))} />
  );

  return (
    <Screen
      title="Prices, plans and GST"
      subtitle="Changes apply to new bookings once you save."
      onBack={() => goBack()}
      message={msg}
      onMessageClose={() => setMsg(null)}
      footer={<Button title="Save all" loading={busy} disabled={!s} onPress={save} />}>
      {!s ? <Skeleton rows={4} height={140} /> : null}

      <Section title="Price per kg">
        <Card>
          {(services.data ?? []).map((x) => (
            <Field key={x.code} label={SERVICES[x.code]?.name ?? x.name} unit="₹ per kg" keyboardType="decimal-pad" value={rates[x.code] ?? ''} onChangeText={(v) => setRates((r) => ({ ...r, [x.code]: v }))} />
          ))}
        </Card>
      </Section>

      <Section title="Plans">
        <Card>
          {(plans.data ?? []).map((p) => (
            <Field key={p.code} label={p.name} unit="₹ for 30 days" keyboardType="number-pad" value={prices[p.code] ?? ''} onChangeText={(v) => setPrices((r) => ({ ...r, [p.code]: v }))} />
          ))}
          {s ? numField('extra_kg_rate', '₹ per kg') : null}
        </Card>
      </Section>

      {s ? (
        <>
          <Section title="GST">
            <Card>
              <Toggle label="Add GST to prices" value={s.gst_enabled} onChange={(v) => set('gst_enabled', v)} />
              {s.gst_enabled ? (
                <>
                  {numField('gst_rate', '%')}
                  <Field label="GSTIN" value={s.gstin ?? ''} autoCapitalize="characters" onChangeText={(v) => set('gstin', v.trim() || null)} />
                </>
              ) : null}
            </Card>
          </Section>
          <Section title="One-off orders">
            <Card>
              {numField('min_kg', 'kg')}
              {numField('express_fee', '₹')}
              <View style={{ flexDirection: 'row', gap: space.md }}>
                <View style={{ flex: 1 }}>{numField('turnaround_min_hours', 'hours')}</View>
                <View style={{ flex: 1 }}>{numField('turnaround_max_hours', 'hours')}</View>
              </View>
            </Card>
          </Section>
          <Section title="Pickup hours">
            <Card style={{ gap: space.sm }}>
              <TimeStep label="First pickup" value={(s.open_time ?? '07:00').slice(0, 5)} onChange={(v) => set('open_time', v)} />
              <TimeStep label="Last pickup" value={(s.close_time ?? '19:00').slice(0, 5)} onChange={(v) => set('close_time', v)} />
            </Card>
          </Section>
          <Section title="Morning and evening names" note="From before exact pickup times. Customers no longer see these.">
            <Card>
              <Field label="Morning slot" value={s.morning_slot} onChangeText={(v) => set('morning_slot', v)} placeholder="7 to 10 AM" />
              <Field label="Evening slot" value={s.evening_slot} onChangeText={(v) => set('evening_slot', v)} placeholder="5 to 8 PM" />
            </Card>
          </Section>
        </>
      ) : null}
    </Screen>
  );
}
