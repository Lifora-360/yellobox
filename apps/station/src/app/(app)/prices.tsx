import { SERVICES, fetchServices, fetchSettings, inr, supabase, useAuth, useQuery, type Plan, type Settings } from '@yellobox/core';
import { Button, Card, Chips, Field, Notice, Screen, Text, space } from '@yellobox/ui';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

const NUM_KEYS = ['gst_rate', 'extra_kg_rate', 'min_kg', 'turnaround_min_hours', 'turnaround_max_hours', 'express_fee'] as const;
type NumKey = (typeof NUM_KEYS)[number];
const num = (s: string) => (s.trim() === '' || isNaN(Number(s)) ? null : Number(s));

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
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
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
      if (v == null || v < 0) errors.push(k.replace(/_/g, ' '));
      else (rest as Record<string, unknown>)[k] = v;
    }
    const { error } = await supabase.from('station_settings').update(rest).eq('station_id', station);
    if (error) errors.push(error.message);
    setBusy(false);
    setMsg(errors.length ? { ok: false, text: `Not saved: ${errors.join(', ')}` } : { ok: true, text: 'Saved. New bookings use these prices.' });
    services.refresh();
    plans.refresh();
    settings.refresh();
  }

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((cur) => (cur ? { ...cur, [k]: v } : cur));
  const numField = (label: string, k: NumKey) => (
    <Field label={label} keyboardType="decimal-pad" value={nums[k] ?? ''} onChangeText={(v) => setNums((n) => ({ ...n, [k]: v }))} />
  );

  return (
    <Screen>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
      <Text variant="title">Prices, plans and GST</Text>
      {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}

      <Card>
        <Text variant="heading">Per kg rates (₹)</Text>
        {(services.data ?? []).map((x) => (
          <Field key={x.code} label={SERVICES[x.code]?.name ?? x.name} keyboardType="decimal-pad" value={rates[x.code] ?? ''} onChangeText={(v) => setRates((r) => ({ ...r, [x.code]: v }))} />
        ))}
      </Card>

      <Card>
        <Text variant="heading">Plan prices for 30 days (₹)</Text>
        {(plans.data ?? []).map((p) => (
          <Field key={p.code} label={`${p.name} · now ${inr(p.price_inr)}`} keyboardType="number-pad" value={prices[p.code] ?? ''} onChangeText={(v) => setPrices((r) => ({ ...r, [p.code]: v }))} />
        ))}
      </Card>

      {s ? (
        <>
          <Card>
            <Text variant="heading">GST</Text>
            <Chips options={[{ key: 'off', label: 'GST off' }, { key: 'on', label: 'GST on' }]} value={s.gst_enabled ? 'on' : 'off'} onChange={(k) => set('gst_enabled', k === 'on')} />
            {s.gst_enabled ? (
              <>
                {numField('GST rate (%)', 'gst_rate')}
                <Field label="GSTIN" value={s.gstin ?? ''} autoCapitalize="characters" onChangeText={(v) => set('gstin', v.trim() || null)} />
              </>
            ) : null}
          </Card>
          <Card>
            <Text variant="heading">Rules</Text>
            {numField('Extra kg over a plan (₹ per kg)', 'extra_kg_rate')}
            {numField('Minimum kg for a one-off order', 'min_kg')}
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <View style={{ flex: 1 }}>{numField('Regular: back from (hours)', 'turnaround_min_hours')}</View>
              <View style={{ flex: 1 }}>{numField('to (hours)', 'turnaround_max_hours')}</View>
            </View>
            <Field label="Morning slot" value={s.morning_slot} onChangeText={(v) => set('morning_slot', v)} placeholder="7 to 10 AM" />
            <Field label="Evening slot" value={s.evening_slot} onChangeText={(v) => set('evening_slot', v)} placeholder="5 to 8 PM" />
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <View style={{ flex: 1 }}>
                <Field label="Pickups from" value={(s.open_time ?? '07:00').slice(0, 5)} onChangeText={(v) => set('open_time', v)} placeholder="07:00" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Last pickup" value={(s.close_time ?? '19:00').slice(0, 5)} onChangeText={(v) => set('close_time', v)} placeholder="19:00" />
              </View>
            </View>
            {numField('Express fee (₹)', 'express_fee')}
          </Card>
        </>
      ) : null}

      <Button title="Save all" icon="save-outline" loading={busy} onPress={save} />
    </Screen>
  );
}
