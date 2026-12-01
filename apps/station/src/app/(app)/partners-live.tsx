import { ago, fetchPartnerLocations, mapsLink, supabase, useAuth, useLocationsLive, useQuery, type Profile } from '@yellobox/core';
import { Button, Empty, Row, Screen, Text } from '@yellobox/ui';
import { router } from 'expo-router';
import { useCallback } from 'react';
import { Linking } from 'react-native';

/** Where partners with an active job are right now. */
export default function PartnersLive() {
  const { profile } = useAuth();
  const locs = useQuery(fetchPartnerLocations, []);
  const people = useQuery(
    () => supabase.from('profiles').select('*').eq('role', 'partner').eq('station_id', profile?.station_id ?? '').returns<Profile[]>(),
    [profile?.station_id],
  );
  const refresh = useCallback(() => locs.refresh(), [locs.refresh]);
  useLocationsLive(refresh);
  const names = new Map((people.data ?? []).map((p) => [p.id, p.full_name ?? 'Partner']));
  const list = locs.data ?? [];

  return (
    <Screen>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
      <Text variant="title">Partners on the road</Text>
      <Text muted>Partners share their location while they have a pickup or delivery and the app is open.</Text>
      {!locs.loading && !list.length ? <Empty icon="bicycle-outline" title="Nobody on the road" body="Locations appear when a partner has an active job." /> : null}
      {list.map((l) => (
        <Row
          key={l.partner_id}
          icon="navigate-outline"
          title={names.get(l.partner_id) ?? 'Partner'}
          subtitle={`Updated ${ago(l.updated_at)} · tap for map`}
          onPress={() => Linking.openURL(mapsLink(l.lat, l.lng))}
        />
      ))}
    </Screen>
  );
}
