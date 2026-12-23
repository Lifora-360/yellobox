import { SERVICES, dayLabel, fetchCustomerPlanReport, fetchPartnerReport, fetchReport, goBack, inr, isoDay, prettyPhone, refreshAll, round1, useQuery, type CustomerPlanRow, type PartnerRow, type ServiceCode } from '@yellobox/core';
import { Button, Card, Chips, Crate, Empty, Gauge, Line, LoadError, Pill, Rating, Screen, SearchField, Section, Segmented, Skeleton, Text, brand, space, useTheme, type Tone } from '@yellobox/ui';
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

/** "1 Dec", with the year only when it isn't this one. */
const short = (iso: string) => {
  const d = new Date(iso + 'T00:00');
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};
const plural = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/** Orders, kg and money for a period; customer plans; partner work and feedback. Owner and managers. */
export default function Reports() {
  const [view, setView] = useState<View_>('overview');
  const [range, setRange] = useState<Range>('month');
  const [from, to] = bounds(range);

  return (
    <Screen title="Reports" onBack={() => goBack()} onRefresh={refreshAll}>
      <Segmented options={VIEWS} value={view} onChange={setView} />
      {view !== 'customers' ? (
        <View style={{ gap: space.sm }}>
          <Chips scroll options={RANGES} value={range} onChange={setRange} />
          <Text variant="small" muted>{from === to ? short(from) : `${short(from)} to ${short(to)}`}</Text>
        </View>
      ) : null}
      {view === 'overview' ? <Overview from={from} to={to} /> : view === 'customers' ? <Customers /> : <Partners key={range === 'year' ? 'y' : 'd'} from={from} to={to} defaultGroup={range === 'year' ? 'month' : 'day'} />}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ width: '50%', paddingVertical: space.sm }}>
      <Text variant="number">{value}</Text>
      <Text variant="small" muted>{label}</Text>
    </View>
  );
}

function Overview({ from, to }: { from: string; to: string }) {
  const t = useTheme();
  const r = useQuery(() => fetchReport(from, to), [from, to]);
  const d = r.data;
  if (r.error) return <LoadError text={r.error} onRetry={r.refresh} />;
  if (!d) return <Skeleton rows={3} height={130} />;
  const services = (Object.keys(SERVICES) as ServiceCode[]).map((c) => ({ c, n: Number(d.by_service[c] ?? 0) })).sort((a, b) => b.n - a.n);
  const most = Math.max(1, ...services.map((x) => x.n));
  return (
    <>
      <Crate>
        <View>
          <Text variant="strong" color={brand.ink}>Money in</Text>
          <Text variant="hero" color={brand.ink}>{inr(Number(d.revenue))}</Text>
          <Text color={brand.ink}>{`${plural(d.plans_sold, 'plan')} sold${Number(d.gst) ? `, with ${inr(Number(d.gst))} GST` : ''}`}</Text>
        </View>
      </Crate>
      <Card style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 0 }}>
        <Stat label="Orders" value={String(d.orders)} />
        <Stat label="Delivered" value={String(d.delivered)} />
        <Stat label="Kg handled" value={String(round1(Number(d.kg)))} />
        <Stat label="Active plans now" value={String(d.active_plans)} />
      </Card>
      <Section title="Orders by service">
        <Card>
          {services.map(({ c, n }) => (
            <View key={c} style={{ gap: 6 }}>
              <Line label={SERVICES[c].name} value={String(n)} />
              <Gauge value={n / most} color={t.primary} track={t.surfaceAlt} />
            </View>
          ))}
        </Card>
      </Section>
      <Section title="Also in this period" note="Orders count on their pickup day, money on the day it was paid.">
        <Card style={{ gap: space.md }}>
          <Line label="Walk-in" value={String(d.walk_in)} />
          <Line label="Cancelled" value={String(d.cancelled)} />
          <Line label="Seal problems" value={String(d.flagged)} />
        </Card>
      </Section>
    </>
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
  const t = useTheme();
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
      <Text variant="small" muted>Customers with a plan now, or one that ended in the last 60 days.</Text>
      <Chips options={[{ key: 'all', label: 'All', count: r.data?.length ?? 0 }, { key: 'renew', label: 'To renew', count: due }]} value={only} onChange={setOnly} />
      <SearchField value={search} onChangeText={setSearch} placeholder="Name, mobile or Gmail" />
      {r.error ? <LoadError text={r.error} onRetry={r.refresh} /> : null}
      {r.loading && !r.data ? <Skeleton rows={3} height={150} /> : null}
      {!r.loading && !r.error && !rows.length ? <Empty title="No customers here" /> : null}
      {rows.map((c) => (
        <Card key={c.customer_id} style={{ gap: space.md }}>
          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.sm }}>
              <Text variant="heading">{c.name ?? c.email ?? prettyPhone(c.phone)}</Text>
              <Pill label={STATUS[c.status].label} tone={STATUS[c.status].tone} />
            </View>
            <Text variant="small" muted>{[c.phone ? prettyPhone(c.phone) : null, c.email].filter(Boolean).join('\n')}</Text>
          </View>
          <View style={{ gap: 6 }}>
            <Line label={`${c.plan}, ${round1(Number(c.kg_per_day))} kg a day`} value={c.days_left > 0 ? `${plural(c.days_left, 'day')} left` : 'Ended'} />
            <Gauge value={c.days_total ? 1 - c.days_left / c.days_total : 1} color={c.status === 'ended' ? t.danger : t.primary} track={t.surfaceAlt} />
          </View>
          <Line label="Used" value={`${round1(Number(c.kg_used))} kg in ${plural(c.pickups, 'pickup')}`} />
          {c.days_left > 0 ? <Line label="Still to use" value={`Up to ${round1(Number(c.kg_left))} kg`} /> : null}
          <Line label="This plan" value={`${short(c.starts_on)} to ${short(c.ends_on)}`} />
          <Line label={c.renewed_until ? 'Renewed until' : 'Renew on'} value={short(c.renewed_until ?? c.renew_on)} />
          <Line label="Customer since" value={short(c.first_subscribed)} />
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
      {r.error ? <LoadError text={r.error} onRetry={r.refresh} /> : null}
      {r.loading && !r.data ? <Skeleton rows={2} height={180} /> : null}
      {!r.loading && !r.error && !(r.data ?? []).length ? <Empty title="No partners yet" body="Add them from More, Partners." /> : null}
      {(r.data ?? []).map((p: PartnerRow) => {
        const pending = [
          p.pending_pickups ? plural(p.pending_pickups, 'pickup') : null,
          p.to_station ? `${p.to_station} to the station` : null,
          p.pending_deliveries ? plural(p.pending_deliveries, 'delivery', 'deliveries') : null,
        ].filter(Boolean).join(', ');
        const isOpen = open === p.partner_id;
        return (
          <Card key={p.partner_id} style={{ opacity: p.active ? 1 : 0.6, gap: space.md }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.sm }}>
              <View>
                <Text variant="heading">{p.name ?? 'Partner'}</Text>
                <Text variant="small" muted>{[p.phone ? prettyPhone(p.phone) : null, p.active ? null : 'switched off'].filter(Boolean).join(', ')}</Text>
              </View>
              {p.complaints ? <Pill label={plural(p.complaints, 'complaint')} tone="danger" /> : null}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              <Stat label="Picked up" value={String(p.pickups)} />
              <Stat label="Delivered" value={String(p.deliveries)} />
            </View>
            <Line label="Waiting now" value={pending || 'Nothing'} />
            <Line label="Customer rating" value={p.ratings ? `${p.rating} of 5, from ${p.ratings}` : 'No ratings yet'} />
            <Button title={isOpen ? 'Hide details' : 'Days, months and feedback'} kind="secondary" small onPress={() => setOpen(isOpen ? null : p.partner_id)} />
            {isOpen ? (
              <View style={{ gap: space.lg }}>
                <Segmented options={[{ key: 'day', label: 'By day' }, { key: 'month', label: 'By month' }]} value={group} onChange={setGroup} />
                {p.periods.length ? (
                  <View style={{ gap: space.sm }}>
                    {p.periods.map((x) => <Line key={x.period} label={label(x.period)} value={`${x.pickups} picked up, ${x.deliveries} delivered`} />)}
                  </View>
                ) : (
                  <Text muted>No pickups or deliveries in this period.</Text>
                )}
                <Text variant="heading">Feedback and complaints</Text>
                {p.feedback.length ? (
                  p.feedback.map((f) => (
                    <View key={f.id} style={{ gap: 4 }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.sm }}>
                        <Rating value={f.rating} size={17} />
                        {f.complaint ? <Pill label={f.resolved ? 'Complaint, dealt with' : 'Complaint'} tone={f.resolved ? 'neutral' : 'danger'} /> : null}
                      </View>
                      {f.comment ? <Text>{f.comment}</Text> : null}
                      <Text variant="small" muted>{[f.code, f.customer, `${f.leg === 'both' ? 'pickup and delivery' : f.leg} by this partner`, f.about !== 'overall' ? `about ${f.about === 'station' ? 'washing' : f.about}` : null, short(f.at.slice(0, 10))].filter(Boolean).join(', ')}</Text>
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
