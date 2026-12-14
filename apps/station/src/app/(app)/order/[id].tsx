import {
  Line,
  PhotoStrip,
  SERVICES,
  SLOTS,
  STAGE_LABEL,
  assignPartner,
  claimStationMaster,
  fetchOrderFeedback,
  prettyPhone,
  resolveFeedback,
  supabase,
  clearFlag,
  dayLabel,
  fetchDamage,
  fetchOrder,
  fetchOrderEvents,
  fetchOrderItems,
  fetchPartners,
  fetchPhotos,
  pickupWhen,
  stageTone,
  stationAdvance,
  stationDispatch,
  stationHandBack,
  reportDamage,
  stationReceive,
  uploadEvidence,
  useAuth,
  useOrdersLive,
  useQuery,
  type FlowResult,
  type PhotoKind,
  goBack, refreshAll
} from '@yellobox/core';
import { EvidenceCamera, SealScanner } from '@yellobox/core/src/camera';
import { Button, Card, Chips, Field, Notice, Pill, Screen, Text, space } from '@yellobox/ui';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

type Mode = { kind: 'view' } | { kind: 'receive' } | { kind: 'dispatch' } | { kind: 'handback' } | { kind: 'damage' } | { kind: 'photo'; photoKind: PhotoKind };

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
    () => supabase.from('profiles').select('id, full_name, phone, staff_level').eq('id', smId ?? '00000000-0000-0000-0000-000000000000').maybeSingle<{ id: string; full_name: string | null; phone: string | null; staff_level: 'owner' | 'manager' | 'counter' | null }>(),
    [smId],
  );
  const feedback = useQuery(() => fetchOrderFeedback(id), [id]);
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
    events.refresh();
    feedback.refresh();
  }, [order.refresh, photos.refresh, damage.refresh, events.refresh, feedback.refresh]);
  useOrdersLive(refresh);

  const o = order.data;
  if (!o) {
    return (
      <Screen onRefresh={refreshAll}>
        <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => goBack()} />
        <Text muted>{order.loading ? 'Loading…' : 'Order not found.'}</Text>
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
      <Screen>
        <Text variant="title">{receiving ? 'Check the pickup seal' : mode.kind === 'handback' ? 'Seal and hand back' : 'Seal the clean crate'}</Text>
        <Text muted>{receiving ? `Scan the seal on the crate. It should be ${o.pickup_seal}.` : 'Fix a new seal on the packed crate and scan it.'}</Text>
        <SealScanner
          onCancel={() => setMode({ kind: 'view' })}
          onScan={(code) =>
            run(receiving ? stationReceive(o.id, code, Number(weight) || undefined) : mode.kind === 'handback' ? stationHandBack(o.id, code) : stationDispatch(o.id, code))
          }
        />
        {busy ? <Text muted>Checking…</Text> : null}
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
              setMsg({ ok: !err, text: err ?? 'Damage recorded. Show it to the customer.' });
              setMode({ kind: 'view' });
              refresh();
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

  if (mode.kind === 'photo') {
    return (
      <Screen>
        <Text variant="title">Evidence photo</Text>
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
        {busy ? <Text muted>Uploading…</Text> : null}
      </Screen>
    );
  }

  const photoButton = (kind: PhotoKind, title: string) => (
    <Button title={title} icon="camera-outline" kind="secondary" small onPress={() => setMode({ kind: 'photo', photoKind: kind })} />
  );

  return (
    <Screen onRefresh={refreshAll}>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => goBack()} />
      <View style={{ gap: space.xs }}>
        <Text variant="title">{o.code}</Text>
        <Text muted>{`${SERVICES[o.service].name} · ${o.walk_in ? 'Walk-in' : pickupWhen(o)}${o.speed === 'express' ? ' · Express' : ''}`}</Text>
        <Pill label={STAGE_LABEL[o.stage]} tone={stageTone(o.stage)} />
      </View>
      {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}
      {o.flag ? (
        <Card>
          <Notice tone="danger" text={o.flag} />
          {isManager ? <Button title="Mark as dealt with" kind="secondary" small onPress={() => run(clearFlag(o.id))} /> : null}
        </Card>
      ) : null}

      {['at_station', 'cleaning', 'cleaned', 'out_for_delivery'].includes(o.stage) || o.station_master_id ? (
        <Card>
          <Text variant="heading">Station master</Text>
          {master.data ? (
            <Line label={master.data.id === profile?.id ? 'You' : (master.data.full_name ?? 'Staff')} value={master.data.phone ? prettyPhone(master.data.phone) : 'No mobile number yet'} />
          ) : (
            <Text muted>Not set yet. Whoever receives the crate becomes the station master.</Text>
          )}
          {['at_station', 'cleaning', 'cleaned', 'out_for_delivery'].includes(o.stage) ? (
            <Text variant="small" muted>The customer sees this name and number until the order is delivered, so they can call about it.</Text>
          ) : null}
          {o.station_master_id !== profile?.id && o.stage !== 'delivered' && o.stage !== 'cancelled' ? (
            <Button title="I’m handling this order" icon="hand-left-outline" kind="secondary" small loading={busy} onPress={() => run(claimStationMaster(o.id))} />
          ) : null}
          {master.data && master.data.id === profile?.id && !master.data.phone ? (
            <Notice tone="danger" text="Add your mobile number in More so the customer can reach you. Until then they see the station’s number." />
          ) : null}
        </Card>
      ) : null}

      {feedback.data ? (
        <Card>
          <Text variant="heading">{feedback.data.complaint ? 'Customer complaint' : 'Customer feedback'}</Text>
          <Line label="Rating" value={`${'★'.repeat(feedback.data.rating)}${'☆'.repeat(5 - feedback.data.rating)}`} />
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
      ) : null}

      {/* Next step for this stage */}
      {o.stage === 'requested' || o.stage === 'pickup_assigned' ? (
        <Card>
          <Text variant="heading">{o.stage === 'requested' ? 'Assign a pickup partner' : 'Pickup partner'}</Text>
          {partnerOptions.length ? (
            <Chips options={partnerOptions} value={o.pickup_partner_id} onChange={(pid) => run(assignPartner(o.id, pid, 'pickup'))} />
          ) : (
            <Text muted>No partners yet. Add them from More → Partners.</Text>
          )}
        </Card>
      ) : null}

      {o.stage === 'collected' ? (
        <Card>
          <Text variant="heading">Receive the crate</Text>
          <Line label="Brought by" value={partnerName(o.pickup_partner_id)} />
          <Line label="Expected seal" value={o.pickup_seal ?? ''} />
          <Field label="Weight at station (kg, optional)" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} placeholder={o.weight_kg ? String(o.weight_kg) : ''} />
          <Button title="Scan seal to receive" icon="qr-code-outline" onPress={() => setMode({ kind: 'receive' })} />
        </Card>
      ) : null}

      {o.stage === 'at_station' ? (
        <Card>
          <Text variant="heading">{o.walk_in ? 'Check in with the customer' : 'Opened and checked'}</Text>
          {o.walk_in ? <Text variant="small" muted>Count the items with the customer, photograph them, and note any damage before washing.</Text> : null}
          {photoButton(o.walk_in ? 'walk_in' : 'arrival', o.walk_in ? 'Photo of the items' : 'Photo on opening')}
          <Button title="Record damage" icon="alert-circle-outline" kind="secondary" small onPress={() => setMode({ kind: 'damage' })} />
          <Button title="Start washing" icon="water-outline" loading={busy} onPress={() => run(stationAdvance(o.id, 'cleaning'))} />
        </Card>
      ) : null}

      {o.stage === 'cleaning' ? (
        <Card>
          <Text variant="heading">Washing</Text>
          <Button title="Mark as clean" icon="sparkles-outline" loading={busy} onPress={() => run(stationAdvance(o.id, 'cleaned'))} />
        </Card>
      ) : null}

      {o.walk_in && o.stage === 'cleaned' ? (
        <Card>
          <Text variant="heading">Hand back at the counter</Text>
          {photoButton('cleaned', 'Photo of clean items')}
          <Button title="Seal and hand back" icon="qr-code-outline" onPress={() => setMode({ kind: 'handback' })} />
        </Card>
      ) : null}

      {!o.walk_in && (o.stage === 'at_station' || o.stage === 'cleaning' || o.stage === 'cleaned') ? (
        <Card>
          <Text variant="heading">Delivery partner</Text>
          {partnerOptions.length ? (
            <Chips options={partnerOptions} value={o.delivery_partner_id} onChange={(pid) => run(assignPartner(o.id, pid, 'delivery'))} />
          ) : (
            <Text muted>No partners yet.</Text>
          )}
          {o.stage === 'cleaned' ? (
            <>
              {photoButton('cleaned', 'Photo of clean items')}
              <Button title="Pack, seal and send out" icon="qr-code-outline" disabled={!o.delivery_partner_id} onPress={() => setMode({ kind: 'dispatch' })} />
              {!o.delivery_partner_id ? <Text variant="small" muted>Choose a delivery partner first.</Text> : null}
            </>
          ) : null}
        </Card>
      ) : null}

      {o.stage === 'out_for_delivery' ? (
        <Card>
          <Text variant="heading">Out for delivery</Text>
          <Line label="Partner" value={partnerName(o.delivery_partner_id)} />
          <Line label="Seal" value={o.delivery_seal ?? ''} />
        </Card>
      ) : null}

      {damage.data?.length ? (
        <Card>
          <Text variant="heading">Existing damage</Text>
          {damage.data.map((d) => (
            <Line key={d.id} label={d.item} value={`${d.note ?? ''}${d.customer_approved_at ? ' · customer confirmed' : ''}`} />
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
        <Line label="Weight" value={o.weight_kg != null ? `${o.weight_kg} kg` : o.est_kg != null ? `About ${o.est_kg} kg` : '—'} />
        {o.fragile ? <Line label="Fragile" value={o.fragile_note ?? 'Yes'} /> : null}
        <Line label="Address" value={o.address} />
        {o.speed === 'express' ? <Line label="Express" value={`Back within the hour · ₹${o.express_fee}`} /> : null}
      </Card>

      <Card>
        <Text variant="heading">History</Text>
        {(events.data ?? []).map((e) => (
          <Line key={e.id} label={STAGE_LABEL[e.stage]} value={new Date(e.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} />
        ))}
      </Card>
    </Screen>
  );
}
