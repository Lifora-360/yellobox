import { buyPlanOnline, dayLabel, inr, refreshAll } from '@yellobox/core';
import { Button, Choice, Empty, LoadError, Notice, Scene, Screen, Section, Loading, Text, type Message } from '@yellobox/ui';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { PlanUsage, usePlan } from '../../../plan';

export default function Plans() {
  const p = usePlan();
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Message | null>(null);

  // Coming back from the payment page: look for the new plan.
  const reload = useRef(p.refresh);
  reload.current = p.refresh;
  useEffect(() => {
    const s = AppState.addEventListener('change', (st) => {
      if (st === 'active') reload.current();
    });
    return () => s.remove();
  }, []);

  const pick = p.plans.find((x) => x.code === (chosen ?? p.sub?.plan_code)) ?? null;
  const names = new Map(p.plans.map((x) => [x.code, x.name]));

  async function buy() {
    if (!pick) return;
    setBusy(true);
    setMsg(null);
    const r = await buyPlanOnline(pick.code);
    setBusy(false);
    if (r.ok && r.url) {
      setMsg({ ok: true, text: 'Finish the payment on the Razorpay page. Your plan shows here as soon as it’s paid.' });
      Linking.openURL(r.url);
    } else setMsg({ ok: false, text: r.message });
  }

  const footer = p.guest ? (
    <Button title="Sign in to get a plan" onPress={() => router.push('/me')} />
  ) : pick ? (
    <Button title={`${p.sub ? 'Add 30 days' : 'Buy'}: ${pick.name}, ${inr(pick.price_inr)}`} loading={busy} onPress={buy} />
  ) : p.plans.length ? (
    <Button title="Choose a plan" disabled />
  ) : null;

  return (
    <Screen title={p.plan ? 'Your plan' : 'Plans'} subtitle={p.plan ? undefined : 'A pickup every day for 30 days, for one price.'} onRefresh={refreshAll} footer={footer} busy={busy && 'Opening the payment page'} message={msg} onMessageClose={() => setMsg(null)}>
      <PlanUsage p={p} />
      {p.next ? <Notice tone="success" text={`${names.get(p.next.plan_code) ?? 'Your next plan'} is paid. It runs ${dayLabel(p.next.starts_on)} to ${dayLabel(p.next.ends_on)}.`} /> : null}
      {p.guest ? <Notice text="Plans need an account. Sign in with Google to get one." /> : null}
      {p.error ? <LoadError text={p.error} onRetry={p.refresh} /> : null}
      {!p.ready && !p.error ? <Loading /> : null}
      {p.ready && !p.plans.length ? <Empty art={<Scene kind="calendar" size={150} />} title="No plans yet" body="Pay by weight for now. Plans show here when the station adds them." /> : null}

      {p.plans.length ? (
        <Section title={p.plan ? 'Add another 30 days' : undefined} note={p.plan ? 'The new days start when your current plan ends.' : undefined}>
          {p.plans.map((x) => (
            <Choice
              key={x.code}
              title={x.name}
              body={`${x.people}, up to ${x.kg_per_day} kg a day`}
              right={inr(x.price_inr)}
              on={pick?.code === x.code}
              onPress={() => setChosen(x.code)}>
              {pick?.code === x.code ? (
                <Text style={{ paddingLeft: 36 }}>{`${x.perk}. ${x.pickups_per_day} pickup${x.pickups_per_day > 1 ? 's' : ''} a day, about ${inr(x.price_inr / 30)} a day.`}</Text>
              ) : null}
            </Choice>
          ))}
          <Text variant="small" muted>You can also pay at the station by cash or UPI, and the staff start your plan.</Text>
        </Section>
      ) : null}
    </Screen>
  );
}
