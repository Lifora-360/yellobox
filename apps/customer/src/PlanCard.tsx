import { SERVICES, dayLabel, fetchMyOrders, fetchMySubscriptions, fetchPlans, fetchSettings, inr, isoDay, round1, useAuth, useOrdersLive, useQuery } from '@yellobox/core';
import { Button, Card, Text, space, useTheme } from '@yellobox/ui';
import { router } from 'expo-router';
import { View } from 'react-native';

function Meter({ label, used, limit, unit }: { label: string; used: number; limit: number; unit: string }) {
  const t = useTheme();
  const over = used > limit;
  const pct = Math.min(1, limit ? used / limit : 0);
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text color={t.onPrimary}>{label}</Text>
        <Text variant="strong" color={over ? t.accent : t.onPrimary}>{`${round1(used)} of ${round1(limit)} ${unit}`}</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.2)' }}>
        <View style={{ height: 8, borderRadius: 4, width: `${pct * 100}%`, backgroundColor: over ? t.accent : t.onPrimary }} />
      </View>
    </View>
  );
}

/** The customer's plan on Home: name, today's limits and use, expiry, and what to do next. */
export function PlanCard() {
  const t = useTheme();
  const { profile } = useAuth();
  const subs = useQuery(fetchMySubscriptions, []);
  const plans = useQuery(fetchPlans, []);
  const orders = useQuery(fetchMyOrders, []);
  const settings = useQuery(() => fetchSettings(profile?.station_id ?? ''), [profile?.station_id]);
  useOrdersLive(orders.refresh);

  const today = isoDay(new Date());
  const current = (subs.data ?? []).find((s) => s.starts_on <= today && s.ends_on >= today && s.status === 'active');
  const later = (subs.data ?? []).filter((s) => s.starts_on > today);
  const plan = current ? (plans.data ?? []).find((p) => p.code === current.plan_code) : null;
  const guest = profile?.role === 'guest';

  const white = (s: string, v: 'title' | 'body' | 'small' | 'label' = 'body') => <Text variant={v} color={t.onPrimary}>{s}</Text>;

  if (guest || !current || !plan) {
    return (
      <Card style={{ backgroundColor: t.primary }}>
        {white(guest ? 'One-time pickup' : 'No active plan', 'label')}
        {white(guest ? 'Pay by weight, no account' : 'Pay by weight, or save with a plan', 'title')}
        {!guest && later.length ? white(`Your next plan starts ${dayLabel(later[0].starts_on)}.`) : null}
        {!guest && !later.length ? white('A plan covers daily pickups up to a set weight for 30 days.', 'small') : null}
        <Button title="Book a pickup" kind="accent" icon="add" onPress={() => router.push('/book')} />
        {!guest ? <Button title="See plans" kind="secondary" onPress={() => router.push('/plan')} /> : null}
      </Card>
    );
  }

  const todays = (orders.data ?? []).filter((o) => o.pickup_date === today && o.stage !== 'cancelled' && SERVICES[o.service].inPlan);
  const kgToday = todays.reduce((a, o) => a + Number(o.weight_kg ?? o.est_kg ?? 0), 0);
  const kgLimit = Number(plan.kg_per_day);
  const extraKg = Math.max(0, kgToday - kgLimit);
  const rate = Number(settings.data?.extra_kg_rate ?? 50);
  const daysLeft = Math.round((new Date(current.ends_on).getTime() - new Date(today).getTime()) / 864e5) + 1;
  const soon = daysLeft <= 5;

  return (
    <Card style={{ backgroundColor: t.primary }}>
      {white('Your plan', 'label')}
      {white(plan.name, 'title')}
      {white(`Valid till ${new Date(current.ends_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left`)}
      <View style={{ gap: space.sm }}>
        {white('Today', 'small')}
        <Meter label="Pickups" used={todays.length} limit={plan.pickups_per_day} unit="" />
        <Meter label="Weight" used={kgToday} limit={kgLimit} unit="kg" />
      </View>
      {extraKg > 0 ? white(`You're ${round1(extraKg)} kg over today's limit. Extra weight is ${inr(rate)} per kg, about ${inr(extraKg * rate)}.`) : null}
      {todays.length >= plan.pickups_per_day ? white('You’ve used today’s pickups. Another pickup today is charged by weight.', 'small') : null}
      {white('Weight is confirmed when the partner weighs your crate.', 'small')}
      <Button title="Book a pickup" kind="accent" icon="add" onPress={() => router.push('/book')} />
      {soon ? <Button title={later.length ? 'Next plan is ready' : 'Extend my plan'} kind="secondary" onPress={() => router.push('/plan')} /> : null}
    </Card>
  );
}
