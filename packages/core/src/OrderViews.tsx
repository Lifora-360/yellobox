import { Icon, Pill, Row, Text, space, useTheme, type IconName, type Tone } from '@yellobox/ui';
import { Image } from 'expo-image';
import { ScrollView, View } from 'react-native';

import { CUSTOMER_STEPS, SERVICES, SLOTS, STAGE_LABEL, customerStep } from './domain';
import type { Order, Photo, ServiceCode, Stage } from './types';

export const SERVICE_ICON: Record<ServiceCode, IconName> = {
  everyday: 'restaurant-outline',
  heavy: 'flame-outline',
  pooja: 'sunny-outline',
  silver: 'sparkles-outline',
};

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

/** "Today, 9:30 AM" or "Tomorrow, Morning" for orders booked before exact times. */
export const pickupWhen = (o: Pick<Order, 'pickup_date' | 'pickup_time' | 'slot'>) =>
  `${dayLabel(o.pickup_date)}, ${o.pickup_time ? timeLabel(o.pickup_time) : SLOTS[o.slot]}`;

export const customerLabel = (stage: Stage) =>
  stage === 'cancelled' ? 'Cancelled' : CUSTOMER_STEPS[customerStep(stage)].label;

/** One order as a tappable row. Customers see friendly step names; the team sees exact stages. */
export function OrderCard({ order, audience, who, onPress }: { order: Order; audience: 'customer' | 'team'; who?: string; onPress?: () => void }) {
  const label = audience === 'customer' ? customerLabel(order.stage) : STAGE_LABEL[order.stage];
  const sub = [order.code, who, order.walk_in ? 'Walk-in' : pickupWhen(order)].filter(Boolean).join(' · ');
  return (
    <View style={{ gap: space.sm }}>
      <Row
        icon={SERVICE_ICON[order.service]}
        tone={SERVICES[order.service].inPlan ? 'accent' : 'info'}
        title={SERVICES[order.service].name}
        subtitle={sub}
        right={<Pill label={label} tone={stageTone(order.stage)} />}
        onPress={onPress}
      />
      {order.speed === 'express' ? <Pill label="Express" tone="accent" /> : null}
      {order.flag && audience === 'team' ? <Pill label={order.flag} tone="danger" /> : null}
      {order.fragile ? <Pill label={`Fragile${order.fragile_note ? ': ' + order.fragile_note : ''}`} tone="danger" /> : null}
    </View>
  );
}

/** The six-step customer tracker. */
export function Stepper({ stage }: { stage: Stage }) {
  const t = useTheme();
  const now = customerStep(stage);
  const done = stage === 'delivered';
  return (
    <View style={{ gap: 0 }}>
      {CUSTOMER_STEPS.map((s, i) => {
        const isDone = i < now || done;
        const isNow = i === now && !done;
        const last = i === CUSTOMER_STEPS.length - 1;
        return (
          <View key={s.label} style={{ flexDirection: 'row', gap: space.md }}>
            <View style={{ alignItems: 'center', width: 28 }}>
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isDone ? t.success : isNow ? t.accent : t.surface,
                  borderWidth: 2,
                  borderColor: isDone ? t.success : isNow ? t.accent : t.line,
                }}>
                {isDone ? <Icon name="checkmark" size={16} color={t.onPrimary} /> : null}
              </View>
              {!last ? <View style={{ width: 2, flex: 1, minHeight: 18, backgroundColor: isDone ? t.success : t.line }} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : space.lg }}>
              <Text variant={isDone || isNow ? 'strong' : 'body'} muted={!isDone && !isNow}>
                {s.label}
              </Text>
              <Text variant="small" muted>
                {s.detail}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Label on the left, value on the right. */
export function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
      <Text muted>{label}</Text>
      <Text variant="strong" style={{ flexShrink: 1, textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

const PHOTO_LABEL: Record<Photo['kind'], string> = {
  pickup: 'At pickup',
  damage: 'Existing damage',
  arrival: 'At the station',
  cleaned: 'After cleaning',
  packed: 'Packed',
  delivery: 'At delivery',
  walk_in: 'Walk-in',
};

/** Evidence photos in a sideways strip. */
export function PhotoStrip({ photos }: { photos: (Photo & { url: string })[] }) {
  const t = useTheme();
  if (!photos.length) return <Text variant="small" muted>No photos yet.</Text>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
      {photos.map((p) => (
        <View key={p.id} style={{ width: 132, gap: 4 }}>
          <Image source={{ uri: p.url }} style={{ width: 132, height: 132, borderRadius: 14, backgroundColor: t.surfaceAlt }} contentFit="cover" accessibilityLabel={PHOTO_LABEL[p.kind]} />
          <Text variant="small" muted numberOfLines={2}>{p.note ?? PHOTO_LABEL[p.kind]}</Text>
        </View>
      ))}
    </ScrollView>
  );
}
