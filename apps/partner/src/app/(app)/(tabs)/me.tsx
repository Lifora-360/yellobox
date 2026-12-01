import { UpdatesCard, prettyPhone, useAuth } from '@yellobox/core';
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
      <UpdatesCard />
      <Card flat>
        <Text variant="heading">Location</Text>
        <Text muted>While you have a pickup or delivery to do and the app is open, your location is shared with that customer and the station. It stops when your jobs are done.</Text>
      </Card>
      <Button title="Sign out" kind="secondary" icon="log-out-outline" onPress={signOut} />
    </Screen>
  );
}
