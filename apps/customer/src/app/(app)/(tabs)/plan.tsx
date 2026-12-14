import { buyPlanOnline, dayLabel, fetchMySubscriptions, fetchPlans, inr, useAuth, useQuery, type Plan, refreshAll } from '@yellobox/core';
import { Button, Card, Empty, Notice, Pill, Screen, Text, space } from '@yellobox/ui';
import { useEffect, useState } from 'react';
import { AppState, Linking, View } from 'react-native';

export default function Plans() {
  const { profile } = useAuth();
  const plans = useQuery(fetchPlans, []);
  const subs = useQuery(fetchMySubscriptions, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Coming back from the payment page: look for the new plan.
  useEffect(() => {
    const s = AppState.addEventListener('change', (st) => {
      if (st === 'active') subs.refresh();
    });
    return () => s.remove();
  }, [subs.refresh]);

  const names = new Map((plans.data ?? []).map((p) => [p.code, p.name]));
  const current = subs.data ?? [];
  const guest = profile?.role === 'guest';

  async function buy(p: Plan) {
    setBusy(p.code);
    setMsg(null);
    const r = await buyPlanOnline(p.code);
    setBusy(null);
    if (r.ok && r.url) {
      setMsg({ ok: true, text: 'Finish the payment on the Razorpay page. Your plan shows here as soon as it’s paid.' });
      Linking.openURL(r.url);
    } else {
      setMsg({ ok: false, text: r.message });
    }
  }

  return (
    <Screen onRefresh={refreshAll}>
      <Text variant="title">Plans</Text>
      {msg ? <Notice tone={msg.ok ? 'info' : 'danger'} text={msg.text} /> : null}

      {current.length ? (
        <Card>
          <Text variant="heading">Your plan</Text>
          {current.map((s) => (
            <View key={s.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
              <Text style={{ flex: 1 }}>{`${names.get(s.plan_code) ?? s.plan_code}: ${dayLabel(s.starts_on)} to ${dayLabel(s.ends_on)}`}</Text>
              <Pill label={s.starts_on > new Date().toISOString().slice(0, 10) ? 'Next' : s.status === 'paused' ? 'Paused' : 'Active'} tone="success" />
            </View>
          ))}
        </Card>
      ) : null}

      <Text muted>30 days of pickups. Buying again adds 30 days after your current plan ends.</Text>
      {guest ? <Notice text="Sign out and sign in with Google (Me tab) to buy a plan." /> : null}
      {plans.error ? <Text muted>{plans.error}</Text> : null}
      {!plans.loading && !plans.data?.length ? <Empty icon="pricetag-outline" title="No plans yet" /> : null}
      {(plans.data ?? []).map((p) => (
        <Card key={p.code}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Text variant="heading">{p.name}</Text>
              <Text variant="small" muted>{`${p.people} · ${p.kg_per_day} kg a day · ${p.pickups_per_day} pickup${p.pickups_per_day > 1 ? 's' : ''} a day`}</Text>
            </View>
            <Text variant="title">{inr(p.price_inr)}</Text>
          </View>
          <Text>{p.perk}</Text>
          {!guest ? <Button title={current.length ? 'Add 30 days' : 'Buy this plan'} small loading={busy === p.code} disabled={!!busy} onPress={() => buy(p)} /> : null}
        </Card>
      ))}
      <Text variant="small" muted>You can also pay at the station by cash or UPI, and the staff will start your plan.</Text>
    </Screen>
  );
}
