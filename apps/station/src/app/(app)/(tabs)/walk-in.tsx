import { Card, Screen, Text } from '@yellobox/ui';

export default function WalkIn() {
  return (
    <Screen>
      <Text variant="title">Walk-in counter</Text>
      <Card flat>
        <Text variant="heading">Coming in phase 5</Text>
        <Text muted>
          Check in a customer at the counter: find or register them by mobile, weigh, record damage with the in-app camera, get their
          approval by OTP, then fix and scan a seal. The same checks repeat at hand-back.
        </Text>
      </Card>
    </Screen>
  );
}
