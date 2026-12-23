import { Group, Icon, Pill, Row, StepBar, Text, Vessel, brand, buzz, radius, space, useTheme, vesselFor, type InCrate, type Metal, type Tone, type VesselKind } from '@yellobox/ui';
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CUSTOMER_STEPS, SERVICES, SLOTS, STAGE_LABEL, customerStep } from './domain';
import type { Order, OrderEvent, Photo, ServiceCode, Settings, Stage } from './types';

/** The drawing that stands for each service. */
export const SERVICE_VESSEL: Record<ServiceCode, VesselKind> = { everyday: 'plate', heavy: 'kadai', pooja: 'lamp', silver: 'tumbler' };

const TYPICAL: Record<ServiceCode, VesselKind[]> = {
  everyday: ['tumbler', 'plate', 'tiffin', 'bowl', 'cup'],
  heavy: ['kadai', 'cooker', 'tawa'],
  pooja: ['lamp', 'pot', 'bell'],
  silver: ['tumbler', 'plate', 'bowl'],
};
const metalFor = (service: ServiceCode): Metal | undefined => (service === 'pooja' ? 'brass' : service === 'silver' ? 'steel' : undefined);

/** What stands in the crate for an order: its counted items, or typical ones until they load. */
export function vesselsFor(service: ServiceCode, items?: { name: string; qty: number }[] | null): InCrate[] {
  const metal = metalFor(service);
  if (!items?.length) return TYPICAL[service].map((kind, i) => ({ id: `${service}${i}`, kind, metal }));
  // One of each kind first, then second ones, so a crate of 6 tumblers and 1 plate still shows both.
  const out: InCrate[] = [];
  for (let round = 0; round < 7 && out.length < 7; round++) {
    for (const i of items) if (i.qty > round && out.length < 7) out.push({ id: `${i.name}-${round}`, kind: vesselFor(i.name), metal });
  }
  return out;
}

export function stageTone(stage: Stage): Tone {
  if (stage === 'cancelled') return 'neutral';
  if (stage === 'delivered' || stage === 'out_for_delivery') return 'success';
  if (stage === 'at_station' || stage === 'cleaning' || stage === 'cleaned') return 'info';
  return 'accent';
}

export function dayLabel(iso: string) {
  const d = new Date(iso + 'T00:00');
  const today = new Date();
  const diff = Math.round((d.getTime() - new Date(today.toDateString()).getTime()) / 864e5);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "9:30 AM" from "09:30:00". */
export function timeLabel(t: string) {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "9:30 AM" from a full date and time, in the phone's own time zone. */
export function clockLabel(at: string | Date) {
  const d = new Date(at);
  return timeLabel(`${d.getHours()}:${d.getMinutes()}`);
}

/** "Today, 9:30 AM" or "Tomorrow, Morning" for orders booked before exact times. */
export const pickupWhen = (o: Pick<Order, 'pickup_date' | 'pickup_time' | 'slot'>) =>
  `${dayLabel(o.pickup_date)}, ${o.pickup_time ? timeLabel(o.pickup_time) : SLOTS[o.slot]}`;

/** "today, 9:30 AM" for the middle of a sentence. Weekday and month names keep their capitals. */
export const inSentence = (when: string) => when.replace(/^(Today|Tomorrow|Yesterday|Walk-in)/, (w) => w.toLowerCase());

export const customerLabel = (stage: Stage) =>
  stage === 'cancelled' ? 'Cancelled' : CUSTOMER_STEPS[customerStep(stage)].label;

/** What is happening to the order, said to the customer in a few words. */
export const CUSTOMER_HEADLINE: Record<Stage, string> = {
  requested: 'Pickup booked',
  pickup_assigned: 'A partner is coming',
  collected: 'Picked up and sealed',
  at_station: 'At the station',
  cleaning: 'Being washed',
  cleaned: 'Clean, being packed',
  out_for_delivery: 'On the way back',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** When the crate is due back, counted from the moment it was collected. Null before that. */
export function dueBack(o: Order, events: OrderEvent[] | null, s: Settings | null): string | null {
  if (!s || o.stage === 'delivered' || o.stage === 'cancelled') return null;
  const got = (events ?? []).find((e) => e.stage === 'collected');
  if (!got) return null;
  const start = new Date(got.at).getTime();
  if (o.speed === 'express') return clockLabel(new Date(start + s.express_minutes * 60_000));
  return clockLabel(new Date(start + s.turnaround_max_hours * 3_600_000));
}

/** Words that change how a crate is handled: express, fragile, and anything wrong. */
export function OrderTags({ order, team }: { order: Order; team?: boolean }) {
  const flagged = team && order.flag;
  const late = team && pickupLate(order);
  if (order.speed !== 'express' && !order.fragile && !flagged && !late) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
      {flagged ? <Pill label={order.flag!} tone="danger" icon="alert-circle" /> : null}
      {late ? <Pill label="Pickup is late" tone="danger" icon="time" /> : null}
      {order.speed === 'express' ? <Pill label="Express" tone="accent" icon="flash" /> : null}
      {order.fragile ? <Pill label={`Fragile${order.fragile_note ? ': ' + order.fragile_note : ''}`} tone="danger" /> : null}
    </View>
  );
}

/** True when the pickup time has passed and nobody has collected the crate yet. */
export function pickupLate(o: Order) {
  if (o.walk_in || !o.pickup_time || (o.stage !== 'requested' && o.stage !== 'pickup_assigned')) return false;
  return new Date(`${o.pickup_date}T${o.pickup_time.slice(0, 5)}:00+05:30`).getTime() < Date.now();
}

/** One order in a list. Customers read what is happening; the team reads the order number and place. */
export function OrderRow({ order, audience, who, onPress }: { order: Order; audience: 'customer' | 'team'; who?: string; onPress?: () => void }) {
  const customer = audience === 'customer';
  const when = order.walk_in ? 'Walk-in' : pickupWhen(order);
  return (
    <Row
      vessel={SERVICE_VESSEL[order.service]}
      title={customer ? CUSTOMER_HEADLINE[order.stage] : order.code}
      aside={customer ? undefined : <Pill label={STAGE_LABEL[order.stage]} tone={stageTone(order.stage)} />}
      subtitle={customer ? `${SERVICES[order.service].name}, ${inSentence(when)}` : [`${SERVICES[order.service].name}, ${inSentence(when)}`, who].filter(Boolean).join('\n')}
      below={<OrderTags order={order} team={!customer} />}
      onPress={onPress}
    />
  );
}

/** The four services as picture tiles in a sideways strip. */
export function ServicePicker({ value, onChange }: { value: ServiceCode; onChange: (k: ServiceCode) => void }) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.lg, flexGrow: 0 }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg }}>
      {(Object.keys(SERVICES) as ServiceCode[]).map((k) => {
        const on = k === value;
        return (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={SERVICES[k].name}
            onPress={() => { buzz.tick(); if (!on) onChange(k); }}
            style={{ width: 112, borderRadius: radius.lg, paddingVertical: space.md, paddingHorizontal: space.sm, alignItems: 'center', gap: 6, backgroundColor: on ? t.primary : t.surface }}>
            <Vessel kind={SERVICE_VESSEL[k]} size={46} />
            <Text variant="label" color={on ? t.onPrimary : t.text} style={{ textAlign: 'center' }}>{SERVICES[k].name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Six short bars for the six steps a customer sees. Made to sit on the crate. */
export function CustomerStepBar({ stage }: { stage: Stage }) {
  const done = stage === 'delivered';
  return <StepBar total={CUSTOMER_STEPS.length} now={done ? CUSTOMER_STEPS.length : customerStep(stage)} color={brand.banyan} track="#E3AA10" />;
}

/** The six steps in full, with the time each one happened. */
export function Timeline({ stage, events }: { stage: Stage; events?: OrderEvent[] | null }) {
  const t = useTheme();
  const now = customerStep(stage);
  const done = stage === 'delivered';
  return (
    <View>
      {CUSTOMER_STEPS.map((s, i) => {
        const isDone = i < now || done;
        const isNow = i === now && !done;
        const last = i === CUSTOMER_STEPS.length - 1;
        const at = isDone || isNow ? (events ?? []).find((e) => s.stages.includes(e.stage))?.at : undefined;
        return (
          <View key={s.label} style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ alignItems: 'center', width: 24 }}>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isDone ? t.primary : isNow ? t.accent : t.surfaceAlt,
                }}>
                {isDone ? <Icon name="checkmark" size={15} color={t.onPrimary} /> : isNow ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.onAccent }} /> : null}
              </View>
              {!last ? <View style={{ width: 3, flex: 1, minHeight: 14, backgroundColor: isDone ? t.primary : t.surfaceAlt }} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : 18 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
                <Text variant={isDone || isNow ? 'strong' : 'body'} muted={!isDone && !isNow}>{s.label}</Text>
                {at ? <Text variant="small" muted>{clockLabel(at)}</Text> : null}
              </View>
              {isNow ? <Text variant="small" muted>{s.detail}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const PHOTO_LABEL: Record<Photo['kind'], string> = {
  pickup: 'At pickup',
  damage: 'Existing damage',
  arrival: 'At the station',
  cleaned: 'After washing',
  packed: 'Packed',
  delivery: 'At delivery',
  walk_in: 'Walk-in',
};

/** Evidence photos in a sideways strip. Tap one to see it full screen. */
export function PhotoStrip({ photos, empty = 'No photos yet.' }: { photos: (Photo & { url: string })[]; empty?: string }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [open, setOpen] = useState<number | null>(null);
  if (!photos.length) return <Text muted>{empty}</Text>;
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.lg }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg }}>
        {photos.map((p, i) => (
          <Pressable key={p.id} accessibilityRole="imagebutton" accessibilityLabel={`${PHOTO_LABEL[p.kind]}, open photo`} onPress={() => setOpen(i)} style={{ width: 148, gap: 6 }}>
            <Image source={{ uri: p.url }} style={{ width: 148, height: 184, borderRadius: radius.lg, backgroundColor: t.surfaceAlt }} contentFit="cover" />
            <Text variant="small" muted numberOfLines={2}>{p.note ?? PHOTO_LABEL[p.kind]}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Modal visible={open != null} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setOpen(null)}>
        <View style={{ flex: 1, backgroundColor: '#04120F' }}>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: (open ?? 0) * width, y: 0 }}>
            {photos.map((p) => (
              <View key={p.id} style={{ width, height, justifyContent: 'center', gap: space.md }}>
                <Image source={{ uri: p.url }} style={{ width, height: height * 0.72 }} contentFit="contain" accessibilityLabel={PHOTO_LABEL[p.kind]} />
                <Text variant="strong" color="#FFFFFF" style={{ textAlign: 'center', paddingHorizontal: space.xl }}>{`${p.note ?? PHOTO_LABEL[p.kind]}, ${clockLabel(p.taken_at)}`}</Text>
              </View>
            ))}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close photo"
            onPress={() => setOpen(null)}
            style={{ position: 'absolute', top: insets.top + space.md, right: space.lg, width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" color={brand.ink} />
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

/** Orders on one sheet. */
export function OrderList({ orders, audience, who, onOpen }: { orders: Order[]; audience: 'customer' | 'team'; who?: (o: Order) => string | undefined; onOpen: (o: Order) => void }): ReactNode {
  return (
    <Group>
      {orders.map((o) => <OrderRow key={o.id} order={o} audience={audience} who={who?.(o)} onPress={() => onOpen(o)} />)}
    </Group>
  );
}
