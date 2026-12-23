import {
  CUSTOMER_HEADLINE,
  CustomerStepBar,
  OrderList,
  SERVICES,
  SERVICE_VESSEL,
  UpdatesBell,
  dayLabel,
  fetchDueBills,
  fetchMyOrders,
  inSentence,
  inr,
  pickupWhen,
  refreshAll,
  useAuth,
  useBillsLive,
  useOrdersLive,
  useQuery,
  vesselsFor,
  type Order,
  type ServiceCode,
} from '@yellobox/core';
import { Button, Crate, Emblem, LoadError, Notice, Pill, Scene, Screen, Section, Loading, Text, Vessel, brand, radius, space, useTheme } from '@yellobox/ui';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { PlanUsage, usePlan } from '../../../plan';

const open = (o: Order) => router.push({ pathname: '/order/[id]', params: { id: o.id } });

/** Most urgent first: on its way back, then furthest along. */
const ORDER: Order['stage'][] = ['out_for_delivery', 'cleaned', 'cleaning', 'at_station', 'collected', 'pickup_assigned', 'requested'];

export default function Home() {
  const t = useTheme();
  const { profile } = useAuth();
  const orders = useQuery(fetchMyOrders, []);
  useOrdersLive(orders.refresh);
  const due = useQuery(fetchDueBills, []);
  useBillsLive(due.refresh);
  const owed = (due.data ?? []).filter((b) => b.orders && b.orders.stage !== 'cancelled');
  const plan = usePlan();
  const active = (orders.data ?? [])
    .filter((o) => o.stage !== 'delivered' && o.stage !== 'cancelled')
    .sort((a, b) => ORDER.indexOf(a.stage) - ORDER.indexOf(b.stage));
  const [first, ...rest] = active;
  const name = profile?.full_name?.trim().split(' ')[0];

  return (
    <Screen
      onRefresh={refreshAll}
      right={<UpdatesBell />}
      header={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={profile?.address ? `Pickup address: ${profile.address}. Change` : 'Add your address'}
          onPress={() => router.push('/me')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Emblem size={48} />
          <View style={{ flex: 1 }}>
            <Text variant="heading" numberOfLines={1}>{name ? `Hi ${name}` : 'YelloBox'}</Text>
            <Text variant="small" muted numberOfLines={1}>{profile?.address || 'Add your address'}</Text>
          </View>
        </Pressable>
      }>
      {orders.error ? <LoadError text={orders.error} onRetry={orders.refresh} /> : null}
      {orders.loading && !orders.data ? (
        <Loading />
      ) : first ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${CUSTOMER_HEADLINE[first.stage]}, order ${first.code}. Open`} onPress={() => open(first)}>
          <Crate vessels={vesselsFor(first.service)} sealed={first.stage === 'collected' || first.stage === 'out_for_delivery'} seal={first.stage === 'collected' ? first.pickup_seal : first.delivery_seal} clean={first.stage === 'cleaned'}>
            <View style={{ gap: 2 }}>
              <Text variant="display" color={brand.ink}>{CUSTOMER_HEADLINE[first.stage]}</Text>
              <Text color={brand.ink}>{`${SERVICES[first.service].name}, ${first.stage === 'requested' || first.stage === 'pickup_assigned' ? `pickup ${inSentence(pickupWhen(first))}` : first.code}`}</Text>
            </View>
            <CustomerStepBar stage={first.stage} />
            <Button title="Follow this order" kind="ink" onPress={() => open(first)} />
          </Crate>
        </Pressable>
      ) : (
        <Crate vessels={vesselsFor('everyday')}>
          <View style={{ gap: 2 }}>
            <Text variant="display" color={brand.ink}>Sink full? Hand it over.</Text>
            <Text color={brand.ink}>{plan.guest ? 'Pay by weight, no account needed.' : 'We collect, wash and bring it all back.'}</Text>
          </View>
          <Button title="Book a pickup" kind="ink" onPress={() => router.push('/book')} />
        </Crate>
      )}

      {owed.length ? (
        <Notice tone="accent" text={owed.length === 1 ? `${inr(Number(owed[0].total))} to pay for ${owed[0].orders!.code}.` : `${inr(owed.reduce((a, b) => a + Number(b.total), 0))} to pay for ${owed.length} orders.`}>
          <Button title={owed.length === 1 ? 'See the bill' : 'See the oldest bill'} kind="secondary" small onPress={() => router.push({ pathname: '/order/[id]', params: { id: owed[0].order_id } })} />
        </Notice>
      ) : null}

      {rest.length ? (
        <Section title="Also on the move">
          <OrderList orders={rest} audience="customer" onOpen={open} />
        </Section>
      ) : null}

      {plan.plan ? (
        <PlanUsage p={plan} onHome />
      ) : plan.ready && !plan.guest ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/plan')} style={{ backgroundColor: t.surface, borderRadius: radius.lg, padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">Wash every day for less</Text>
          <Text muted>{plan.next ? `Your next plan starts ${dayLabel(plan.next.starts_on)}.` : 'A plan covers a pickup a day for 30 days.'}</Text>
          <Text variant="strong" style={{ marginTop: 6, textDecorationLine: 'underline' }}>See plans</Text>
          </View>
          <Scene kind="calendar" size={108} />
        </Pressable>
      ) : null}

      <Section title="What needs washing?">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          {(Object.keys(SERVICES) as ServiceCode[]).map((k) => (
            <Pressable
              key={k}
              accessibilityRole="button"
              accessibilityLabel={`${SERVICES[k].name}: ${SERVICES[k].blurb}`}
              onPress={() => router.push({ pathname: '/book', params: { service: k } })}
              style={({ pressed }) => ({ width: '47%', flexGrow: 1, backgroundColor: t.surface, borderRadius: radius.lg, padding: space.lg, gap: space.md, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Vessel kind={SERVICE_VESSEL[k]} size={66} />
                {plan.plan && SERVICES[k].inPlan ? <Pill label="In plan" tone="success" /> : null}
              </View>
              <View>
                <Text variant="heading">{SERVICES[k].name}</Text>
                <Text variant="small" muted>{SERVICES[k].blurb}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </Section>
    </Screen>
  );
}
