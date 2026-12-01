import { SERVICES, fetchReport, inr, isoDay, useQuery, type ServiceCode } from '@yellobox/core';
import { Button, Card, Chips, Screen, Text, space } from '@yellobox/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

type Range = 'today' | 'week' | 'month' | 'last_month';
const RANGES: { key: Range; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: '7 days' },
  { key: 'month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
];

function bounds(r: Range): [string, string] {
  const today = isoDay(new Date());
  const [y, m] = today.split('-').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (r === 'today') return [today, today];
  if (r === 'week') return [isoDay(new Date(Date.now() - 6 * 864e5)), today];
  if (r === 'month') return [`${y}-${pad(m)}-01`, today];
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  const last = new Date(Date.UTC(py, pm, 0)).getUTCDate();
  return [`${py}-${pad(pm)}-01`, `${py}-${pad(pm)}-${pad(last)}`];
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card style={{ flex: 1, minWidth: 140 }}>
      <Text variant="title">{value}</Text>
      <Text variant="small" muted>{label}</Text>
    </Card>
  );
}

/** Orders, kg and money for a period. Owner and managers. */
export default function Reports() {
  const [range, setRange] = useState<Range>('month');
  const [from, to] = bounds(range);
  const r = useQuery(() => fetchReport(from, to), [from, to]);
  const d = r.data;

  return (
    <Screen>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
      <Text variant="title">Reports</Text>
      <Chips options={RANGES} value={range} onChange={setRange} />
      <Text variant="small" muted>{from === to ? from : `${from} to ${to}`} · orders by pickup day, money by payment day</Text>
      {r.error ? <Text muted>{r.error}</Text> : null}
      {d ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
            <Stat label="Orders" value={String(d.orders)} />
            <Stat label="Delivered" value={String(d.delivered)} />
            <Stat label="Kg handled" value={String(Math.round(Number(d.kg) * 10) / 10)} />
            <Stat label="Money in" value={inr(Number(d.revenue))} />
            <Stat label="Plans sold" value={String(d.plans_sold)} />
            <Stat label="Active plans now" value={String(d.active_plans)} />
          </View>
          <Card>
            <Text variant="heading">Details</Text>
            {(Object.keys(SERVICES) as ServiceCode[]).map((c) => (
              <View key={c} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text>{SERVICES[c].name}</Text>
                <Text>{String(d.by_service[c] ?? 0)}</Text>
              </View>
            ))}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>Walk-in</Text><Text>{String(d.walk_in)}</Text></View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>Cancelled</Text><Text>{String(d.cancelled)}</Text></View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>Seal problems</Text><Text>{String(d.flagged)}</Text></View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>GST collected</Text><Text>{inr(Number(d.gst))}</Text></View>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
