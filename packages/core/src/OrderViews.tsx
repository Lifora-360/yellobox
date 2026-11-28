import { Icon, Pill, Row, Text, space, useTheme, type IconName, type Tone } from '@yellobox/ui';
import { View } from 'react-native';

import { CUSTOMER_STEPS, SERVICES, SLOTS, STAGE_LABEL, customerStep } from './domain';
import type { Order, ServiceCode, Stage } from './types';

export const SERVICE_ICON: Record<ServiceCode, IconName> = {
  everyday: 'restaurant-outline',
  heavy: 'flame-outline',
  pooja: 'sunny-outline',
  silver: 'sparkles-outline',
};

export function stageTone(stage: Stage): Tone {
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

/** One order as a tappable row. Customers see friendly step names; the team sees exact stages. */
export function OrderCard({ order, audience, who, onPress }: { order: Order; audience: 'customer' | 'team'; who?: string; onPress?: () => void }) {
  const label = audience === 'customer' ? CUSTOMER_STEPS[customerStep(order.stage)].label : STAGE_LABEL[order.stage];
  const sub = [order.code, who, `${dayLabel(order.pickup_date)} · ${SLOTS[order.slot]}`].filter(Boolean).join(' · ');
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
