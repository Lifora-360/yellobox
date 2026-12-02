import { fetchPlans, inr, staffSellPlan, toE164, useQuery } from '@yellobox/core';
import { Button, Card, Chips, Field, Notice, Screen, Text } from '@yellobox/ui';
import { router } from 'expo-router';
import { useState } from 'react';

type Method = 'cash' | 'upi' | 'card';

/** Start a customer's plan after taking the money at the counter. Any staff level. */
export default function SellPlan() {
  const plans = useQuery(fetchPlans, []);
  const [phone, setPhone] = useState('');
  const [plan, setPlan] = useState<string | null>(null);
  const [method, setMethod] = useState<Method>('cash');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const chosen = (plans.data ?? []).find((p) => p.code === plan);

  async function sell() {
    const e164 = toE164(phone);
    if (!e164) return setMsg({ ok: false, text: 'Enter the customer’s 10-digit mobile number.' });
    if (!plan) return setMsg({ ok: false, text: 'Choose a plan.' });
    setBusy(true);
    const r = await staffSellPlan(e164, plan, method);
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) {
      setPhone('');
      setPlan(null);
    }
  }

  return (
    <Screen>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
      <Text variant="title">Sell a plan</Text>
      <Text muted>Take the payment first, then start the plan here. The customer sees it in their app straight away.</Text>
      {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}
      <Card>
        <Field label="Customer’s mobile number" keyboardType="number-pad" maxLength={14} value={phone} onChangeText={setPhone} placeholder="Type 10 digits" hint="For example 98765 43210" />
        <Text variant="small" muted>Plan</Text>
        <Chips options={(plans.data ?? []).map((p) => ({ key: p.code, label: `${p.name} ${inr(p.price_inr)}` }))} value={plan} onChange={setPlan} />
        <Text variant="small" muted>Paid by</Text>
        <Chips<Method> options={[{ key: 'cash', label: 'Cash' }, { key: 'upi', label: 'UPI' }, { key: 'card', label: 'Card' }]} value={method} onChange={setMethod} />
        <Button title={chosen ? `Start ${chosen.name} plan` : 'Start plan'} icon="checkmark-circle-outline" loading={busy} onPress={sell} />
      </Card>
      <Text variant="small" muted>GST is added to the price when it’s switched on in Prices, plans and GST.</Text>
    </Screen>
  );
}
