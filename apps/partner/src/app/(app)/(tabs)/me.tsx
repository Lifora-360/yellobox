import { prettyPhone, useAuth } from '@yellobox/core';
import { Button, Card, Screen, Text } from '@yellobox/ui';

export default function Me() {
  const { profile, signOut } = useAuth();
  return (
    <Screen>
      <Text variant="title">{profile?.full_name ?? 'Partner'}</Text>
      <Card>
        <Text muted>{prettyPhone(profile?.phone ?? null)}</Text>
        <Text>Pickup and delivery partner</Text>
      </Card>
      <Card flat>
        <Text variant="heading">Location</Text>
        <Text muted>Your location is shared with the customer and the station only while you have an active job.</Text>
      </Card>
      <Button title="Sign out" kind="secondary" icon="log-out-outline" onPress={signOut} />
    </Screen>
  );
}
