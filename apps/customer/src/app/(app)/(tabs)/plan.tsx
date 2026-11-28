import { fetchPlans, inr, useQuery } from '@yellobox/core';
import { Card, Empty, Screen, Text, space } from '@yellobox/ui';
import { View } from 'react-native';

export default function Plans() {
  const plans = useQuery(fetchPlans, []);
  return (
    <Screen>
      <Text variant="title">Plans</Text>
      <Text muted>Monthly, 26 service days. Subscribing and paying in the app arrive in phase 3.</Text>
      {plans.error ? <Text muted>{plans.error}</Text> : null}
      {!plans.loading && !plans.data?.length ? <Empty icon="pricetag-outline" title="No plans yet" /> : null}
      {(plans.data ?? []).map((p) => (
        <Card key={p.code}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Text variant="heading">{p.name}</Text>
              <Text variant="small" muted>{`${p.people} · ${p.kg_per_day} kg a day · ${p.pickups_per_day} pickup${p.pickups_per_day > 1 ? 's' : ''} a day`}</Text>
            </View>
            <Text variant="title">{inr(p.price_inr)}</Text>
          </View>
          <Text>{p.perk}</Text>
        </Card>
      ))}
    </Screen>
  );
}
