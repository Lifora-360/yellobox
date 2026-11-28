import {
  Line,
  PhotoStrip,
  SERVICES,
  SLOTS,
  STAGE_LABEL,
  assignPartner,
  clearFlag,
  dayLabel,
  fetchDamage,
  fetchOrder,
  fetchOrderEvents,
  fetchOrderItems,
  fetchPartners,
  fetchPhotos,
  fetchSettings,
  stageTone,
  stationAdvance,
  stationDispatch,
  stationReceive,
  uploadEvidence,
  useAuth,
  useOrdersLive,
  useQuery,
  type FlowResult,
  type PhotoKind,
} from '@yellobox/core';
import { EvidenceCamera, SealScanner } from '@yellobox/core/src/camera';
import { Button, Card, Chips, Field, Notice, Pill, Screen, Text, space } from '@yellobox/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

type Mode = { kind: 'view' } | { kind: 'receive' } | { kind: 'dispatch' } | { kind: 'photo'; photoKind: PhotoKind };

export default function StationOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const order = useQuery(() => fetchOrder(id), [id]);
  const items = useQuery(() => fetchOrderItems(id), [id]);
  const photos = useQuery(() => fetchPhotos(id), [id]);
  const damage = useQuery(() => fetchDamage(id), [id]);
  const events = useQuery(() => fetchOrderEvents(id), [id]);
  const partners = useQuery(fetchPartners, []);
  const settings = useQuery(() => fetchSettings(profile?.station_id ?? ''), [profile?.station_id]);
  const [mode, setMode] = useState<Mode>({ kind: 'view' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [weight, setWeight] = useState('');

  const refresh = useCallback(() => {
    order.refresh();
    photos.refresh();
    damage.refresh();
    events.refresh();
  }, [order.refresh, photos.refresh, damage.refresh, events.refresh]);
  useOrdersLive(refresh);

  const o = order.data;
  if (!o) {
    return (
      <Screen>
        <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
        <Text muted>{order.loading ? 'Loading…' : 'Order not found.'}</Text>
      </Screen>
    );
  }

  const allowTyping = settings.data ? !settings.data.require_scan : false;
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

  if (mode.kind === 'receive' || mode.kind === 'dispatch') {
    const receiving = mode.kind === 'receive';
    return (
      <Screen>
        <Text variant="title">{receiving ? 'Check the pickup seal' : 'Seal the clean crate'}</Text>
        <Text muted>{receiving ? `Scan the seal on the crate. It should be ${o.pickup_seal}.` : 'Fix a new seal on the packed crate and scan it.'}</Text>
        <SealScanner
          allowTyping={allowTyping}
          onCancel={() => setMode({ kind: 'view' })}
          onScan={(code) => run(receiving ? stationReceive(o.id, code, Number(weight) || undefined) : stationDispatch(o.id, code))}
        />
        {busy ? <Text muted>Checking…</Text> : null}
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
    <Screen>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
      <View style={{ gap: space.xs }}>
        <Text variant="title">{o.code}</Text>
        <Text muted>{`${SERVICES[o.service].name} · ${dayLabel(o.pickup_date)}, ${SLOTS[o.slot]}`}</Text>
        <Pill label={STAGE_LABEL[o.stage]} tone={stageTone(o.stage)} />
      </View>
      {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}
      {o.flag ? (
        <Card>
          <Notice tone="danger" text={o.flag} />
          {isManager ? <Button title="Mark as dealt with" kind="secondary" small onPress={() => run(clearFlag(o.id))} /> : null}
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
          <Text variant="heading">Opened and checked</Text>
          {photoButton('arrival', 'Photo on opening')}
          <Button title="Start washing" icon="water-outline" loading={busy} onPress={() => run(stationAdvance(o.id, 'cleaning'))} />
        </Card>
      ) : null}

      {o.stage === 'cleaning' ? (
        <Card>
          <Text variant="heading">Washing</Text>
          <Button title="Mark as clean" icon="sparkles-outline" loading={busy} onPress={() => run(stationAdvance(o.id, 'cleaned'))} />
        </Card>
      ) : null}

      {o.stage === 'at_station' || o.stage === 'cleaning' || o.stage === 'cleaned' ? (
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
