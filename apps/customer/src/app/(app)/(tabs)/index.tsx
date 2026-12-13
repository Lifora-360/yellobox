import { OrderCard, SERVICES, SERVICE_ICON, fetchMyOrders, useAuth, useOrdersLive, useQuery, type ServiceCode, refreshAll } from '@yellobox/core';
import { Button, Card, Emblem, Row, Text, Screen, space, useTheme } from '@yellobox/ui';
import { router } from 'expo-router';
import { View } from 'react-native';

import { PlanCard } from '../../../PlanCard';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const t = useTheme();
  const { profile } = useAuth();
  const orders = useQuery(fetchMyOrders, []);
  useOrdersLive(orders.refresh);
  const active = (orders.data ?? []).filter((o) => o.stage !== 'delivered' && o.stage !== 'cancelled');
  const first = profile?.full_name?.split(' ')[0];

  return (
    <Screen onRefresh={refreshAll}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingRight: 44 }}>
        <Emblem size={44} />
        <View style={{ flex: 1 }}>
          <Text variant="title">{first ? `${greeting()}, ${first}` : greeting()}</Text>
          {profile?.address ? <Text variant="small" muted numberOfLines={1}>{profile.address}</Text> : null}
        </View>
      </View>

      <PlanCard />

      {active.length ? (
        <View style={{ gap: space.sm }}>
          <Text variant="heading">On the move</Text>
          {active.map((o) => (
            <OrderCard key={o.id} order={o} audience="customer" onPress={() => router.push({ pathname: '/order/[id]', params: { id: o.id } })} />
          ))}
        </View>
      ) : null}

      <View style={{ gap: space.sm }}>
        <Text variant="heading">What needs cleaning?</Text>
        {(Object.keys(SERVICES) as ServiceCode[]).map((k) => (
          <Row
            key={k}
            icon={SERVICE_ICON[k]}
            tone={SERVICES[k].inPlan ? 'accent' : 'info'}
            title={SERVICES[k].name}
            subtitle={SERVICES[k].blurb}
            onPress={() => router.push({ pathname: '/book', params: { service: k } })}
          />
        ))}
      </View>
    </Screen>
  );
}
