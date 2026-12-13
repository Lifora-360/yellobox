import { SERVICES, dayLabel, fetchCustomerPlanReport, fetchPartnerReport, fetchReport, inr, isoDay, prettyPhone, round1, useQuery, type CustomerPlanRow, type PartnerRow, type ServiceCode, goBack, refreshAll } from '@yellobox/core';
import { Button, Card, Chips, Field, Pill, Screen, Text, space, type Tone } from '@yellobox/ui';
import { useState } from 'react';
import { View } from 'react-native';

type Range = 'today' | 'week' | 'month' | 'last_month' | 'year';
const RANGES: { key: Range; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: '7 days' },
  { key: 'month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'year', label: '12 months' },
];
type View_ = 'overview' | 'customers' | 'partners';
const VIEWS: { key: View_; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'customers', label: 'Customers' },
  { key: 'partners', label: 'Partners' },
];

function bounds(r: Range): [string, string] {
  const today = isoDay(new Date());
  const [y, m] = today.split('-').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (r === 'today') return [today, today];
  if (r === 'week') return [isoDay(new Date(Date.now() - 6 * 864e5)), today];
  if (r === 'year') return [`${m === 12 ? y : y - 1}-${pad(m === 12 ? 1 : m + 1)}-01`, today];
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

/** Orders, kg and money for a period; customer plans; partner work and feedback. Owner and managers. */
export default function Reports() {
  const [view, setView] = useState<View_>('overview');
  const [range, setRange] = useState<Range>('month');
  const [from, to] = bounds(range);

  return (
    <Screen onRefresh={refreshAll}>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => goBack()} />
      <Text variant="title">Reports</Text>
      <Chips options={VIEWS} value={view} onChange={setView} />
      {view !== 'customers' ? (
        <>
          <Chips options={RANGES} value={range} onChange={setRange} />
          <Text variant="small" muted>{from === to ? from : `${from} to ${to}`}{view === 'overview' ? ' · orders by pickup day, money by payment day' : ''}</Text>
        </>
      ) : null}
      {view === 'overview' ? <Overview from={from} to={to} /> : view === 'customers' ? <Customers /> : <Partners from={from} to={to} defaultGroup={range === 'year' ? 'month' : 'day'} />}
    </Screen>
  );
}

function Overview({ from, to }: { from: string; to: string }) {
  const r = useQuery(() => fetchReport(from, to), [from, to]);
  const d = r.data;
  if (r.error) return <Text muted>{r.error}</Text>;
  if (!d) return null;
  return (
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
          <Pair key={c} label={SERVICES[c].name} value={String(d.by_service[c] ?? 0)} />
        ))}
        <Pair label="Walk-in" value={String(d.walk_in)} />
        <Pair label="Cancelled" value={String(d.cancelled)} />
        <Pair label="Seal problems" value={String(d.flagged)} />
        <Pair label="GST collected" value={inr(Number(d.gst))} />
      </Card>
    </>
  );
}

function Pair({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
      <Text muted style={{ flexShrink: 1 }}>{label}</Text>
      <Text variant="strong">{value}</Text>
    </View>
  );
}

const STATUS: Record<CustomerPlanRow['status'], { label: string; tone: Tone }> = {
  active: { label: 'Active', tone: 'success' },
  ending: { label: 'Renew soon', tone: 'accent' },
  ended: { label: 'Ended, not renewed', tone: 'danger' },
  renewed: { label: 'Renewed', tone: 'info' },
};

/** Customer-wise: who has which plan, how much they used, what is left, when they subscribed and renew. */
function Customers() {
  const r = useQuery(fetchCustomerPlanReport, []);
  const [search, setSearch] = useState('');
  const [only, setOnly] = useState<'all' | 'renew'>('all');
  const term = search.trim().toLowerCase();
  const rows = (r.data ?? []).filter(
    (c) =>
      (only === 'all' || c.status === 'ending' || c.status === 'ended') &&
      (!term || (c.name ?? '').toLowerCase().includes(term) || (c.phone ?? '').includes(term.replace(/\D/g, '') || '~') || (c.email ?? '').toLowerCase().includes(term)),
  );
  const due = (r.data ?? []).filter((c) => c.status === 'ending' || c.status === 'ended').length;
  return (
    <>
      <Text variant="small" muted>Customers with a plan running now or ended in the last 60 days. Use is counted from orders in the current plan period.</Text>
      <Chips options={[{ key: 'all', label: `All  ${r.data?.length ?? 0}` }, { key: 'renew', label: `To renew  ${due}` }]} value={only} onChange={setOnly} />
      <Field label="Search" value={search} onChangeText={setSearch} placeholder="Name, mobile or Gmail" />
      {r.error ? <Text muted>{r.error}</Text> : null}
      {!r.loading && !rows.length ? <Text muted>No customers here.</Text> : null}
      {rows.map((c) => (
        <Card key={c.customer_id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Text variant="heading">{c.name ?? c.email ?? prettyPhone(c.phone)}</Text>
              <Text variant="small" muted>{[prettyPhone(c.phone), c.email].filter(Boolean).join(' · ')}</Text>
            </View>
            <Pill label={STATUS[c.status].label} tone={STATUS[c.status].tone} />
          </View>
          <Pair label="Plan" value={`${c.plan} · ${round1(Number(c.kg_per_day))} kg a day`} />
          <Pair label="Subscribed" value={`${dayLabel(c.first_subscribed)}`} />
          <Pair label="This plan" value={`${dayLabel(c.starts_on)} to ${dayLabel(c.ends_on)}`} />
          <Pair label="Used" value={`${c.pickups} pickup${c.pickups === 1 ? '' : 's'} · ${round1(Number(c.kg_used))} kg`} />
          <Pair label="Balance" value={c.days_left > 0 ? `${c.days_left} of ${c.days_total} days · up to ${round1(Number(c.kg_left))} kg` : 'Plan ended'} />
          <Pair label={c.renewed_until ? 'Renewed until' : 'Renew on'} value={dayLabel(c.renewed_until ?? c.renew_on)} />
        </Card>
      ))}
    </>
  );
}

/** Partner-wise: jobs waiting now, pickups and deliveries by day or month, and customer feedback on them. */
function Partners({ from, to, defaultGroup }: { from: string; to: string; defaultGroup: 'day' | 'month' }) {
  const [group, setGroup] = useState<'day' | 'month'>(defaultGroup);
  const r = useQuery(() => fetchPartnerReport(from, to, group), [from, to, group]);
  const [open, setOpen] = useState<string | null>(null);
  const label = (p: string) => (group === 'month' ? new Date(p + '-01T00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : dayLabel(p));
  return (
    <>
      <Chips options={[{ key: 'day', label: 'Day-wise' }, { key: 'month', label: 'Month-wise' }]} value={group} onChange={setGroup} />
      {r.error ? <Text muted>{r.error}</Text> : null}
      {!r.loading && !(r.data ?? []).length ? <Text muted>No partners yet.</Text> : null}
      {(r.data ?? []).map((p: PartnerRow) => {
        const pending = p.pending_pickups + p.to_station + p.pending_deliveries;
        const isOpen = open === p.partner_id;
        return (
          <Card key={p.partner_id} style={{ opacity: p.active ? 1 : 0.6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
              <View style={{ flex: 1 }}>
                <Text variant="heading">{p.name ?? 'Partner'}</Text>
                <Text variant="small" muted>{[prettyPhone(p.phone), p.active ? null : 'Switched off'].filter(Boolean).join(' · ')}</Text>
              </View>
              {p.complaints ? <Pill label={`${p.complaints} complaint${p.complaints > 1 ? 's' : ''}`} tone="danger" /> : null}
            </View>
            <Pair label="Pending now" value={pending ? `${p.pending_pickups} pickup · ${p.to_station} to station · ${p.pending_deliveries} delivery` : 'Nothing pending'} />
            <Pair label="Picked up" value={String(p.pickups)} />
            <Pair label="Delivered" value={String(p.deliveries)} />
            <Pair label="Customer rating" value={p.ratings ? `${p.rating} ★ from ${p.ratings}` : 'No ratings yet'} />
            <Button title={isOpen ? 'Hide details' : group === 'month' ? 'Month by month and feedback' : 'Day by day and feedback'} kind="secondary" small onPress={() => setOpen(isOpen ? null : p.partner_id)} />
            {isOpen ? (
              <View style={{ gap: space.sm }}>
                {p.periods.length ? (
                  <>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text variant="label" muted>{group === 'month' ? 'Month' : 'Day'}</Text>
                      <Text variant="label" muted>Pickups · Deliveries</Text>
                    </View>
                    {p.periods.map((x) => <Pair key={x.period} label={label(x.period)} value={`${x.pickups} · ${x.deliveries}`} />)}
                  </>
                ) : (
                  <Text muted>No pickups or deliveries in this period.</Text>
                )}
                <Text variant="label" muted>Feedback and complaints</Text>
                {p.feedback.length ? (
                  p.feedback.map((f) => (
                    <View key={f.id} style={{ gap: 2 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
                        <Text variant="strong" style={{ flex: 1 }}>{`${f.code} · ${'★'.repeat(f.rating)}`}</Text>
                        <Pill label={f.complaint ? (f.resolved ? 'Complaint, dealt with' : 'Complaint') : 'Feedback'} tone={f.complaint && !f.resolved ? 'danger' : 'neutral'} />
                      </View>
                      {f.comment ? <Text>{f.comment}</Text> : null}
                      <Text variant="small" muted>{[f.customer, `${f.leg === 'both' ? 'pickup and delivery' : f.leg} by this partner`, f.about !== 'overall' ? `about ${f.about === 'station' ? 'washing' : f.about}` : null, dayLabel(f.at.slice(0, 10))].filter(Boolean).join(' · ')}</Text>
                    </View>
                  ))
                ) : (
                  <Text muted>No comments or complaints in this period.</Text>
                )}
              </View>
            ) : null}
          </Card>
        );
      })}
    </>
  );
}
