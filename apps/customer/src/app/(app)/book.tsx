import { SERVICES, SERVICE_ICON, type ServiceCode } from '@yellobox/core';
import { Card, Row, Screen, Text } from '@yellobox/ui';
import { useLocalSearchParams } from 'expo-router';

export default function Book() {
  const { service } = useLocalSearchParams<{ service?: ServiceCode }>();
  return (
    <Screen>
      <Text variant="title">Book a pickup</Text>
      {(Object.keys(SERVICES) as ServiceCode[]).map((k) => (
        <Row
          key={k}
          icon={SERVICE_ICON[k]}
          tone={k === service ? 'success' : SERVICES[k].inPlan ? 'accent' : 'info'}
          title={SERVICES[k].name}
          subtitle={SERVICES[k].blurb}
        />
      ))}
      <Card flat>
        <Text variant="heading">Coming in phase 2</Text>
        <Text muted>
          Choosing items, the morning or evening slot, crates, fragile items and your address. The order is saved to the
          database and the station sees it straight away.
        </Text>
      </Card>
    </Screen>
  );
}
