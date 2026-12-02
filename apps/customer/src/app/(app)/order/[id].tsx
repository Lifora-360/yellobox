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
} from '@yellobox/core';
import { Button, Card, Notice, Pill, Screen, Text, space } from '@yellobox/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, View } from 'react-native';

export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useQuery(() => fetchOrder(id), [id]);
  const items = useQuery(() => fetchOrderItems(id), [id]);
  const photos = useQuery(() => fetchPhotos(id), [id]);
  const damage = useQuery(() => fetchDamage(id), [id]);
  const where = useQuery(() => fetchOrderPartnerLocation(id), [id]);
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
    <Screen>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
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
