import {
  OrderTags,
  PhotoStrip,
  SERVICES,
  STAGE_LABEL,
  dialable,
  directionsLink,
  fetchBill,
  fetchDamage,
  fetchOrder,
  fetchOrderItems,
  fetchPhotos,
  goBack,
  inSentence,
  inr,
  parseKg,
  partnerCollect,
  partnerDeliver,
  pickupWhen,
  refreshAll,
  reportDamage,
  supabase,
  uploadEvidence,
  useOrdersLive,
  useQuery,
  vesselsFor,
} from '@yellobox/core';
import { EvidenceCamera, SealScanner } from '@yellobox/core/src/camera';
import { Button, Card, Crate, Empty, Field, Line, Screen, Section, Loading, Step, Text, brand, space, type Message } from '@yellobox/ui';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';

type Mode = { kind: 'view' } | { kind: 'photo'; photoKind: 'pickup' | 'delivery' } | { kind: 'damage' } | { kind: 'seal' };

export default function Job() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useQuery(() => fetchOrder(id), [id]);
  const items = useQuery(() => fetchOrderItems(id), [id]);
  const photos = useQuery(() => fetchPhotos(id), [id]);
  const damage = useQuery(() => fetchDamage(id), [id]);
  const bill = useQuery(() => fetchBill(id), [id]);
  const customerId = order.data?.customer_id ?? null;
  const customer = useQuery(
    () => supabase.from('profiles').select('full_name, phone').eq('id', customerId ?? '00000000-0000-0000-0000-000000000000').maybeSingle<{ full_name: string | null; phone: string | null }>(),
    [customerId],
  );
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
    bill.refresh();
  }, [order.refresh, photos.refresh, damage.refresh, bill.refresh]);
  useOrdersLive(order.refresh);

  const o = order.data;
  if (!o) {
    return (
      <Screen onBack={() => goBack()} onRefresh={refreshAll}>
        {order.loading ? <Loading /> : <Empty title="Not your job any more" body="The station gave this one to someone else, or it’s finished." />}
      </Screen>
    );
  }

  const kg = parseKg(weight);
  const isPickup = o.stage === 'pickup_assigned';
  const isDelivery = o.stage === 'out_for_delivery';
  const pickupPhotos = (photos.data ?? []).filter((p) => p.kind === 'pickup').length;
  const deliveryPhotos = (photos.data ?? []).filter((p) => p.kind === 'delivery').length;

  const done = (ok: boolean, text: string) => {
    setMsg({ ok, text });
    setMode({ kind: 'view' });
    refresh();
  };

  // ---- full-screen steps
  if (mode.kind === 'photo') {
    return (
      <Screen busy={busy && 'Saving the photo'} title={mode.photoKind === 'pickup' ? 'Photo of the vessels' : 'Photo at the door'}>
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
      <Screen busy={busy && 'Saving the photo'} title="Record damage" subtitle="So nobody is blamed for it later.">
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
            <Button title="Cancel" kind="quiet" onPress={() => setMode({ kind: 'view' })} />
          </>
        )}
      </Screen>
    );
  }

  if (mode.kind === 'seal') {
    return (
      <Screen
        busy={busy && 'Checking the seal'}
        title={isPickup ? 'Seal the crate' : 'Check the seal'}
        subtitle={isPickup ? 'Fix a new seal on the crate and scan it.' : `Scan the seal on the crate. It should be ${o.delivery_seal}.`}>
        <SealScanner
          onCancel={() => setMode({ kind: 'view' })}
          onScan={async (code) => {
            setBusy(true);
            const r = isPickup ? await partnerCollect(o.id, code, kg) : await partnerDeliver(o.id, code);
            setBusy(false);
            done(r.ok, r.message);
          }}
        />
      </Screen>
    );
  }

  // ---- job overview
  const photoCount = isPickup ? pickupPhotos : deliveryPhotos;
  const photo = () => setMode({ kind: 'photo', photoKind: isPickup ? 'pickup' : 'delivery' });
  const name = customer.data?.full_name?.trim();
  const phone = customer.data?.phone;
  const collected = o.stage === 'collected';

  // One main button at a time: whatever has to happen next.
  const footer = !isPickup && !isDelivery ? null : !photoCount ? (
    <Button title="Take photo" icon="camera" onPress={photo} />
  ) : isPickup && !kg ? (
    <Button title="Enter the weight to finish" disabled />
  ) : (
    <Button title={isPickup ? 'Scan seal and finish pickup' : 'Scan seal and hand over'} icon="qr-code" onPress={() => setMode({ kind: 'seal' })} />
  );

  return (
    <Screen onBack={() => goBack()} onRefresh={refreshAll} footer={footer} message={msg} onMessageClose={() => setMsg(null)}>
      <Crate vessels={isPickup ? vesselsFor(o.service, items.data) : []} sealed={!isPickup && o.stage !== 'delivered'} seal={collected ? o.pickup_seal : o.delivery_seal}>
        <View style={{ gap: 4 }}>
          <Text variant="strong" color={brand.ink}>
            {isPickup ? `Pick up ${inSentence(pickupWhen(o))}` : isDelivery ? 'Deliver' : collected ? 'Collected' : STAGE_LABEL[o.stage]}
          </Text>
          <Text variant="title" color={brand.ink}>{collected ? 'Take the crate to the station' : o.address}</Text>
          <Text color={brand.ink}>{[name, o.code, SERVICES[o.service].name].filter(Boolean).join(', ')}</Text>
          <OrderTags order={o} team />
        </View>
        {isPickup || isDelivery ? (
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button title="Directions" icon="navigate" kind="secondary" onCrate style={{ flex: 1, paddingHorizontal: space.sm }} onPress={() => Linking.openURL(directionsLink(o.address))} />
            {phone ? <Button title="Call" icon="call" kind="secondary" onCrate style={{ flex: 1, paddingHorizontal: space.sm }} onPress={() => Linking.openURL(`tel:${dialable(phone)}`)} /> : null}
          </View>
        ) : null}
      </Crate>

      {isPickup ? (
        <View>
          <Step n={1} title="Count the items">
            <Card style={{ gap: space.sm }}>
              {(items.data ?? []).map((i) => <Line key={i.id} label={i.name} value={String(i.qty)} />)}
              {!items.data?.length ? <Text muted>No item list. Count with the customer.</Text> : null}
              <Line label="Crates" value={String(o.crates)} />
            </Card>
          </Step>
          <Step n={2} title="Photograph them" done={pickupPhotos > 0} body={pickupPhotos ? `${pickupPhotos} photo${pickupPhotos > 1 ? 's' : ''} taken` : 'All items laid out, before they go in the crate.'}>
            {pickupPhotos ? <Button title="Take another photo" icon="camera-outline" kind="secondary" small onPress={photo} /> : null}
          </Step>
          <Step n={3} title="Note any damage" body={damage.data?.length ? undefined : 'Skip this if everything is fine.'} done={!!damage.data?.length}>
            {damage.data?.length ? <Card style={{ gap: space.sm }}>{damage.data.map((d) => <Line key={d.id} label={d.item} value={d.note ?? ''} />)}</Card> : null}
            <Button title="Record damage" icon="alert-circle-outline" kind="secondary" small onPress={() => setMode({ kind: 'damage' })} />
          </Step>
          <Step n={4} title="Weigh the crate" done={kg > 0} body="The customer’s bill is made from this weight." last>
            <Field label="Weight" unit="kg" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} placeholder={o.est_kg ? `About ${o.est_kg}` : '0.0'} />
          </Step>
        </View>
      ) : null}

      {collected ? <Text muted>The station scans this seal when you hand the crate over.</Text> : null}

      {isDelivery ? (
        <View>
          <Step n={1} title="Show the seal" body={`Let the customer see that ${o.delivery_seal ?? 'the seal'} is unbroken.`} />
          <Step n={2} title="Photo at the door" done={deliveryPhotos > 0} body={deliveryPhotos ? 'Photo taken' : 'The sealed crate, with the seal in view.'} />
          {bill.data ? (
            <Step
              n={3}
              title={bill.data.status === 'due' ? `Collect ${inr(Number(bill.data.total))}` : 'Nothing to collect'}
              body={bill.data.status === 'due' ? 'In cash or UPI. Give it to the station, who mark the bill as paid.' : bill.data.status === 'paid' ? 'This order is already paid.' : 'Their plan covers this order.'}
            />
          ) : null}
          <Step n={bill.data ? 4 : 3} title="Scan and hand over" last />
        </View>
      ) : null}

      {photos.data?.length ? <Section title="Photos"><PhotoStrip photos={photos.data} /></Section> : null}
    </Screen>
  );
}
