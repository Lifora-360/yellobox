import {
  BillLines,
  OrderTags,
  PAID_BY,
  PhotoStrip,
  SERVICES,
  STAGE_LABEL,
  assignPartner,
  claimStationMaster,
  clearFlag,
  clockLabel,
  dayLabel,
  dialable,
  fetchBill,
  fetchDamage,
  fetchOrder,
  fetchOrderEvents,
  fetchOrderFeedback,
  fetchOrderItems,
  fetchPartners,
  fetchPhotos,
  goBack,
  inSentence,
  inr,
  isoDay,
  parseKg,
  pickupWhen,
  prettyPhone,
  refreshAll,
  reportDamage,
  resolveFeedback,
  stationAdvance,
  stationDispatch,
  stationHandBack,
  stationReceive,
  stationSetWeight,
  supabase,
  takePayment,
  uploadEvidence,
  useAuth,
  useBillsLive,
  useOrdersLive,
  useQuery,
  vesselsFor,
  type FlowResult,
  type OrderBill,
  type PayMethod,
  type PhotoKind,
  type Stage,
} from '@yellobox/core';
import { EvidenceCamera, SealScanner } from '@yellobox/core/src/camera';
import { Button, Card, Chips, Crate, Empty, Field, Group, IconButton, Line, Notice, Pill, Rating, Row, Screen, Section, Segmented, Loading, SlideToConfirm, Text, brand, space, type Message } from '@yellobox/ui';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';

type Mode = { kind: 'view' } | { kind: 'receive' } | { kind: 'dispatch' } | { kind: 'handback' } | { kind: 'damage' } | { kind: 'photo'; photoKind: PhotoKind };

const NOBODY = '00000000-0000-0000-0000-000000000000';
const PHOTO_TITLE: Partial<Record<PhotoKind, string>> = { arrival: 'Photo on opening', walk_in: 'Photo of the items', cleaned: 'Photo of clean items' };
const HERE: Stage[] = ['at_station', 'cleaning', 'cleaned', 'out_for_delivery'];
const BEFORE: Stage[] = ['requested', 'pickup_assigned', 'collected'];

export default function StationOrder() {

  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const order = useQuery(() => fetchOrder(id), [id]);
  const items = useQuery(() => fetchOrderItems(id), [id]);
  const photos = useQuery(() => fetchPhotos(id), [id]);
  const damage = useQuery(() => fetchDamage(id), [id]);
  const events = useQuery(() => fetchOrderEvents(id), [id]);
  const partners = useQuery(fetchPartners, []);
  const smId = order.data?.station_master_id ?? null;
  const master = useQuery(
    () => supabase.from('profiles').select('id, full_name, phone, staff_level').eq('id', smId ?? NOBODY).maybeSingle<{ id: string; full_name: string | null; phone: string | null; staff_level: 'owner' | 'manager' | 'counter' | null }>(),
    [smId],
  );
  const customerId = order.data?.customer_id ?? null;
  const customer = useQuery(
    () => supabase.from('profiles').select('full_name, phone').eq('id', customerId ?? NOBODY).maybeSingle<{ full_name: string | null; phone: string | null }>(),
    [customerId],
  );
  const bill = useQuery(() => fetchBill(id), [id]);
  const feedback = useQuery(() => fetchOrderFeedback(id), [id]);
  const [mode, setMode] = useState<Mode>({ kind: 'view' });
  const [msg, setMsg] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const [weight, setWeight] = useState('');
  const [dItem, setDItem] = useState('');
  const [dNote, setDNote] = useState('');

  const refresh = useCallback(() => {
    order.refresh();
    photos.refresh();
    damage.refresh();
    events.refresh();
    feedback.refresh();
    bill.refresh();
  }, [bill.refresh, order.refresh, photos.refresh, damage.refresh, events.refresh, feedback.refresh]);
  useOrdersLive(refresh);
  useBillsLive(bill.refresh);

  const o = order.data;
  if (!o) {
    return (
      <Screen onBack={() => goBack()} onRefresh={refreshAll}>
        {order.loading ? <Loading /> : <Empty title="Order not found" body="Go back and pick it from the list again." />}
      </Screen>
    );
  }

  const isManager = profile?.staff_level === 'owner' || profile?.staff_level === 'manager';
  const partnerName = (pid: string | null) => partners.data?.find((p) => p.id === pid)?.full_name ?? (pid ? 'Partner' : 'Not assigned');
  const partnerOptions = (partners.data ?? []).map((p) => ({ key: p.id, label: p.full_name ?? p.phone ?? 'Partner' }));

  async function run(p: Promise<FlowResult>) {
    setBusy(true);
    const r = await p;
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    setMode({ kind: 'view' });
    refresh();
  }

  if (mode.kind === 'receive' || mode.kind === 'dispatch' || mode.kind === 'handback') {
    const receiving = mode.kind === 'receive';
    return (
      <Screen
        busy={busy && 'Checking the seal'}
        title={receiving ? 'Check the pickup seal' : mode.kind === 'handback' ? 'Seal and hand back' : 'Seal the clean crate'}
        subtitle={receiving ? `Scan the seal on the crate. It should be ${o.pickup_seal}.` : 'Fix a new seal on the packed crate and scan it.'}>
        <SealScanner
          onCancel={() => setMode({ kind: 'view' })}
          onScan={(code) =>
            run(receiving ? stationReceive(o.id, code, parseKg(weight) || undefined) : mode.kind === 'handback' ? stationHandBack(o.id, code) : stationDispatch(o.id, code))
          }
        />
      </Screen>
    );
  }

  if (mode.kind === 'damage') {
    return (
      <Screen busy={busy && 'Saving the photo'} title="Record damage" subtitle="Before washing, so the customer knows it was already there.">
        <Field label="Which item" value={dItem} onChangeText={setDItem} placeholder="Kadai" />
        <Field label="What’s wrong" value={dNote} onChangeText={setDNote} placeholder="Handle loose, dent on rim" />
        {dItem.trim() && dNote.trim() ? (
          <EvidenceCamera
            hint="Photograph the damage up close."
            onCancel={() => setMode({ kind: 'view' })}
            onTaken={async (uri) => {
              setBusy(true);
              const err = await reportDamage(o.id, dItem.trim(), dNote.trim(), uri);
              setBusy(false);
              if (!err) {
                setDItem('');
                setDNote('');
              }
              setMsg({ ok: !err, text: err ?? 'Damage recorded. Show it to the customer.' });
              setMode({ kind: 'view' });
              refresh();
            }}
          />
        ) : (
          <>
            <Text muted>Fill in both boxes, then the camera opens.</Text>
            <Button title="Cancel" kind="quiet" onPress={() => setMode({ kind: 'view' })} />
          </>
        )}
      </Screen>
    );
  }

  if (mode.kind === 'photo') {
    return (
      <Screen busy={busy && 'Saving the photo'} title={PHOTO_TITLE[mode.photoKind] ?? 'Take a photo'}>
        <EvidenceCamera
          onCancel={() => setMode({ kind: 'view' })}
          onTaken={async (uri) => {
            setBusy(true);
            const r = await uploadEvidence(o.id, uri, mode.photoKind);
            setBusy(false);
            setMsg({ ok: !r.error, text: r.error ?? 'Photo saved.' });
            setMode({ kind: 'view' });
            refresh();
          }}
        />
      </Screen>
    );
  }

  const photoButton = (kind: PhotoKind, title: string) => (
    <Button title={title} icon="camera-outline" kind="secondary" small onPress={() => setMode({ kind: 'photo', photoKind: kind })} />
  );
  const mine = !!master.data && master.data.id === profile?.id;
  const done = o.stage === 'delivered' || o.stage === 'cancelled';
  const inHouse = o.stage === 'at_station' || o.stage === 'cleaning' || o.stage === 'cleaned';
  const sealed = o.stage === 'collected' || o.stage === 'out_for_delivery';
  const name = customer.data?.full_name?.trim() || 'Customer';
  const phone = customer.data?.phone;

  /** Partners to choose from. A tap gives them the job straight away. */
  const choosePartner = (leg: 'pickup' | 'delivery') =>
    partnerOptions.length ? (
      <Chips options={partnerOptions} value={leg === 'pickup' ? o.pickup_partner_id : o.delivery_partner_id} onChange={(pid) => run(assignPartner(o.id, pid, leg))} />
    ) : (
      <Text muted>No partners yet. Add them from More, Partners.</Text>
    );

  // The one thing that moves this order on. The two washing steps tell the customer, so they need a slide.
  const footer =
    o.stage === 'collected' ? (
      <Button title={o.weight_kg || parseKg(weight) ? 'Scan seal to receive' : 'Enter the weight to receive'} icon={o.weight_kg || parseKg(weight) ? 'qr-code' : undefined} disabled={!o.weight_kg && !parseKg(weight)} onPress={() => setMode({ kind: 'receive' })} />
    ) : o.stage === 'at_station' ? (
      <SlideToConfirm key="wash" title="Slide to start washing" icon="water" loading={busy} onConfirm={() => run(stationAdvance(o.id, 'cleaning'))} />
    ) : o.stage === 'cleaning' ? (
      <SlideToConfirm key="clean" title="Slide to mark as clean" icon="sparkles" loading={busy} onConfirm={() => run(stationAdvance(o.id, 'cleaned'))} />
    ) : o.stage === 'cleaned' && o.walk_in ? (
      <Button title="Seal and hand back" icon="qr-code" onPress={() => setMode({ kind: 'handback' })} />
    ) : o.stage === 'cleaned' ? (
      <Button title={o.delivery_partner_id ? 'Pack, seal and send out' : 'Choose a delivery partner'} icon={o.delivery_partner_id ? 'qr-code' : undefined} disabled={!o.delivery_partner_id} onPress={() => setMode({ kind: 'dispatch' })} />
    ) : undefined;

  return (
    <Screen onBack={() => goBack()} onRefresh={refreshAll} footer={footer} message={msg} onMessageClose={() => setMsg(null)}>
      {/* On iPhone a swipe to the right anywhere goes back, which would leave the order in the middle of a slide. */}
      <Stack.Screen options={{ gestureEnabled: o.stage !== 'at_station' && o.stage !== 'cleaning' }} />
      <Crate
        vessels={sealed || done ? [] : vesselsFor(o.service, items.data)}
        clean={o.stage === 'cleaned'}
        sealed={sealed || o.stage === 'delivered'}
        seal={o.stage === 'collected' ? o.pickup_seal : o.stage === 'out_for_delivery' ? o.delivery_seal : null}>
        <View style={{ gap: 4 }}>
          <Text variant="strong" color={brand.ink}>{o.code}</Text>
          <Text variant="title" color={brand.ink}>{STAGE_LABEL[o.stage]}</Text>
          <Text color={brand.ink}>{`${SERVICES[o.service].name}, ${o.walk_in ? 'walk-in' : `pickup ${inSentence(pickupWhen(o))}`}`}</Text>
          <OrderTags order={{ ...o, flag: null }} team />
        </View>
      </Crate>

      {o.flag ? (
        <Notice tone="danger" text={o.flag}>
          {isManager ? <Button title="Mark as dealt with" kind="secondary" small onPress={() => run(clearFlag(o.id))} /> : null}
        </Notice>
      ) : null}

      {feedback.data ? (
        <Section title={feedback.data.complaint ? 'Customer complaint' : 'Customer feedback'}>
          <Card style={{ gap: space.md }}>
            <Rating value={feedback.data.rating} size={24} />
            {feedback.data.about !== 'overall' ? <Line label="About" value={feedback.data.about === 'station' ? 'Washing at the station' : feedback.data.about === 'pickup' ? 'Pickup' : 'Delivery'} /> : null}
            {feedback.data.comment ? <Text>{feedback.data.comment}</Text> : null}
            {feedback.data.complaint ? (
              feedback.data.resolved_at ? (
                <Pill label="Dealt with" tone="success" />
              ) : isManager ? (
                <Button title="Mark complaint as dealt with" kind="secondary" small onPress={async () => { const r = await resolveFeedback(feedback.data!.id); setMsg({ ok: r.ok, text: r.message }); feedback.refresh(); }} />
              ) : (
                <Pill label="Open" tone="danger" />
              )
            ) : null}
          </Card>
        </Section>
      ) : null}

      {/* What this stage needs. The step that moves the order on is in the footer. */}
      {o.stage === 'requested' || o.stage === 'pickup_assigned' ? (
        <Section title={o.stage === 'requested' ? 'Assign a pickup partner' : 'Pickup partner'} note={o.stage === 'requested' ? 'They see the job as soon as you tap their name.' : 'Tap another name to change it.'}>
          {choosePartner('pickup')}
        </Section>
      ) : null}

      {o.stage === 'collected' ? (
        <Section title="Receive the crate">
          <Card>
            <Line label="Brought by" value={partnerName(o.pickup_partner_id)} />
            <Line label="Expected seal" value={o.pickup_seal ?? ''} />
            <Field label="Weight at the station" unit="kg" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} placeholder={o.weight_kg ? String(o.weight_kg) : '0.0'} hint={o.weight_kg ? `The partner weighed ${o.weight_kg} kg. Type yours only if it’s different.` : 'The partner didn’t weigh it. The bill needs a weight.'} />
          </Card>
        </Section>
      ) : null}

      {o.stage === 'at_station' ? (
        <Section
          title={o.walk_in ? 'Check in with the customer' : 'Opened and checked'}
          note={o.walk_in ? 'Count the items with the customer, photograph them, and note any damage before washing.' : 'Photograph what’s inside and note any damage before washing.'}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {photoButton(o.walk_in ? 'walk_in' : 'arrival', o.walk_in ? 'Photo of the items' : 'Photo on opening')}
            <Button title="Record damage" icon="alert-circle-outline" kind="secondary" small onPress={() => setMode({ kind: 'damage' })} />
          </View>
        </Section>
      ) : null}

      {o.stage === 'cleaned' ? (
        <Section title={o.walk_in ? 'Hand back at the counter' : 'Before you seal it'} note="A photo of the clean items protects you if something is questioned later.">
          {photoButton('cleaned', 'Photo of clean items')}
        </Section>
      ) : null}

      {!o.walk_in && inHouse ? (
        <Section title="Delivery partner" note={o.delivery_partner_id ? 'Tap another name to change it.' : 'You can choose now or once it’s clean.'}>
          {choosePartner('delivery')}
        </Section>
      ) : null}

      {o.stage === 'out_for_delivery' ? (
        <Section title="Out for delivery">
          <Card style={{ gap: space.md }}>
            <Line label="Partner" value={partnerName(o.delivery_partner_id)} />
            <Line label="Seal" value={o.delivery_seal ?? ''} />
          </Card>
        </Section>
      ) : null}

      {bill.data && o.stage !== 'cancelled' ? <Bill bill={bill.data} busy={busy} onPay={(m) => run(takePayment(o.id, m))} onWeight={(kg) => run(stationSetWeight(o.id, kg))} /> : null}

      <Section title="People">
        <Group>
          <Row
            title={name}
            subtitle={[phone ? prettyPhone(phone) : 'No mobile number', o.walk_in ? null : o.address].filter(Boolean).join('\n')}
            right={phone ? <IconButton plain icon="call-outline" label={`Call ${name}`} onPress={() => Linking.openURL(`tel:${dialable(phone)}`)} /> : undefined}
          />
          {!BEFORE.includes(o.stage) || o.station_master_id ? (
            <Row
              title={master.data ? (mine ? 'You are the station master' : `${master.data.full_name ?? 'Staff'}, station master`) : 'No station master yet'}
              subtitle={
                !master.data
                  ? 'Whoever receives the crate becomes the station master.'
                  : mine && !master.data.phone
                    ? 'The customer can’t call you yet. Add your mobile number.'
                    : HERE.includes(o.stage)
                      ? `The customer can call ${master.data.phone ? prettyPhone(master.data.phone) : 'the station'} until it’s delivered.`
                      : master.data.phone ? prettyPhone(master.data.phone) : undefined
              }
              below={
                !mine && !done ? (
                  <View style={{ marginTop: space.sm }}>
                    <Button title="I’m handling this order" kind="secondary" small loading={busy} onPress={() => run(claimStationMaster(o.id))} />
                  </View>
                ) : mine && !master.data?.phone && !done ? (
                  <View style={{ marginTop: space.sm }}>
                    <Button title="Add my number" kind="secondary" small onPress={() => router.push('/more')} />
                  </View>
                ) : undefined
              }
            />
          ) : null}
        </Group>
      </Section>

      <Section title="In the crate">
        <Card style={{ gap: space.md }}>
          {(items.data ?? []).map((i) => <Line key={i.id} label={i.name} value={String(i.qty)} />)}
          <Line label="Crates" value={String(o.crates)} />
          <Line label="Weight" value={o.weight_kg != null ? `${o.weight_kg} kg` : o.est_kg != null ? `About ${o.est_kg} kg` : 'Not weighed'} />
          {o.speed === 'express' ? <Line label="Express fee" value={`₹${o.express_fee}`} /> : null}
        </Card>
      </Section>

      {damage.data?.length ? (
        <Section title="Damage before washing">
          <Group>
            {damage.data.map((d) => (
              <Row key={d.id} title={d.item} subtitle={d.note ?? undefined} aside={<Pill label={d.customer_approved_at ? 'Customer has seen it' : 'Not seen yet'} tone={d.customer_approved_at ? 'success' : 'neutral'} />} />
            ))}
          </Group>
        </Section>
      ) : null}

      <Section title="Photos">
        <PhotoStrip photos={photos.data ?? []} />
      </Section>

      <Section title="History">
        <Card style={{ gap: space.md }}>
          {(events.data ?? []).map((e) => <Line key={e.id} label={STAGE_LABEL[e.stage]} value={`${dayLabel(isoDay(new Date(e.at)))}, ${clockLabel(e.at)}`} />)}
        </Card>
      </Section>
    </Screen>
  );
}

/** What the customer owes, taking the money, and fixing a weight that was typed wrong. */
function Bill({ bill, busy, onPay, onWeight }: { bill: OrderBill; busy: boolean; onPay: (m: PayMethod) => void; onWeight: (kg: number) => void }) {
  const [method, setMethod] = useState<PayMethod>('cash');
  const [fixing, setFixing] = useState(false);
  const [kg, setKg] = useState('');
  const due = bill.status === 'due';
  return (
    <Section title="Bill" right={<Pill label={due ? 'To pay' : bill.status === 'paid' ? `Paid by ${PAID_BY[bill.method ?? 'cash']}` : 'Covered by plan'} tone={due ? 'accent' : 'success'} />}>
      <Card style={{ gap: space.md }}>
        <Line label="Weight" value={`${Number(bill.kg)} kg`} />
        <BillLines bill={bill} />
        {due ? (
          <>
            <Segmented<PayMethod> options={[{ key: 'cash', label: 'Cash' }, { key: 'upi', label: 'UPI' }, { key: 'card', label: 'Card' }]} value={method} onChange={setMethod} />
            <Button title={`I’ve received ${inr(Number(bill.total))}`} kind="secondary" small loading={busy} onPress={() => onPay(method)} />
          </>
        ) : null}
        {bill.status === 'paid' ? null : fixing ? (
          <>
            <Field label="Correct weight" unit="kg" keyboardType="decimal-pad" value={kg} onChangeText={setKg} placeholder={String(Number(bill.kg))} hint="The bill changes and the customer is told." />
            <Button title="Save weight" kind="secondary" small disabled={!parseKg(kg)} loading={busy} onPress={() => { onWeight(parseKg(kg)); setFixing(false); setKg(''); }} />
            <Button title="Cancel" kind="quiet" small onPress={() => setFixing(false)} />
          </>
        ) : (
          <Button title="Correct the weight" kind="quiet" small onPress={() => setFixing(true)} />
        )}
      </Card>
    </Section>
  );
}
