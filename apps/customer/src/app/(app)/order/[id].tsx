import {
  BillLines,
  CUSTOMER_HEADLINE,
  CustomerStepBar,
  PAID_BY,
  PhotoStrip,
  SERVICES,
  Timeline,
  acknowledgeDamage,
  ago,
  cancelOrder,
  dayLabel,
  dialable,
  dueBack,
  fetchBill,
  fetchDamage,
  fetchOrder,
  fetchOrderEvents,
  fetchOrderFeedback,
  fetchOrderItems,
  fetchOrderPartnerLocation,
  fetchPhotos,
  fetchSettings,
  fetchStationContact,
  giveFeedback,
  goBack,
  inr,
  inSentence,
  isoDay,
  mapsLink,
  payOrderOnline,
  pickupWhen,
  prettyPhone,
  refreshAll,
  useBillsLive,
  useLocationsLive,
  useOrdersLive,
  useQuery,
  vesselsFor,
  whatsappLink,
  type FeedbackAbout,
  type OrderBill,
} from '@yellobox/core';
import { Button, Card, Chips, Crate, Empty, Field, Icon, Line, Lines, Notice, Scene, Screen, Section, Loading, Text, Toggle, brand, buzz, space, useTheme, type Message } from '@yellobox/ui';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';

export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useQuery(() => fetchOrder(id), [id]);
  const items = useQuery(() => fetchOrderItems(id), [id]);
  const events = useQuery(() => fetchOrderEvents(id), [id]);
  const photos = useQuery(() => fetchPhotos(id), [id]);
  const damage = useQuery(() => fetchDamage(id), [id]);
  const where = useQuery(() => fetchOrderPartnerLocation(id), [id]);
  const stage = order.data?.stage;
  const settings = useQuery(() => fetchSettings(order.data?.station_id ?? ''), [order.data?.station_id]);
  const contact = useQuery(() => fetchStationContact(id), [id, stage]);
  const feedback = useQuery(() => fetchOrderFeedback(id), [id]);
  const bill = useQuery(() => fetchBill(id), [id]);
  const [msg, setMsg] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    order.refresh();
    events.refresh();
    photos.refresh();
    damage.refresh();
    bill.refresh();
  }, [order.refresh, events.refresh, photos.refresh, damage.refresh, bill.refresh]);
  useOrdersLive(refresh);
  useBillsLive(bill.refresh);
  useLocationsLive(where.refresh);

  const o = order.data;
  if (!o) {
    return (
      <Screen onBack={() => goBack()} onRefresh={refreshAll}>
        {order.loading ? <Loading /> : <Empty title="We couldn’t find this order" body="Pull down to try again, or go back to your orders." />}
      </Screen>
    );
  }

  const canCancel = o.stage === 'requested' || o.stage === 'pickup_assigned';
  const due = dueBack(o, events.data, settings.data);
  const sealed = o.stage === 'collected' || o.stage === 'out_for_delivery';
  const line =
    o.stage === 'cancelled' ? 'No partner will come for this one.'
    : canCancel ? `Pickup ${inSentence(pickupWhen(o))}`
    : o.stage === 'delivered' ? `${SERVICES[o.service].name}, ${dayLabel(o.pickup_date)}`
    : due ? `Due back by ${due}`
    : SERVICES[o.service].name;

  const askCancel = () =>
    Alert.alert('Cancel this pickup?', 'The partner won’t come for it.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel pickup',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          const r = await cancelOrder(o.id);
          setBusy(false);
          setMsg({ ok: r.ok, text: r.message });
          order.refresh();
        },
      },
    ]);

  return (
    <Screen onBack={() => goBack()} onRefresh={refreshAll} busy={busy && 'Cancelling the pickup'} message={msg} onMessageClose={() => setMsg(null)}>
      <Crate
        vessels={o.stage === 'cancelled' ? [] : vesselsFor(o.service, items.data)}
        sealed={sealed}
        seal={o.stage === 'collected' ? o.pickup_seal : o.delivery_seal}
        clean={o.stage === 'cleaned' || o.stage === 'delivered'}
        size={84}>
        <View style={{ gap: 2 }}>
          <Text variant="display" color={brand.ink}>{CUSTOMER_HEADLINE[o.stage]}</Text>
          <Text variant="strong" color={brand.ink}>{line}</Text>
        </View>
        {o.stage !== 'cancelled' ? <CustomerStepBar stage={o.stage} /> : null}
        <Text color={brand.ink}>{o.code}</Text>
      </Crate>

      {o.stage === 'out_for_delivery' && o.delivery_seal ? (
        <Notice tone="accent" text={`Before you accept the crate, check that seal ${o.delivery_seal} is unbroken.`} />
      ) : null}

      {(o.stage === 'pickup_assigned' || o.stage === 'out_for_delivery') && where.data ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Text variant="heading">{o.stage === 'pickup_assigned' ? 'Your partner is on the way to you' : 'Your crate is on the road'}</Text>
              <Text muted>{`Location updated ${ago(where.data.updated_at)}`}</Text>
            </View>
            <Scene kind="scooter" size={112} />
          </View>
          <Button title="See on map" icon="map-outline" kind="secondary" small onPress={() => Linking.openURL(mapsLink(where.data!.lat, where.data!.lng))} />
        </Card>
      ) : null}

      {contact.data ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Text variant="heading">{contact.data.personal ? contact.data.name : contact.data.station}</Text>
              <Text muted>{contact.data.personal ? 'Looking after your vessels at the station' : 'Your vessels are here'}</Text>
            </View>
            <Scene kind="wash" size={104} />
          </View>
          {contact.data.phone ? (
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Button title="Call" icon="call" kind="secondary" small style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${dialable(contact.data!.phone!)}`)} />
              <Button title="WhatsApp" icon="logo-whatsapp" kind="secondary" small style={{ flex: 1 }} onPress={() => Linking.openURL(whatsappLink(contact.data!.phone!, `Hi, about my YelloBox order ${o.code}: `))} />
            </View>
          ) : null}
          {contact.data.phone ? <Text variant="small" muted>{prettyPhone(contact.data.phone)}</Text> : null}
        </Card>
      ) : null}

      {bill.data && o.stage !== 'cancelled' ? <BillCard bill={bill.data} online={!!settings.data?.online_payments} onError={(text) => setMsg({ ok: false, text })} /> : null}

      {o.stage === 'delivered' ? <FeedbackCard key={feedback.data?.id ?? 'new'} orderId={o.id} existing={feedback.data} onSaved={feedback.refresh} /> : null}

      {damage.data?.length ? (
        <Section title="Damage we found at pickup" note="Recorded before washing, so you know it was already there.">
          <Card>
            {damage.data.map((d) => (
              <View key={d.id} style={{ gap: space.sm }}>
                <View>
                  <Text variant="strong">{d.item}</Text>
                  {d.note ? <Text muted>{d.note}</Text> : null}
                </View>
                {d.customer_approved_at ? (
                  <Text variant="small" muted>You confirmed this</Text>
                ) : (
                  <Button
                    title="I’ve seen this"
                    kind="secondary"
                    small
                    onPress={async () => {
                      const r = await acknowledgeDamage(d.id);
                      setMsg({ ok: r.ok, text: r.message });
                      damage.refresh();
                    }}
                  />
                )}
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      {o.stage !== 'cancelled' ? (
        <Section title="Step by step">
          <Card><Timeline stage={o.stage} events={events.data} /></Card>
        </Section>
      ) : null}

      {photos.data?.length ? (
        <Section title="Photos"><PhotoStrip photos={photos.data} /></Section>
      ) : null}

      <Section title="In the crate">
        <Lines>
          {(items.data ?? []).map((i) => <Line key={i.id} label={i.name} value={String(i.qty)} />)}
          <Line label="Weight" value={o.weight_kg != null ? `${o.weight_kg} kg` : o.est_kg != null ? `About ${o.est_kg} kg` : 'Weighed at pickup'} />
          <Line label="Crates" value={String(o.crates)} />
          {o.fragile ? <Line label="Fragile" value={o.fragile_note ?? 'Yes'} /> : null}
        </Lines>
      </Section>

      <Section title="Pickup and seals">
        <Lines>
          <Line label="Service" value={o.speed === 'express' ? `${SERVICES[o.service].name}, Express` : SERVICES[o.service].name} />
          <Line label="Pickup" value={o.walk_in ? 'Brought to the station' : pickupWhen(o)} />
          <Line label="Address" value={o.address} />
          {o.pickup_seal ? <Line label="Pickup seal" value={o.pickup_seal} /> : null}
          {o.delivery_seal ? <Line label="Delivery seal" value={o.delivery_seal} /> : null}
        </Lines>
      </Section>

      {canCancel ? <Button title="Cancel pickup" kind="danger" loading={busy} onPress={askCancel} /> : null}
    </Screen>
  );
}

/** The final price from the weight, and how to pay it. */
function BillCard({ bill, online, onError }: { bill: OrderBill; online: boolean; onError: (text: string) => void }) {
  const [busy, setBusy] = useState(false);
  const due = bill.status === 'due';
  async function pay() {
    setBusy(true);
    const r = await payOrderOnline(bill.order_id);
    setBusy(false);
    if (r.ok && r.url) Linking.openURL(r.url);
    else onError(r.message);
  }
  return (
    <Card style={{ gap: space.md }}>
      <View>
        <Text variant="heading">{due ? `${inr(Number(bill.total))} to pay` : bill.status === 'paid' ? `Paid ${inr(Number(bill.total))}` : 'Nothing to pay'}</Text>
        <Text muted>
          {bill.status === 'paid'
            ? `By ${PAID_BY[bill.method ?? 'cash']}${bill.paid_at ? `, ${inSentence(dayLabel(isoDay(new Date(bill.paid_at))))}` : ''}`
            : `Your vessels weighed ${Number(bill.kg)} kg.`}
        </Text>
      </View>
      <BillLines bill={bill} />
      {due && online ? <Button title={`Pay ${inr(Number(bill.total))}`} loading={busy} onPress={pay} /> : null}
      {due ? <Text variant="small" muted>{online ? 'Or pay the partner or the station in cash or UPI.' : 'Pay the partner or the station in cash or UPI.'}</Text> : null}
    </Card>
  );
}

const ABOUT: { key: FeedbackAbout; label: string }[] = [
  { key: 'overall', label: 'Everything' },
  { key: 'pickup', label: 'Pickup' },
  { key: 'station', label: 'Washing' },
  { key: 'delivery', label: 'Delivery' },
];
const WORDS = ['', 'Bad', 'Not good', 'It was fine', 'Good', 'Spotless'];

function Stars({ value, onChange }: { value: number; onChange?: (n: number) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.xs, marginLeft: -4 }} accessibilityLabel={onChange ? undefined : `${value} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} disabled={!onChange} accessibilityRole="button" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} accessibilityState={{ selected: n <= value }} onPress={() => { buzz.tick(); onChange?.(n); }} style={{ padding: 4 }}>
          <Icon name={n <= value ? 'star' : 'star-outline'} size={onChange ? 38 : 26} color={n <= value ? brand.crateRim : t.textMuted} />
        </Pressable>
      ))}
    </View>
  );
}

/** Stars first; the questions open once there is a rating. Low ratings count as complaints. */
function FeedbackCard({ orderId, existing, onSaved }: { orderId: string; existing: { rating: number; comment: string | null; complaint: boolean; about: FeedbackAbout } | null; onSaved: () => void }) {
  const [editing, setEditing] = useState(!existing);
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [about, setAbout] = useState<FeedbackAbout>(existing?.about ?? 'overall');
  const [comment, setComment] = useState(existing?.comment ?? '');
  const [complaint, setComplaint] = useState(existing?.complaint ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (existing && !editing) {
    return (
      <Card>
        <Text variant="heading">{existing.complaint ? 'Your complaint' : 'Your feedback'}</Text>
        <Stars value={existing.rating} />
        {existing.comment ? <Text>{existing.comment}</Text> : null}
        <Button title="Change" kind="secondary" small onPress={() => setEditing(true)} />
      </Card>
    );
  }

  const low = rating > 0 && rating <= 2;
  async function send() {
    setBusy(true);
    setError(null);
    const r = await giveFeedback({ orderId, rating, comment: comment.trim() || undefined, complaint, about });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    buzz.success();
    setEditing(false);
    onSaved();
  }

  return (
    <Card>
      <View>
        <Text variant="heading">How was this order?</Text>
        <Text muted>{rating ? WORDS[rating] : 'Tap a star'}</Text>
      </View>
      <Stars value={rating} onChange={setRating} />
      {rating ? (
        <>
          <Chips options={ABOUT} value={about} onChange={setAbout} />
          <Field label={complaint || low ? 'What went wrong?' : 'Anything to tell us? (optional)'} value={comment} onChangeText={setComment} multiline />
          {low ? (
            <Text muted>Sorry it wasn’t good. The station owner gets this as a complaint and will call you.</Text>
          ) : (
            <Toggle label="This is a complaint" body="The station owner will call you" value={complaint} onChange={setComplaint} />
          )}
          {error ? <Notice tone="danger" text={error} /> : null}
          <Button title="Send" loading={busy} onPress={send} />
        </>
      ) : null}
    </Card>
  );
}
