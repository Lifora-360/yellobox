import { fetchPartnerJobs, supabase, useAuth, useOrdersLive, useQuery } from '@yellobox/core';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

export type ShareState = 'off' | 'sharing' | 'denied';

/**
 * While the partner has a pickup or delivery to do, send their position about every 20 seconds
 * so the customer on that order and the station can see it. Stops, and clears the position,
 * when there is nothing to do. Works while the app is open.
 */
export function useShareLocation(): ShareState {
  const { profile } = useAuth();
  const jobs = useQuery(() => fetchPartnerJobs(profile?.id ?? ''), [profile?.id]);
  useOrdersLive(jobs.refresh);
  const [state, setState] = useState<ShareState>('off');

  const active = (jobs.data ?? []).find((o) => o.stage === 'out_for_delivery') ?? (jobs.data ?? []).find((o) => o.stage === 'pickup_assigned');
  const orderId = active?.id ?? null;
  const me = profile?.id ?? null;

  useEffect(() => {
    if (!me) return;
    if (!orderId) {
      setState('off');
      supabase.from('partner_locations').delete().eq('partner_id', me).then(() => {});
      return;
    }
    let sub: Location.LocationSubscription | null = null;
    let stopped = false;
    (async () => {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return setState('denied');
      if (stopped) return;
      setState('sharing');
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 20_000, distanceInterval: 25 },
        (pos) => {
          supabase
            .from('partner_locations')
            .upsert({
              partner_id: me,
              order_id: orderId,
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              heading: pos.coords.heading ?? null,
              updated_at: new Date().toISOString(),
            })
            .then(() => {});
        },
      );
    })();
    return () => {
      stopped = true;
      sub?.remove();
    };
  }, [me, orderId]);

  return state;
}
