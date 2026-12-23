import { SERVICES, fetchMyOrders, fetchMySubscriptions, fetchPlans, fetchSettings, inr, isoDay, round1, useAuth, useQuery, type Order, type Plan, type Subscription } from '@yellobox/core';
import { Button, Card, Scene, Text, WaterCrate, space, useTheme } from '@yellobox/ui';
import { router } from 'expo-router';
import { View } from 'react-native';

export type PlanState = {
  guest: boolean;
  ready: boolean;
  plan: Plan | null;
  sub: Subscription | null;
  next: Subscription | null;
  daysLeft: number;
  pickupsToday: number;
  kgToday: number;
  extraRate: number;
};

/** The plan that covers today, and how much of today's limit is used. */
export function usePlan(): PlanState & { orders: Order[] | null; subs: Subscription[]; plans: Plan[]; refresh: () => void; error: string | null } {
  const { profile } = useAuth();
  const subs = useQuery(fetchMySubscriptions, []);
  const plans = useQuery(fetchPlans, []);
  const orders = useQuery(fetchMyOrders, []);
  const settings = useQuery(() => fetchSettings(profile?.station_id ?? ''), [profile?.station_id]);

  const today = isoDay(new Date());
  const sub = (subs.data ?? []).find((s) => s.starts_on <= today && s.ends_on >= today && s.status === 'active') ?? null;
  const plan = sub ? ((plans.data ?? []).find((p) => p.code === sub.plan_code) ?? null) : null;
  const todays = (orders.data ?? []).filter((o) => o.pickup_date === today && o.stage !== 'cancelled' && SERVICES[o.service].inPlan);
  return {
    guest: profile?.role === 'guest',
    ready: !!subs.data && !!plans.data,
    plan,
    sub,
    next: (subs.data ?? []).find((s) => s.starts_on > today) ?? null,
    daysLeft: sub ? Math.round((new Date(sub.ends_on).getTime() - new Date(today).getTime()) / 864e5) + 1 : 0,
    pickupsToday: todays.length,
    kgToday: todays.reduce((a, o) => a + Number(o.weight_kg ?? o.est_kg ?? 0), 0),
    extraRate: Number(settings.data?.extra_kg_rate ?? 50),
    orders: orders.data,
    subs: subs.data ?? [],
    plans: plans.data ?? [],
    refresh: () => { subs.refresh(); plans.refresh(); orders.refresh(); },
    error: subs.error ?? plans.error,
  };
}

function Meter({ label, used, limit, unit }: { label: string; used: number; limit: number; unit?: string }) {
  const t = useTheme();
  const over = used > limit;
  return (
    <View style={{ flex: 1, gap: space.sm }}>
      <Text variant="small" muted>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <WaterCrate value={limit ? used / limit : 0} over={over} />
        <View style={{ flexShrink: 1 }}>
          <Text variant="number" color={over ? t.danger : t.text}>{String(round1(used))}</Text>
          <Text variant="small" muted>{`of ${round1(limit)}${unit ? ' ' + unit : ''}`}</Text>
        </View>
      </View>
    </View>
  );
}

/** Plan name, when it ends, and today's use against the limit. */
export function PlanUsage({ p, onHome }: { p: PlanState; onHome?: boolean }) {
  if (!p.plan || !p.sub) return null;
  const kgLimit = Number(p.plan.kg_per_day);
  const extraKg = Math.max(0, p.kgToday - kgLimit);
  const soon = p.daysLeft <= 5;
  const ends = new Date(p.sub.ends_on + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Text variant="heading">{`${p.plan.name} plan`}</Text>
          <Text muted>{`${p.daysLeft} day${p.daysLeft === 1 ? '' : 's'} left, ends ${ends}`}</Text>
        </View>
        <Scene kind="calendar" size={92} />
      </View>
      <View style={{ flexDirection: 'row', gap: space.xl }}>
        <Meter label="Weight today" used={p.kgToday} limit={kgLimit} unit="kg" />
        <Meter label="Pickups today" used={p.pickupsToday} limit={p.plan.pickups_per_day} />
      </View>
      {extraKg > 0 ? (
        <Text>{`${round1(extraKg)} kg over today’s limit. Extra weight is ${inr(p.extraRate)} per kg, about ${inr(extraKg * p.extraRate)}.`}</Text>
      ) : p.pickupsToday >= p.plan.pickups_per_day ? (
        <Text muted>Today’s pickups are used. Another one today is charged by weight.</Text>
      ) : null}
      {onHome && soon ? (
        p.next ? <Text muted>Your next plan is ready and starts when this one ends.</Text> : <Button title="Extend my plan" kind="secondary" small onPress={() => router.push('/plan')} />
      ) : null}
    </Card>
  );
}
