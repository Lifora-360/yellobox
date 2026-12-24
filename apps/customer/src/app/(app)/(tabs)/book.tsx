import {
  SERVICES,
  ServicePicker,
  bookOrder,
  bookableDays,
  dayLabel,
  estimateKg,
  fetchClosures,
  fetchServiceAreas,
  fetchServices,
  fetchSettings,
  inr,
  isoDay,
  priceOrder,
  turnOnAlerts,
  round1,
  timeLabel,
  useAuth,
  useQuery,
  vesselsFor,
  type ServiceCode,
  type Speed,
} from '@yellobox/core';
import { Button, Card, Choice, Counter, Crate, Field, Group, Line, Notice, Row, Screen, Section, StepBar, Text, Toggle, brand, buzz, radius, space, useTheme } from '@yellobox/ui';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, View } from 'react-native';

import { usePlan } from '../../../plan';

/** Pickup times every hour between the station's first and last pickup. Today only shows times 30 minutes or more ahead. */
function pickupTimes(day: string | null, open = '07:00', close = '19:00') {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const now = new Date(Date.now() + (330 + new Date().getTimezoneOffset()) * 60_000);
  const earliest = day === isoDay(new Date()) ? now.getHours() * 60 + now.getMinutes() + 30 : 0;
  const out: string[] = [];
  for (let m = toMin(open); m <= toMin(close); m += 60) {
    if (m >= earliest) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return out;
}

const STEPS = ['What needs washing?', 'When should we come?', 'Check and book'] as const;

/** "10:00" plus some minutes, as "1:00 PM". */
const later = (time: string, minutes: number) => {
  const m = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + minutes;
  return timeLabel(`${Math.floor(m / 60) % 24}:${m % 60}`);
};

export default function Book() {
  const t = useTheme();
  const params = useLocalSearchParams<{ service?: ServiceCode }>();
  const { profile, refreshProfile } = useAuth();
  const closures = useQuery(fetchClosures, []);
  const services = useQuery(fetchServices, []);
  const areas = useQuery(fetchServiceAreas, []);
  const settings = useQuery(() => fetchSettings(profile?.station_id ?? ''), [profile?.station_id]);
  const plan = usePlan();

  const [step, setStep] = useState(0);
  const [service, setService] = useState<ServiceCode>(params.service && SERVICES[params.service] ? params.service : 'everyday');
  const [items, setItems] = useState<Record<string, number>>({});
  const days = useMemo(() => bookableDays(closures.data ?? []), [closures.data]);
  const [day, setDay] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [speed, setSpeed] = useState<Speed>('regular');
  const [crates, setCrates] = useState(1);
  const [fragile, setFragile] = useState(false);
  const [fragileNote, setFragileNote] = useState('');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = (k: ServiceCode) => {
    if (k === service) return;
    setService(k);
    setItems({});
  };
  useEffect(() => {
    if (params.service && SERVICES[params.service]) {
      setService(params.service);
      setItems({});
      setStep(0);
    }
  }, [params.service]);

  // The phone's back button goes back a step before it leaves the page.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!step) return false;
        setStep(step - 1);
        return true;
      });
      return () => sub.remove();
    }, [step]),
  );

  const times = useMemo(() => pickupTimes(day, settings.data?.open_time, settings.data?.close_time), [day, settings.data]);
  // Start on the first day that is open and still has a pickup time left.
  useEffect(() => {
    if (day || !days.length || !settings.data) return;
    const s = settings.data;
    setDay(days.find((d) => !d.closed && pickupTimes(d.day, s.open_time, s.close_time).length)?.day ?? null);
  }, [days, day, settings.data]);
  useEffect(() => {
    if (time && !times.includes(time)) setTime(null);
  }, [times, time]);

  const s = settings.data;
  const fee = s?.express_fee ?? 20;
  const kg = estimateKg(service, items);
  const counted = Object.entries(items).filter(([, q]) => q > 0).map(([name, qty]) => ({ name, qty }));
  const count = counted.reduce((a, b) => a + b.qty, 0);
  const rate = services.data?.find((x) => x.code === service)?.rate_per_kg;
  // The plan counts only if it covers the chosen day and a pickup is left on it.
  const sub = plan.subs.find((x) => day && x.starts_on <= day && x.ends_on >= day && x.status === 'active');
  const dayPlan = sub && SERVICES[service].inPlan ? (plan.plans.find((p) => p.code === sub.plan_code) ?? null) : null;
  const sameDay = (plan.orders ?? []).filter((o) => o.pickup_date === day && o.stage !== 'cancelled' && SERVICES[o.service].inPlan);
  const covered = dayPlan && sameDay.length < dayPlan.pickups_per_day ? dayPlan : null;
  // Never 0: priceOrder reads 0 as "no plan".
  const kgLeft = covered ? Math.max(0.01, Number(covered.kg_per_day) - sameDay.reduce((a, o) => a + Number(o.weight_kg ?? o.est_kg ?? 0), 0)) : null;
  const bill = rate != null && s ? priceOrder({ service, kg, ratePerKg: Number(rate), planKgPerDay: kgLeft, planName: covered ? `your ${covered.name} plan` : null, settings: s }) : null;
  const total = bill ? bill.total + (speed === 'express' ? fee : 0) : null;
  const back = (sp: Speed) => {
    if (!s) return '';
    if (sp === 'express') return time ? `Back by ${later(time, s.express_minutes)}` : `Back within ${s.express_minutes} minutes of pickup`;
    return time ? `Back between ${later(time, s.turnaround_min_hours * 60)} and ${later(time, s.turnaround_max_hours * 60)}` : `Back ${s.turnaround_min_hours} to ${s.turnaround_max_hours} hours after pickup`;
  };

  const fail = (text: string) => {
    buzz.error();
    setError(text);
  };
  function next() {
    setError(null);
    if (step === 0) {
      if (!count) return fail('Add at least one item, so we know what to bring.');
      return setStep(1);
    }
    if (step === 1) {
      if (!day) return fail('Choose a pickup day.');
      if (!time) return fail('Choose a pickup time.');
      return setStep(2);
    }
    void submit();
  }

  async function submit() {
    if (!day || !time || !count) return;
    if (!address.trim()) return fail('Add the pickup address.');
    setBusy(true);
    const res = await bookOrder({
      service,
      date: day,
      slot: Number(time.slice(0, 2)) < 14 ? 'morning' : 'evening',
      time,
      speed,
      address,
      items: counted,
      crates,
      fragile,
      fragileNote: fragile ? fragileNote : undefined,
      estKg: kg,
    });
    setBusy(false);
    if (!res.ok || !res.order) return fail(res.message);
    buzz.success();
    refreshProfile();
    setItems({});
    setTime(null);
    setSpeed('regular');
    setFragile(false);
    setFragileNote('');
    setStep(0);
    // Open the new order on top of Home, so Back (and the phone's back button) lands on Home.
    // Replacing this screen instead left nothing to go back to.
    void turnOnAlerts(true);
    router.navigate('/');
    router.push({ pathname: '/order/[id]', params: { id: res.order.id } });
  }

  const PARTS: [string, (h: number) => boolean][] = [['Morning', (h) => h < 12], ['Afternoon', (h) => h >= 12 && h < 17], ['Evening', (h) => h >= 17]];
  const summary = count ? `${count} item${count === 1 ? '' : 's'}, about ${round1(kg)} kg` : 'Your crate is empty';

  // The footer is the crate itself: each item added drops into it.
  const footer = (
    <Crate square size={46} vessels={count ? vesselsFor(service, counted) : []} bodyStyle={{ marginHorizontal: 0, paddingTop: 10, paddingBottom: 12, gap: space.sm }} style={{ backgroundColor: t.bg }}>
      {error ? <Text variant="strong" color="#8A1F0B">{error}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Text variant="heading" color={brand.ink}>{step === 2 && total != null ? (total === 0 ? 'Covered by your plan' : `About ${inr(total)}`) : summary}</Text>
          <Text variant="small" color={brand.ink}>{step === 2 ? summary : step === 1 && day ? `${dayLabel(day)}${time ? ', ' + timeLabel(time) : ''}` : count ? 'Weighed at your door' : 'Add what you want washed'}</Text>
        </View>
        <Button title={step === 2 ? 'Book pickup' : 'Next'} kind="ink" loading={busy} onPress={next} />
      </View>
    </Crate>
  );

  return (
    <Screen
      key={step}
      title={STEPS[step]}
      onBack={step ? () => { setError(null); setStep(step - 1); } : undefined}
      busy={busy && 'Booking your pickup'}
      crateFooter
      footer={footer}>
      <StepBar total={3} now={step} color={t.primary} track={t.surfaceAlt} />

      {step === 0 ? (
        <>
          <ServicePicker value={service} onChange={pick} />
          <Group>
            {SERVICES[service].items.map(([name]) => (
              <Counter key={service + name} label={name} vessel value={items[name] ?? 0} onChange={(n) => { setError(null); setItems((x) => ({ ...x, [name]: n })); }} />
            ))}
          </Group>
          <Group>
            <Counter label="Crates to bring" value={crates} min={1} max={4} onChange={setCrates} />
            <View style={{ paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.md }}>
              <Toggle label="Something fragile or precious" value={fragile} onChange={setFragile} />
              {fragile ? <Field label="What should we take care with?" value={fragileNote} onChangeText={setFragileNote} placeholder="Glass lid, old brass lamp" /> : null}
            </View>
          </Group>
        </>
      ) : null}

      {step === 1 ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.lg, flexGrow: 0 }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg }}>
            {days.map((d, i) => {
              const on = d.day === day;
              const date = new Date(d.day + 'T00:00');
              return (
                <Pressable
                  key={d.day}
                  disabled={!!d.closed}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: !!d.closed }}
                  accessibilityLabel={d.closed ? `${dayLabel(d.day)}, closed for ${d.closed}` : dayLabel(d.day)}
                  onPress={() => { buzz.tick(); setDay(d.day); setError(null); }}
                  style={{ minWidth: i < 2 ? 96 : 72, borderRadius: radius.lg, paddingVertical: space.md, paddingHorizontal: space.md, alignItems: 'center', backgroundColor: on ? t.primary : d.closed ? 'transparent' : t.surface, borderWidth: 1.5, borderColor: on ? t.primary : d.closed ? t.line : t.surface }}>
                  <Text variant="small" color={on ? t.onPrimary : t.textMuted}>{i < 2 ? dayLabel(d.day) : date.toLocaleDateString('en-IN', { weekday: 'short' })}</Text>
                  <Text variant="number" color={on ? t.onPrimary : d.closed ? t.textMuted : t.text}>{String(date.getDate())}</Text>
                  <Text variant="small" color={on ? t.onPrimary : t.textMuted}>{d.closed ? 'Closed' : date.toLocaleDateString('en-IN', { month: 'short' })}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {!times.length ? <Notice text="No pickup times left on this day. Choose another day." /> : null}
          {PARTS.map(([label, has]) => {
            const list = times.filter((x) => has(Number(x.slice(0, 2))));
            if (!list.length) return null;
            return (
              <Section key={label} title={label}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  {list.map((x) => {
                    const on = x === time;
                    return (
                      <Pressable
                        key={x}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => { buzz.tick(); setTime(x); setError(null); }}
                        style={{ width: '31%', flexGrow: 1, maxWidth: '32.5%', minHeight: 50, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.primary : t.surface }}>
                        <Text variant="strong" color={on ? t.onPrimary : t.text}>{timeLabel(x)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </Section>
            );
          })}
          <Section title="How fast?">
            <Choice title="Regular" body={back('regular')} right="Free" on={speed === 'regular'} onPress={() => setSpeed('regular')} />
            <Choice title="Express" body={back('express')} right={`+ ${inr(fee)}`} on={speed === 'express'} onPress={() => setSpeed('express')} />
          </Section>
        </>
      ) : null}

      {step === 2 && day && time ? (
        <>
          <View>
            <Text variant="title">{`${dayLabel(day)}, ${timeLabel(time)}`}</Text>
            <Text muted>{back(speed)}</Text>
          </View>
          <Card>
            <Field label="Pickup address" value={address} onChangeText={(v) => { setAddress(v); setError(null); }} multiline placeholder="House, street, area" hint={areas.data?.length ? `We pick up in ${areas.data.map((a) => a.name).join(', ')}.` : undefined} />
          </Card>
          <Group>
            <Row title={SERVICES[service].name} subtitle={counted.map((c) => `${c.qty} ${c.name.replace(/ \(.*/, '')}`).join(', ')} />
            {fragile ? <Row title="Take care with" subtitle={fragileNote || 'Something fragile'} /> : null}
          </Group>
          {bill ? (
            <Section title="Estimate" note="The partner weighs the crate at your door. That weight sets the final price.">
              <Card style={{ gap: space.md }}>
                {bill.lines.map((l) => <Line key={l.label} label={l.label} value={l.amount ? inr(l.amount) : 'Free'} />)}
                {bill.gst ? <Line label={`GST ${s?.gst_rate}%`} value={inr(bill.gst)} /> : null}
                {speed === 'express' ? <Line label="Express" value={inr(fee)} /> : null}
              </Card>
            </Section>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
