import { CUSTOMER_STEPS, SERVICES, SLOTS, Stepper, customerStep, dayLabel, stageTone, supabase, useQuery, type Order } from '@yellobox/core';
import { Button, Card, Pill, Screen, Text, space } from '@yellobox/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
      <Text muted>{label}</Text>
      <Text variant="strong" style={{ flexShrink: 1, textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery(() => supabase.from('orders').select('*').eq('id', id).single<Order>(), [id]);
  const o = q.data;

  return (
    <Screen>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
      {!o ? (
        <Text muted>{q.loading ? 'Loading…' : 'We couldn’t find this order.'}</Text>
      ) : (
        <>
          <View style={{ gap: space.xs }}>
            <Text variant="title">{SERVICES[o.service].name}</Text>
            <Text muted>{`${o.code} · ${dayLabel(o.pickup_date)}, ${SLOTS[o.slot]}`}</Text>
          </View>
          <Card>
            <Pill label={CUSTOMER_STEPS[customerStep(o.stage)].label} tone={stageTone(o.stage)} />
            <Stepper stage={o.stage} />
          </Card>
          <Card>
            <Text variant="heading">Details</Text>
            <Line label="Crates" value={String(o.crates)} />
            <Line label="Weight" value={o.weight_kg != null ? `${o.weight_kg} kg` : 'Weighed at pickup'} />
            {o.pickup_seal ? <Line label="Pickup seal" value={o.pickup_seal} /> : null}
            {o.delivery_seal ? <Line label="Delivery seal" value={o.delivery_seal} /> : null}
            {o.fragile ? <Line label="Fragile" value={o.fragile_note ?? 'Yes'} /> : null}
            <Line label="Address" value={o.address} />
          </Card>
        </>
      )}
    </Screen>
  );
}
