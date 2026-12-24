import { SERVICES, SERVICE_VESSEL, dayLabel, fetchDueBills, goBack, inSentence, inr, refreshAll, useBillsLive, useQuery } from '@yellobox/core';
import { Empty, Group, LoadError, Loading, Row, Screen, Text } from '@yellobox/ui';
import { router } from 'expo-router';

/** Every bill that still has to be paid, oldest first. Open one to record the money. */
export default function Unpaid() {
  const bills = useQuery(fetchDueBills, []);
  useBillsLive(bills.refresh);
  const list = (bills.data ?? []).filter((b) => b.orders && b.orders.stage !== 'cancelled');
  const total = list.reduce((a, b) => a + Number(b.total), 0);
  return (
    <Screen title="Unpaid bills" subtitle={list.length ? `${inr(total)} from ${list.length} order${list.length === 1 ? '' : 's'}` : undefined} onBack={() => goBack()} onRefresh={refreshAll}>
      {bills.error ? <LoadError text={bills.error} onRetry={bills.refresh} /> : null}
      {bills.loading && !bills.data ? <Loading /> : null}
      {!bills.loading && !bills.error && !list.length ? <Empty title="Everything is paid" body="A bill shows here once a crate is weighed." /> : null}
      <Group>
        {list.map((b) => (
          <Row
            key={b.order_id}
            vessel={SERVICE_VESSEL[b.orders!.service]}
            title={b.orders!.code}
            aside={<Text variant="strong">{inr(Number(b.total))}</Text>}
            subtitle={`${SERVICES[b.orders!.service].name}, ${inSentence(dayLabel(b.orders!.pickup_date))}\n${b.orders!.address}`}
            onPress={() => router.push({ pathname: '/order/[id]', params: { id: b.order_id } })}
          />
        ))}
      </Group>
    </Screen>
  );
}
