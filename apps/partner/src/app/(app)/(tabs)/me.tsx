import { prettyPhone, useAuth } from '@yellobox/core';
import { Button, Card, Group, Row, Screen, Section, Text } from '@yellobox/ui';
import { router } from 'expo-router';
import { Linking } from 'react-native';

export default function Me() {
  const { profile, signOut } = useAuth();
  return (
    <Screen title={profile?.full_name ?? 'Partner'} subtitle="Pickup and delivery partner">
      <Group>
        {profile?.phone ? <Row icon="call-outline" title={prettyPhone(profile.phone)} subtitle="Customers and the station see this number" /> : null}
        {profile?.email ? <Row icon="mail-outline" title={profile.email} subtitle="You sign in with this account" /> : null}
        <Row icon="notifications-outline" title="Updates" onPress={() => router.push('/updates')} />
      </Group>
      <Section title="Your location">
        <Card>
          <Text>Shared with the customer and the station only while you have a pickup or delivery and the app is open. It stops when your jobs are done.</Text>
          <Button title="Open phone settings" kind="secondary" small onPress={() => Linking.openSettings()} />
        </Card>
      </Section>
      <Button title="Sign out" kind="secondary" icon="log-out-outline" onPress={signOut} />
    </Screen>
  );
}
