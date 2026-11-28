import {
  Line,
  PhotoStrip,
  SERVICES,
  SLOTS,
  STAGE_LABEL,
  dayLabel,
  fetchDamage,
  fetchOrder,
  fetchOrderItems,
  fetchPhotos,
  fetchSettings,
  partnerCollect,
  partnerDeliver,
  reportDamage,
  stageTone,
  uploadEvidence,
  useAuth,
  useOrdersLive,
  useQuery,
} from '@yellobox/core';
import { EvidenceCamera, SealScanner } from '@yellobox/core/src/camera';
import { Button, Card, Field, Notice, Pill, Screen, Text, space } from '@yellobox/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

type Mode = { kind: 'view' } | { kind: 'photo'; photoKind: 'pickup' | 'delivery' } | { kind: 'damage' } | { kind: 'seal' };

export default function Job() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const order = useQuery(() => fetchOrder(id), [id]);
  const items = useQuery(() => fetchOrderItems(id), [id]);
  const photos = useQuery(() => fetchPhotos(id), [id]);
  const damage = useQuery(() => fetchDamage(id), [id]);
  const settings = useQuery(() => fetchSettings(profile?.station_id ?? ''), [profile?.station_id]);
  const [mode, setMode] = useState<Mode>({ kind: 'view' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [weight, setWeight] = useState('');
  const [dItem, setDItem] = useState('');
  const [dNote, setDNote] = useState('');

  const refresh = useCallback(() => {
    order.refresh();
    photos.refresh();
    damage.refresh();
  }, [order.refresh, photos.refresh, damage.refresh]);
  useOrdersLive(order.refresh);

  const o = order.data;
  if (!o) {
    return (
      <Screen>
        <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
        <Text muted>{order.loading ? 'Loading…' : 'This job isn’t assigned to you any more.'}</Text>
      </Screen>
    );
  }

  const isPickup = o.stage === 'pickup_assigned';
  const isDelivery = o.stage === 'out_for_delivery';
  const pickupPhotos = (photos.data ?? []).filter((p) => p.kind === 'pickup').length;
  const deliveryPhotos = (photos.data ?? []).filter((p) => p.kind === 'delivery').length;
  const allowTyping = settings.data ? !settings.data.require_scan : false;

  const done = (ok: boolean, text: string) => {
    setMsg({ ok, text });
    setMode({ kind: 'view' });
    refresh();
  };

  // ---- full-screen steps
  if (mode.kind === 'photo') {
    return (
      <Screen>
        <Text variant="title">{mode.photoKind === 'pickup' ? 'Photo of the utensils' : 'Photo at the door'}</Text>
        {busy ? <Text muted>Uploading…</Text> : null}
        <EvidenceCamera
          hint={mode.photoKind === 'pickup' ? 'Show all the items laid out before they go in the crate.' : 'Show the sealed crate with the seal visible.'}
          onCancel={() => setMode({ kind: 'view' })}
          onTaken={async (uri) => {
            setBusy(true);
            const r = await uploadEvidence(o.id, uri, mode.photoKind);
            setBusy(false);
            done(!r.error, r.error ?? 'Photo saved.');
          }}
        />
      </Screen>
    );
  }

  if (mode.kind === 'damage') {
    return (
      <Screen>
        <Text variant="title">Record existing damage</Text>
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
              done(!err, err ?? 'Damage recorded. The customer can see it in their app.');
            }}
          />
        ) : (
          <>
            <Text muted>Fill in both boxes, then the camera opens.</Text>
            <Button title="Cancel" kind="secondary" onPress={() => setMode({ kind: 'view' })} />
          </>
        )}
        {busy ? <Text muted>Uploading…</Text> : null}
      </Screen>
    );
  }

  if (mode.kind === 'seal') {
    return (
      <Screen>
        <Text variant="title">{isPickup ? 'Seal the crate' : 'Check the seal'}</Text>
        <Text muted>
          {isPickup ? 'Fix a new seal on the crate and scan it.' : `Scan the seal on the crate. It should be ${o.delivery_seal}.`}
        </Text>
        <SealScanner
          allowTyping={allowTyping}
          onCancel={() => setMode({ kind: 'view' })}
          onScan={async (code) => {
            setBusy(true);
            const r = isPickup ? await partnerCollect(o.id, code, Number(weight) || undefined) : await partnerDeliver(o.id, code);
            setBusy(false);
            done(r.ok, r.message);
          }}
        />
        {busy ? <Text muted>Checking…</Text> : null}
      </Screen>
    );
  }

  // ---- job overview
  return (
    <Screen>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
      <View style={{ gap: space.xs }}>
        <Text variant="title">{isDelivery ? 'Delivery' : 'Pickup'}</Text>
        <Text muted>{`${o.code} · ${SERVICES[o.service].name} · ${dayLabel(o.pickup_date)}, ${SLOTS[o.slot]}`}</Text>
        <Pill label={STAGE_LABEL[o.stage]} tone={stageTone(o.stage)} />
      </View>
      {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}

      <Card>
        <Text variant="heading">Address</Text>
        <Text>{o.address}</Text>
        {o.fragile ? <Notice tone="danger" text={`Fragile: ${o.fragile_note ?? 'handle with care'}`} /> : null}
      </Card>

      {isPickup ? (
        <>
          <Card>
            <Text variant="heading">1. Count the items</Text>
            {(items.data ?? []).map((i) => <Line key={i.id} label={i.name} value={`× ${i.qty}`} />)}
            {!items.data?.length ? <Text muted>No item list. Count with the customer.</Text> : null}
            <Line label="Crates" value={String(o.crates)} />
          </Card>
          <Card>
            <Text variant="heading">2. Photograph them</Text>
            <Text variant="small" muted>{pickupPhotos ? `${pickupPhotos} photo${pickupPhotos > 1 ? 's' : ''} taken` : 'At least one photo is needed before sealing.'}</Text>
            <Button title="Take photo" icon="camera-outline" kind="secondary" onPress={() => setMode({ kind: 'photo', photoKind: 'pickup' })} />
          </Card>
          <Card>
            <Text variant="heading">3. Note any existing damage</Text>
            {(damage.data ?? []).map((d) => <Line key={d.id} label={d.item} value={d.note ?? ''} />)}
            <Button title="Record damage" icon="alert-circle-outline" kind="secondary" onPress={() => setMode({ kind: 'damage' })} />
          </Card>
          <Card>
            <Text variant="heading">4. Weigh and seal</Text>
            <Field label="Weight (kg)" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} placeholder={o.est_kg ? `About ${o.est_kg}` : '0.0'} />
            <Button title="Scan seal and finish pickup" icon="qr-code-outline" disabled={!pickupPhotos} onPress={() => setMode({ kind: 'seal' })} />
          </Card>
        </>
      ) : null}

      {o.stage === 'collected' ? (
        <Card>
          <Text variant="heading">Take the crate to the station</Text>
          <Line label="Seal" value={o.pickup_seal ?? ''} />
          <Text variant="small" muted>The station scans this seal when you hand it over.</Text>
        </Card>
      ) : null}

      {isDelivery ? (
        <>
          <Card>
            <Line label="Seal on the crate" value={o.delivery_seal ?? ''} />
            <Text variant="small" muted>Show the customer the seal is unbroken before you hand over.</Text>
          </Card>
          <Card>
            <Text variant="heading">1. Photo at the door</Text>
            <Text variant="small" muted>{deliveryPhotos ? 'Photo taken' : 'Needed before you can finish.'}</Text>
            <Button title="Take photo" icon="camera-outline" kind="secondary" onPress={() => setMode({ kind: 'photo', photoKind: 'delivery' })} />
          </Card>
          <Button title="2. Scan seal and hand over" icon="qr-code-outline" disabled={!deliveryPhotos} onPress={() => setMode({ kind: 'seal' })} />
        </>
      ) : null}

      <Card>
        <Text variant="heading">Photos</Text>
        <PhotoStrip photos={photos.data ?? []} />
      </Card>
    </Screen>
  );
}
