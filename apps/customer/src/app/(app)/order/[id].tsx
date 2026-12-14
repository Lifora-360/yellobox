import {
  Line,
  PhotoStrip,
  SERVICES,
  SLOTS,
  Stepper,
  acknowledgeDamage,
  ago,
  cancelOrder,
  customerLabel,
  dayLabel,
  fetchDamage,
  fetchOrderFeedback,
  fetchStationContact,
  dialable,
  giveFeedback,
  prettyPhone,
  whatsappLink,
  type FeedbackAbout,
  fetchOrder,
  fetchOrderItems,
  fetchOrderPartnerLocation,
  fetchPhotos,
  pickupWhen,
  mapsLink,
  stageTone,
  useLocationsLive,
  useOrdersLive,
  useQuery,
  goBack, refreshAll
} from '@yellobox/core';
import { Button, Card, Chips, Field, Notice, Pill, Screen, Text, space, useTheme } from '@yellobox/ui';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';

export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useQuery(() => fetchOrder(id), [id]);
  const items = useQuery(() => fetchOrderItems(id), [id]);
  const photos = useQuery(() => fetchPhotos(id), [id]);
  const damage = useQuery(() => fetchDamage(id), [id]);
  const where = useQuery(() => fetchOrderPartnerLocation(id), [id]);
  const stage = order.data?.stage;
  const contact = useQuery(() => fetchStationContact(id), [id, stage]);
  const feedback = useQuery(() => fetchOrderFeedback(id), [id]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    order.refresh();
    photos.refresh();
    damage.refresh();
  }, [order.refresh, photos.refresh, damage.refresh]);
  useOrdersLive(refresh);
  useLocationsLive(where.refresh);

  const o = order.data;
  const canCancel = o && (o.stage === 'requested' || o.stage === 'pickup_assigned');

  return (
    <Screen onRefresh={refreshAll}>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => goBack()} />
      {!o ? (
        <Text muted>{order.loading ? 'Loading…' : 'We couldn’t find this order.'}</Text>
      ) : (
        <>
          <View style={{ gap: space.xs }}>
            <Text variant="title">{SERVICES[o.service].name}</Text>
            <Text muted>{`${o.code} · ${pickupWhen(o)}${o.speed === 'express' ? ' · Express' : ''}`}</Text>
          </View>
          {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}
          <Card>
            <Pill label={customerLabel(o.stage)} tone={stageTone(o.stage)} />
            {o.stage === 'cancelled' ? <Text muted>This order was cancelled.</Text> : <Stepper stage={o.stage} />}
          </Card>

          {(o.stage === 'pickup_assigned' || o.stage === 'out_for_delivery') && where.data ? (
            <Card>
              <Text variant="heading">{o.stage === 'pickup_assigned' ? 'Your pickup partner' : 'Your delivery partner'}</Text>
              <Text variant="small" muted>{`Location updated ${ago(where.data.updated_at)}`}</Text>
              <Button title="See on map" icon="map-outline" kind="secondary" small onPress={() => Linking.openURL(mapsLink(where.data!.lat, where.data!.lng))} />
            </Card>
          ) : null}

          {contact.data ? (
            <Card>
              <Text variant="heading">Your station master</Text>
              <Text>{contact.data.personal ? `${contact.data.name} is looking after your utensils at the station. Call or WhatsApp with any question about this order.` : `Your utensils are at ${contact.data.station}. Call or WhatsApp the station with any question about this order.`}</Text>
              {contact.data.phone ? (
                <>
                  <Line label={contact.data.personal ? contact.data.name : 'Station'} value={prettyPhone(contact.data.phone)} />
                  <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
                    <Button title="Call" icon="call-outline" small onPress={() => Linking.openURL(`tel:${dialable(contact.data!.phone!)}`)} />
                    <Button title="WhatsApp" icon="logo-whatsapp" kind="secondary" small onPress={() => Linking.openURL(whatsappLink(contact.data!.phone!, `Hi, about my YelloBox order ${o.code}: `))} />
                  </View>
                </>
              ) : null}
            </Card>
          ) : null}

          {o.stage === 'delivered' ? <FeedbackCard orderId={o.id} existing={feedback.data} onSaved={feedback.refresh} /> : null}

          {damage.data?.length ? (
            <Card>
              <Text variant="heading">Existing damage noted at pickup</Text>
              <Text variant="small" muted>Our partner recorded these before washing, so nothing is blamed on the wash.</Text>
              {damage.data.map((d) => (
                <View key={d.id} style={{ gap: space.xs }}>
                  <Line label={d.item} value={d.note ?? ''} />
                  {d.customer_approved_at ? (
                    <Text variant="small" muted>You confirmed this.</Text>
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
          ) : null}

          <Card>
            <Text variant="heading">Photos</Text>
            <PhotoStrip photos={photos.data ?? []} />
          </Card>

          <Card>
            <Text variant="heading">Details</Text>
            {(items.data ?? []).map((i) => <Line key={i.id} label={i.name} value={`× ${i.qty}`} />)}
            <Line label="Crates" value={String(o.crates)} />
            <Line label="Weight" value={o.weight_kg != null ? `${o.weight_kg} kg` : o.est_kg != null ? `About ${o.est_kg} kg` : 'Weighed at pickup'} />
            {o.pickup_seal ? <Line label="Pickup seal" value={o.pickup_seal} /> : null}
            {o.delivery_seal ? <Line label="Delivery seal" value={o.delivery_seal} /> : null}
            {o.fragile ? <Line label="Fragile" value={o.fragile_note ?? 'Yes'} /> : null}
            <Line label="Address" value={o.address} />
          </Card>

          {o.stage === 'out_for_delivery' && o.delivery_seal ? (
            <Notice text={`Your crate is sealed with ${o.delivery_seal}. Check the seal is unbroken and the code matches before you accept it.`} />
          ) : null}

          {canCancel ? (
            <Button
              title="Cancel pickup"
              kind="danger"
              loading={busy}
              onPress={() =>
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
                ])
              }
            />
          ) : null}
        </>
      )}
    </Screen>
  );
}

const ABOUT: { key: FeedbackAbout; label: string }[] = [
  { key: 'overall', label: 'Overall' },
  { key: 'pickup', label: 'Pickup' },
  { key: 'station', label: 'Washing' },
  { key: 'delivery', label: 'Delivery' },
];

/** Stars, an optional note, and "this is a complaint". Low ratings count as complaints. */
function FeedbackCard({ orderId, existing, onSaved }: { orderId: string; existing: { rating: number; comment: string | null; complaint: boolean; about: FeedbackAbout } | null; onSaved: () => void }) {
  const t = useTheme();
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [about, setAbout] = useState<FeedbackAbout>(existing?.about ?? 'overall');
  const [comment, setComment] = useState(existing?.comment ?? '');
  const [complaint, setComplaint] = useState(existing?.complaint ?? false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (existing && !editing) {
    return (
      <Card>
        <Text variant="heading">{existing.complaint ? 'Your complaint' : 'Your feedback'}</Text>
        <Text variant="title" color={t.accent}>{'★'.repeat(existing.rating) + '☆'.repeat(5 - existing.rating)}</Text>
        {existing.comment ? <Text>{existing.comment}</Text> : null}
        {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}
        <Button
          title="Change"
          kind="secondary"
          small
          onPress={() => {
            setRating(existing.rating);
            setAbout(existing.about);
            setComment(existing.comment ?? '');
            setComplaint(existing.complaint);
            setEditing(true);
          }}
        />
      </Card>
    );
  }

  const low = rating > 0 && rating <= 2;
  async function send() {
    if (!rating) return setMsg({ ok: false, text: 'Tap the stars to rate this order.' });
    setBusy(true);
    const r = await giveFeedback({ orderId, rating, comment: comment.trim() || undefined, complaint, about });
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) {
      setEditing(false);
      onSaved();
    }
  }

  return (
    <Card>
      <Text variant="heading">How was this order?</Text>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} onPress={() => setRating(n)} hitSlop={6}>
            <Text variant="title" color={n <= rating ? t.accent : t.textMuted} style={{ fontSize: 34, lineHeight: 40 }}>{n <= rating ? '★' : '☆'}</Text>
          </Pressable>
        ))}
      </View>
      <Text variant="small" muted>What is it about?</Text>
      <Chips options={ABOUT} value={about} onChange={setAbout} />
      <Field
        label={complaint || low ? 'What went wrong?' : 'Anything to tell us? (optional)'}
        value={comment}
        onChangeText={setComment}
        multiline
        style={{ minHeight: 72, textAlignVertical: 'top' }}
      />
      <Chips
        options={[{ key: 'no', label: 'Just feedback' }, { key: 'yes', label: 'This is a complaint' }]}
        value={complaint || low ? 'yes' : 'no'}
        onChange={(k) => setComplaint(k === 'yes')}
      />
      {low ? <Text variant="small" muted>Sorry it wasn’t good. The station owner sees this as a complaint and will call you.</Text> : null}
      {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}
      <Button title="Send" icon="send-outline" loading={busy} onPress={send} />
    </Card>
  );
}
