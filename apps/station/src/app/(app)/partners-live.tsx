import { ago, dialable, fetchPartnerLocations, goBack, mapsLink, refreshAll, supabase, useAuth, useLocationsLive, useQuery, type Profile } from '@yellobox/core';
import { Empty, Group, IconButton, LoadError, Row, Scene, Screen, Loading } from '@yellobox/ui';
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
  const who = new Map((people.data ?? []).map((p) => [p.id, p]));
  const list = locs.data ?? [];

  return (
    <Screen title="Partners on the road" subtitle="Partners share their location while they have a job and the app is open." onBack={() => goBack()} onRefresh={refreshAll}>
      {locs.error ? <LoadError text={locs.error} onRetry={locs.refresh} /> : null}
      {locs.loading && !locs.data ? <Loading /> : null}
      {!locs.loading && !locs.error && !list.length ? <Empty art={<Scene kind="scooter" size={170} />} title="Nobody on the road" body="A partner shows here once they have a pickup or delivery." /> : null}
      <Group>
        {list.map((l) => {
          const p = who.get(l.partner_id);
          return (
            <Row
              key={l.partner_id}
              icon="navigate-outline"
              title={p?.full_name ?? 'Partner'}
              subtitle={`Seen ${ago(l.updated_at)}. Tap to open the map.`}
              right={p?.phone ? <IconButton icon="call-outline" label={`Call ${p.full_name ?? 'partner'}`} plain onPress={() => Linking.openURL(`tel:${dialable(p.phone!)}`)} /> : undefined}
              onPress={() => Linking.openURL(mapsLink(l.lat, l.lng))}
            />
          );
        })}
      </Group>
    </Screen>
  );
}
