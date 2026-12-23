import { fetchPlans, goBack, inr, staffSellPlan, toE164, useQuery } from '@yellobox/core';
import { Button, Card, Choice, Field, LoadError, Screen, Section, Segmented, Skeleton, type Message } from '@yellobox/ui';
import { useState } from 'react';

type Method = 'cash' | 'upi' | 'card';

/** Start a customer's plan after taking the money at the counter. Any staff level. */
export default function SellPlan() {
  const plans = useQuery(fetchPlans, []);
  const [phone, setPhone] = useState('');
  const [plan, setPlan] = useState<string | null>(null);
  const [method, setMethod] = useState<Method>('cash');
  const [msg, setMsg] = useState<Message | null>(null);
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
    <Screen
      title="Sell a plan"
      subtitle="Take the payment first, then start the plan here. The customer sees it in their app straight away."
      onBack={() => goBack()}
      message={msg}
      onMessageClose={() => setMsg(null)}
      footer={<Button title={chosen ? `Start ${chosen.name} plan` : 'Start plan'} loading={busy} onPress={sell} />}>
      <Card>
        <Field label="Customer’s mobile number" keyboardType="number-pad" maxLength={16} value={phone} onChangeText={setPhone} placeholder="Type 10 digits" hint="For example 98765 43210" />
      </Card>
      <Section title="Which plan?" note="GST is added to these prices when it’s switched on in Prices, plans and GST.">
        {plans.error ? <LoadError text={plans.error} onRetry={plans.refresh} /> : null}
        {plans.loading && !plans.data ? <Skeleton /> : null}
        {(plans.data ?? []).map((p) => (
          <Choice key={p.code} title={p.name} body={`${p.people}, ${Number(p.kg_per_day)} kg a day for 30 days`} right={inr(p.price_inr)} on={plan === p.code} onPress={() => setPlan(p.code)} />
        ))}
      </Section>
      <Section title="Paid by">
        <Segmented<Method> options={[{ key: 'cash', label: 'Cash' }, { key: 'upi', label: 'UPI' }, { key: 'card', label: 'Card' }]} value={method} onChange={setMethod} />
      </Section>
    </Screen>
  );
}
